/** @filedesc Regression tests for workspace UX polish: warning callouts, badge updates, repeater cards/locks/undo, scalar auto-grid, inline Shape errors, keyboard/wheel polish, single-section rail collapse, responsive hooks, and non-relevant section filtering. */
import React, { act } from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { createFormEngine, initFormspecEngine } from '@formspec-org/engine';
import type { FormDefinition } from '@formspec-org/types';
import { FormspecForm, type WalkBridgeElement } from '../src/renderer';
import { measureStickyTopOffset, syncStickyOffsetVar } from '../src/use-focus-field';
import { actRender } from './render-utils';

beforeAll(async () => {
    await initFormspecEngine();
});

function setControlValue(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
    const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('Warning callouts, prefix deduplication, persistent inline rendering, and badge updates', () => {
    const warningDef: FormDefinition = {
        $formspec: '1.0',
        url: 'urn:test:warning-polish',
        version: '1.0.0',
        title: 'Annual Grant Report',
        formPresentation: { pageMode: 'workspace' },
        items: [
            {
                key: 'sectionA',
                type: 'group',
                label: 'Section A',
                children: [
                    { key: 'allocated', type: 'field', dataType: 'integer', label: 'Allocated' },
                    { key: 'spent', type: 'field', dataType: 'integer', label: 'Spent' },
                ],
            },
            {
                key: 'sectionB',
                type: 'group',
                label: 'Section B',
                children: [
                    { key: 'summaryNote', type: 'field', dataType: 'string', label: 'Summary note' },
                ],
            },
        ],
        shapes: [
            {
                id: 'overspendWarn',
                target: 'sectionA.spent',
                severity: 'warning',
                code: 'OVERSPEND',
                constraint: '$sectionA.spent <= $sectionA.allocated',
                message: 'WARNING: Spent exceeds allocated amount.',
                explanation: 'explain',
                explanationPrompt: 'Explain the variance',
            },
            {
                id: 'formSummaryWarn',
                target: '#',
                severity: 'warning',
                code: 'FORM_NOTE_CHECK',
                constraint: 'present($sectionB.summaryNote)',
                message: 'Warning: WARNING: Summary note is blank.',
                explanation: 'explain',
                explanationPrompt: 'Confirm why the summary note is blank',
            },
        ],
    } as FormDefinition;

    it('renders active live explainable warnings persistently as region callouts (no fieldset/legend), deduplicates doubled prefixes, places form-level warnings above Submit, and decrements badges on Use explanation', () => {
        const engine = createFormEngine(warningDef);
        act(() => {
            engine.setValue('sectionA.allocated', 100);
            engine.setValue('sectionA.spent', 150);
        });

        const host = actRender(<FormspecForm engine={engine} />);

        // P0-6: No native <fieldset><legend> wrapping warning explanations.
        expect(host.querySelector('fieldset.formspec-warning-explanation')).toBeNull();

        // P1-8: Active field warning explanation renders persistently inline right beside its target field without blur or Findings click.
        const spentField = host.querySelector<HTMLElement>('[data-name="sectionA.spent"]')!;
        const fieldBox = host.querySelector<HTMLElement>('.formspec-warning-explanation[role="region"][data-shape-id="overspendWarn"]');
        expect(fieldBox).not.toBeNull();
        expect(spentField.nextElementSibling).toBe(fieldBox);
        // P3-3: No doubled "Warning: WARNING:" prefix in warning header.
        const fieldHeader = fieldBox!.querySelector('.formspec-warning-explanation-header')?.textContent ?? '';
        expect(fieldHeader).not.toMatch(/warning:\s*warning:/i);
        expect(fieldHeader).toContain('Spent exceeds allocated amount.');

        // P2-2: Button uses design-system class instead of raw unstyled button.
        const saveBtn = fieldBox!.querySelector<HTMLButtonElement>('button.formspec-warning-explanation-action.formspec-button-secondary');
        expect(saveBtn).not.toBeNull();

        // P1-8: Form-level warning explanation lives inside .formspec-workspace__content ABOVE Previous/Next and footer Submit.
        const contentCol = host.querySelector<HTMLElement>('.formspec-workspace__content')!;
        const formWarningBox = contentCol.querySelector<HTMLElement>('.formspec-warning-explanation[role="region"][data-shape-id="formSummaryWarn"]');
        expect(formWarningBox).not.toBeNull();
        const formHeader = formWarningBox!.querySelector('.formspec-warning-explanation-header')?.textContent ?? '';
        expect(formHeader).not.toMatch(/warning:\s*warning:/i);
        expect(formHeader).toContain('Summary note is blank.');

        const navFooter = contentCol.querySelector<HTMLElement>('.formspec-workspace__previous-next')!;
        expect(formWarningBox!.compareDocumentPosition(navFooter) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

        // Findings rail starts with 2 unresolved warnings and zero doubled prefixes.
        const findingsRail = host.querySelector<HTMLElement>('.formspec-workspace__findings')!;
        expect(findingsRail.textContent).not.toMatch(/warning:\s*warning:/i);
        const sectionABadgeBefore = host.querySelector('.formspec-workspace__navigation nav [data-current="true"] .formspec-workspace__section-badge--check')?.textContent;
        expect(sectionABadgeBefore).toBe('1');
        expect(findingsRail.textContent).toContain('2 to check');

        // Enter explanation and click "Use explanation".
        const textarea = fieldBox!.querySelector<HTMLTextAreaElement>('textarea')!;
        act(() => {
            setControlValue(textarea, 'Approved carry-forward covered the additional spending.');
        });
        act(() => {
            saveBtn!.click();
        });

        // Section A badge decrements (removed once count hits 0) and Findings marks the card explained.
        expect(host.querySelector('.formspec-workspace__navigation nav [data-current="true"] .formspec-workspace__section-badge--check')).toBeNull();
        expect(findingsRail.textContent).toContain('1 to check');
        const explainedFinding = findingsRail.querySelector('[data-explained="true"]');
        expect(explainedFinding).not.toBeNull();
        expect(explainedFinding?.textContent).toContain('Explained');
    });
});

describe('Repeater ergonomics: concise headers, compact outline Remove, seedFrom lock, confirmation/undo, and editable focus', () => {
    const longPrompt = 'List every regional partner organization that participated in delivering core program services during the reporting cycle, including site names and activity notes.';

    it('renders long prompts once in sentence case, uses concise row headers and compact outline Remove, confirms non-empty deletion with Undo, and focuses the first editable field on Add/Remove', async () => {
        const def: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:repeater-polish',
            version: '1.0.0',
            title: 'Partner Directory',
            items: [
                {
                    key: 'partners',
                    type: 'group',
                    label: longPrompt,
                    repeatable: true,
                    minRepeat: 1,
                    children: [
                        { key: 'rowCode', type: 'field', dataType: 'string', label: 'Code' },
                        { key: 'partnerName', type: 'field', dataType: 'string', label: 'Partner name' },
                        { key: 'notes', type: 'field', dataType: 'string', label: 'Notes' },
                    ],
                },
            ],
            binds: [
                { path: 'partners.rowCode', readonly: 'true', calculate: '"AUTO"' },
            ],
        };

        const engine = createFormEngine(def);
        const host = actRender(<FormspecForm engine={engine} />);

        // Prompt appears once as a normal heading (not repeated inside every Remove button).
        const heading = host.querySelector<HTMLElement>('.formspec-repeat-heading');
        expect(heading?.textContent).toBe(longPrompt);

        // Add a second row: focus must skip readOnly `rowCode` and land on editable `partnerName`.
        const addBtn = host.querySelector<HTMLButtonElement>('.formspec-repeat-add')!;
        expect(addBtn.getAttribute('aria-label')).toBe(`Add ${longPrompt}`);
        act(() => addBtn.click());
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        expect(engine.repeats.partners.value).toBe(2);
        const row2Name = host.querySelector<HTMLInputElement>('[data-name="partners[1].partnerName"] input')!;
        expect(document.activeElement).toBe(row2Name);

        // Read-only input is excluded from sequential Tab order.
        const row1Code = host.querySelector<HTMLInputElement>('[data-name="partners[0].rowCode"] input')!;
        expect(row1Code.readOnly).toBe(true);
        expect(row1Code.tabIndex).toBe(-1);

        // Enter a value in row 2 and check concise header + compact outline Remove button.
        act(() => setControlValue(row2Name, 'North Valley Center'));
        const labels = Array.from(host.querySelectorAll('.formspec-repeat-instance-label')).map(n => n.textContent);
        expect(labels[1]).toContain('Item 2');
        expect(labels[1]).toContain('North Valley Center');

        const removeButtons = host.querySelectorAll<HTMLButtonElement>('.formspec-repeat-remove');
        expect(removeButtons).toHaveLength(2);
        expect(removeButtons[1].textContent).toBe('Remove');
        expect(removeButtons[1].getAttribute('aria-label')).toBe(`Remove ${longPrompt} 2`);
        expect(removeButtons[1].className).not.toContain('formspec-button-danger');

        // Removing a non-empty row asks for inline confirmation first; Escape cancels.
        act(() => removeButtons[1].click());
        expect(engine.repeats.partners.value).toBe(2);
        const confirmBar = host.querySelector<HTMLElement>('.formspec-repeat-confirm');
        expect(confirmBar).not.toBeNull();
        act(() => {
            confirmBar!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        });
        expect(host.querySelector('.formspec-repeat-confirm')).toBeNull();
        expect(engine.repeats.partners.value).toBe(2);

        // Confirm removal -> row removed, focus skips readOnly field to editable field, Undo restores values.
        act(() => host.querySelectorAll<HTMLButtonElement>('.formspec-repeat-remove')[1].click());
        const confirmRemoveBtn = host.querySelector<HTMLButtonElement>('.formspec-repeat-confirm-yes')!;
        act(() => confirmRemoveBtn.click());
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        expect(engine.repeats.partners.value).toBe(1);
        const row1Name = host.querySelector<HTMLInputElement>('[data-name="partners[0].partnerName"] input')!;
        expect(document.activeElement).toBe(row1Name);

        const undoBtn = host.querySelector<HTMLButtonElement>('.formspec-repeat-undo-button')!;
        expect(undoBtn).not.toBeNull();
        act(() => undoBtn.click());
        expect(engine.repeats.partners.value).toBe(2);
        expect(engine.signals['partners[1].partnerName'].value).toBe('North Valley Center');
    });

    it('protects upstream seedFrom carried rows from removal while allowing newly added rows to be removed', () => {
        const seededDef: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:seeded-repeat',
            version: '1.0.0',
            title: 'Carry-over Register',
            instances: {
                roster: {
                    data: {
                        entries: [
                            { entityName: 'Alpha Org' },
                            { entityName: 'Beta Org' },
                        ],
                    },
                },
            },
            items: [
                {
                    key: 'entries',
                    type: 'group',
                    label: 'Organizations',
                    repeatable: true,
                    minRepeat: 1,
                    seedFrom: { instance: 'roster', path: 'entries' },
                    children: [
                        {
                            key: 'entityName',
                            type: 'field',
                            dataType: 'string',
                            label: 'Organization',
                            prePopulate: { instance: 'roster', path: 'entityName', editable: false },
                        },
                        {
                            key: 'statusNote',
                            type: 'field',
                            dataType: 'string',
                            label: 'Status note',
                        },
                    ],
                },
            ],
        } as FormDefinition;

        const engine = createFormEngine(seededDef);
        const host = actRender(<FormspecForm engine={engine} />);

        expect(host.querySelector('.formspec-repeat h3.formspec-repeat-heading')?.textContent).toBe('Organizations');

        // Carried rows (indices 0 & 1) have no Remove button by default.
        expect(engine.repeats.entries.value).toBe(2);
        expect(host.querySelectorAll('.formspec-repeat-remove')).toHaveLength(0);

        // Adding a 3rd row exposes Remove ONLY for the newly added row (index 2).
        act(() => host.querySelector<HTMLButtonElement>('.formspec-repeat-add')!.click());
        expect(engine.repeats.entries.value).toBe(3);
        const removeBtns = host.querySelectorAll<HTMLButtonElement>('.formspec-repeat-remove');
        expect(removeBtns).toHaveLength(1);
        expect(removeBtns[0].closest('.formspec-repeat-instance')?.getAttribute('data-repeat-path')).toBe('entries[2]');
    });
});

