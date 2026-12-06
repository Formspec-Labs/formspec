'use client';

/** @filedesc FormspecForm — auto-renderer that walks LayoutNode tree into React elements. */
import React, { useState, useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import type { IFormEngine, IssuerSource } from '@formspec-org/engine/render';
import { buildPlatformTheme, emitMergedThemeCssVars } from '@formspec-org/layout';
const defaultThemeJson = buildPlatformTheme();
import { FormspecProvider } from './context';
import type { FormspecProviderProps, SubmitResult } from './context';
import { useFormspecContext } from './context';
import { WarningExplanations } from './warning-explanations';
import { FormspecNode, layoutOwnsRootWarningExplanations } from './node-renderer';
import { ActionFeedbackContent } from './action-feedback.js';
import { IssuerChromeSlot, parseQueryIssuerOverride } from './issuer';
import { FormspecScreener } from './screener/FormspecScreener';
import type { ScreenerRoute, ScreenerRouteType } from './screener/types';
import { useForm, type SubmitOptions } from './use-form';
import { useLocale } from './use-locale';
import { focusFieldIn, focusFirstInvalidField } from './use-focus-field';

/** Match `<formspec-render>`: emit theme + component tokens on `.formspec-container` so CSS variables resolve the same as the web component (e.g. radio group border). */
function syncSystemAppearanceClass(el: HTMLDivElement | null, systemPrefersDark: boolean): void {
    if (!el) return;
    const hasExplicitLight = el.classList.contains('formspec-appearance-light');
    const hasExplicitDark = el.classList.contains('formspec-appearance-dark');
    if (hasExplicitLight || hasExplicitDark) return;
    el.classList.toggle('formspec-appearance-dark', systemPrefersDark);
}

function useEmitThemeTokensOnFormspecContainerRef(): React.RefObject<HTMLDivElement | null> {
    const ref = useRef<HTMLDivElement>(null);
    const {
        themeDocument,
        componentDocument,
        emitThemeTokens: shouldEmitThemeTokens,
    } = useFormspecContext();

    useLayoutEffect(() => {
        if (!shouldEmitThemeTokens) return;
        const el = ref.current;
        if (!el) return;
        const effectiveTheme = themeDocument ?? defaultThemeJson;
        const themeTokens = (effectiveTheme as { tokens?: Record<string, string | number> }).tokens;
        emitMergedThemeCssVars(el, {
            themeTokens: themeTokens || {},
            componentTokens: componentDocument?.tokens,
        });
        return () => {
            for (let i = el.style.length - 1; i >= 0; i--) {
                const prop = el.style[i];
                if (prop.startsWith('--formspec-')) {
                    el.style.removeProperty(prop);
                }
            }
        };
    }, [themeDocument, componentDocument, shouldEmitThemeTokens]);

    useLayoutEffect(() => {
        const el = ref.current;
        if (!el || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

        const colorSchemeMedia = window.matchMedia('(prefers-color-scheme: dark)');
        const syncAppearance = () => {
            syncSystemAppearanceClass(el, colorSchemeMedia.matches);
        };

        syncAppearance();

        if (typeof colorSchemeMedia.addEventListener === 'function') {
            colorSchemeMedia.addEventListener('change', syncAppearance);
            return () => colorSchemeMedia.removeEventListener('change', syncAppearance);
        }

        colorSchemeMedia.addListener(syncAppearance);
        return () => colorSchemeMedia.removeListener(syncAppearance);
    });

    return ref;
}

export interface FormspecFormProps extends Omit<FormspecProviderProps, 'children'> {
    /** Optional className on the root container. */
    className?: string;
    /** Origins allowed to supply `?_issuer=` branding overrides. Empty or absent disables query overrides. */
    issuerAllowedOrigins?: readonly string[];
    /** Standalone Screener Document. */
    screenerDocument?: any;
    /** When true, bypass the screener gate entirely. */
    skipScreener?: boolean;
    /** Pre-fill answers for the screener fields. */
    screenerSeedAnswers?: Record<string, any>;
    /** Render prop for the external route result in the screener. */
    renderExternalRoute?: (route: ScreenerRoute) => React.ReactNode;
    /** Render prop for the "no match" result in the screener. */
    renderNoMatch?: () => React.ReactNode;
    /** Callback when the screener determines a route. */
    onScreenerRoute?: (route: ScreenerRoute, routeType: ScreenerRouteType, answers: Record<string, any>) => void;
}

/**
 * Drop-in auto-renderer: takes a definition and renders the full form.
 *
 * Wraps itself in a FormspecProvider, plans the layout, and renders
 * each LayoutNode through the component map.
 *
 * When the definition contains a screener, the screener gate is rendered first.
 * Once the screener routes internally (or is skipped), the form is shown.
 */
export function FormspecForm(props: FormspecFormProps) {
    const {
        definition,
        className,
        issuerAllowedOrigins,
        issuerOverride,
        screenerDocument,
        skipScreener,
        screenerSeedAnswers,
        renderExternalRoute,
        renderNoMatch,
        onScreenerRoute,
        ...providerProps
    } = props;
    const hasIssuerOverrideProp = Object.prototype.hasOwnProperty.call(props, 'issuerOverride');
    const effectiveIssuerOverride = useEffectiveIssuerOverride(
        hasIssuerOverrideProp ? issuerOverride : undefined,
        issuerAllowedOrigins,
    );
    const issuerProviderProps = hasIssuerOverrideProp || effectiveIssuerOverride
        ? { issuerOverride: effectiveIssuerOverride }
        : {};
    const hasScreener = !skipScreener && hasActiveScreenerDoc(screenerDocument);

    const [screenerDone, setScreenerDone] = useState(!hasScreener);

    const handleRoute = useCallback(
        (route: ScreenerRoute, routeType: ScreenerRouteType, answers: Record<string, any>) => {
            if (routeType === 'internal') {
                setScreenerDone(true);
            }
            onScreenerRoute?.(route, routeType, answers);
        },
        [onScreenerRoute],
    );

    // If the screener is active and not yet resolved, render it standalone
    if (hasScreener && !screenerDone) {
        return (
            <FormspecProvider definition={definition} {...providerProps} {...issuerProviderProps}>
                <ScreenerGate
                    screenerDocument={screenerDocument}
                    className={className}
                    seedAnswers={screenerSeedAnswers}
                    renderExternalRoute={renderExternalRoute}
                    renderNoMatch={renderNoMatch}
                    onRoute={handleRoute}
                    onSkip={() => setScreenerDone(true)}
                />
            </FormspecProvider>
        );
    }

    return (
        <FormspecProvider definition={definition} {...providerProps} {...issuerProviderProps}>
            <FormspecFormContent className={className} />
        </FormspecProvider>
    );
}

/**
 * Screener gate rendered inside a FormspecProvider so it has access to the engine.
 * When the screener component returns null (internal route or skip), we notify the
 * parent to flip to form rendering.
 */
function ScreenerGate({
    screenerDocument,
    className,
    seedAnswers,
    renderExternalRoute,
    renderNoMatch,
    onRoute,
    onSkip,
}: {
    screenerDocument?: any;
    className?: string;
    seedAnswers?: Record<string, any>;
    renderExternalRoute?: (route: ScreenerRoute) => React.ReactNode;
    renderNoMatch?: () => React.ReactNode;
    onRoute?: (route: ScreenerRoute, routeType: ScreenerRouteType, answers: Record<string, any>) => void;
    onSkip: () => void;
}) {
    const containerRef = useEmitThemeTokensOnFormspecContainerRef();
    const { engine } = useFormspecContext();

    return (
        <div
            ref={containerRef}
            className={className ? `formspec-container ${className}` : 'formspec-container'}
        >
            <IssuerChromeSlot
                engine={engine}
                hostOrigin={browserHostOrigin()}
                mode={issuerChromeModeFromClassName(className)}
            />
            <FormspecScreener
                screenerDocument={screenerDocument}
                seedAnswers={seedAnswers}
                renderExternalRoute={renderExternalRoute}
                renderNoMatch={renderNoMatch}
                onRoute={(route, routeType, answers) => {
                    onRoute?.(route, routeType, answers);
                    // If the screener resolved to internal or was skipped,
                    // FormspecScreener returns null — but we also need to
                    // notify the parent so it can switch to form rendering.
                    // The parent's handleRoute already does setScreenerDone
                    // for internal routes.
                }}
            />
        </div>
    );
}

export interface FormspecFormContentProps {
    className?: string;
}

export interface WalkBridgeSubmitOptions extends SubmitOptions {
    emitEvent?: boolean;
}

export interface WalkBridgeElement extends HTMLDivElement {
    engine?: IFormEngine;
    submit?: (options?: WalkBridgeSubmitOptions) => SubmitResult;
    locale?: string;
}

/** Render the current provider's form, including its scoped tokens and issuer chrome. */
export function FormspecFormContent({ className }: FormspecFormContentProps) {
    const {
        engine,
        layoutPlan,
        workspacePages,
        workspaceNavigation,
        touchField,
        jumpToField,
        recordSubmit,
        onSubmit,
        setShowValidationSummaryAttr,
    } = useFormspecContext();
    const { submit: submitForm } = useForm();
    const { activeLocale, direction } = useLocale();
    const containerRef = useEmitThemeTokensOnFormspecContainerRef();
    const handledFocusField = useRef<string | undefined>(undefined);

    useLayoutEffect(() => {
        const target = workspaceNavigation?.sectionNavigationActive !== false ? workspaceNavigation?.focusField : undefined;
        if (!target) {
            handledFocusField.current = undefined;
            return;
        }
        if (handledFocusField.current === target) return;
        const el = containerRef.current;
        if (!el) return;
        handledFocusField.current = target;
        if (!jumpToField?.(target, { notifyRoute: false })) {
            touchField(target);
            focusFieldIn(el, target);
        }
        return () => {
            handledFocusField.current = undefined;
        };
    }, [workspaceNavigation?.sectionNavigationActive, workspaceNavigation?.focusField, jumpToField, touchField]);

    useLayoutEffect(() => {
        const el = containerRef.current as WalkBridgeElement | null;
        if (!el) return;

        el.engine = engine;
        el.submit = (options?: WalkBridgeSubmitOptions): SubmitResult => {
            const result = submitForm(options);
            recordSubmit(result);
            if (result.validationReport && !result.validationReport.valid) {
                focusFirstInvalidField(el, result.validationReport.results);
            }
            if (options?.emitEvent !== false) {
                onSubmit?.(result);
            }
            return result;
        };
        Object.defineProperty(el, 'locale', {
            configurable: true,
            get: () => engine.getActiveLocale?.() ?? '',
            set: (code: string) => {
                engine.setLocale(code);
                if (code) {
                    el.setAttribute('lang', code);
                    el.setAttribute('dir', engine.getLocaleDirection());
                } else {
                    el.removeAttribute('lang');
                    el.removeAttribute('dir');
                }
            },
        });

        setShowValidationSummaryAttr?.(el.hasAttribute('show-validation-summary'));
        const observer = new MutationObserver(() => {
            setShowValidationSummaryAttr?.(el.hasAttribute('show-validation-summary'));
        });
        observer.observe(el, {
            attributes: true,
            attributeFilter: ['show-validation-summary'],
        });

        return () => {
            observer.disconnect();
            delete el.engine;
            delete el.submit;
            Reflect.deleteProperty(el, 'locale');
        };
    }, [engine, submitForm, recordSubmit, onSubmit, setShowValidationSummaryAttr]);

    const containerClass = className
        ? `formspec-container ${className}`
        : 'formspec-container';

    if (!layoutPlan) {
        return (
            <div
                ref={containerRef}
                className={containerClass}
                data-formspec-render-root=""
                lang={activeLocale || undefined}
                dir={activeLocale ? direction : undefined}
            >
                <IssuerChromeSlot
                    engine={engine}
                    hostOrigin={browserHostOrigin()}
                    mode={issuerChromeModeFromClassName(className)}
                />
                No layout plan available.
            </div>
        );
    }

    const definition = engine.getDefinition();
    return (
        <div
            ref={containerRef}
            className={containerClass}
            data-formspec-render-root=""
            data-formspec-form=""
            data-formspec-url={definition.url}
            data-formspec-version={definition.version}
            data-formspec-title={definition.title ?? ''}
            lang={activeLocale || undefined}
            dir={activeLocale ? direction : undefined}
        >
            <IssuerChromeSlot
                engine={engine}
                hostOrigin={browserHostOrigin()}
                mode={issuerChromeModeFromClassName(className)}
            />
            <ActionFeedbackContent><FormspecNode node={layoutPlan} /></ActionFeedbackContent>
            {!layoutOwnsRootWarningExplanations(layoutPlan, workspacePages) && <WarningExplanations />}
        </div>
    );
}

/** Check whether a standalone screener document is active. */
function hasActiveScreenerDoc(screenerDocument: any | null | undefined): boolean {
    return (
        Boolean(screenerDocument) &&
        Array.isArray(screenerDocument?.items) &&
        screenerDocument.items.length > 0
    );
}

function useEffectiveIssuerOverride(
    issuerOverride: IssuerSource | undefined,
    issuerAllowedOrigins: readonly string[] | undefined,
): IssuerSource | undefined {
    return useMemo(() => {
        if (issuerOverride) {
            return withEmbedSource(issuerOverride);
        }
        if (typeof window === 'undefined') {
            return undefined;
        }
        return parseQueryIssuerOverride(new URL(window.location.href), issuerAllowedOrigins ?? []);
    }, [issuerOverride, issuerAllowedOrigins]);
}

function withEmbedSource(source: IssuerSource): IssuerSource {
    if (source.kind === 'inline') {
        return { kind: 'inline', issuer: source.issuer, source: 'host-embed' };
    }
    return { kind: 'url', url: source.url, source: 'host-embed' };
}

function browserHostOrigin(): string | undefined {
    return typeof window === 'undefined' ? undefined : window.location.origin;
}

function issuerChromeModeFromClassName(className?: string): 'light' | 'dark' | 'high-contrast' {
    return className?.split(/\s+/).includes('formspec-appearance-dark') ? 'dark' : 'light';
}
