/** @filedesc Run axe on each form page and report coverage, violations, and items for review. */
import type { Locator, Page } from '@playwright/test';
import { hasWizardSections, mergeFormPresentationForPlanning, placementCovers, planDefinitionLayout, planExplicitPageRoot, resolvePageSequence, type ThemeDocument, type WorkspacePage } from '@formspec-org/layout';
import type { ComponentDocument, FormDefinition } from '@formspec-org/types';
import type { HostDocuments } from '@formspec-org/webcomponent/host';
import { intentionallyHidden, revealSearch, type RecipeStep } from './reveal.js';
import { pagePosition } from './page-navigation.js';
import { DEFAULT_WALK_ROOT_SELECTOR, renderedFormSelector } from './checks.js';

/** axe rule tags the check runs: WCAG 2.0 A/AA, 2.1 A/AA and 2.2 AA. */
export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] as const;

/** Version of this check's report shape and procedure; changes when what is run, or how, changes. */
export const CHECK_VERSION = '3';

/** The 60 s cap on one whole check, browser start to report (ADR 0166 §3). */
export const DEFAULT_TIMEOUT_MS = 60_000;

/** One DOM node a rule flagged. */
export interface AxeNodeFinding {
    /** axe selector path to the node. */
    target: string[];
    /** The node's markup, cut to 300 characters. */
    html: string;
    /** What to change, in axe's words. */
    summary: string;
}

/** One axe rule's result in one state of the form. */
export interface AxeFinding {
    /** The page, validation, or reveal state it was found in. */
    state: string;
    /** The axe rule id. */
    rule: string;
    impact: string | null;
    help: string;
    helpUrl: string;
    /** WCAG success criteria the rule maps to, e.g. `1.4.3`. */
    wcag: string[];
    nodes: AxeNodeFinding[];
}

/** One state of the form that axe ran on. */
export interface AxeState {
    id: string;
    kind: 'page' | 'validation-errors';
    /** 1-based page or section in the form's checked order. */
    step: number;
    /** Milliseconds axe took on this state. */
    axeMs: number;
    /** Newly covered, visible field paths in this completed scan, when requested. */
    fieldPaths?: string[];
}

/** A WCAG criterion that neither the document rules nor axe can decide, so a person reviews it. */
export interface ManualReviewCriterion {
    criterion: string;
    name: string;
    why: string;
}

/**
 * Criteria still for human review after both checks, whatever they find. Not an exhaustive WCAG list: what
 * the two checks cannot decide about a Formspec form, kept short so each entry is something a reviewer does.
 */
export const MANUAL_REVIEW: readonly ManualReviewCriterion[] = [
    { criterion: '1.1.1', name: 'Non-text content', why: 'A tool can see that alternative text exists, not that it says the right thing.' },
    { criterion: '1.3.1', name: 'Info and relationships', why: 'Whether the structure matches how the form reads visually needs a person.' },
    { criterion: '1.3.5', name: 'Identify input purpose', why: 'No document property names an input purpose, so autocomplete tokens are for review.' },
    { criterion: '1.4.1', name: 'Use of colour', why: 'Only English wording is checked; colour used in the theme or in other languages is for review.' },
    { criterion: '1.4.10', name: 'Reflow', why: 'Needs the form viewed at 320 CSS px and at 400% zoom.' },
    { criterion: '2.1.1', name: 'Keyboard', why: 'Every function working by keyboard needs a person to try it.' },
    { criterion: '2.4.3', name: 'Focus order', why: 'The walk checks Tab order against the documents; whether it is meaningful is for review.' },
    { criterion: '2.4.6', name: 'Headings and labels', why: 'Whether a label describes its purpose needs a person.' },
    { criterion: '2.4.7', name: 'Focus visible', why: 'axe cannot judge a custom focus style on every control.' },
    { criterion: '3.1.2', name: 'Language of parts', why: 'Text in another language than the page is not detectable from the documents.' },
    { criterion: '3.3.1', name: 'Error identification', why: 'Whether error text says what is wrong needs a person.' },
    { criterion: '3.3.3', name: 'Error suggestion', why: 'Whether error text helps the respondent fix it needs a person.' },
    { criterion: '3.3.4', name: 'Error prevention', why: 'Whether legal or financial submissions can be reviewed and corrected is a design judgement.' },
    { criterion: '3.3.7', name: 'Redundant entry', why: 'Whether the form asks again for what it already has needs a person.' },
    { criterion: '4.1.3', name: 'Status messages', why: 'Whether messages reach a screen reader at the right time needs assistive technology.' },
];

/** Why the check could not finish. Every reason is a failure, never a pass. */
export type FailureReason = 'timeout' | 'browser' | 'renderer' | 'axe-missing' | 'pages';

export interface CheckFailure {
    reason: FailureReason;
    message: string;
}

