/** @filedesc One check per thing the documents promise, on a rendered form: names, required, hints, options, Tab order, reading order, repeats, reveals, the submit summary. */
import type { Locator, Page } from '@playwright/test';
import type { IFormEngine } from '@formspec-org/engine';
import { stripSeverityPrefix, UI_STRINGS } from '@formspec-org/layout';
import type { ValidationReport } from '@formspec-org/types';
import { expected, type ExpectedText } from './plan.js';
import { intentionallyHidden, needsHostData, revealSearch, type RecipeStep } from './reveal.js';
import { virtualScreenReader, type ScreenReader } from './screen-reader.js';
import { stepPage } from './page-navigation.js';

/** A string as the documents write it, or one already turned into an expectation. */
export type Text = string | ExpectedText;
const want = (t: Text): ExpectedText => (typeof t === 'string' ? expected(t) : t);

/** Compare option spellings exactly, without loading the engine or rounding through Number. */
function numericChoiceKey(text: string): string | undefined {
    const match = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text.trim());
    if (!match || !(match[2] || match[3])) return undefined;
    const digits = (match[2] + (match[3] ?? '')).replace(/^0+/, '');
    if (!digits) return '0';
    const significant = digits.replace(/0+$/, '');
    const exponent = BigInt(match[4] ?? '0') - BigInt(match[3]?.length ?? 0) + BigInt(digits.length - significant.length);
    return `${match[1] === '-' ? '-' : ''}${significant}e${exponent}`;
}

export interface FieldWant {
    /** Bind-style or live (indexed) path; the walk tries the live one, then the first instance. */
    label: Text;
    /** `true` / `false` as the documents say; `'engine'` when an expression decides. */
    required?: boolean | 'engine';
    hint?: Text;
    /** Every option label the field must offer. */
    options?: Text[];
}

export interface RevealWant extends FieldWant {
    /** The values that show the field, as the documents (or an emit-time engine) found them; `'engine'` searches at runtime. */
    shownBy?: Array<{ path: string; value: unknown }> | 'engine';
}

export interface RepeatWant {
    /** How one instance is named; an adapter may say more after it ("… of 3"). */
    rowName: Text;
    addLabel?: Text;
    removeLabel?: Text;
    maxRepeat?: number;
    /** For a repeat inside a conditional group: the values that show it, or `'engine'` to search. */
    shownBy?: Array<{ path: string; value: unknown }> | 'engine';
}

export interface SummaryRowWant {
    path: string;
    label: Text;
    /** The REQUIRED message a Locale authors; absent means the processor's own. */
    message?: Text;
}

export interface OpenOptions {
    /** The page to open; it must mount a `<formspec-render>`. */
    url?: string;
    /** Refuse to attribute a manifest form's checks to a different mounted Definition. */
    expectedDefinition?: { url: string; version: string };
    /** Or mount the form yourself (a harness). */
    mount?: (page: Page) => Promise<void>;
    /** Locale code to activate once the form is up. */
    locale?: string;
    /** The active Locale's strings, for the `$ui` chrome the walk must recognise (Next step, summary rows). */
    chrome?: Record<string, string>;
    /** Selector of the `<formspec-render>` under test. */
    root?: string;
    /** Defaults to Guidepup's virtual reader inside the page. */
    screenReader?: ScreenReader;
}

/** A live field as the engine and the DOM see it at one moment. */
export interface LiveField {
    path: string;
    relevant: boolean;
    required: boolean;
    readonly: boolean;
    empty: boolean;
    hint?: string | null;
    /** Rendered and visible right now (a wizard keeps other steps in the DOM, hidden). */
    inDom: boolean;
}

/** Where the focus is: the field root it sits in, what the reader said, what describes it. */
interface Stop {
    path: string | null;
    phrase: string;
    descs: string[];
}

type AccordionRows = Array<{ path: string; open: boolean }>;

/** Roles a Formspec control can carry; a phrase or snapshot line opens with one of these. */
const INPUT_ROLES = ['textbox', 'spinbutton', 'combobox', 'listbox', 'checkbox', 'switch', 'slider'] as const;
const CONTROL_ROLES = [...INPUT_ROLES, 'radiogroup', 'group', 'button'] as const;
/** Roles the reader may open a phrase with: a control, an option inside a group control, or the structure around them. */
const HEARD_ROLES: string[] = [...CONTROL_ROLES, 'radio', 'option', 'menuitemradio', 'heading', 'region', 'navigation', 'list', 'listitem', 'paragraph', 'link',
    'article', 'form', 'status', 'alert', 'dialog', 'table', 'row', 'cell', 'columnheader', 'rowheader', 'img', 'figure', 'separator', 'main', 'banner',
    'contentinfo', 'complementary', 'search', 'tablist', 'tab', 'tabpanel', 'menu', 'menuitem', 'progressbar', 'meter', 'note', 'term', 'definition', 'document'];
/** The states the virtual reader appends after a name, each its own comma segment. */
const STATE_SEGMENT = /^(not )?(checked|invalid|read only|required|expanded|selected|pressed|disabled|busy|current|multi-?selectable)$|^(has popup|placeholder|position|set size|level|orientation|value|min value|max value|current value) |^(mixed|end of .*)$/;
const GROUP_CONTROL = 'fieldset, [role="group"], [role="radiogroup"]';
const MAX_TABS = 800;
const MAX_PHRASES = 4000;

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A pattern's anchors dropped, so it can be searched for inside a longer text. */
const loose = (w: ExpectedText) => new RegExp(w.pattern ? w.pattern.source.replace(/^\^\\s\*/, '').replace(/\[\\s\\S\]\*\$$/, '') : escapeRe(w.text).replace(/\s+/g, '\\s+'));
/** Match the normalized authored name, allowing the renderer's required marker. */
const asRegex = (w: ExpectedText, suffix = '') => w.pattern ?? new RegExp(
    `^\\s*${escapeRe(norm(w.text)).replace(/\s+/g, '\\s+')}(?:\\s*\\*)?${suffix}\\s*$`);
/** `w` appears somewhere in `text`. */
const contains = (text: string, w: ExpectedText) => loose(w).test(text);
/** Words only: a hint rendered as a list loses its separators in `textContent`. */
const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const nameOpensWith = (actual: string, w: ExpectedText) => asRegex(w, '(?:\\s+.*)?').test(actual);
/** Speech may append a comma-delimited value or description to the accessible name. */
const heardIs = (heard: string, w: ExpectedText, opensWith: boolean) =>
    asRegex(w, opensWith ? '(?:, .*|\\s+.*)?' : '(?:, .*)?').test(heard);
/** What the reader called the thing: the phrase without its role and its trailing states. Names may contain commas. */
const heardNameOf = (phrase: string) => {
    const segments = phrase.split(', ');
    if (HEARD_ROLES.includes(segments[0])) segments.shift();
    while (segments.length > 1 && STATE_SEGMENT.test(segments[segments.length - 1])) segments.pop();
    return norm(segments.join(', '));
};
const baseOf = (path: string) => path.replace(/\[\d+\]/g, '');
/** A regex for a template such as `{{$label}}: {{$message}}`, each slot filled with what the documents promise. */
const templateRegex = (template: string, slots: Record<string, ExpectedText | undefined>) => new RegExp(
    `^\\s*${template.split(/(\{\{\$\w+\}\})/).map((part) => {
        const slot = /^\{\{\$(\w+)\}\}$/.exec(part)?.[1];
        if (!slot) return escapeRe(part).replace(/\s+/g, '\\s+');
        const w = slots[slot];
        return w ? loose(w).source : '[\\s\\S]+';
    }).join('')}\\s*$`);

