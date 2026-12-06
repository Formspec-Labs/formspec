'use client';

/** @filedesc useFieldError and shared Shape-error readers for field and group targets. */
import { useContext, useMemo } from 'react';
import { computed, signal as createSignal } from '@preact/signals-core';
import type { IFormEngine, ResolvedValidationResult } from '@formspec-org/engine/render';
import { FormspecContext, useFormspecContext } from './context';
import { useSignal } from './use-signal';

const NO_ERRORS = createSignal<ResolvedValidationResult[]>([]);

/** True when a field value contains any non-blank user or prefilled input. */
export function isFieldValueNonEmpty(value: unknown): boolean {
    if (value === null || value === undefined) return false;
    if (typeof value === 'string') return value.trim().length > 0;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === 'object') {
        const obj = value as Record<string, unknown>;
        if ('amount' in obj && Object.keys(obj).every(k => k === 'amount' || k === 'currency')) {
            return isFieldValueNonEmpty(obj.amount);
        }
        return Object.values(obj).some(v => isFieldValueNonEmpty(v));
    }
    return true;
}

/**
 * Determine whether an inline field error should render.
 * Regular bind errors wait for `touched` (or submit); Shape errors also surface
 * immediately when the field already holds a non-empty value, but stay quiet on
 * blank untouched fields so completeness rules do not flash red on initial load.
 */
export function shouldShowFieldError(
    field: {
        error: string | null;
        touched: boolean;
        value: unknown;
        errors: ReadonlyArray<{ severity?: string; constraintKind?: string }>;
    },
    submitted = false,
): boolean {
    if (!field.error) return false;
    if (field.touched || submitted) return true;
    const hasShapeError = field.errors.some((e) => e.severity === 'error' && e.constraintKind === 'shape');
    return hasShapeError && isFieldValueNonEmpty(field.value);
}

/** Read live error-severity Shape validation results targeting an exact field or group path. */
export function readPathShapeErrors(engine: IFormEngine, path: string): ResolvedValidationResult[] {
    if (!path || !engine.shapeResults) return [];
    engine.localeSignal?.value;
    const out: ResolvedValidationResult[] = [];
    const seen = new Set<string>();
    for (const signalRef of Object.values(engine.shapeResults)) {
        for (const result of signalRef.value) {
            if (result.severity !== 'error') continue;
            if (result.constraintKind === 'explanation') continue;
            if (result.path !== path) continue;
            const message = (
                typeof engine.resolveValidationMessage === 'function'
                    ? engine.resolveValidationMessage(result)
                    : result.message
            ) ?? result.message ?? 'Validation error';
            const code = result.code ?? 'SHAPE_FAILED';
            const dedupeKey = `${code}|${message}`;
            if (seen.has(dedupeKey)) continue;
            seen.add(dedupeKey);
            out.push({
                path: result.path,
                severity: 'error',
                constraintKind: result.constraintKind ?? 'shape',
                code,
                message,
            });
        }
    }
    return out;
}

/** Reactive hook returning active error-severity Shape results targeting a group or repeat path. */
export function usePathShapeErrors(path: string | undefined): ResolvedValidationResult[] {
    const ctx = useContext(FormspecContext);
    const engine = ctx?.engine;
    const isTouched = ctx?.isTouched;
    const touchedVersion = ctx?.touchedVersion;
    const latestSubmit = ctx?.latestSubmit;
    const errorsSignal = useMemo(
        () => (engine && path ? computed(() => {
            const raw = readPathShapeErrors(engine, path);
            if (raw.length === 0) return raw;
            const submitted = latestSubmit ? latestSubmit.value !== null : false;
            if (submitted) return raw;
            touchedVersion?.value;
            if (isTouched?.(path)) return raw;
            const evaluated = engine.getEvaluatedFormState();
            const hasActivity = evaluated.fields.some((f) => {
                if (!f.relevant) return false;
                const matches = f.path === path
                    || f.path.startsWith(`${path}.`)
                    || f.path.startsWith(`${path}[`);
                if (!matches) return false;
                return (!f.readonly && !f.empty) || Boolean(isTouched?.(f.path));
            });
            return hasActivity ? raw : [];
        }) : NO_ERRORS),
        [engine, path, isTouched, touchedVersion, latestSubmit],
    );
    return useSignal(errorsSignal);
}

/**
 * Granular field hook — only re-renders when the field's error state changes.
 * Returns the first error message string (including Shape errors targeting this field), or null if valid.
 */
export function useFieldError(path: string): string | null {
    const { engine } = useFormspecContext();

    const firstError = useMemo(() => {
        const fieldVM = engine.getFieldVM(path);
        if (!fieldVM) throw new Error(`No FieldViewModel for path "${path}"`);
        return computed(() => {
            const bindError = fieldVM.firstError.value;
            if (bindError) return bindError;
            return readPathShapeErrors(engine, fieldVM.instancePath)[0]?.message ?? null;
        });
    }, [engine, path]);

    return useSignal(firstError);
}