/** Pages the form has, how many were visited, and how the count was reached. */
export interface PageCoverage {
    kind: 'single' | 'wizard' | 'tabs' | 'workspace';
    /** Minimum expected pages for the rendered mode. Rendered workspaces count every planned section. */
    expectedMin: number | null;
    /** Pages or navigation targets the renderer drew. */
    drawn: number;
    /** Pages axe ran on in the page state. */
    visited: number;
    /** Fields hidden by relevance that were shown and checked. */
    revealedFields: number;
    /** Authored workspace sections excluded because their content is permanently hidden. */
    intentionallyHidden?: string[];
}

/**
 * The reference-renderer half of the accessibility report (ADR 0166 §3 `referenceRendererCheck`). There is
 * no `passed` field: `status: 'completed'` means axe covered the rendered pages, and `violations` says
 * what it found. `status: 'failed'` means it could not cover them, and then `violations` is not a complete list.
 */
export interface RendererCheckReport {
    checkVersion: string;
    axeVersion: string | null;
    /** The render adapter that drew the form; the check says nothing about any other. */
    adapter: string | null;
    tags: readonly string[];
    status: 'completed' | 'failed';
    failure?: CheckFailure;
    pages: PageCoverage | null;
    states: AxeState[];
    /** axe violations: errors. */
    violations: AxeFinding[];
    /** axe incomplete results and requests the check refused: a person reviews them. */
    needsReview: AxeFinding[];
    /** Criteria for human review whatever the checks find. */
    manualReview: readonly ManualReviewCriterion[];
    /** Wall-clock milliseconds for the whole check. */
    totalMs: number;
}

/** What an axe pass needs of the page under test. */
export interface AxePassOptions {
    /** Selector of the rendered form under test. */
    root?: string;
    /** Scan the host document while using `root` to navigate the form's states. */
    scanWholePage?: boolean;
    /** Workspaces require the authored Definition and any Theme or Component used to render it. */
    documents?: Pick<HostDocuments, 'definition' | 'theme' | 'component'>;
    /** Minimum expected pages for this renderer. A workspace drawn as one page has a minimum of one. */
    expectedPages?: number | null;
    /** More pages than this fails the check instead of ending it early. Defaults to 200. */
    maxPages?: number;
    /** Fields hidden by relevance to reach and check; the rest are listed for review. Defaults to 20. */
    maxReveals?: number;
    /** Record the first completed scan that covered each visible field path. */
    recordFieldCoverage?: boolean;
}

/** The slice of axe-core's result this check reads. */
interface AxeResultLike {
    id: string;
    impact?: string | null;
    help: string;
    helpUrl: string;
    tags: string[];
    nodes: Array<{ target: unknown[]; html: string; failureSummary?: string }>;
}

interface AxeResultsLike {
    violations: AxeResultLike[];
    incomplete: AxeResultLike[];
    testEngine?: { version?: string };
}

/** `wcag143` -> `1.4.3`. */
export function criteriaOf(tags: string[]): string[] {
    const out = new Set<string>();
    for (const tag of tags) {
        const m = /^wcag(\d)(\d)(\d+)$/.exec(tag);
        if (m) out.add(`${m[1]}.${m[2]}.${m[3]}`);
    }
    return [...out];
}

function toFinding(state: string, r: AxeResultLike): AxeFinding {
    return {
        state,
        rule: r.id,
        impact: r.impact ?? null,
        help: r.help,
        helpUrl: r.helpUrl,
        wcag: criteriaOf(r.tags),
        nodes: r.nodes.map((n) => ({
            target: n.target.map(String),
            html: n.html.length > 300 ? `${n.html.slice(0, 300)}…` : n.html,
            summary: (n.failureSummary ?? '').replace(/\s+/g, ' ').trim(),
        })),
    };
}

/** A finding for something the check could not test, for a person to review. */
export function reviewFinding(state: string, rule: string, help: string, target: string): AxeFinding {
    return {
        state, rule, impact: null, help, helpUrl: '', wcag: [],
        nodes: [{ target: [target.length > 300 ? `${target.slice(0, 300)}…` : target], html: '', summary: help }],
    };
}

/** Thrown when `@axe-core/playwright` is not installed; the peer dependency is optional. */
export class AxeMissingError extends Error {
    constructor() {
        super('@axe-core/playwright is not installed; add it (npm install --save-dev @axe-core/playwright) to run the accessibility check');
        this.name = 'AxeMissingError';
    }
}

/** Thrown when the page reports that the form could not be drawn, or a page would not show. */
export class RendererError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'RendererError';
    }
}

/** Thrown when the check visited fewer pages than the form has. */
export class PageCoverageError extends Error {
    constructor(message: string, readonly partial?: AxePassResult) {
        super(message);
        this.name = 'PageCoverageError';
    }
}

interface AxeScan {
    include(selector: string): AxeScan;
    withTags(tags: string[]): AxeScan;
    analyze(): Promise<AxeResultsLike>;
}
type AxeBuilderCtor = new (options: { page: Page }) => AxeScan;

async function loadAxe(): Promise<AxeBuilderCtor> {
    try {
        const mod = await import('@axe-core/playwright');
        return (mod.AxeBuilder ?? (mod as { default?: unknown }).default) as unknown as AxeBuilderCtor;
    } catch {
        throw new AxeMissingError();
    }
}