describe('Scalar auto-grid, inline Shape errors, wheel guard, and workspace navigation polish', () => {
    it('renders compact scalar row groups with .formspec-auto-grid and highlights field and group Shape errors inline', () => {
        const def: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:grid-and-shape-errors',
            version: '1.0.0',
            title: 'Outcome Metrics',
            items: [
                {
                    key: 'indicator',
                    type: 'group',
                    label: 'Indicator Row',
                    children: [
                        { key: 'baseline', type: 'field', dataType: 'integer', label: 'I. Baseline' },
                        { key: 'target', type: 'field', dataType: 'integer', label: 'II. Target' },
                        { key: 'actual', type: 'field', dataType: 'integer', label: 'III. Actual' },
                        { key: 'percent', type: 'field', dataType: 'decimal', label: 'IV. % Achieved' },
                        { key: 'comment', type: 'field', dataType: 'text', label: 'Commentary' },
                    ],
                },
            ],
            shapes: [
                {
                    id: 'actualCheck',
                    target: 'indicator.actual',
                    severity: 'error',
                    code: 'ACTUAL_LIMIT',
                    constraint: '$indicator.actual <= $indicator.baseline',
                    message: 'Actual cannot exceed baseline.',
                },
                {
                    id: 'groupCheck',
                    target: 'indicator',
                    severity: 'error',
                    code: 'GROUP_BALANCE',
                    constraint: '$indicator.target <= $indicator.baseline',
                    message: 'Target must not exceed baseline.',
                },
            ],
        };

        const engine = createFormEngine(def);
        act(() => {
            engine.setValue('indicator.baseline', 10);
            engine.setValue('indicator.target', 20);
            engine.setValue('indicator.actual', 25);
        });

        const host = actRender(<FormspecForm engine={engine} />);

        // P1-6: Scalar auto-grid applied to group with 4 columns and full-width narrative sibling.
        const gridGroup = host.querySelector<HTMLElement>('.formspec-auto-grid[data-auto-grid="4"]');
        expect(gridGroup).not.toBeNull();
        expect(host.querySelector('[data-name="indicator.comment"]')?.className).toContain('formspec-auto-grid-full');

        // P1-9: Field-targeting Shape error sets invalid class, aria-invalid, and inline error message.
        const actualField = host.querySelector<HTMLElement>('[data-name="indicator.actual"]')!;
        expect(actualField.className).toContain('formspec-field--invalid');
        expect(actualField.querySelector('input')?.getAttribute('aria-invalid')).toBe('true');
        expect(actualField.querySelector('.formspec-error')?.textContent).toContain('Actual cannot exceed baseline.');

        // P1-9: Group-targeting Shape error marks group invalid and shows .formspec-group-errors inline.
        const groupContainer = host.querySelector<HTMLElement>('[data-group-path="indicator"]')!;
        expect(groupContainer.getAttribute('data-invalid')).toBe('true');
        expect(groupContainer.querySelector('.formspec-group-errors')?.textContent).toContain('Target must not exceed baseline.');

        // P2-7: Wheel event on focused numeric input blurs to prevent accidental value mutation.
        const baselineInput = host.querySelector<HTMLInputElement>('[data-name="indicator.baseline"] input')!;
        baselineInput.focus();
        expect(document.activeElement).toBe(baselineInput);
        act(() => {
            baselineInput.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true }));
        });
        expect(document.activeElement).not.toBe(baselineInput);
    });

    it('puts SEARCH QUESTIONS at the top of the left rail, omits the left rail on single-section workspaces, hides non-relevant top-level sections, and renders mobile section/findings toggles', () => {
        const multiDef: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:workspace-nav',
            version: '1.0.0',
            title: 'Multi-Section Workspace',
            formPresentation: { pageMode: 'workspace' },
            items: [
                { key: 'secOne', type: 'group', label: 'Section One', children: [{ key: 'a', type: 'field', dataType: 'string', label: 'Field A' }] },
                { key: 'hiddenMeta', type: 'group', label: 'Hidden Metadata', children: [{ key: 'm', type: 'field', dataType: 'string', label: 'Meta' }] },
                { key: 'secTwo', type: 'group', label: 'Section Two', children: [{ key: 'b', type: 'field', dataType: 'string', label: 'Field B' }] },
            ],
            binds: [
                { path: 'hiddenMeta', relevant: 'false' },
            ],
        };

        const engine = createFormEngine(multiDef);
        const host = actRender(<FormspecForm engine={engine} />);

        // Peer #169: Non-relevant top-level section is hidden from section rail and Previous/Next.
        const navButtons = Array.from(host.querySelectorAll<HTMLButtonElement>('.formspec-workspace__navigation nav button'));
        expect(navButtons.map(b => b.textContent)).toEqual(['Section One', 'Section Two']);

        // P1-12: SEARCH QUESTIONS appears BEFORE the <nav> list inside the left rail.
        const navAside = host.querySelector<HTMLElement>('.formspec-workspace__navigation')!;
        const searchBox = navAside.querySelector<HTMLElement>('.formspec-workspace__search')!;
        const navEl = navAside.querySelector<HTMLElement>('nav')!;
        expect(searchBox.compareDocumentPosition(navEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

        // P1-5: Mobile section toggle & top Findings bar exist.
        expect(host.querySelector('.formspec-workspace__nav-toggle')).not.toBeNull();
        expect(host.querySelector('.formspec-workspace__mobile-findings-bar')).not.toBeNull();

        // P3-3: Single-section workspace omits the 260px left section rail.
        const singleDef: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:single-section',
            version: '1.0.0',
            title: 'Single Section Filing',
            formPresentation: { pageMode: 'workspace' },
            items: [
                { key: 'only', type: 'group', label: 'Only Section', children: [{ key: 'x', type: 'field', dataType: 'string', label: 'X' }] },
            ],
        };
        const singleHost = actRender(<FormspecForm engine={createFormEngine(singleDef)} />);
        expect(singleHost.querySelector('.formspec-workspace')?.getAttribute('data-single-section')).toBe('true');
        expect(singleHost.querySelector('.formspec-workspace__navigation')).toBeNull();
    });

    it('enforces key visual & accessibility CSS invariants in bundled layout stylesheets', () => {
        const layoutDist = path.resolve(__dirname, '../../formspec-layout/dist');
        const defaultCss = fs.readFileSync(path.join(layoutDist, 'formspec-default.css'), 'utf8');
        const layoutCss = fs.readFileSync(path.join(layoutDist, 'formspec-layout.css'), 'utf8');

        // P2-7: No dotted underline under required asterisk.
        expect(defaultCss).toMatch(/\.formspec-required\s*\{[^}]*text-decoration:\s*none/);
        // P0-4: Repeat instance label is not forced ALL-CAPS.
        const instanceLabelMatch = defaultCss.match(/\.formspec-repeat-instance-label\s*\{([^}]*)\}/);
        expect(instanceLabelMatch).not.toBeNull();
        expect(instanceLabelMatch![1]).not.toMatch(/text-transform:\s*uppercase/);
        // P1-12 & P2-3: Scroll margin and no horizontal scrollbar on Findings rail.
        expect(defaultCss).toContain('scroll-margin-top:');
        expect(defaultCss).toMatch(/\.formspec-workspace__findings\s*\{[^}]*overflow-x:\s*hidden/);
        // P1-5: 3-column workspace threshold raised past 900px (62rem).
        expect(layoutCss).toContain('@container formspec-workspace (width > 62rem)');
        // P2-1: Dark-mode checkbox border contrast rules scoped to compound appearance class.
        expect(defaultCss).toContain('.formspec-container.formspec-appearance-dark :is(');
        expect(defaultCss).toContain('--formspec-default-checkbox-border');
        // P1-6 alignment: negative error hang excludes .formspec-auto-grid so last column aligns cleanly.
        expect(defaultCss).toContain(':not([style*="gap"]):not(.formspec-auto-grid)');
    });

    it('transitions ValidationSummary warning header smoothly 2 -> 1 -> resolved without jumping back up', () => {
        const def: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:summary-progression',
            version: '1.0.0',
            title: 'Summary Progression',
            items: [
                { key: 'a', type: 'field', dataType: 'integer', label: 'A' },
                { key: 'b', type: 'field', dataType: 'integer', label: 'B' },
            ],
            shapes: [
                { id: 'w1', target: 'a', severity: 'warning', code: 'W1', constraint: '$a <= 10', message: 'A is high.', explanation: 'explain' },
                { id: 'w2', target: 'b', severity: 'warning', code: 'W2', constraint: '$b <= 10', message: 'B is high.', explanation: 'explain' },
            ],
        };
        const engine = createFormEngine(def);
        act(() => {
            engine.setValue('a', 20);
            engine.setValue('b', 30);
        });
        const fullHost = actRender(
            <FormspecForm
                engine={engine}
                componentDocument={{
                    $formspecComponent: '1.0',
                    version: '1.0.0',
                    targetDefinition: { url: def.url },
                    tree: {
                        component: 'Stack',
                        children: [
                            { component: 'ValidationSummary', source: 'live', mode: 'continuous' },
                            { component: 'NumberInput', bind: 'a' },
                            { component: 'NumberInput', bind: 'b' },
                        ],
                    },
                }}
            />,
        );
        const inputA = fullHost.querySelector<HTMLInputElement>('[data-name="a"] input')!;
        act(() => {
            inputA.focus();
            inputA.blur();
            inputA.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        });

        const title = () => fullHost.querySelector('.formspec-validation-summary-title')?.textContent ?? '';
        const summaryEl = () => fullHost.querySelector('.formspec-validation-summary');
        expect(title()).toContain('2');
        expect(summaryEl()?.getAttribute('data-all-explained')).toBeNull();

        act(() => { engine.setExplanation('w1', 'a', { text: 'Expected peak for A.' }); });
        expect(title()).toBe('Please review this warning before continuing:');
        expect(summaryEl()?.getAttribute('data-all-explained')).toBeNull();

        act(() => { engine.setExplanation('w2', 'b', { text: 'Expected peak for B.' }); });
        expect(title()).toBe('All 2 warnings explained');
        expect(summaryEl()?.getAttribute('data-all-explained')).toBe('true');
    });

    it('renders nested group and nested repeat warnings inline on repeat instance [1]+ instead of routing to form root', () => {
        const def: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:nested-repeat-warnings',
            version: '1.0.0',
            title: 'Regional Affiliates',
            items: [
                {
                    key: 'entities',
                    type: 'group',
                    label: 'Affiliates',
                    repeatable: true,
                    minRepeat: 2,
                    children: [
                        {
                            key: 'contact',
                            type: 'group',
                            label: 'Contact details',
                            children: [
                                { key: 'phone', type: 'field', dataType: 'string', label: 'Phone' },
                            ],
                        },
                        {
                            key: 'offices',
                            type: 'group',
                            label: 'Offices',
                            repeatable: true,
                            minRepeat: 1,
                            children: [
                                { key: 'city', type: 'field', dataType: 'string', label: 'City' },
                            ],
                        },
                    ],
                },
            ],
            shapes: [
                {
                    id: 'contactWarn',
                    target: 'entities[*].contact',
                    severity: 'warning',
                    code: 'CONTACT_CHECK',
                    constraint: 'present($phone)',
                    message: 'Confirm missing contact phone.',
                    explanation: 'explain',
                },
                {
                    id: 'officeWarn',
                    target: 'entities[*].offices[*]',
                    severity: 'warning',
                    code: 'OFFICE_CHECK',
                    constraint: 'present($city)',
                    message: 'Confirm missing office city.',
                    explanation: 'explain',
                },
            ],
        };

        const engine = createFormEngine(def);
        act(() => {
            engine.setValue('entities[0].contact.phone', '555-0100');
            engine.setValue('entities[0].offices[0].city', 'Portland');
        });
        const host = actRender(<FormspecForm engine={engine} />);

        const contact1 = host.querySelector<HTMLElement>('[data-group-path="entities[1].contact"]')!;
        expect(contact1).not.toBeNull();
        expect(contact1.querySelector('[data-shape-id="contactWarn"]')).not.toBeNull();

        const office1 = host.querySelector<HTMLElement>('[data-repeat-path="entities[1].offices[0]"]')!;
        expect(office1).not.toBeNull();
        expect(office1.querySelector('[data-shape-id="officeWarn"]')).not.toBeNull();

        // Neither warning should have leaked to a duplicate root copy outside the target containers.
        expect(host.querySelectorAll('[data-shape-id="contactWarn"]')).toHaveLength(1);
        expect(host.querySelectorAll('[data-shape-id="officeWarn"]')).toHaveLength(1);
    });

    it('updates repeat card header live when string identifier follows numeric fields and keeps reloaded user-added rows removable on seedFrom repeaters', () => {
        const longLabel = 'Record every participating satellite site operating during the current fiscal cycle including capacity and site title.';
        const numericFirstDef: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:live-row-id',
            version: '1.0.0',
            title: 'Satellite Sites',
            items: [
                {
                    key: 'sites',
                    type: 'group',
                    label: longLabel,
                    repeatable: true,
                    minRepeat: 1,
                    children: [
                        { key: 'capacity', type: 'field', dataType: 'integer', label: 'Capacity' },
                        { key: 'openedOn', type: 'field', dataType: 'date', label: 'Opened' },
                        { key: 'siteName', type: 'field', dataType: 'string', label: 'Site name' },
                    ],
                },
            ],
        };
        const host1 = actRender(<FormspecForm engine={createFormEngine(numericFirstDef)} />);
        expect(host1.querySelector('.formspec-repeat-instance-label')?.textContent).toBe('Item 1');
        const siteNameInput = host1.querySelector<HTMLInputElement>('[data-name="sites[0].siteName"] input')!;
        act(() => setControlValue(siteNameInput, 'Harbor Annex'));
        expect(host1.querySelector('.formspec-repeat-instance-label')?.textContent).toBe('Item 1 — Harbor Annex');

        // Reloaded saved draft with 2 upstream seedFrom rows + 1 user-added row: only rows 0..1 stay locked!
        const reloadedSeededDef: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:reloaded-seeded',
            version: '1.0.0',
            title: 'Reloaded Carry-over',
            instances: {
                roster: {
                    data: {
                        entries: [{ entityName: 'Alpha Org' }, { entityName: 'Beta Org' }],
                    },
                },
            },
            items: [
                {
                    key: 'entries',
                    type: 'group',
                    label: 'Organizations',
                    repeatable: true,
                    minRepeat: 0,
                    seedFrom: { instance: 'roster', path: 'entries' },
                    children: [
                        { key: 'entityName', type: 'field', dataType: 'string', label: 'Organization' },
                        { key: 'note', type: 'field', dataType: 'string', label: 'Note' },
                    ],
                },
            ],
        } as FormDefinition;

        const reloadedEngine = createFormEngine(reloadedSeededDef, {
            responseData: {
                entries: [
                    { entityName: 'Alpha Org', note: 'Carried 1' },
                    { entityName: 'Beta Org', note: 'Carried 2' },
                    { entityName: 'Gamma Org', note: 'User-added before reload' },
                ],
            },
        });
        const host2 = actRender(<FormspecForm engine={reloadedEngine} />);
        expect(reloadedEngine.repeats.entries.value).toBe(3);
        const removeBtns = host2.querySelectorAll<HTMLButtonElement>('.formspec-repeat-remove');
        expect(removeBtns).toHaveLength(1);
        expect(removeBtns[0].closest('.formspec-repeat-instance')?.getAttribute('data-repeat-path')).toBe('entries[2]');
    });
});