declare global {
    interface Window {
        /** Elements the Tab walk has already stopped on, by identity. */
        __formspecWalkSeen?: Set<Element>;
        /** Captured before a host can rerender; retain the original value in-page for exact restoration. */
        __formspecWalkChoice?: { chosen: { value: string; label: string } | null; previous: unknown; listener: (e: Event) => void };
    }
}

/** Default selector matching `<formspec-render>` or a React `<FormspecForm>` root container. */
export const DEFAULT_WALK_ROOT_SELECTOR = ':is(formspec-render, [data-formspec-render-root])';

/** Ready forms carry the renderer marker on the root or its content. */
export function renderedFormSelector(rootSelector: string, visible = false): string {
    const root = rootSelector === DEFAULT_WALK_ROOT_SELECTOR ? rootSelector : `:is(${rootSelector})`;
    const content = ':is([data-formspec-form], [data-name], .formspec-repeat, .formspec-workspace, .formspec-wizard-panel, [role="tabpanel"])';
    const ready = `:not(.formspec-skeleton, .formspec-skeleton *)${visible ? ':visible' : ''}`;
    return `${root}[data-formspec-form]${ready}, ${root} ${content}${ready}`;
}

/**
 * One rendered form under test. Each method checks one thing the documents promise and records what
 * contradicts them in `findings`; `expectClean()` raises them all at once, so a run reports everything.
 * `uncovered` holds what could not be judged and why.
 */
export class Walk {
    readonly findings: string[] = [];
    private findingCount = 0;
    readonly uncovered: string[] = [];
    readonly intentionallyHidden: string[] = [];
    readonly root: Locator;
    /** The Tab-walk starting point, before the form. */
    private sentinel = '__formspec-walk-start';

    private constructor(
        readonly page: Page,
        readonly sr: ScreenReader,
        readonly rootSelector: string,
        private readonly chromeStrings: Record<string, string>,
    ) {
        this.root = page.locator(rootSelector);
    }

    /** Load the selected host form and locale for keyboard, reader or axe checks. */
    static async openPage(page: Page, options: OpenOptions): Promise<void> {
        const rootSelector = options.root ?? DEFAULT_WALK_ROOT_SELECTOR;
        if (options.url) await page.goto(options.url);
        if (options.mount) await options.mount(page);
        // Display-only forms can mount without fields. Hidden earlier tabs may already be in the DOM.
        await page.waitForSelector(renderedFormSelector(rootSelector, true));
        if (options.expectedDefinition) {
            const expected = options.expectedDefinition;
            const matches = await page.locator(rootSelector).evaluate((element, target) => {
                const mounted = (element as HTMLElement & { engine?: IFormEngine }).engine?.getDefinition();
                return mounted?.url === target.url && mounted?.version === target.version;
            }, expected);
            if (!matches) throw new Error(`Host did not mount ${expected.url} version ${expected.version}`);
        }
        if (options.locale) {
            await page.evaluate(({ selector, code }) => { (document.querySelector(selector) as any).locale = code; }, { selector: rootSelector, code: options.locale });
            await page.waitForTimeout(150);
        }
    }

    /** Open the form and start the reader, adding the default validation summary if needed. */
    static async open(page: Page, options: OpenOptions): Promise<Walk> {
        await Walk.openPage(page, options);
        const rootSelector = options.root ?? DEFAULT_WALK_ROOT_SELECTOR;
        // A page that places no ValidationSummary gets the renderer's default one (jump links on) before the
        // walk starts, so the form re-plans once, up front.
        const added = await page.evaluate((selector) => {
            const el = document.querySelector(selector)!;
            if (el.hasAttribute('show-validation-summary')) return false;
            el.setAttribute('show-validation-summary', '');
            return true;
        }, rootSelector);
        if (added) await page.waitForTimeout(150);
        const walk = new Walk(page, options.screenReader ?? virtualScreenReader(page, rootSelector), rootSelector, options.chrome ?? {});
        await walk.sr.start();
        return walk;
    }

    /** One `$ui` chrome string as the active Locale writes it. */
    chrome(key: keyof typeof UI_STRINGS): string {
        return this.chromeStrings[`$ui.${key}`] ?? UI_STRINGS[key];
    }

    found(finding: string): void {
        this.findingCount += 1;
        if (!this.findings.includes(finding)) this.findings.push(finding);
    }

    uncover(reason: string): void {
        if (!this.uncovered.includes(reason)) this.uncovered.push(reason);
    }

    /** The one assertion: no findings. The message is the whole report, so a failure reads as a list. */
    expectClean(summary = ''): void {
        const head = [summary, this.uncovered.length ? `uncovered:\n  ${this.uncovered.join('\n  ')}` : ''].filter(Boolean).join('\n');
        if (this.findings.length) throw new Error(`${head}\nfindings:\n  ${this.findings.join('\n  ')}`);
    }

    // ── state ──────────────────────────────────────────────────────