/**
 * Count the shared plan's page units, including a continuous form as one page.
 * Explicit Wizard and Tabs roots supply their own page children.
 */
export function expectedPages(definition: unknown, theme?: unknown, component?: ComponentDocument | null): number {
    const presentation = formPresentation(definition, component);
    const mode = presentation?.pageMode;
    if (mode === 'workspace') {
        const d = definition as FormDefinition;
        return Math.max(1, workspacePages(d, theme, component).filter(section => !isHiddenSection(section, d)).length);
    }
    const planned = planExplicitPageRoot(definition as FormDefinition, {
        component: component ?? undefined, theme: (theme ?? undefined) as ThemeDocument | undefined,
    });
    if (planned) return Math.max(1, planned.children.length);
    if (mode !== 'wizard' && mode !== 'tabs') return 1;
    const pages = planPages(definition, presentation!, theme, component);
    return hasWizardSections(pages) ? Math.max(1, pages.length) : 1;
}

function formPresentation(definition: unknown, component?: ComponentDocument | null) {
    const componentPresentation = component && 'formPresentation' in component ? component.formPresentation : undefined;
    return mergeFormPresentationForPlanning((definition as FormDefinition).formPresentation, componentPresentation);
}

function planPages(definition: unknown, presentation: Record<string, unknown>, theme?: unknown, component?: ComponentDocument | null) {
    const d = definition as FormDefinition;
    return resolvePageSequence({ ...d, items: d.items ?? [], formPresentation: presentation }, {
        component: component ?? undefined,
        theme: (theme ?? undefined) as ThemeDocument | undefined,
    });
}

function workspacePages(definition: FormDefinition, theme?: unknown, component?: ComponentDocument | null): WorkspacePage[] {
    return planDefinitionLayout({ definition, componentDocument: component, themeDocument: theme as ThemeDocument | undefined }).workspace ?? [];
}

/** Workspace hides a section when its title or root is hidden, or all its direct children are hidden. */
function isHiddenSection(section: WorkspacePage, definition: FormDefinition): boolean {
    const hidden = (path?: string) => path !== undefined && intentionallyHidden(path, definition.binds ?? []);
    const { bindPath, children } = section.content;
    return hidden(section.titleBind) || hidden(bindPath) || (children.length > 0 && children.every(child => hidden(child.bindPath)));
}

/** What an axe pass over a rendered form collected. */
export interface AxePassResult {
    axeVersion: string | null;
    adapter: string | null;
    pages: PageCoverage;
    states: AxeState[];
    violations: AxeFinding[];
    needsReview: AxeFinding[];
}

/** Pages are found by the renderer's own structure — panels, tab roles, button classes — never by translated words. */
const WIZARD_PANEL = '.formspec-wizard-panel';
const TAB_PANEL = '[role="tabpanel"]';
const TAB = '[role="tab"]';
const WORKSPACE = '.formspec-workspace';
const WORKSPACE_NAV = '.formspec-workspace__navigation nav [data-formspec-section]';
const WORKSPACE_CONTENT = '.formspec-workspace__content[data-formspec-section]';
const SECTION_NAVIGATION_TIMEOUT_MS = 1_000;

async function showWorkspaceSection(workspace: Locator, selector: string): Promise<boolean> {
    const content = workspace.locator(`${WORKSPACE_CONTENT}${selector}`);
    if (await content.count() === 1 && await content.isVisible()) return true;

    const control = workspace.locator(`${WORKSPACE_NAV}${selector}`);
    if (await control.count() !== 1 || !await control.isVisible() || !await control.isEnabled()) return false;
    try {
        await control.click({ timeout: SECTION_NAVIGATION_TIMEOUT_MS });
        await content.waitFor({ state: 'visible', timeout: SECTION_NAVIGATION_TIMEOUT_MS });
        return true;
    } catch (error) {
        if (error instanceof Error && error.name === 'TimeoutError') return false;
        throw error;
    }
}

/**
 * Run axe on the rendered form: on every wizard page, tab, or workspace section,
 * once more on every page after the form is submitted empty (each field's validation error), with one row
 * in every empty repeatable group, and on each field that relevance hides, shown by the values that reveal it. Fails (throws) when the pages
 * axe visited are fewer than the form has.
 */