describe('Findings badge reconciliation, required disclosure, contextual labels, search indexing, currency formatting, readonly wrap, and sticky/print polish', () => {
    it('separates untouched required fields into a jumpable collapsible disclosure, keeps badges aligned with rendered cards, and prepends parent group context on unnumbered child fields', () => {
        const def: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:findings-reconciliation',
            version: '1.0.0',
            title: 'Annual Operations Plan',
            formPresentation: { pageMode: 'workspace' },
            items: [
                {
                    key: 'secMonitoring',
                    type: 'group',
                    label: 'Section 1: Oversight',
                    children: [
                        {
                            key: 'visits',
                            type: 'group',
                            label: '8.1a. Planned Visits',
                            children: [
                                { key: 'yearOne', type: 'field', dataType: 'integer', label: 'Year One' },
                                { key: 'yearTwo', type: 'field', dataType: 'integer', label: 'Year Two' },
                            ],
                        },
                        { key: 'q1_1', type: 'field', dataType: 'string', label: '1.1. Primary Contact' },
                    ],
                },
                {
                    key: 'secBudget',
                    type: 'group',
                    label: 'Section 2: Budget',
                    children: [
                        { key: 'allocated', type: 'field', dataType: 'integer', label: 'Allocated' },
                        { key: 'spent', type: 'field', dataType: 'integer', label: 'Spent' },
                        { key: 'reserve', type: 'field', dataType: 'integer', label: 'Reserve' },
                    ],
                },
            ],
            binds: [
                { path: 'secMonitoring.visits.yearOne', required: 'true' },
                { path: 'secMonitoring.visits.yearTwo', required: 'true' },
                { path: 'secMonitoring.q1_1', required: 'true' },
                { path: 'secBudget.reserve', required: 'true' },
            ],
            shapes: [
                {
                    id: 'spentCap',
                    target: 'secBudget.spent',
                    severity: 'error',
                    code: 'SPENT_EXCEEDS_ALLOCATED',
                    constraint: '$secBudget.spent <= $secBudget.allocated',
                    message: 'Spent amount exceeds allocation.',
                },
                {
                    id: 'spentPositive',
                    target: 'secBudget.allocated',
                    severity: 'error',
                    code: 'ALLOCATED_MIN',
                    constraint: '$secBudget.allocated >= 100',
                    message: 'Allocation must be at least 100.',
                },
                {
                    id: 'budgetWarn',
                    target: 'secBudget.spent',
                    severity: 'warning',
                    code: 'HIGH_SPEND',
                    constraint: '$secBudget.spent <= 50',
                    message: 'Review high spend.',
                },
            ],
        };

        const engine = createFormEngine(def);
        act(() => {
            engine.setValue('secBudget.allocated', 60);
            engine.setValue('secBudget.spent', 80);
        });

        const host = actRender(<FormspecForm engine={engine} />);
        const findingsAside = host.querySelector<HTMLElement>('.formspec-workspace__findings')!;

        // Badge summary matches rendered cards exactly: 2 to fix, 4 required, 1 to check.
        const summary = findingsAside.querySelector('.formspec-workspace__findings-summary')!;
        expect(summary.textContent).toContain('2 to fix');
        expect(summary.textContent).toContain('4 required');
        expect(summary.textContent).toContain('1 to check');

        // Main Findings list renders ONLY the 2 active errors + 1 warning (no flood of untouched Required cards).
        const mainErrorCards = host.querySelectorAll('.formspec-workspace__findings > ul > li[data-severity="error"]');
        const mainWarningCards = host.querySelectorAll('.formspec-workspace__findings > ul > li[data-severity="warning"]');
        expect(mainErrorCards).toHaveLength(2);
        expect(mainWarningCards).toHaveLength(1);

        // Section nav badges reflect only active errors per section (Section 1 has none, Section 2 has 2).
        const navItems = Array.from(host.querySelectorAll<HTMLLIElement>('.formspec-workspace__section-item'));
        expect(navItems[0].querySelector('.formspec-workspace__section-badge--fix')).toBeNull();
        expect(navItems[1].querySelector('.formspec-workspace__section-badge--fix')?.textContent).toBe('2');

        // Collapsible disclosure exposes all 4 untouched required fields with parent group context on unnumbered labels.
        const disclosure = findingsAside.querySelector<HTMLDetailsElement>('.formspec-workspace__required-disclosure')!;
        expect(disclosure).not.toBeNull();
        expect(disclosure.open).toBe(false);
        expect(disclosure.querySelector('summary')?.textContent).toContain('4 required unanswered');
        const requiredButtons = Array.from(disclosure.querySelectorAll<HTMLButtonElement>('ul button'));
        expect(requiredButtons).toHaveLength(4);
        const yearOneBtn = requiredButtons.find(b => b.textContent?.includes('Year One'))!;
        expect(yearOneBtn).toBeDefined();
        expect(yearOneBtn.textContent).toContain('8.1a. Planned Visits — Year One');
        // Already-numbered child keeps its own label without redundant prefix, with section subtitle in <small>.
        const q11Btn = requiredButtons.find(b => b.textContent?.includes('1.1. Primary Contact'))!;
        expect(q11Btn.firstChild?.textContent).toBe('1.1. Primary Contact');
        expect(q11Btn.querySelector('small')?.textContent).toBe('Section 1: Oversight');

        // Clicking a missing required item jumps to & touches it -> promoted into toFix and Section 1 badge!
        act(() => yearOneBtn.click());
        expect(summary.textContent).toContain('3 to fix');
        expect(summary.textContent).toContain('3 required');
        expect(host.querySelectorAll('.formspec-workspace__findings > ul > li[data-severity="error"]')).toHaveLength(3);
        expect(host.querySelector('.formspec-workspace__findings > ul')?.textContent).toContain('8.1a. Planned Visits — Year One');
        expect(navItems[0].querySelector('.formspec-workspace__section-badge--fix')?.textContent).toBe('1');
        expect(navItems[1].querySelector('.formspec-workspace__section-badge--fix')?.textContent).toBe('2');

        // Triggering submit surfaces all remaining required errors into toFix (shape errors ranked first).
        const root = host.querySelector<WalkBridgeElement>('[data-formspec-render-root]')!;
        act(() => { root.submit?.({ emitEvent: false }); });
        const allErrorCards = Array.from(host.querySelectorAll<HTMLLIElement>('.formspec-workspace__findings > ul > li[data-severity="error"]'));
        expect(allErrorCards).toHaveLength(6);
        expect(findingsAside.querySelector('.formspec-workspace__findings-summary')?.textContent).toContain('6 to fix');
        expect(findingsAside.querySelector('.formspec-workspace__required-disclosure')).toBeNull();
        // Shape errors stay at the top ahead of required errors.
        expect(allErrorCards[0].textContent).toContain('exceeds allocation');
        expect(allErrorCards[1].textContent).toContain('at least 100');
    });

    it('indexes parent group titles, 0-row repeatable groups, descriptions, and hints in SEARCH QUESTIONS', () => {
        const def: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:search-indexing',
            version: '1.0.0',
            title: 'Grant Filing',
            formPresentation: { pageMode: 'workspace' },
            items: [
                {
                    key: 'secOverview',
                    type: 'group',
                    label: 'Section 1: Overview',
                    children: [
                        {
                            key: 'hearing',
                            type: 'group',
                            label: '4.1. Public Hearing',
                            children: [
                                {
                                    key: 'hearingDate',
                                    type: 'field',
                                    dataType: 'date',
                                    label: 'Event Date',
                                    description: 'Confirm the official audit calendar date.',
                                    hint: 'Reconcile with Line D on the quarterly financial report.',
                                } as any,
                            ],
                        },
                    ],
                },
                {
                    key: 'secAllocation',
                    type: 'group',
                    label: 'Section 2: Distribution',
                    children: [
                        {
                            key: 'plannedAllocations',
                            type: 'group',
                            label: '7.2. Planned Allocation',
                            repeatable: true,
                            minRepeat: 0,
                            children: [
                                { key: 'recipient', type: 'field', dataType: 'string', label: 'Recipient' },
                                { key: 'amount', type: 'field', dataType: 'money', label: 'Amount' },
                            ],
                        },
                    ],
                },
            ],
        };

        const engine = createFormEngine(def);
        const host = actRender(<FormspecForm engine={engine} />);
        const searchInput = host.querySelector<HTMLInputElement>('input[type="search"]')!;
        const search = (q: string) => {
            act(() => {
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(searchInput, q);
                searchInput.dispatchEvent(new Event('input', { bubbles: true }));
            });
            return Array.from(host.querySelectorAll<HTMLButtonElement>('.formspec-workspace__search-results button'));
        };

        // 0-row repeatable group is indexed and jumpable by its title.
        const allocResults = search('allocation');
        expect(allocResults.length).toBeGreaterThanOrEqual(1);
        expect(allocResults[0].textContent).toContain('7.2. Planned Allocation');
        act(() => allocResults[0].click());
        expect(host.querySelector('[data-repeat-path="secAllocation.plannedAllocations"]')).not.toBeNull();

        // Parent group title indexes both the group and its child with parent context in <small>.
        const hearingResults = search('hearing');
        expect(hearingResults.some(b => b.textContent?.includes('4.1. Public Hearing'))).toBe(true);
        const dateMatch = hearingResults.find(b => b.textContent?.includes('Event Date'));
        expect(dateMatch).toBeDefined();
        expect(dateMatch?.querySelector('small')?.textContent).toContain('4.1. Public Hearing');

        // Description and hint are indexed.
        expect(search('audit').some(b => b.textContent?.includes('Event Date'))).toBe(true);
        expect(search('Line D').some(b => b.textContent?.includes('Event Date'))).toBe(true);
    });

    it('formats MoneyInput with thousands commas and currency decimals when blurred or readonly, switches to raw on focus, and strips commas on paste', () => {
        const def: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:money-formatting',
            version: '1.0.0',
            title: 'Financial Summary',
            items: [
                { key: 'grantTotal', type: 'field', dataType: 'money', label: 'Grant Total' },
                { key: 'computedTotal', type: 'field', dataType: 'money', label: 'Computed Total' },
            ],
            binds: [
                { path: 'computedTotal', readonly: 'true' },
            ],
        };

        const engine = createFormEngine(def);
        act(() => {
            engine.setValue('grantTotal', { amount: '1391000', currency: 'USD' });
            engine.setValue('computedTotal', { amount: '140000.75', currency: 'USD' });
        });

        const host = actRender(<FormspecForm engine={engine} />);
        const editable = host.querySelector<HTMLInputElement>('[data-name="grantTotal"] input.formspec-money-amount')!;
        const readonly = host.querySelector<HTMLInputElement>('[data-name="computedTotal"] input.formspec-money-amount')!;

        // Initial blurred and readOnly states display comma-formatted currency amounts.
        expect(editable.value).toBe('1,391,000.00');
        expect(readonly.value).toBe('140,000.75');

        // Focus switches smoothly to raw canonical number string.
        act(() => { editable.focus(); });
        expect(editable.value).toBe('1391000');

        // Pasting formatted currency strips commas/symbol before storing canonical value in the engine.
        act(() => { setControlValue(editable, '$1,620,000.50'); });
        expect(engine.getResponse().data.grantTotal).toEqual({ amount: '1620000.5', currency: 'USD' });

        // Blur re-applies formatted currency display without mutating the engine.
        act(() => { editable.blur(); });
        expect(editable.value).toBe('1,620,000.50');
        expect(engine.getResponse().data.grantTotal).toEqual({ amount: '1620000.5', currency: 'USD' });
    });

    it('formats currency-prefixed decimal/integer NumberInput fields on blur and readonly calculated totals while keeping plain integers ungrouped', () => {
        const def: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:currency-prefixed-number',
            version: '1.0.0',
            title: 'Budget Schedule',
            items: [
                { key: 'directCost', type: 'field', dataType: 'decimal', label: 'Direct Cost', prefix: '$' } as any,
                { key: 'indirectCost', type: 'field', dataType: 'decimal', label: 'Indirect Cost', prefix: '$' } as any,
                { key: 'totalCost', type: 'field', dataType: 'decimal', label: 'Total Cost', prefix: '$' } as any,
                { key: 'euroBudget', type: 'field', dataType: 'decimal', label: 'Euro Budget', prefix: '€' } as any,
                { key: 'yenBudget', type: 'field', dataType: 'integer', label: 'Yen Budget', prefix: '¥' } as any,
                { key: 'reportingYear', type: 'field', dataType: 'integer', label: 'Reporting Year' },
            ],
            binds: [
                { path: 'totalCost', readonly: 'true', calculate: '$directCost + $indirectCost' },
            ],
        };

        const engine = createFormEngine(def);
        act(() => {
            engine.setValue('directCost', '1391000');
            engine.setValue('indirectCost', '100000.5');
            engine.setValue('euroBudget', '140000.75');
            engine.setValue('yenBudget', 250000);
            engine.setValue('reportingYear', 2025);
        });

        const host = actRender(<FormspecForm engine={engine} />);
        const directInput = host.querySelector<HTMLInputElement>('[data-name="directCost"] input')!;
        const indirectInput = host.querySelector<HTMLInputElement>('[data-name="indirectCost"] input')!;
        const totalInput = host.querySelector<HTMLInputElement>('[data-name="totalCost"] input')!;
        const euroInput = host.querySelector<HTMLInputElement>('[data-name="euroBudget"] input')!;
        const yenInput = host.querySelector<HTMLInputElement>('[data-name="yenBudget"] input')!;
        const yearInput = host.querySelector<HTMLInputElement>('[data-name="reportingYear"] input')!;

        // Currency-prefixed decimals & integers use text + inputMode="decimal" and format when blurred/readonly.
        expect(directInput.type).toBe('text');
        expect(directInput.getAttribute('inputmode')).toBe('decimal');
        expect(directInput.value).toBe('1,391,000.00');
        expect(indirectInput.value).toBe('100,000.50');
        expect(totalInput.readOnly).toBe(true);
        expect(totalInput.value).toBe('1,491,000.50');
        expect(euroInput.value).toBe('140,000.75');
        expect(yenInput.value).toBe('250,000');

        // Plain integer (no currency prefix) stays ungrouped numeric input.
        expect(yearInput.type).toBe('number');
        expect(yearInput.value).toBe('2025');

        // Focus switches to raw canonical number; pasting formatted currency strips commas/symbol cleanly.
        act(() => { directInput.focus(); });
        expect(directInput.value).toBe('1391000');

        act(() => { setControlValue(directInput, '$1,520,000.25'); });
        expect(String(engine.getResponse().data.directCost)).toBe('1520000.25');

        act(() => { directInput.blur(); });
        expect(directInput.value).toBe('1,520,000.25');
        // Calculated readonly total recomputes and stays comma-formatted!
        expect(totalInput.value).toBe('1,620,000.75');
    });

    it('preserves decimal points and intermediate zeros during per-keystroke typing in both currency-prefixed NumberInput and MoneyInput', async () => {
        const user = userEvent.setup();
        const def: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:currency-keystroke-typing',
            version: '1.0.0',
            title: 'Keystroke Entry',
            items: [
                { key: 'decimalAmount', type: 'field', dataType: 'decimal', label: 'Decimal Amount', prefix: '$' } as any,
                { key: 'moneyAmount', type: 'field', dataType: 'money', label: 'Money Amount' },
                { key: 'trailingZeroCase', type: 'field', dataType: 'decimal', label: 'Exact Cents', prefix: '$' } as any,
            ],
        };

        const engine = createFormEngine(def);
        const host = actRender(<FormspecForm engine={engine} />);
        const decInput = host.querySelector<HTMLInputElement>('[data-name="decimalAmount"] input')!;
        const moneyInput = host.querySelector<HTMLInputElement>('[data-name="moneyAmount"] input.formspec-money-amount')!;
        const centsInput = host.querySelector<HTMLInputElement>('[data-name="trailingZeroCase"] input')!;

        // 1. Type "1234.56" key by key into `$`-prefixed decimal NumberInput.
        await act(async () => {
            await user.type(decInput, '1234.56');
        });
        expect(decInput.value).toBe('1234.56');
        expect(String(engine.getResponse().data.decimalAmount)).toBe('1234.56');
        await act(async () => {
            await user.tab();
        });
        expect(decInput.value).toBe('1,234.56');

        // 2. Clear and type "140000.75" key by key into `$`-prefixed decimal NumberInput.
        await act(async () => {
            await user.clear(decInput);
            await user.type(decInput, '140000.75');
        });
        expect(decInput.value).toBe('140000.75');
        expect(String(engine.getResponse().data.decimalAmount)).toBe('140000.75');
        await act(async () => {
            await user.tab();
        });
        expect(decInput.value).toBe('140,000.75');

        // 3. Type "1234.56" key by key into MoneyInput.
        await act(async () => {
            await user.type(moneyInput, '1234.56');
        });
        expect(moneyInput.value).toBe('1234.56');
        expect(engine.getResponse().data.moneyAmount).toEqual({ amount: '1234.56', currency: 'USD' });
        await act(async () => {
            await user.tab();
        });
        expect(moneyInput.value).toBe('1,234.56');

        // 4. Type "100.05" key by key (intermediate "100.0" canonicalizes to 100 in engine without eating ".0").
        await act(async () => {
            await user.type(centsInput, '100.05');
        });
        expect(centsInput.value).toBe('100.05');
        expect(String(engine.getResponse().data.trailingZeroCase)).toBe('100.05');
        await act(async () => {
            await user.tab();
        });
        expect(centsInput.value).toBe('100.05');
    });

    it('wraps long read-only string values unclipped while keeping the native focusable readOnly input', () => {
        const longOrgName = 'Northern Valley Regional Community Opportunity Partnership Incorporated';
        const def: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:readonly-wrap',
            version: '1.0.0',
            title: 'Organization Record',
            items: [
                { key: 'orgName', type: 'field', dataType: 'string', label: 'Organization Name' },
                { key: 'shortCode', type: 'field', dataType: 'string', label: 'Code' },
            ],
            binds: [
                { path: 'orgName', readonly: 'true' },
                { path: 'shortCode', readonly: 'true' },
            ],
        };

        const engine = createFormEngine(def);
        act(() => {
            engine.setValue('orgName', longOrgName);
            engine.setValue('shortCode', 'ORG-01');
        });
        const host = actRender(<FormspecForm engine={engine} />);

        const wrapped = host.querySelector<HTMLElement>('[data-name="orgName"] .formspec-readonly-text-wrap[data-readonly-wrapped="true"]');
        expect(wrapped).not.toBeNull();
        expect(wrapped!.querySelector('.formspec-readonly-text-value')?.textContent).toBe(longOrgName);
        const orgInput = host.querySelector<HTMLInputElement>('[data-name="orgName"] input')!;
        expect(orgInput.readOnly).toBe(true);
        expect(orgInput.value).toBe(longOrgName);
        expect(orgInput.title).toBe(longOrgName);

        // Short codes stay a direct <input> without unnecessary wrapping.
        expect(host.querySelector('[data-name="shortCode"] .formspec-readonly-text-wrap')).toBeNull();
        expect(host.querySelector<HTMLInputElement>('[data-name="shortCode"] input')?.title).toBe('ORG-01');
    });

    it('enforces auto-grid warning order, sticky jump measurement/offset, tabular money numbers, and @media print rules', () => {
        const layoutDist = path.resolve(__dirname, '../../formspec-layout/dist');
        const defaultCss = fs.readFileSync(path.join(layoutDist, 'formspec-default.css'), 'utf8');
        const layoutCss = fs.readFileSync(path.join(layoutDist, 'formspec-layout.css'), 'utf8');

        // Auto-grid warning row split fix: fields stay order: 0 and inline warnings span full width at order: 10.
        expect(layoutCss).toMatch(/\.formspec-auto-grid\s*>\s*\.formspec-warning-explanation[\s\S]*?grid-column:\s*1\s*\/\s*-1[\s\S]*?order:\s*10/);
        // Updated sticky scroll-margin-top default.
        expect(defaultCss).toContain('calc(var(--formspec-sticky-offset, 8.5rem) + 1.25rem)');
        // Tabular figures on money inputs.
        expect(defaultCss).toMatch(/\.formspec-money\s+\.formspec-input[\s\S]*?font-variant-numeric:\s*tabular-nums/);
        // Clean @media print rules hiding navigation/search chrome.
        expect(layoutCss).toContain('@media print');
        expect(defaultCss).toContain('@media print');
        expect(defaultCss).toMatch(/@media print\s*\{[\s\S]*?\.formspec-workspace__navigation[\s\S]*?display:\s*none\s*!important/);

        // Dynamic sticky chrome measurement writes --formspec-sticky-offset onto workspace container.
        const header = document.createElement('header');
        header.style.position = 'sticky';
        header.getBoundingClientRect = () => ({ top: 0, bottom: 118, left: 0, right: 1200, width: 1200, height: 118, x: 0, y: 0, toJSON: () => ({}) });
        const container = document.createElement('div');
        document.body.append(header, container);
        try {
            Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true });
            Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true });
            expect(measureStickyTopOffset(container)).toBe(118);
            syncStickyOffsetVar(container);
            expect(container.style.getPropertyValue('--formspec-sticky-offset')).toBe('118px');
        } finally {
            header.remove();
            container.remove();
        }
    });

    it('keeps blank-workspace completeness shapes out of Findings and inline errors, and isolates red emphasis per touched finding/section', () => {
        const def: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:blank-workspace-findings-gating',
            version: '1.0.0',
            title: 'Multi-Section Completeness',
            formPresentation: { pageMode: 'workspace' },
            items: [
                {
                    key: 'secCover',
                    type: 'group',
                    label: 'Section 1: Cover',
                    children: [
                        { key: 'orgName', type: 'field', dataType: 'string', label: 'Organization Name' },
                    ],
                },
                {
                    key: 'secDocs',
                    type: 'group',
                    label: 'Section 2: Documentation',
                    children: [
                        {
                            key: 'evidence',
                            type: 'group',
                            label: '2.1. Supporting Documentation',
                            children: [
                                { key: 'attachment', type: 'field', dataType: 'string', label: 'Attachment' },
                                { key: 'link', type: 'field', dataType: 'string', label: 'URL' },
                            ],
                        },
                    ],
                },
                {
                    key: 'secBudget',
                    type: 'group',
                    label: 'Section 3: Budget',
                    children: [
                        { key: 'allocated', type: 'field', dataType: 'integer', label: 'Allocated' },
                        { key: 'spent', type: 'field', dataType: 'integer', label: 'Spent' },
                    ],
                },
            ],
            binds: [
                { path: 'secCover.orgName', required: 'true' },
            ],
            shapes: [
                {
                    id: 'evidenceRequired',
                    target: 'secDocs.evidence',
                    severity: 'error',
                    code: 'EVIDENCE_REQUIRED',
                    constraint: 'present($secDocs.evidence.attachment) or present($secDocs.evidence.link)',
                    message: 'Provide an attachment or link.',
                },
                {
                    id: 'spentCap',
                    target: 'secBudget.spent',
                    severity: 'error',
                    code: 'SPENT_CAP',
                    constraint: 'not(present($secBudget.spent)) or $secBudget.spent <= $secBudget.allocated',
                    message: 'Spent cannot exceed allocated.',
                },
            ],
        };

        // 1. Blank untouched workspace: 0 active findings, no red badges, no inline group error banners.
        const blankEngine = createFormEngine(def);
        const blankHost = actRender(<FormspecForm engine={blankEngine} />);
        const findingsAside = blankHost.querySelector<HTMLElement>('.formspec-workspace__findings')!;
        expect(findingsAside.querySelector('.formspec-workspace__section-badge--fix')).toBeNull();
        expect(blankHost.querySelectorAll('.formspec-workspace__findings > ul > li')).toHaveLength(0);
        // Navigate to Section 2: blank untouched group must not render inline red error banner.
        act(() => {
            blankHost.querySelector<HTMLButtonElement>('button[data-formspec-section="secDocs"]')!.click();
        });
        expect(blankHost.querySelector('.formspec-group-errors')).toBeNull();
        expect(blankHost.querySelector('[data-group-path="secDocs.evidence"]')?.getAttribute('data-invalid')).toBeNull();

        // Blurring a child field inside Section 2 surfaces ONLY Section 2's group shape error.
        const linkInput = blankHost.querySelector<HTMLInputElement>('[data-name="secDocs.evidence.link"] input')!;
        act(() => { linkInput.focus(); linkInput.blur(); });
        expect(blankHost.querySelector('.formspec-group-errors')?.textContent).toContain('Provide an attachment or link.');
        expect(findingsAside.querySelector('.formspec-workspace__section-badge--fix')?.textContent?.trim()).toBe('1 to fix');
        expect(findingsAside.querySelector('.formspec-workspace__section-badge--fix')?.getAttribute('data-untouched')).toBeNull();

        // 2. Prefilled error in Section 3 stays neutral when touching Section 1; only Section 1 turns red!
        const partialEngine = createFormEngine(def);
        act(() => {
            partialEngine.setValue('secBudget.allocated', 50);
            partialEngine.setValue('secBudget.spent', 90);
        });
        const partialHost = actRender(<FormspecForm engine={partialEngine} />);
        const budgetNav = partialHost.querySelector('button[data-formspec-section="secBudget"]')!.parentElement!;
        const coverNav = partialHost.querySelector('button[data-formspec-section="secCover"]')!.parentElement!;
        // Before touching anything: Section 3's prefilled error badge & card are marked untouched (neutral).
        expect(budgetNav.querySelector('.formspec-workspace__section-badge--fix')?.getAttribute('data-untouched')).toBe('true');
        expect(partialHost.querySelector('.formspec-workspace__findings > ul > li[data-severity="error"]')?.getAttribute('data-finding-untouched')).toBe('true');

        // Blur blank required field in Section 1 -> Section 1 turns red, Section 3 stays untouched/neutral!
        const orgInput = partialHost.querySelector<HTMLInputElement>('[data-name="secCover.orgName"] input')!;
        act(() => { orgInput.focus(); orgInput.blur(); });
        expect(coverNav.querySelector('.formspec-workspace__section-badge--fix')?.getAttribute('data-untouched')).toBeNull();
        expect(budgetNav.querySelector('.formspec-workspace__section-badge--fix')?.getAttribute('data-untouched')).toBe('true');
        const cards = Array.from(partialHost.querySelectorAll<HTMLLIElement>('.formspec-workspace__findings > ul > li[data-severity="error"]'));
        const coverCard = cards.find(li => li.textContent?.includes('Organization Name'))!;
        const budgetCard = cards.find(li => li.textContent?.includes('Spent cannot exceed allocated.'))!;
        expect(coverCard.getAttribute('data-finding-untouched')).toBeNull();
        expect(budgetCard.getAttribute('data-finding-untouched')).toBe('true');

        // Submit surfaces everything and removes untouched attenuation everywhere.
        const root = partialHost.querySelector<WalkBridgeElement>('[data-formspec-render-root]')!;
        act(() => { root.submit?.({ emitEvent: false }); });
        expect(budgetNav.querySelector('.formspec-workspace__section-badge--fix')?.getAttribute('data-untouched')).toBeNull();
        expect(partialHost.querySelectorAll('.formspec-workspace__findings > ul > li[data-finding-untouched="true"]')).toHaveLength(0);
        expect(partialHost.querySelectorAll('.formspec-workspace__findings > ul > li[data-severity="error"]')).toHaveLength(3);
    });

    it('includes full nested parent group and repeat-row breadcrumbs in workspace findings and required disclosures', () => {
        const def: FormDefinition = {
            $formspec: '1.0',
            url: 'urn:test:nested-breadcrumbs',
            version: '1.0.0',
            title: 'Subrecipient Report',
            formPresentation: { pageMode: 'workspace' },
            items: [
                {
                    key: 'secGrant',
                    type: 'group',
                    label: 'Section 1: Grants',
                    children: [
                        {
                            key: 'partA',
                            type: 'group',
                            label: 'Part A: Subrecipients',
                            children: [
                                {
                                    key: 'agencies',
                                    type: 'group',
                                    label: 'Agencies',
                                    repeatable: true,
                                    minRepeat: 2,
                                    children: [
                                        {
                                            key: 'sites',
                                            type: 'group',
                                            label: 'Sites',
                                            repeatable: true,
                                            minRepeat: 1,
                                            children: [
                                                { key: 'q1', type: 'field', dataType: 'string', label: '1.1. Site Name' },
                                                { key: 'amount', type: 'field', dataType: 'integer', label: 'Award Amount' },
                                            ],
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
            ],
            binds: [
                { path: 'secGrant.partA.agencies[*].sites[*].q1', required: 'true' },
                {
                    path: 'secGrant.partA.agencies[*].sites[*].amount',
                    constraint: '$ > 0',
                    constraintMessage: 'Award amount must be positive.',
                },
            ],
            shapes: [
                {
                    id: 'siteCheck',
                    target: 'secGrant.partA.agencies[*].sites[*]',
                    severity: 'warning',
                    constraint: '$.amount > 100',
                    message: 'Confirm small site award.',
                },
            ],
        };

        const engine = createFormEngine(def);
        act(() => {
            engine.setValue('secGrant.partA.agencies[0].sites[0].q1', 'North Hub');
            engine.setValue('secGrant.partA.agencies[0].sites[0].amount', 500);
            engine.setValue('secGrant.partA.agencies[1].sites[0].amount', 0);
        });

        const host = actRender(<FormspecForm engine={engine} />);
        const findingsAside = host.querySelector<HTMLElement>('.formspec-workspace__findings')!;

        // Active field error & group warning include nested group + both repeat rows (section root stays in <small>).
        const activeText = host.querySelector('.formspec-workspace__findings > ul')?.textContent ?? '';
        expect(activeText).toContain('Part A: Subrecipients › Agencies 2 › Sites 1 — Award Amount');
        expect(activeText).toContain('Part A: Subrecipients › Agencies 2 › Sites 1: Confirm small site award.');

        // Untouched required disclosure also includes nested group + repeat rows even on numbered leaf labels.
        const disclosureText = findingsAside.querySelector('.formspec-workspace__required-disclosure')?.textContent ?? '';
        expect(disclosureText).toContain('Part A: Subrecipients › Agencies 2 › Sites 1 — 1.1. Site Name');
    });
});