    /** Every field the engine knows, as it and the DOM see it now. */
    async state(): Promise<LiveField[]> {
        return this.page.evaluate((selector) => {
            const el = document.querySelector(selector) as any;
            const engine = el.engine;
            const shown = new Set<string>();
            for (const node of el.querySelectorAll('[data-name]') as NodeListOf<HTMLElement>) if (node.checkVisibility()) shown.add(node.dataset.name!);
            return (engine.getFieldPaths() as string[]).map((path) => {
                const vm = engine.getFieldVM(path);
                const value = vm?.value?.value;
                return {
                    path,
                    relevant: engine.isPathRelevant(path),
                    required: Boolean(vm?.required?.value),
                    readonly: Boolean(vm?.readonly?.value),
                    empty: value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0),
                    hint: vm?.hint !== undefined ? (typeof vm.hint.value === 'string' ? vm.hint.value : null) : undefined,
                    inDom: shown.has(path),
                };
            });
        }, this.rootSelector);
    }

    /** The live path for a bind-style one: itself, else its first instance. */
    async live(path: string): Promise<LiveField | undefined> {
        const direct = await this.page.evaluate(({ selector, path }) => {
            const el = document.querySelector(selector) as any;
            const engine = el?.engine;
            if (!engine) return null;
            const vm = engine.getFieldVM(path);
            if (!vm) return null;
            const value = vm.value?.value;
            const nodes = el.querySelectorAll(`[data-name=${JSON.stringify(path)}]`) as NodeListOf<HTMLElement>;
            const inDom = Array.from(nodes).some((node) => node.checkVisibility());
            return {
                path,
                relevant: Boolean(engine.isPathRelevant(path)),
                required: Boolean(vm.required?.value),
                readonly: Boolean(vm.readonly?.value),
                empty: value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0),
                hint: vm.hint !== undefined ? (typeof vm.hint.value === 'string' ? vm.hint.value : null) : undefined,
                inDom,
            };
        }, { selector: this.rootSelector, path });
        if (direct) return direct;
        const all = await this.state();
        return all.find((f) => f.path === path) ?? all.filter((f) => baseOf(f.path) === path).sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }))[0];
    }

    /** Check one concrete path, creating and then removing only its missing parent rows. */
    private async withRows<T>(path: string, check: (path: string) => Promise<T>): Promise<T | false> {
        const sample = await this.page.evaluate(({ selector, path }) => {
            const engine = (document.querySelector(selector) as any).engine;
            const added: string[] = [];
            const parts = path.split('.');
            let concrete = '';
            for (const [i, key] of parts.entries()) {
                concrete = concrete ? `${concrete}.${key}` : key;
                if (i === parts.length - 1) break;
                const count = engine.repeats?.[concrete];
                if (!count) continue;
                if (!count.value) {
                    if (engine.addRepeatInstance(concrete) === undefined) return { concrete, added, blocked: true };
                    added.push(concrete);
                }
                concrete += '[0]';
            }
            return { concrete, added, blocked: false };
        }, { selector: this.rootSelector, path });
        try {
            if (sample.blocked) {
                this.uncover(`${path}: repeat ${sample.concrete} cannot take a sample row`);
                return false;
            }
            if (sample.added.length) await this.page.waitForTimeout(100);
            return await check(sample.concrete);
        } finally {
            if (sample.added.length) await this.page.evaluate(({ selector, added }) => {
                const engine = (document.querySelector(selector) as any).engine;
                for (const group of added.reverse()) engine.removeRepeatInstance(group, 0);
            }, { selector: this.rootSelector, added: sample.added });
        }
    }

    /** Bring the field into view, navigating the form and opening its Accordion row when needed. */
    show(path: string): Promise<boolean> {
        return this.showControl(this.root.locator(`[data-name="${path}"]`));
    }

    private async showControl(control: Locator, accordion?: AccordionRows[]): Promise<boolean> {
        for (let pass = 0; pass < 2; pass += 1) {
            do {
                if (await control.isVisible()) return true;
                if (await this.expandAccordionRows(control, accordion)) return true;
            } while (await this.step('next'));
            if (pass === 0) while (await this.step('previous')) { /* back to the first step */ }
        }
        return control.isVisible();
    }

    private accordionRow(path: string): Locator {
        return this.root.locator(`details[data-repeat-path=${JSON.stringify(path)}]`);
    }

    private async setAccordionRowOpen(path: string, open: boolean): Promise<boolean> {
        const row = this.accordionRow(path);
        const opened = row.and(this.root.locator('details[open]'));
        if (Boolean(await opened.count()) === open) return true;
        const summary = row.locator(':scope > summary');
        if (!await summary.isVisible()) return false;
        await summary.press('Enter');
        try {
            await opened.waitFor({ state: open ? 'visible' : 'hidden', timeout: 1500 });
            return true;
        } catch (error) {
            if (error instanceof Error && error.name === 'TimeoutError') return false;
            throw error;
        }
    }

    /** Open enclosing repeat details from the outside in using the respondent's own control. */
    private async expandAccordionRows(control: Locator, accordion?: AccordionRows[]): Promise<boolean> {
        const enclosing = await control.evaluateAll(nodes => {
            const paths: string[] = [];
            for (let row = nodes[0]?.closest<HTMLDetailsElement>('details[data-repeat-path]'); row;
                row = row.parentElement?.closest<HTMLDetailsElement>('details[data-repeat-path]') ?? null) {
                if (!row.open) paths.unshift(row.dataset.repeatPath!);
            }
            return paths;
        });
        if (!enclosing.length || !await this.accordionRow(enclosing[0]).locator(':scope > summary').isVisible()) return false;
        for (const path of enclosing) {
            const siblings = this.accordionRow(path).locator('..').locator(':scope > details[data-repeat-path]');
            if (accordion) accordion.push(await siblings.evaluateAll(rows => rows.map(row => ({
                path: (row as HTMLDetailsElement).dataset.repeatPath!, open: (row as HTMLDetailsElement).open,
            }))));
            if (!await this.setAccordionRowOpen(path, true)) {
                this.found(`${path}: Enter did not open the repeat row`);
                return false;
            }
        }
        return control.isVisible();
    }

    private async restoreAccordionRows(accordion: AccordionRows[]): Promise<void> {
        for (const rows of accordion.reverse()) {
            // Reopen the original row before closing any extras: a single-open Accordion closes
            // the temporary row automatically. Restore nested panels before their outer panel.
            const ordered = [...rows.filter(row => row.open), ...rows.filter(row => !row.open)];
            for (const { path, open } of ordered) {
                if (await this.accordionRow(path).count() && !await this.setAccordionRowOpen(path, open)) {
                    this.found(`${path}: the previous repeat row state could not be restored`);
                }
            }
        }
    }

    private async withFieldShown(path: string, check: () => Promise<boolean>, stay = false): Promise<boolean> {
        const control = this.root.locator(`[data-name="${path}"]`);
        const accordion: AccordionRows[] = [];
        try {
            if (stay) {
                if (!await this.expandAccordionRows(control, accordion)
                    && !await control.waitFor({ state: 'visible', timeout: 300 }).then(() => true, () => false)) return false;
            } else if (!await this.showControl(control, accordion)) {
                this.found(`${path}: never shown on any step`);
                return false;
            }
            return await check();
        } finally {
            await this.restoreAccordionRows(accordion);
        }
    }

    /** Advance to the next tab, wizard page, or workspace section. */
    nextStep(): Promise<boolean> {
        return this.step('next');
    }

    /** Return to the previous tab, wizard page, or workspace section. */
    previousStep(): Promise<boolean> {
        return this.step('previous');
    }

    private step(direction: 'next' | 'previous'): Promise<boolean> {
        return stepPage(this.root, direction, (key) => this.chrome(key));
    }

    // ── focus and what is heard ────────────────────────────────────

    private async focusStop(clearVirtualAfter = false): Promise<(Stop & { key: string }) | null> {
        const useVirtual = this.sr.name === 'virtual';
        const at = await this.page.evaluate(async ({ selector, readVirtual, clearAfter }) => {
            const el = document.activeElement as HTMLElement | null;
            const rootEl = document.querySelector(selector);
            if (!el || !rootEl || !rootEl.contains(el)) {
                if (readVirtual && clearAfter && window.__formspecVirtualScreenReader) {
                    await window.__formspecVirtualScreenReader.clearSpokenPhraseLog();
                }
                return null;
            }
            const field = el.closest('[data-name]') as HTMLElement | null;
            // An option is described by its group: a radio's hint rides the fieldset / radiogroup it sits in.
            const group = el.closest('fieldset, [role="group"], [role="radiogroup"]');
            const ids = [el, ...(group && group !== el ? [group] : [])]
                .flatMap(n => ['aria-describedby', 'aria-errormessage']
                    .flatMap(name => (n.getAttribute(name) ?? '').split(/\s+/))).filter(Boolean);
            const seen = (window.__formspecWalkSeen ??= new Set<Element>());
            const repeat = seen.has(el);
            seen.add(el);
            let phrase: string | undefined;
            if (readVirtual && window.__formspecVirtualScreenReader) {
                const log = await window.__formspecVirtualScreenReader.spokenPhraseLog();
                phrase = log[log.length - 1] ?? '';
                if (clearAfter) await window.__formspecVirtualScreenReader.clearSpokenPhraseLog();
            }
            return {
                path: field?.dataset.name ?? null,
                key: repeat ? 'seen' : 'new',
                descs: ids.map((id) => (document.getElementById(id)?.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean),
                phrase,
            };
        }, { selector: this.rootSelector, readVirtual: useVirtual, clearAfter: clearVirtualAfter });
        if (!at) return null;
        if (at.phrase !== undefined) return { path: at.path, key: at.key, descs: at.descs, phrase: at.phrase };
        const log = await this.sr.spokenPhraseLog();
        return { ...at, phrase: log[log.length - 1] ?? '' };
    }

    /** Put the focus just before the form, so the next Tab is the form's first stop wherever focus was. */
    private async focusBeforeForm(): Promise<void> {
        await this.page.evaluate(async ({ selector, id, clearVirtual }) => {
            const rootEl = document.querySelector(selector)!;
            let s = document.getElementById(id);
            if (!s) {
                s = document.createElement('span');
                s.id = id;
                s.tabIndex = -1;
                rootEl.insertAdjacentElement('beforebegin', s);
            }
            window.__formspecWalkSeen = new Set<Element>();
            s.focus();
            if (clearVirtual && window.__formspecVirtualScreenReader) {
                await window.__formspecVirtualScreenReader.clearSpokenPhraseLog();
            }
        }, { selector: this.rootSelector, id: this.sentinel, clearVirtual: this.sr.name === 'virtual' });
    }

    /** Press Tab through the form from before it; each stop is the field root the focus landed in and what was heard. */
    async tabWalk(throughPath?: string | ReadonlySet<string>): Promise<Stop[]> {
        await this.focusBeforeForm();
        const stops: Stop[] = [];
        let entered = false;
        let last: string | null = null;
        let dwell = 0;
        const useVirtual = this.sr.name === 'virtual';
        const remaining = typeof throughPath === 'object' ? new Set(throughPath) : undefined;
        for (let i = 0; i < MAX_TABS; i += 1) {
            if (!useVirtual) await this.sr.clearSpokenPhraseLog();
            await this.page.keyboard.press('Tab');
            const at = await this.focusStop(useVirtual);
            if (!at) { if (entered) break; continue; }
            // A composite control (a date input's segments) keeps focus while Tab moves inside it.
            if (at.key === 'seen') {
                if (at.path !== null && at.path === last && (dwell += 1) <= 8) continue;
                break;
            }
            last = at.path;
            dwell = 0;
            entered = true;
            stops.push({ path: at.path, phrase: at.phrase, descs: at.descs });
            if (remaining) {
                if (at.path && remaining.delete(at.path) && remaining.size === 0) break;
            } else if (at.path === throughPath) {
                break;
            }
            if (i === MAX_TABS - 1) this.found(`Tab walk: still inside the form after ${MAX_TABS} presses; the form may trap focus`);
        }
        return stops;
    }

    /** Query Playwright's role/name implementation, including a fieldset that is itself the field root. */
    private byRoles(field: Locator, roles: readonly Parameters<Locator['getByRole']>[0][], name?: RegExp): Locator {
        const scope = field.locator('..');
        const matches = roles.map(role => scope.getByRole(role, { name }));
        return field.or(field.locator('*')).and(matches.reduce((a, b) => a.or(b)));
    }

    // ── the checks ─────────────────────────────────────────────────

    /**
     * The field is on the page, named by its label (its own controls extend the label in a composite
     * widget), marked required when applicable and heard when focused. Read-only controls are checked
     * in the accessible tree without moving focus. Brings its wizard step into view first.
     */
    async field(pathOrBase: string, w: FieldWant, stop?: Stop, live?: LiveField): Promise<boolean> {
        const existing = live ?? await this.live(pathOrBase);
        if (existing) return this.checkField(existing, w, stop);
        return this.withRows(pathOrBase, async path => {
            const f = await this.live(path);
            if (f) return this.checkField(f, w, stop);
            this.found(`${pathOrBase}: the engine has no such field`);
            return false;
        });
    }

    private checkField(f: LiveField, w: FieldWant, stop?: Stop): Promise<boolean> {
        return this.withFieldShown(f.path, () => this.checkShownField(f, w, stop));
    }

    private async checkShownField(f: LiveField, w: FieldWant, stop?: Stop): Promise<boolean> {
        const before = this.findingCount;
        const label = want(w.label);
        const fieldRoot = this.root.locator(`[data-name="${f.path}"]`).filter({ visible: true });
        if ((await fieldRoot.count()) !== 1) { this.found(`${f.path}: expected one visible field root, got ${await fieldRoot.count()}`); return false; }
        const required = w.required === 'engine' || w.required === undefined ? f.required : w.required;
        const actionable = [...INPUT_ROLES, 'radio', 'button'] as const;
        const controls = this.byRoles(fieldRoot, actionable);
        const count = await controls.count();
        if (!count) { this.found(`${f.path}: no control with a role inside the field`); return false; }
        // Only a group around the principal control can name the field. An optgroup
        // or a sibling help panel does not change a single input into a composite.
        const owners = controls.first().locator('xpath=ancestor::*');
        // A group has no ARIA required state, and a native date may omit it from the tree.
        // Use the adapter's explicit accessible marker independently of the wording in the authored label.
        const marker = await fieldRoot.locator('.formspec-required[aria-hidden="true"] + .formspec-sr-only:not([aria-hidden="true"])')
            .evaluateAll(nodes => nodes.map(node => (node.textContent ?? '').trim()).find(Boolean));
        const markedLabel = marker && expected(`${label.text} ${marker}`);
        const namedGroups = this.byRoles(fieldRoot, ['group', 'radiogroup'], asRegex(label));
        const groups = (markedLabel
            ? namedGroups.or(this.byRoles(fieldRoot, ['group', 'radiogroup'], asRegex(markedLabel)))
            : namedGroups).and(owners);
        const isGroup = await groups.count() > 0;
        const composite = !isGroup && count > 1;
        if (!isGroup) {
            const suffix = composite ? '(?:\\s+.*)?' : '';
            const named = (roles: typeof actionable | typeof INPUT_ROLES) => {
                const authored = this.byRoles(fieldRoot, roles, asRegex(label, suffix));
                return markedLabel ? authored.or(this.byRoles(fieldRoot, roles, asRegex(markedLabel, suffix))) : authored;
            };
            if (!await named(actionable).count())
                this.found(`${f.path}: no control named for the label "${label.text}"`);
            if (composite && await named(INPUT_ROLES).count() !== await this.byRoles(fieldRoot, INPUT_ROLES).count())
                this.found(`${f.path}: a control does not open with the label "${label.text}"`);
            if (await fieldRoot.evaluate((el, selector) => el.matches(selector), GROUP_CONTROL))
                this.found(`${f.path}: no group named for the label "${label.text}"`);
        }
        if (w.required === 'engine') this.uncover(`${f.path}: required is an expression; the engine decides`);

        if (!f.readonly) {
            const requiredState = Boolean(isGroup && marker) || await groups.or(controls).evaluateAll(nodes =>
                nodes.some(el => el.getAttribute('aria-required') === 'true' || el.hasAttribute('required')));
            if (requiredState !== required) this.found(`${f.path}: expected required state ${required}, found ${requiredState}`);
        } else {
            if (!f.empty) await this.checkReadonlyValue(f.path, fieldRoot);
            stop = undefined;
        }

        const combobox = fieldRoot.locator('[role="combobox"]').filter({ visible: true });
        let closeCombobox = false;
        try {
            if (!f.readonly && !stop) {
                if (await combobox.count() === 1) closeCombobox = true;
                // Focus the control and hear it — the Tab order is the tabOrder check's business.
                await this.sr.clearSpokenPhraseLog();
                await fieldRoot.locator('input, select, textarea, button, [tabindex="0"]').filter({ visible: true }).first().focus();
                await this.page.waitForTimeout(30);
                stop = (await this.focusStop()) ?? undefined;
            }
            if (!f.readonly && stop?.path !== f.path) {
                this.found(`${f.path}: focus did not reach the field`);
                stop = undefined;
            }
            if (stop) {
                const heardName = heardNameOf(stop.phrase);
                if (isGroup) {
                    // Focus lands on an option, or on the one control a group wraps (an upload's Browse button),
                    // whose name extends the label like a composite widget's; the group's own name is checked in the reading order.
                    const options = (w.options ?? []).map(want);
                    if (!options.some((o) => asRegex(o).test(heardName)) && !asRegex(label).test(heardName) && !(options.length === 0 && heardIs(heardName, label, true)))
                        this.found(`${f.path}: screen reader heard "${stop.phrase}", neither the label "${label.text}" nor one of its options`);
                } else {
                    if (!heardIs(heardName, label, composite) && !(markedLabel && heardIs(heardName, markedLabel, composite)))
                        this.found(`${f.path}: screen reader heard "${stop.phrase}", not the label "${label.text}"`);
                }
                if (w.hint) {
                    const hint = want(w.hint);
                    const emptyDynamicHint = Boolean(hint.pattern) && f.hint !== undefined && !(f.hint ?? '').trim();
                    if (emptyDynamicHint) {
                        this.uncover(`${f.path}: dynamic hint evaluated empty in this state`);
                    } else if (!stop.descs.some((d) => contains(d, hint) || squash(d).includes(squash(hint.text)))) {
                        this.found(`${f.path}: hint "${hint.text}" is not in the control's description (${JSON.stringify(stop.descs)})`);
                    }
                }
            }
            if (w.options?.length) {
                let controlsListbox: Locator | undefined;
                if (await combobox.count() === 1) {
                    const controlsId = await combobox.getAttribute('aria-controls');
                    if (controlsId && await fieldRoot.locator(`[id=${JSON.stringify(controlsId)}]`).count() === 0) {
                        controlsListbox = this.page.locator(`[id=${JSON.stringify(controlsId)}]`);
                    }
                    const expanded = await combobox.getAttribute('aria-expanded');
                    if (expanded === 'false' && await combobox.isEnabled()) {
                        await combobox.focus();
                        await this.page.waitForTimeout(30);
                        if (await combobox.getAttribute('aria-expanded') === 'false') {
                            await combobox.press('ArrowDown');
                            await this.page.waitForTimeout(30);
                        }
                        closeCombobox = true;
                    } else if (expanded === 'true') {
                        closeCombobox = true;
                    }
                }
                const readOptionLabels = (root: Locator) => root.locator('option, [role="option"]').evaluateAll(nodes => nodes.flatMap((node) => {
                    if (node.tagName === 'OPTION') {
                        const opt = node as HTMLOptionElement;
                        if (opt.hidden || (opt.closest('optgroup') as HTMLOptGroupElement | null)?.hidden) return [];
                        if (!opt.closest('select')?.checkVisibility?.()) return [];
                        return [(opt.getAttribute('aria-label') || opt.label || opt.textContent || '').replace(/\s+/g, ' ').trim()];
                    }
                    const el = node as HTMLElement;
                    if (!el.checkVisibility?.() || el.closest('[hidden], [aria-hidden="true"], [inert]')) return [];
                    return [(el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim()];
                }));
                const fastLabels = [
                    ...await readOptionLabels(fieldRoot),
                    ...(controlsListbox && await controlsListbox.count() === 1 ? await readOptionLabels(controlsListbox) : []),
                ];
                for (const option of w.options.map(want)) {
                    const pattern = asRegex(option);
                    if (fastLabels.some(text => pattern.test(text))) continue;
                    const inField = await this.byRoles(fieldRoot, ['option', 'radio', 'checkbox', 'menuitemradio'], pattern).count();
                    const inListbox = !inField && controlsListbox && await controlsListbox.count() === 1
                        ? await this.byRoles(controlsListbox, ['option'], pattern).count()
                        : 0;
                    if (!inField && !inListbox) this.found(`${f.path}: option "${option.text}" is not offered`);
                }
            }
        } finally {
            if (closeCombobox && await combobox.count() === 1 && await combobox.getAttribute('aria-expanded') === 'true') {
                await combobox.press('Escape').catch(() => undefined);
                await combobox.evaluate(el => (el as HTMLElement).blur()).catch(() => undefined);
                await this.page.waitForTimeout(30);
                if (await combobox.getAttribute('aria-expanded') === 'true') await this.page.waitForTimeout(130);
            }
        }
        if (!f.readonly) await this.choice(f.path, fieldRoot);
        return this.findingCount === before;
    }

    /** Native controls expose their displayed value or selected option even when they cannot take focus. */
    private async checkReadonlyValue(path: string, field: Locator): Promise<void> {
        const select = field.locator('select').filter({ visible: true });
        if (await select.count() === 1) {
            const selected = await select.getByRole('option', { selected: true }).evaluateAll(
                options => options.some(option => Boolean((option as HTMLOptionElement).value)));
            if (!selected) this.found(`${path}: the read-only choice has no accessible selected value`);
            return;
        }
        const textInputs = field.locator('textarea, input:not([type="hidden"], [type="radio"], [type="checkbox"], [type="button"], [type="file"], [type="password"])')
            .filter({ visible: true });
        if (await textInputs.count()) {
            const values = await textInputs.evaluateAll(nodes => nodes.map(node => (node as HTMLInputElement).value).filter(Boolean));
            const snapshot = await field.ariaSnapshot();
            if (!values.length || values.some(value => !snapshot.includes(value) && !snapshot.includes(JSON.stringify(value).slice(1, -1)))) {
                this.found(`${path}: the read-only control does not expose its displayed value`);
            }
        }
    }

    /** One native keyboard action must persist in the DOM, field state, and exported Response. */
    async choice(path: string, fieldRoot = this.root.locator(`[data-name="${path}"]`).filter({ visible: true })): Promise<void> {
        const select = fieldRoot.locator('select:not([multiple])').filter({ visible: true });
        if (await select.count() !== 1 || !await select.isEnabled()) return;
        const key = await select.evaluate((el: HTMLSelectElement) => {
            const next = [...el.options].find(o => !o.disabled && !o.hidden && !o.parentElement?.matches('optgroup:disabled') &&
                o.value && o.value !== '__formspec_clear__' && o.value !== el.value && /^[\x21-\x7e]/.test(o.label.trim()));
            return next ? [...next.label.trim()][0] : null;
        });
        if (!key) { this.uncover(`${path}: no different enabled option with a key supported by Playwright native typeahead; choice persistence was not checked`); return; }
        await this.page.evaluate(({ selector, path }) => {
            const root = document.querySelector(selector) as any;
            const el = root.querySelector(`[data-name="${path}"] select`)! as HTMLSelectElement;
            const state = window.__formspecWalkChoice = {
                chosen: null as { value: string; label: string } | null,
                previous: root.engine.getFieldVM(path)?.value.value,
                listener: (e: Event) => { if (e.target === el) state.chosen ??= { value: el.value, label: el.selectedOptions[0]?.label ?? '' }; },
            };
            window.addEventListener('input', state.listener, true);
        }, { selector: this.rootSelector, path });
        try {
            await select.focus();
            // selectOption() dispatches both events in one script and masks the host rerender race.
            await this.page.keyboard.type(key);
            await this.page.waitForTimeout(100);
            const result = await this.page.evaluate(({ selector, path }) => {
                const root = document.querySelector(selector) as HTMLElement & { engine: IFormEngine };
                const vm = root.engine.getFieldVM(path);
                const data = root.engine.getResponse().data;
                const saved = path.replace(/\[(\d+)\]/g, '.$1').split('.').reduce((at: any, key) => at?.[key], data);
                const scalar = (v: any) => v && typeof v === 'object' && typeof v.rawJSON === 'string' ? v.rawJSON : v;
                return { chosen: window.__formspecWalkChoice!.chosen, shown: (root.querySelector(`[data-name="${path}"] select`) as HTMLSelectElement | null)?.value,
                    value: scalar(vm?.value.value), saved: scalar(saved), numeric: ['integer', 'decimal', 'number'].includes(vm?.dataType ?? '') };
            }, { selector: this.rootSelector, path });
            const { chosen } = result;
            const keeps = (value: unknown) => {
                if (!chosen || value === null || value === undefined || value === '') return false;
                if (String(value) === chosen.value) return true;
                if (!result.numeric) return false;
                const actual = numericChoiceKey(String(value));
                return actual !== undefined && actual === numericChoiceKey(chosen.value);
            };
            if (!chosen) this.found(`${path}: typing "${key}" chose no option; the choice was not checked`);
            else {
                const choice = `${path}: chose "${chosen.label}" with one keyboard action`;
                if (!keeps(result.value)) this.found(`${choice}, but the field kept ${JSON.stringify(result.value ?? null)}`);
                if (!keeps(result.saved)) this.found(`${choice}, but the response kept ${JSON.stringify(result.saved ?? null)}`);
                if (result.shown !== chosen.value) this.found(`${choice}, but the control shows ${JSON.stringify(result.shown ?? null)}`);
            }
        } finally {
            await this.page.evaluate(({ selector, path }) => {
                const state = window.__formspecWalkChoice;
                if (!state) return;
                window.removeEventListener('input', state.listener, true);
                delete window.__formspecWalkChoice;
                const root = document.querySelector(selector) as any;
                (root?.querySelector(`[data-name="${path}"] select`) as HTMLSelectElement | null)?.blur();
                root?.engine.setValue(path, state.previous);
            }, { selector: this.rootSelector, path });
            await this.page.waitForTimeout(30);
        }
    }

    /** Tab reaches every editable visible field in `paths`, in that order, on the current step. */
    async tabOrder(paths: string[], fields?: Record<string, FieldWant>): Promise<Map<string, Stop>> {
        const live = new Map((await this.state()).map(f => [f.path, f]));
        const visible = paths.flatMap(path => {
            const field = live.get(path);
            return field?.relevant && field.inDom ? [field] : [];
        });
        const stops = await this.tabWalk();
        const stopAt = new Map<string, Stop>();
        for (const s of stops) if (s.path && !stopAt.has(s.path)) stopAt.set(s.path, s);
        let last = -1;
        for (const field of visible) {
            if (field.readonly) continue;
            const at = stops.findIndex((s, i) => i > last && s.path === field.path);
            if (at < 0) this.found(stopAt.has(field.path) ? `${field.path}: reached by Tab out of Definition order` : `${field.path}: not reachable by Tab`);
            else last = at;
        }
        if (fields) for (const field of visible) {
            const expected = fields[field.path];
            if (expected) await this.field(field.path, expected, stopAt.get(field.path), field);
        }
        return stopAt;
    }

    /** The reader lists every visible field in Definition order, and each group's heading before its first field. */
    async readingOrder(fields: Array<{ path: string; label: Text }>, groups: Array<{ label: Text; firstField: string }> = []): Promise<string[]> {
        const live = await this.state();
        const shown = fields.filter((f) => live.some((l) => l.path === f.path && l.relevant && l.inDom));
        await this.sr.start();
        await this.sr.clearSpokenPhraseLog();
        const entries: Array<{ phrase: string; path?: string | null; heads?: string[] }> = [];
        while (entries.length < MAX_PHRASES) {
            const next = await this.sr.next();
            if (!next) break;
            entries.push(this.sr.readingPosition?.() ?? { phrase: await this.sr.lastSpokenPhrase() });
        }
        if (entries.length === MAX_PHRASES) this.found(`reading order: still reading after ${MAX_PHRASES} phrases; the reader may be looping`);
        const phrases = entries.map(entry => entry.phrase);
        const indexOf = (path: string, label: ExpectedText, from: number) => entries.findIndex((entry, i) =>
            i >= from && (entry.path === undefined ? !/^heading, /.test(entry.phrase) : entry.path === path)
            && heardIs(heardNameOf(entry.phrase), label, true));
        let cursor = 0;
        const at = new Map<string, number>();
        for (const f of shown) {
            const label = want(f.label);
            // Same-labelled fields (repeat rows) are told apart by reading on from the last one.
            let i = indexOf(f.path, label, cursor);
            if (i < 0 && indexOf(f.path, label, 0) >= 0) { this.found(`${f.path}: read before the field the Definition puts ahead of it`); i = indexOf(f.path, label, 0); }
            if (i < 0) { this.found(`${f.path}: never read aloud; the reader listed ${phrases.length} phrases`); continue; }
            at.set(f.path, i);
            cursor = i + 1;
        }
        const headingLabels = groups.map(g => want(g.label).text);
        for (const g of groups) {
            const first = at.get(g.firstField);
            if (first === undefined) continue;
            const label = want(g.label);
            if (!this.sr.readingPosition && headingLabels.indexOf(label.text) !== headingLabels.lastIndexOf(label.text)) {
                this.uncover(`group "${label.text}": ${this.sr.name} supplies speech without a DOM cursor; repeated heading ownership is unverified`);
            }
            // A group is a heading (a landmark's name alone does not head it), read before its first field.
            const heading = entries.slice(0, first).some(({ phrase, heads }) => /^heading, /.test(phrase)
                && (heads === undefined || heads.includes(g.firstField)) && asRegex(label).test(heardNameOf(phrase)));
            if (!heading) this.found(`group "${label.text}": not announced as a heading before its first field ${g.firstField}`);
        }
        return phrases;
    }

    /** Check a conditional field in the section where the respondent can reach it. */
    async reveal(pathOrBase: string, w: RevealWant, options: { stay?: boolean } = {}): Promise<'revealed' | 'visible' | false> {
        return this.withRows<'revealed' | 'visible' | false>(pathOrBase, path => this.revealSingle(path, w, options));
    }

    private async revealSingle(path: string, w: RevealWant, options: { stay?: boolean } = {}): Promise<'revealed' | 'visible' | false> {
        const f = await this.live(path);
        if (!f) { this.found(`${path}: the engine has no such field`); return false; }
        const recipe = f.relevant ? [] : await this.applyRecipe(f.path, w.shownBy ?? 'engine');
        if (!recipe) return false;
        const fieldRoot = this.root.locator(`[data-name="${f.path}"]`);
        try {
            const checked = await this.withFieldShown(f.path, async () => {
                let reached: Stop | undefined;
                const revealed = await this.live(f.path);
                if (!revealed) return false;
                if (!revealed.readonly) {
                    reached = (await this.tabWalk(f.path)).find(stop => stop.path === f.path);
                    if (!reached) {
                        this.found(`${f.path}: not reachable by Tab in its section`);
                        return false;
                    }
                }
                return this.checkShownField(revealed, w, reached);
            }, options.stay);
            if (!checked) return false;
        } finally {
            if (recipe.length) await this.restore(recipe);
        }
        if (!f.relevant && !(await fieldRoot.waitFor({ state: 'hidden', timeout: 1500 }).then(() => true, () => false))) {
            this.found(`${f.path}: still shown after its driver was reset`);
            return false;
        }
        return f.relevant ? 'visible' : 'revealed';
    }

    /** Check multiple conditional fields, batching siblings revealed together on the same visible step. */
    async revealMany(targets: Array<{ path: string; want: RevealWant }>): Promise<Map<string, 'revealed' | 'visible'>> {
        const pending = new Map(targets.map(t => [t.path, t.want]));
        const results = new Map<string, 'revealed' | 'visible'>();
        if (!pending.size) return results;
        const initiallyRelevant = new Set((await this.state()).filter(item => item.relevant).map(item => item.path));
        while (pending.size > 0) {
            const first = pending.entries().next().value!;
            const [pathOrBase, w] = first;
            pending.delete(pathOrBase);
            await this.withRows(pathOrBase, async (path) => {
                if (path !== pathOrBase) {
                    const outcome = await this.revealSingle(path, w);
                    if (outcome) results.set(pathOrBase, outcome);
                    return outcome;
                }
                const f = await this.live(path);
                if (!f) { this.found(`${path}: the engine has no such field`); return false; }
                if (f.relevant) {
                    const outcome = await this.revealSingle(f.path, w);
                    if (outcome) results.set(pathOrBase, outcome);
                    return outcome;
                }
                const recipe = await this.applyRecipe(f.path, w.shownBy ?? 'engine');
                if (!recipe) return false;
                const checkedPaths: string[] = [];
                try {
                    await this.withFieldShown(f.path, async () => {
                        const nowLive = new Map((await this.state()).map(item => [item.path, item]));
                        const anchor = nowLive.get(f.path);
                        if (!anchor || !anchor.inDom) return false;
                        const batch: Array<{ path: string; want: RevealWant; live: LiveField }> = [
                            { path: f.path, want: w, live: anchor },
                        ];
                        for (const [candidatePath, candidateWant] of [...pending.entries()]) {
                            if (candidateWant.shownBy && candidateWant.shownBy !== 'engine') continue;
                            const candidateLive = nowLive.get(candidatePath);
                            if (candidateLive?.relevant && candidateLive.inDom) {
                                batch.push({ path: candidatePath, want: candidateWant, live: candidateLive });
                                pending.delete(candidatePath);
                            }
                        }
                        const editable = batch.filter(item => !item.live.readonly);
                        const stopAt = new Map<string, Stop>();
                        if (editable.length > 0) {
                            const stops = await this.tabWalk(editable.length === 1 ? editable[0].path : new Set(editable.map(item => item.path)));
                            for (const s of stops) if (s.path && !stopAt.has(s.path)) stopAt.set(s.path, s);
                        }
                        for (const item of batch) {
                            let reached: Stop | undefined;
                            if (!item.live.readonly) {
                                reached = stopAt.get(item.path);
                                if (!reached) {
                                    this.found(`${item.path}: not reachable by Tab in its section`);
                                    continue;
                                }
                            }
                            if (await this.checkShownField(item.live, item.want, reached)) {
                                checkedPaths.push(item.path);
                            }
                        }
                        return checkedPaths.length > 0;
                    });
                } finally {
                    if (recipe.length) await this.restore(recipe);
                }
                if (checkedPaths.length > 0) {
                    const expectHidden = checkedPaths.filter(p => !initiallyRelevant.has(p));
                    for (const p of checkedPaths) if (initiallyRelevant.has(p)) results.set(p, 'visible');
                    if (expectHidden.length > 0) {
                        const allHidden = await this.page.waitForFunction(
                            ({ selector, paths }) => {
                                const root = document.querySelector(selector);
                                if (!root) return false;
                                return paths.every(p =>
                                    Array.from(root.querySelectorAll(`[data-name=${JSON.stringify(p)}]`))
                                        .every(n => !(n as HTMLElement).checkVisibility()),
                                );
                            },
                            { selector: this.rootSelector, paths: expectHidden },
                            { timeout: 1500 },
                        ).then(() => true, () => false);
                        if (allHidden) {
                            for (const p of expectHidden) results.set(p, 'revealed');
                        } else {
                            const visiblePaths = await this.page.evaluate(({ selector, paths }) => {
                                const root = document.querySelector(selector);
                                if (!root) return paths;
                                return paths.filter(p =>
                                    Array.from(root.querySelectorAll(`[data-name=${JSON.stringify(p)}]`))
                                        .some(n => (n as HTMLElement).checkVisibility()),
                                );
                            }, { selector: this.rootSelector, paths: expectHidden });
                            const stillVisible = new Set(visiblePaths);
                            for (const p of expectHidden) {
                                if (stillVisible.has(p)) this.found(`${p}: still shown after its driver was reset`);
                                else results.set(p, 'revealed');
                            }
                        }
                    }
                }
                return checkedPaths.length > 0;
            });
        }
        return results;
    }

    /** Set the values that reveal `path` — given, or searched against the page's engine. Null when none do. */
    private async applyRecipe(path: string, shownBy: Array<{ path: string; value: unknown }> | RecipeStep[] | 'engine'): Promise<RecipeStep[] | null> {
        const result = await this.page.evaluate(({ selector, src, hiddenSrc, path, steps }) => {
            const engine = (document.querySelector(selector) as any).engine;
            const hidden = new Function(`return ${hiddenSrc}`)();
            if (hidden(path, engine.getDefinition?.().binds ?? [])) return { hidden: true };
            const search = new Function(`return ${src}`)();
            return {
                recipe: search(engine, path, {}, steps) as RecipeStep[] | null,
                expression: engine.whyRelevant(path).expression as string | null,
                variables: (engine.getDefinition?.().variables ?? []) as Array<{ name: string; expression: string }>,
            };
        }, { selector: this.rootSelector, src: revealSearch.toString(), hiddenSrc: intentionallyHidden.toString(), path,
            steps: shownBy === 'engine' ? undefined : shownBy });
        if (result.hidden) {
            if (!this.intentionallyHidden.includes(path)) this.intentionallyHidden.push(path);
            return null;
        }
        if (result.recipe) return result.recipe;
        if (needsHostData(result.expression, result.variables)) this.uncover(`${path}: shown only with host data (${result.expression}); not derivable from the documents`);
        else {
            const reason = `${path}: nothing enumerable reveals it (${result.expression}); a relevance the documents cannot exercise`;
            this.uncover(reason);
            this.found(reason);
        }
        return null;
    }

    private restore(recipe: RecipeStep[]): Promise<void> {
        return this.page.evaluate(({ selector, recipe }) => {
            const engine = (document.querySelector(selector) as any).engine;
            for (const { path, previous } of [...recipe].reverse()) engine.setValue(path, previous);
        }, { selector: this.rootSelector, recipe });
    }

    /** Add names a control, adds a row the focus lands in, names the row and its Remove control, which removes it. */
    async repeat(groupPath: string, w: RepeatWant): Promise<boolean> {
        if (!w.addLabel) return false;
        const addLabel = want(w.addLabel);
        return this.withRows(groupPath, async concrete => {
            const scope = this.root.locator(`[data-repeat-path="${concrete}"]`);
            const add = scope.getByRole('button', { name: asRegex(addLabel) });
            const before = await this.repeatCount(concrete);
            if (w.maxRepeat !== undefined && before >= w.maxRepeat) {
                this.uncover(`${concrete}: already at maxRepeat; Add was not exercised`);
                return false;
            }
            const relevant = await this.page.evaluate(({ selector, path }) =>
                (document.querySelector(selector) as any).engine.isPathRelevant(path), { selector: this.rootSelector, path: concrete });
            const recipe = relevant ? [] : await this.applyRecipe(concrete, w.shownBy ?? 'engine');
            if (!recipe) return false;
            const accordion: AccordionRows[] = [];
            try {
                if (!await this.showControl(scope, accordion)) {
                    this.found(`${concrete}: never shown on any step`);
                    return false;
                }
                // A nested repeat can have the same accessible Add label. Only operate controls owned by this group.
                const owned = await this.ownedButton(add, [concrete]);
                if (!owned) {
                    this.found(`${concrete}: expected one Add control named "${addLabel.text}"`);
                    return false;
                }
                return await this.repeatShown(concrete, before, w, scope, owned);
            } finally {
                try { await this.restoreAccordionRows(accordion); }
                finally { if (recipe.length) await this.restore(recipe); }
            }
        });
    }

    private async ownedButton(buttons: Locator, paths: string[]): Promise<Locator | undefined> {
        const indices = await buttons.evaluateAll((nodes, paths) => nodes.flatMap((node, i) =>
            paths.includes(node.closest('[data-repeat-path]')?.getAttribute('data-repeat-path') ?? '') ? [i] : []), paths);
        return indices.length === 1 ? buttons.nth(indices[0]) : undefined;
    }

    private repeatCount(path: string): Promise<number> {
        return this.page.evaluate(({ selector, path }) =>
            (document.querySelector(selector) as any).engine.repeats[path]?.value ?? 0, { selector: this.rootSelector, path });
    }

    private async repeatShown(path: string, before: number, w: RepeatWant, scope: Locator, add: Locator): Promise<boolean> {
        const findingsBefore = this.findingCount;
        // A faulty Add/Remove handler can mutate a different row, even when its button is in the right place.
        const snapshot = await this.page.evaluateHandle(sel => (document.querySelector(sel) as any).engine.getDraftSnapshot(), this.rootSelector);
        try {
            await this.sr.clearSpokenPhraseLog();
            await add.click();
            await this.page.waitForTimeout(50);
            const after = await this.repeatCount(path);
            if (after !== before + 1) {
                this.found(`${path}: Add went from ${before} to ${after} rows`);
                return false;
            }
            const index = after - 1;
            const row = scope.locator(`[data-repeat-path="${path}[${index}]"], [data-repeat-rows="${path}"] > :nth-child(${after})`);
            if (await row.count() !== 1) {
                this.found(`${path}: cannot identify new row ${index + 1}`);
                return false;
            }
            const state = await row.evaluate(el => {
                const legend = el.querySelector(':scope > legend, :scope > summary');
                const labelled = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/)
                    .map(id => el.ownerDocument.getElementById(id)?.textContent ?? '').join(' ').trim();
                return { focused: el.contains(el.ownerDocument.activeElement), name: legend?.textContent ?? el.getAttribute('aria-label') ?? labelled };
            });
            if (!state.focused) this.found(`${path}: focus did not move into the new row after Add`);
            const rowWant = want(w.rowName);
            if (!state.name || !nameOpensWith(state.name, rowWant)) this.found(`${path}: new row named "${state.name}", expected "${rowWant.text}"`);
            if (w.removeLabel) {
                const name = want(w.removeLabel);
                const remove = row.getByRole('button', { name: asRegex(name) });
                const owned = await this.ownedButton(remove, [path, `${path}[${index}]`]);
                if (!owned) this.found(`${path}: no Remove control named "${name.text}" uniquely identifies the new row`);
                else {
                    await owned.click();
                    await this.page.waitForTimeout(50);
                    if (await this.repeatCount(path) !== before) this.found(`${path}: Remove did not restore the original row count`);
                }
            }
        } finally {
            const changed = await this.page.evaluate(({ sel, path, before, snapshot }) => {
                const engine = (document.querySelector(sel) as any).engine;
                // Prefer deleting precisely the sample. Reload only if the control changed other draft data.
                const count = engine.repeats[path]?.value;
                if (count === before + 1) engine.removeRepeatInstance(path, before);
                if (JSON.stringify(engine.getDraftSnapshot().data) === JSON.stringify(snapshot.data)) return false;
                engine.loadDraftSnapshot(snapshot);
                return true;
            }, { sel: this.rootSelector, path, before, snapshot }).finally(() => snapshot.dispose());
            if (changed) this.found(`${path}: repeat controls changed pre-existing draft data`);
        }
        return this.findingCount === findingsBefore;
    }

    /**
     * Submit as-is: each required, relevant, empty field among `rows` is a summary row — a link that reads as
     * `$ui.validationSummary.row` over its label and message — and Enter on it moves focus to the invalid
     * control, whose description carries the message. Across wizard steps, so a link may bring its step back.
     */
    async summary(rows: SummaryRowWant[]): Promise<number> {
        const requiredFields = await this.root.evaluate(async root => {
            const host = root as HTMLElement & {
                engine: IFormEngine;
                submit(options: { emitEvent: false }): { validationReport: ValidationReport | null };
            };
            const { validationReport } = await host.submit({ emitEvent: false });
            return Object.fromEntries((validationReport?.results ?? [])
                .filter(result => result.constraintKind === 'required' || result.code === 'REQUIRED')
                .map(result => [result.path, {
                    id: host.engine.getFieldVM(result.path)?.id,
                    message: host.engine.resolveValidationMessage(result),
                }]));
        });
        await this.page.waitForTimeout(100);
        const summary = this.root.locator('.formspec-validation-summary');
        const live = await this.state();
        const liveByPath = new Map(live.map(l => [l.path, l]));
        const liveByBase = new Map<string, LiveField>();
        for (const l of live) {
            const base = baseOf(l.path);
            if (!liveByBase.has(base)) liveByBase.set(base, l);
        }
        const template = this.chrome('validationSummary.row');
        let checked = 0;
        for (const r of rows) {
            const f = liveByPath.get(r.path) ?? liveByBase.get(r.path);
            if (!f || !f.required || !f.empty || f.readonly || !f.relevant) continue;
            const label = want(r.label);
            const trimmedLabel = label.text.replace(/[:.]+$/, '') || label.text;
            // The link may open with the field's group and row breadcrumb (`Offices 2 — Work email`). `target` pins the field.
            const summaryLabel: ExpectedText = { text: trimmedLabel, pattern: new RegExp(
                `(?:\\S.* — )?${loose(label.text === trimmedLabel ? label : expected(trimmedLabel)).source}`) };
            // A field can have several links to the same control, one for each distinct finding.
            const required = requiredFields[f.path];
            const message = r.message ?? (required?.message && (stripSeverityPrefix(required.message) || required.message));
            const pattern = templateRegex(template, { label: summaryLabel, message: message ? want(message) : undefined });
            const href = `#${required?.id}`;
            const target = summary.locator(`a[href=${JSON.stringify(href)}]`);
            let link: Locator;
            let linkText: string | undefined;
            if (required?.id && message) {
                const names = await target.evaluateAll(nodes =>
                    nodes.map(a => ((a as HTMLElement).checkVisibility?.() === false || a.closest('[hidden], [aria-hidden="true"], [inert]')
                        ? null
                        : (a.getAttribute('aria-label') || a.textContent || '').replace(/\s+/g, ' ').trim())),
                );
                const matched = names.flatMap((name, i) => name !== null && pattern.test(name) ? [i] : []);
                if (matched.length === 1) {
                    link = target.nth(matched[0]);
                    linkText = names[matched[0]]!;
                } else {
                    const ariaLink = target.and(summary.getByRole('link', { name: pattern }));
                    if (await ariaLink.count() !== 1) {
                        this.found(`${f.path}: required and empty, but no unique summary link targeting the field reads as ${pattern}`);
                        continue;
                    }
                    link = ariaLink;
                }
            } else {
                this.found(`${f.path}: required and empty, but no unique summary link targeting the field reads as ${pattern}`);
                continue;
            }
            await link.focus();
            await this.page.keyboard.press('Enter');
            const landed = await this.page.waitForFunction(
                (p) => Boolean((document.activeElement as HTMLElement | null)?.closest(`[data-name=${JSON.stringify(p)}]`)),
                f.path,
                { timeout: 1500 },
            ).then(() => true, () => false);
            if (!landed) { this.found(`${f.path}: Enter on its summary link did not move focus to the field`); continue; }
            const focused = await this.page.evaluate(() => {
                const el = document.activeElement as HTMLElement | null;
                if (!el) return null;
                const group = el.closest('fieldset, [role="group"], [role="radiogroup"]');
                const ids = [el, ...(group && group !== el ? [group] : [])]
                    .flatMap(n => ['aria-describedby', 'aria-errormessage']
                        .flatMap(name => (n.getAttribute(name) ?? '').split(/\s+/))).filter(Boolean);
                const descs = ids.map(id => (document.getElementById(id)?.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean);
                const marked = el.closest('[aria-invalid="true"]');
                const invalid = Boolean(marked && el.closest('[data-name]')?.contains(marked));
                return { descs, invalid };
            });
            if (!focused?.invalid) this.found(`${f.path}: focused from the summary, but the control is not marked aria-invalid`);
            const descs = focused?.descs ?? [];
            const directMatch = linkText !== undefined && descs.some(msg =>
                templateRegex(template, { label: summaryLabel, message: expected(msg) }).test(linkText!),
            );
            if (!directMatch) {
                const associated = await Promise.all(descs.map(msg => link.and(
                    summary.getByRole('link', { name: templateRegex(template, { label: summaryLabel, message: expected(msg) }) }),
                ).count()));
                if (!associated.some(Boolean)) this.found(`${f.path}: the summary message is missing from the control's accessible error description`);
            }
            checked += 1;
        }
        return checked;
    }
}