export async function runAxePass(page: Page, options: AxePassOptions = {}): Promise<AxePassResult> {
    const AxeBuilder = await loadAxe();
    const rootSelector = options.root ?? DEFAULT_WALK_ROOT_SELECTOR;
    const maxPages = options.maxPages ?? 200;
    const maxReveals = options.maxReveals ?? 20;
    const documents = options.documents;
    const mode: PageCoverage['kind'] = await page.evaluate(({ sel, wizard, tab, ws }) => {
        const root = document.querySelector(sel)!;
        if (root.querySelector(ws)) return 'workspace';
        if (root.querySelector(wizard)) return 'wizard';
        if (root.querySelector(tab)) return 'tabs';
        return 'single';
    }, { sel: rootSelector, wizard: WIZARD_PANEL, tab: TAB, ws: WORKSPACE });
    const presentation = documents && formPresentation(documents.definition, documents.component);
    const workspacePresentation = presentation?.pageMode === 'workspace' ? presentation : undefined;
    const workspaceFallback = mode === 'single' && workspacePresentation !== undefined;
    const workspace = mode === 'workspace' && documents && workspacePresentation
        ? workspacePages(documents.definition, documents.theme, documents.component)
        : undefined;
    if (mode === 'workspace' && !workspace) {
        throw new PageCoverageError('Workspace coverage requires the authored Definition and any Theme or Component used by the renderer');
    }
    const sectionIds = workspace?.length ? workspace.map(section => section.id) : [undefined];
    let expectedMin = options.expectedPages ?? null;
    if (workspaceFallback) expectedMin = 1;
    else if (expectedMin === null && documents && !workspacePresentation) {
        expectedMin = expectedPages(documents.definition, documents.theme, documents.component);
    }

    const panelSelector = mode === 'wizard' ? WIZARD_PANEL : mode === 'tabs' ? TAB_PANEL : null;
    const root = page.locator(rootSelector);
    const workspaceRoot = root.locator(WORKSPACE);
    const readRenderedIds = () => workspaceRoot.locator(WORKSPACE_NAV)
        .evaluateAll(controls => controls.map(control => control.getAttribute('data-formspec-section')!));
    const renderedIds = new Set(workspace ? await readRenderedIds() : []);
    const plannedIds = new Set(sectionIds);
    const skipped = new Set(workspace?.flatMap((section, i) => section.id !== undefined
        && !renderedIds.has(section.id) && isHiddenSection(section, documents!.definition) ? [i] : []));
    if (workspace) expectedMin = Math.max(expectedMin ?? 0, sectionIds.length - skipped.size, 1);
    const pager = () => pagePosition(root.locator(panelSelector!));
    const singleVisibleSection = sectionIds.length - skipped.size <= 1;
    const drawn = workspace
        ? (singleVisibleSection && !renderedIds.size
            ? await workspaceRoot.locator(WORKSPACE_CONTENT).count()
            : renderedIds.size)
        : panelSelector ? (await pager()).count : 1;
    const adapter = await page.evaluate((sel) => (document.querySelector(sel) as any)?.resolvedAdapterName ?? null, rootSelector);
    const result: AxePassResult = {
        axeVersion: null, adapter, pages: { kind: mode, expectedMin, drawn, visited: 0, revealedFields: 0 },
        states: [], violations: [], needsReview: [],
    };
    if (skipped.size) result.pages.intentionallyHidden = [...skipped].map(i => sectionIds[i]!);
    if (workspaceFallback) {
        result.needsReview.push(reviewFinding('page-load', 'formspec-workspace-fallback',
            'The renderer drew this workspace form as one page; section navigation, search and findings were not checked', rootSelector));
    }
    const pageCount = workspace ? sectionIds.length : drawn;
    const plannedCount = pageCount - skipped.size;
    const largestCount = Math.max(drawn, plannedCount);
    if (largestCount > maxPages) {
        throw new PageCoverageError(`the form has ${largestCount} pages, more than the ${maxPages} the check visits`);
    }
    if (expectedMin != null && plannedCount < expectedMin) {
        const scope = workspace ? 'the section plan contains' : 'the renderer drew';
        throw new PageCoverageError(`the Definition has at least ${expectedMin} pages but ${scope} ${plannedCount}`);
    }
    if (workspace && plannedIds.size !== sectionIds.length) {
        throw new PageCoverageError('The authored workspace section plan has duplicate IDs');
    }
    const sectionSelectors = workspace ? await page.evaluate(ids =>
        ids.map(id => `[data-formspec-section="${CSS.escape(id ?? '')}"]`), sectionIds) : [];

    /** Index of the page showing now. */
    const active = async () => panelSelector ? (await pager()).index : 0;

    /** Wait two animation frames so DOM/Lit/custom-element updates flush without sleeping 100 ms. */
    const settleDom = () => page.evaluate(() =>
        new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

    /** Let running transitions end, so contrast is measured on the colors a reader is left with. Endless animations never do. */
    const settleAnimations = () => page.evaluate(async (capMs) => {
        const running = document.getAnimations().filter(a =>
            a.playState === 'running' && Number.isFinite(Number(a.effect?.getComputedTiming().endTime)));
        await Promise.race([
            Promise.allSettled(running.map(a => a.finished)),
            new Promise<void>(resolve => setTimeout(resolve, capMs)),
        ]);
    }, 1000);

    /** Wait up to 150 ms for the active panel index to change after a navigation click. */
    const waitForPageChange = (fromIndex: number) => page.evaluate(({ sel, panelSel, from }) => {
        const currentIndex = () => {
            const container = document.querySelector(sel);
            if (!container) return -1;
            const nodes = Array.from(container.querySelectorAll(panelSel));
            const cur = nodes.findIndex(panel => panel.checkVisibility());
            const step = (nodes[cur] as HTMLElement | undefined)?.dataset;
            return Number(step?.stepIndex ?? cur);
        };
        const immediate = currentIndex();
        if (immediate !== from) return immediate;
        return new Promise<number>((resolve) => {
            const deadline = performance.now() + 150;
            const tick = () => {
                const cur = currentIndex();
                if (cur !== from || performance.now() >= deadline) return resolve(cur);
                requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
        });
    }, { sel: rootSelector, panelSel: panelSelector!, from: fromIndex });

    /** Show page `index`: tabs by clicking its tab, a wizard by its Next / Previous buttons. */
    const goTo = async (index: number): Promise<void> => {
        let now = await active();
        for (let guard = 0; guard <= drawn * 2; guard += 1) {
            if (now === index) return;
            if (mode === 'tabs') {
                await page.locator(`${rootSelector} ${TAB}`).nth(index).click();
            } else {
                const button = page.locator(`${rootSelector} ${now < index ? '.formspec-wizard-next' : '.formspec-wizard-prev'}`);
                if (!(await button.count()) || (await button.first().isDisabled())) {
                    throw new RendererError(`page ${index + 1} cannot be reached: no enabled ${now < index ? 'Next' : 'Previous'} button on page ${now + 1}`);
                }
                await button.first().click();
            }
            const next = await waitForPageChange(now);
            if (next === now) {
                if (mode === 'wizard' && index > now && await root.locator(`${WIZARD_PANEL}:visible [aria-invalid="true"]:visible`).count()) {
                    throw new PageCoverageError(`Wizard validation kept the form on page ${now + 1}; page ${index + 1} was not reached`, result);
                }
                throw new RendererError(`the form stayed on page ${now + 1} when asked to show page ${index + 1}`);
            }
            now = next;
        }
        throw new RendererError(`page ${index + 1} was not reached`);
    };

    // A repeatable group with no rows draws none of its fields, so add one row to each (and to any repeat
    // inside a new row) before looking, and take them out again after. One that cannot take a row is listed.
    const added: Array<{ path: string; index: number }> = [];
    const stuck = new Set<string>();
    for (let round = 0; round < 6; round += 1) {
        const step: { added: Array<{ path: string; index: number }>; stuck: string[] } = await page.evaluate((sel) => {
            const engine = (document.querySelector(sel) as any).engine;
            const out = { added: [] as Array<{ path: string; index: number }>, stuck: [] as string[] };
            for (const [path, count] of Object.entries(engine.repeats as Record<string, { value: number }>)) {
                if (count.value > 0) continue;
                const index = engine.addRepeatInstance(path);
                if (index === undefined) out.stuck.push(path);
                else out.added.push({ path, index });
            }
            return out;
        }, rootSelector);
        added.push(...step.added);
        step.stuck.forEach((p) => stuck.add(p));
        if (!step.added.length) break;
        await settleDom();
    }
    for (const path of stuck) {
        result.needsReview.push(reviewFinding('page-load', 'formspec-unreached-repeat', `Repeatable group ${path} has no rows and cannot take one, so the fields inside it were not checked`, path));
    }
    const removeAdded = () => page.evaluate(({ sel, rows }) => {
        const engine = (document.querySelector(sel) as any).engine;
        for (const { path, index } of [...rows].reverse()) engine.removeRepeatInstance(path, index);
    }, { sel: rootSelector, rows: added });

    const scannedFields = new Set<string>();
    const includeSelector = options.root && !options.scanWholePage ? options.root : null;
    const visibleFields = () => page.evaluate((sel) => {
        const container = document.querySelector(sel);
        if (!container) return [] as string[];
        const out: string[] = [];
        for (const node of container.querySelectorAll('[data-name]')) {
            if ((node as HTMLElement).checkVisibility({ checkVisibilityCSS: true })
                && !node.closest('[aria-hidden="true"],[inert]')) {
                const name = node.getAttribute('data-name');
                if (name) out.push(name);
            }
        }
        return out;
    }, rootSelector);
    // Reuse the injected window.axe runtime on single-frame pages instead of re-injecting the
    // ~560 KB axe-core bundle over CDP on every page/tab/reveal state. Multi-frame pages continue
    // through AxeBuilder so child frames are scanned identically.
    let axeInjected = false;
    const analyse = async (id: string, kind: AxeState['kind'], step: number) => {
        await settleAnimations();
        const started = performance.now();
        let axe: AxeResultsLike;
        let before: Set<string>;
        let afterList: string[];
        if (axeInjected && page.frames().length === 1) {
            const direct = await page.evaluate(async ({ rootSel, incSel, tags }) => {
                const readVisible = () => {
                    const container = document.querySelector(rootSel);
                    if (!container) return [] as string[];
                    const out: string[] = [];
                    for (const node of container.querySelectorAll('[data-name]')) {
                        if ((node as HTMLElement).checkVisibility({ checkVisibilityCSS: true })
                            && !node.closest('[aria-hidden="true"],[inert]')) {
                            const name = node.getAttribute('data-name');
                            if (name) out.push(name);
                        }
                    }
                    return out;
                };
                const axeGlobal = (window as unknown as {
                    axe?: { run: (ctx: unknown, opts: unknown) => Promise<AxeResultsLike> };
                }).axe;
                if (!axeGlobal?.run) return null;
                const beforeNames = readVisible();
                const context = incSel ? document.querySelector(incSel) ?? document : document;
                const run = await axeGlobal.run(context, {
                    runOnly: { type: 'tag', values: tags },
                    resultTypes: ['violations', 'incomplete'],
                });
                const afterNames = readVisible();
                return {
                    axe: {
                        violations: run.violations,
                        incomplete: run.incomplete,
                        testEngine: run.testEngine,
                    },
                    beforeNames,
                    afterNames,
                };
            }, { rootSel: rootSelector, incSel: includeSelector, tags: [...WCAG_TAGS] });
            if (direct) {
                before = new Set(direct.beforeNames);
                axe = direct.axe;
                afterList = direct.afterNames;
            } else {
                axeInjected = false;
                const scan = new AxeBuilder({ page }).withTags([...WCAG_TAGS]);
                if (includeSelector) scan.include(includeSelector);
                before = new Set(await visibleFields());
                axe = await scan.analyze();
                afterList = await visibleFields();
                axeInjected = await page.evaluate(() => typeof (window as { axe?: { run?: unknown } }).axe?.run === 'function');
            }
        } else {
            const scan = new AxeBuilder({ page }).withTags([...WCAG_TAGS]);
            if (includeSelector) scan.include(includeSelector);
            // A field must be visible on both sides of the completed scan to count as covered.
            before = new Set(await visibleFields());
            axe = await scan.analyze();
            afterList = await visibleFields();
            if (page.frames().length === 1) {
                axeInjected = await page.evaluate(() => typeof (window as { axe?: { run?: unknown } }).axe?.run === 'function');
            }
        }
        const fieldPaths = afterList.filter(path => before.has(path) && !scannedFields.has(path));
        for (const path of fieldPaths) scannedFields.add(path);
        result.axeVersion ??= axe.testEngine?.version ?? null;
        result.states.push({ id, kind, step, axeMs: Math.round(performance.now() - started),
            ...(options.recordFieldCoverage && { fieldPaths: [...new Set(fieldPaths)] }) });
        result.violations.push(...axe.violations.map((r) => toFinding(id, r)));
        result.needsReview.push(...axe.incomplete.map((r) => toFinding(id, r)));
    };

    const search = (path: string) => page.evaluate(({ sel, src, path }) => {
        const engine = (document.querySelector(sel) as any).engine;
        const findRecipe = new Function(`return ${src}`)();
        return findRecipe(engine, path, {}) as RecipeStep[] | null;
    }, { sel: rootSelector, src: revealSearch.toString(), path });
    const restore = (recipe: RecipeStep[]) => page.evaluate(({ sel, recipe }) => {
        const engine = (document.querySelector(sel) as any).engine;
        for (const { path, previous } of [...recipe].reverse()) engine.setValue(path, previous);
    }, { sel: rootSelector, recipe });
    const submit = async () => {
        await page.evaluate((selector) => (document.querySelector(selector) as any).submit({ emitEvent: false }), rootSelector);
        await settleDom();
    };
    const rememberDrawn = async () => {
        for (const id of await readRenderedIds()) renderedIds.add(id);
        result.pages.drawn = Math.max(result.pages.drawn, renderedIds.size);
        if (result.pages.drawn > maxPages) {
            throw new PageCoverageError(`the renderer drew more than the ${maxPages} pages the check visits`, result);
        }
    };
    const visitWorkspaceSection = async (i: number, state: string, kind: AxeState['kind']): Promise<boolean> => {
        const show = () => showWorkspaceSection(workspaceRoot, sectionSelectors[i]);
        if (await show()) {
            await rememberDrawn();
            await analyse(state, kind, i + 1);
            return true;
        }
        const section = workspace?.[i];
        if (!section) return false;
        const paths = await page.evaluate(sel => {
            const engine = (document.querySelector(sel) as any).engine;
            return engine.getFieldPaths() as string[];
        }, rootSelector);
        // Page rules first, then rules on the page's field placements, including concrete repeat rows.
        const candidates = new Set([
            section.titleBind, section.content.bindPath, ...section.content.children.map(child => child.bindPath),
            ...paths.filter(path => section.fields.some(placement => placementCovers(placement, path))),
        ]);
        for (const path of [...candidates].slice(0, 32)) {
            if (!path || path.includes('[*]') || intentionallyHidden(path, documents!.definition.binds ?? [])) continue;
            const recipe = await search(path);
            if (!recipe?.length) continue;
            try {
                await settleDom();
                await rememberDrawn();
                if (!await show()) continue;
                if (kind === 'validation-errors') {
                    await submit();
                    if (!await show()) continue;
                }
                await analyse(state, kind, i + 1);
                return true;
            } finally {
                await restore(recipe);
                if (kind === 'validation-errors') await submit();
            }
        }
        return false;
    };

    const uncovered = new Map<number, string>();
    const scanPages = async (kind: AxeState['kind']) => {
        for (let i = 0; i < pageCount; i += 1) {
            if (skipped.has(i)) continue;
            const state = `${kind === 'page' ? 'page' : 'errors'}-${i + 1}`;
            if (workspace) {
                if (!await visitWorkspaceSection(i, state, kind)) {
                    if (!uncovered.has(i)) uncovered.set(i, state);
                    continue;
                }
            } else {
                await goTo(i);
                await analyse(state, kind, i + 1);
            }
            if (kind === 'page') result.pages.visited += 1;
        }
    };
    const requireCoverage = () => {
        const unexpected = [...renderedIds].filter(id => !plannedIds.has(id) || skipped.has(sectionIds.indexOf(id)));
        if (!uncovered.size && !unexpected.length) return;
        const sections: string[] = [];
        for (const [index, state] of uncovered) {
            const id = sectionIds[index] ?? 'continuous workspace';
            sections.push(id);
            result.needsReview.push(reviewFinding(state, 'formspec-unreached-section', `Section ${id} could not be reached for the axe check`, id));
        }
        for (const id of unexpected) {
            sections.push(id);
            result.needsReview.push(reviewFinding('page-load', 'formspec-unreached-section',
                `Section ${id} appears in navigation without a matching section to scan`, id));
        }
        throw new PageCoverageError(`Workspace sections uncovered by axe: ${sections.join(', ')}`, result);
    };

    try {
        await scanPages('page');
        if (!result.pages.visited) requireCoverage();
        if (!workspace) await goTo(0);
        // Submitting shows every field's error, and a wizard may move to a page that has one: start over from the first.
        await submit();
        if (!workspace) await goTo(0);
        await scanPages('validation-errors');

        // Fields relevance hides: show each by the values that reveal it, check its page, put the values back.
        const hidden: string[] = await page.evaluate(({ sel, src }) => {
            const engine = (document.querySelector(sel) as any).engine;
            const hiddenByDesign = new Function(`return ${src}`)();
            const binds = engine.getDefinition?.().binds ?? [];
            return (engine.getFieldPaths() as string[]).filter(path => !engine.isPathRelevant(path) && !hiddenByDesign(path, binds));
        }, { sel: rootSelector, src: intentionallyHidden.toString() });
        let attempts = 0;
        const missed = new Map<string, AxeFinding>();
        for (const path of hidden) {
            if (scannedFields.has(path)) continue;
            const id = `reveal-${path}`;
            if (attempts >= maxReveals) {
                missed.set(path, reviewFinding(id, 'formspec-unreached-field', `Field ${path} is hidden by a relevance rule and was not checked: more than ${maxReveals} such fields`, path));
                continue;
            }
            attempts += 1;
            const recipe = await search(path);
            if (!recipe) {
                missed.set(path, reviewFinding(id, 'formspec-unreached-field', `Field ${path} is hidden by a relevance rule that no value the documents name can satisfy, so it was not checked`, path));
                continue;
            }
            try {
                await settleDom();
                let pageIndex: number;
                if (workspace) {
                    await rememberDrawn();
                    pageIndex = workspace.findIndex(section => section.fields.some(placement => placementCovers(placement, path)));
                    const shown = pageIndex >= 0 && await showWorkspaceSection(workspaceRoot, sectionSelectors[pageIndex]);
                    const field = `[data-name=${JSON.stringify(path)}]:visible`;
                    if (!shown || !await workspaceRoot.locator(`${WORKSPACE_CONTENT}${sectionSelectors[pageIndex]}`).locator(field).count()) {
                        missed.set(path, reviewFinding(id, 'formspec-unreached-field',
                            `Field ${path} could not be shown in its workspace section for the axe check`, path));
                        continue;
                    }
                } else {
                    const target = root.locator(`[data-name=${JSON.stringify(path)}]:visible`);
                    pageIndex = await active();
                    if (!await target.count()) {
                        // First check whether the revealed control is already mounted in a known panel
                        // (true for webcomponent wizards and tabs) to jump directly in O(1) instead of
                        // flipping linearly from page 0 on every reveal.
                        const knownPanel = panelSelector
                            ? await page.evaluate(({ sel, panelSel, fieldPath }) => {
                                const container = document.querySelector(sel);
                                if (!container) return -1;
                                const panels = Array.from(container.querySelectorAll(panelSel));
                                for (let idx = 0; idx < panels.length; idx += 1) {
                                    const panel = panels[idx] as HTMLElement;
                                    for (const el of panel.querySelectorAll('[data-name]')) {
                                        if (el.getAttribute('data-name') === fieldPath) {
                                            return Number(panel.dataset.stepIndex ?? idx);
                                        }
                                    }
                                }
                                return -1;
                            }, { sel: rootSelector, panelSel: panelSelector, fieldPath: path })
                            : -1;
                        if (knownPanel >= 0 && knownPanel < pageCount) {
                            await goTo(knownPanel);
                            pageIndex = knownPanel;
                        }
                        // A lazy-mounted step's field may have no DOM node until that step mounts.
                        // Search forward from the current page (wrapping around) rather than rewinding to 0.
                        if (!await target.count()) {
                            const start = pageIndex;
                            for (let offset = 1; offset < pageCount && !await target.count(); offset += 1) {
                                const candidate = (start + offset) % pageCount;
                                await goTo(candidate);
                                pageIndex = candidate;
                            }
                        }
                    }
                    if (!await target.count()) throw new RendererError(`field ${path} was revealed but is visible on no page`);
                }
                await analyse(id, 'page', pageIndex + 1);
                if (!scannedFields.has(path)) {
                    missed.set(path, reviewFinding(id, 'formspec-unreached-field',
                        `Field ${path} was not visible throughout the axe check`, path));
                }
            } finally {
                await restore(recipe);
            }
        }
        for (const [path, finding] of missed) {
            if (!scannedFields.has(path)) result.needsReview.push(finding);
        }
        result.pages.revealedFields = hidden.filter(path => scannedFields.has(path)).length;
        requireCoverage();
    } finally {
        await removeAdded().catch(() => undefined);
    }
    return result;
}

/** The page after `open`: drawn, or a renderer failure with its reason. */
async function waitForForm(page: Page, rootSelector: string): Promise<void> {
    await page.waitForSelector(`${renderedFormSelector(rootSelector)}, html[data-formspec-host="error"]`, { state: 'attached' });
    const error = await page.evaluate(() => (window as { __formspecHost?: { error?: string } }).__formspecHost?.error);
    if (error) throw new RendererError(error);
}

export interface AccessibilityCheckOptions extends AxePassOptions {
    /** Load the page under test into `page` (the host entry, or any page that mounts a `<formspec-render>`). */
    open(page: Page): Promise<void>;
    /** Hard cap on the whole check; defaults to 60 s. */
    timeoutMs?: number;
    /**
     * When set, every request the page makes is refused unless this accepts its URL. Each refusal is listed
     * in `needsReview` (what the form wanted to fetch was not tested) and never reaches the network.
     */
    allow?: (url: string) => boolean;
}

/** Sort an error into the reason the check failed. */
function classify(error: unknown, timedOut: boolean): CheckFailure {
    const message = error instanceof Error ? error.message : String(error);
    if (timedOut || (error instanceof Error && error.name === 'TimeoutError')) return { reason: 'timeout', message };
    if (error instanceof AxeMissingError) return { reason: 'axe-missing', message };
    if (error instanceof PageCoverageError) return { reason: 'pages', message };
    if (error instanceof RendererError) return { reason: 'renderer', message };
    return { reason: 'browser', message };
}

/**
 * Run the reference-renderer check on `page` and report. Never throws and never reports a pass it did
 * not earn: a timeout, a crashed or unreachable browser, a form that did not draw, pages not visited, or a
 * missing axe all come back as `status: 'failed'` with the reason. On timeout the page is closed to stop the work.
 */
export async function checkAccessibility(page: Page, options: AccessibilityCheckOptions): Promise<RendererCheckReport> {
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const started = performance.now();
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    page.setDefaultTimeout(timeoutMs);
    const refused = new Set<string>();
    if (options.allow) {
        const allow = options.allow;
        await page.route('**/*', (route) => {
            const url = route.request().url();
            if (allow(url)) return route.continue();
            refused.add(url);
            return route.abort('blockedbyclient');
        });
    }
    const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
            timedOut = true;
            void page.close().catch(() => undefined);
            reject(new Error(`accessibility check exceeded ${timeoutMs} ms`));
        }, timeoutMs);
    });
    const work = (async () => {
        await options.open(page);
        await waitForForm(page, options.root ?? DEFAULT_WALK_ROOT_SELECTOR);
        const pass = await runAxePass(page, options).catch((error: unknown) => {
            if (error instanceof PageCoverageError && error.partial) return error;
            throw error;
        });
        // The page's own policy refuses what routing never saw (a fetch from the engine, a stylesheet link).
        const blocked: string[] = await page.evaluate(() => (window as { __formspecHost?: { blocked?: string[] } }).__formspecHost?.blocked ?? []);
        for (const url of blocked) refused.add(url);
        if (pass instanceof PageCoverageError) throw pass;
        return pass;
    })();
    work.catch(() => undefined); // after a timeout the page closes under it; that rejection is already reported
    const base = { checkVersion: CHECK_VERSION, tags: WCAG_TAGS, manualReview: MANUAL_REVIEW } as const;
    const refusals = () => [...refused].map((url) => reviewFinding('page-load', 'formspec-blocked-request',
        'The form asked for an external resource. The check does not fetch it, so what it would supply was not tested.', url));
    try {
        const pass = await Promise.race([work, deadline]);
        return { ...base, ...pass, needsReview: [...pass.needsReview, ...refusals()], status: 'completed', totalMs: Math.round(performance.now() - started) };
    } catch (error) {
        const partial = error instanceof PageCoverageError ? error.partial : undefined;
        return {
            ...base, axeVersion: null, adapter: null, pages: null, states: [], violations: [], ...partial,
            status: 'failed', failure: classify(error, timedOut),
            needsReview: [...(partial?.needsReview ?? []), ...refusals()], totalMs: Math.round(performance.now() - started),
        };
    } finally {
        clearTimeout(timer);
    }
}
