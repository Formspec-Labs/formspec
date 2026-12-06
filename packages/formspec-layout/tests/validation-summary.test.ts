/** @filedesc The shared ValidationSummary reader: gate, selection, dedupe, wording and links, with no DOM. */
import { describe, it, expect } from 'vitest';
import {
    dedupeSeverityPrefix,
    readValidationSummaryRows,
    stripSeverityPrefix,
    type ValidationSummarySource,
} from '../src/validation-summary.js';
import { formatContextualFindingLabel } from '../src/finding-label.js';
import { UI_STRINGS, fillUiParams } from '../src/ui-strings.js';

const required = (path: string, message = `${path} is required`) =>
    ({ path, severity: 'error', message, source: 'bind', constraintKind: 'required' }) as any;
const shape = (message: string) =>
    ({ path: '', severity: 'error', message, source: 'shape', constraintKind: 'shape' }) as any;

function source(over: Partial<ValidationSummarySource> = {}): ValidationSummarySource {
    return {
        submitted: null,
        touched: false,
        live: () => [],
        message: (r) => r.message ?? '',
        field: (path) => ({ label: `Label of ${path}`, controlId: `field-${path.replace(/[.[\]]+/g, '-')}` }),
        chrome: (key, params) => fillUiParams(UI_STRINGS[key], params),
        ...over,
    };
}

describe('readValidationSummaryRows', () => {
    it('reads the latest submit for source: submit, and nothing before one', () => {
        expect(readValidationSummaryRows({ source: 'submit' }, source(), { showFieldErrorsByDefault: true })).toEqual([]);
        const rows = readValidationSummaryRows({ source: 'submit' }, source({ submitted: [required('name')] }), { showFieldErrorsByDefault: true });
        expect(rows.map((r) => r.path)).toEqual(['name']);
    });

    it('opens a continuous live summary on the first touch, a submit-mode one only on a submit', () => {
        const live = () => [required('name')];
        expect(readValidationSummaryRows({ source: 'live' }, source({ live }), { showFieldErrorsByDefault: true })).toEqual([]);
        expect(readValidationSummaryRows({ source: 'live' }, source({ live, touched: true }), { showFieldErrorsByDefault: true })).toHaveLength(1);
        expect(readValidationSummaryRows({ source: 'live', mode: 'submit' }, source({ live, touched: true }), { showFieldErrorsByDefault: true })).toEqual([]);
        expect(readValidationSummaryRows({ source: 'live', mode: 'submit' }, source({ live, submitted: [required('age')] }), { showFieldErrorsByDefault: true })
            .map((r) => r.path)).toEqual(['age']);
    });

    it("lists field findings by the renderer's default, and only form-level ones when it says not to", () => {
        const s = source({ submitted: [required('name'), shape('Total must match the award')] });
        expect(readValidationSummaryRows({ source: 'submit' }, s, { showFieldErrorsByDefault: true }).map((r) => r.path)).toEqual(['name', '']);
        expect(readValidationSummaryRows({ source: 'submit' }, s, { showFieldErrorsByDefault: false }).map((r) => r.path)).toEqual(['']);
        expect(readValidationSummaryRows({ source: 'submit', showFieldErrors: true }, s, { showFieldErrorsByDefault: false })).toHaveLength(2);
    });

    it('shows one finding once, unless the component asks for every one', () => {
        const s = source({ submitted: [required('name'), required('name')] });
        expect(readValidationSummaryRows({ source: 'submit' }, s, { showFieldErrorsByDefault: true })).toHaveLength(1);
        expect(readValidationSummaryRows({ source: 'submit', dedupe: false }, s, { showFieldErrorsByDefault: true })).toHaveLength(2);
    });

    it("words a field row through $ui.validationSummary.row with the field's live label, a form-level row as its message", () => {
        const rows = readValidationSummaryRows(
            { source: 'submit' },
            source({ submitted: [required('name'), shape('Total must match the award')], chrome: (key, params) => fillUiParams(key === 'validationSummary.row' ? '{{$message}} ({{$label}})' : UI_STRINGS[key], params) }),
            { showFieldErrorsByDefault: true },
        );
        expect(rows[0]).toMatchObject({ label: 'Label of name', text: 'name is required (Label of name)', formLevel: false });
        expect(rows[1]).toMatchObject({ label: null, text: 'Total must match the award', formLevel: true, jumpHref: null });
    });

    it('links a row to its control when the component asks for jump links and the field can take the jump', () => {
        const s = source({ submitted: [required('rows[1].amount')] });
        expect(readValidationSummaryRows({ source: 'submit' }, s, { showFieldErrorsByDefault: true })[0]).toMatchObject({ jumpPath: null, jumpHref: null });
        expect(readValidationSummaryRows({ source: 'submit', jumpLinks: true }, s, { showFieldErrorsByDefault: true })[0])
            .toMatchObject({ jumpPath: 'rows[1].amount', jumpHref: '#field-rows-1-amount' });
        // A renderer that knows the field is not on the page right now says so.
        expect(readValidationSummaryRows({ source: 'submit', jumpLinks: true }, source({ ...s, jumpable: () => false }), { showFieldErrorsByDefault: true })[0])
            .toMatchObject({ jumpPath: null, jumpHref: null });
    });

    it('names a finding by its source when it has one, and falls back to the path as its label', () => {
        const rows = readValidationSummaryRows(
            { source: 'submit', jumpLinks: true },
            source({ submitted: [{ ...required('ignored'), sourceId: 'rows[0].name' }], field: () => null }),
            { showFieldErrorsByDefault: true },
        );
        expect(rows[0]).toMatchObject({ path: 'rows[0].name', label: 'rows.name', jumpHref: null });
    });

    it('strips trailing colons from field labels so rows never render double colons', () => {
        const rows = readValidationSummaryRows(
            { source: 'submit' },
            source({
                submitted: [required('submissionType', 'Required')],
                field: () => ({ label: 'Type of Submission:', controlId: 'field-submissionType' }),
            }),
            { showFieldErrorsByDefault: true },
        );
        expect(rows[0]).toMatchObject({ label: 'Type of Submission', text: 'Type of Submission: Required' });
    });

    it('strips redundant severity prefixes from field messages in row text while preserving raw message', () => {
        const rows = readValidationSummaryRows(
            { source: 'submit' },
            source({
                submitted: [{ path: 'section_b.srv_2', severity: 'warning', message: 'WARNING: Check totals', source: 'shape', constraintKind: 'shape' } as any],
                field: () => ({ label: 'SRV 2. Economic Security:', controlId: null }),
            }),
            { showFieldErrorsByDefault: true },
        );
        expect(rows[0]).toMatchObject({
            label: 'SRV 2. Economic Security',
            message: 'WARNING: Check totals',
            text: 'SRV 2. Economic Security: Check totals',
        });
    });

    it('deduplicates doubled severity prefixes on form-level summary rows and helpers', () => {
        expect(stripSeverityPrefix('Warning: WARNING: Check totals')).toBe('Check totals');
        expect(stripSeverityPrefix('Error: ERROR - Missing value')).toBe('Missing value');
        expect(dedupeSeverityPrefix('Warning: WARNING: Check totals')).toBe('Warning: Check totals');
        expect(dedupeSeverityPrefix('Error: ERROR: Missing value')).toBe('Error: Missing value');
        expect(dedupeSeverityPrefix('Total must match the award')).toBe('Total must match the award');

        const rows = readValidationSummaryRows(
            { source: 'submit' },
            source({
                submitted: [
                    { path: '', severity: 'warning', message: 'Warning: WARNING: Values differ from baseline', source: 'shape', constraintKind: 'shape' } as any,
                    { path: '', severity: 'error', message: 'Error: ERROR: Totals do not reconcile', source: 'shape', constraintKind: 'shape' } as any,
                ],
            }),
            { showFieldErrorsByDefault: true },
        );
        expect(rows[0]).toMatchObject({ label: null, formLevel: true, text: 'Warning: Values differ from baseline' });
        expect(rows[1]).toMatchObject({ label: null, formLevel: true, text: 'Error: Totals do not reconcile' });
    });
});

describe('formatContextualFindingLabel', () => {
    const labels: Record<string, string> = {
        details: 'Details',
        'details.offices': 'Offices',
        'details.offices.staff': 'Staff',
        secMonitoring: 'Section 1: Oversight',
        'secMonitoring.partA': 'Part A: Reviews',
        'secMonitoring.partA.visits': '8.1a. Planned Visits',
        rows: 'Row',
    };
    const chrome = (key: keyof typeof UI_STRINGS, params?: Record<string, string | number>) =>
        fillUiParams(UI_STRINGS[key], params);

    it('includes full nested groups and 1-based repeat row numbers for leaf fields', () => {
        expect(formatContextualFindingLabel({
            path: 'details.offices[1].staff[0].email',
            leafLabel: 'Work email:',
            groupLabel: (p) => labels[p],
            chrome,
        })).toBe('Details › Offices 2 › Staff 1 — Work email');

        expect(formatContextualFindingLabel({
            path: 'rows[1].rowName',
            leafLabel: 'Row name',
            groupLabel: (p) => labels[p],
            chrome,
        })).toBe('Row 2 — Row name');
    });

    it('omits excluded non-repeat section roots while keeping all nested groups and repeat rows', () => {
        expect(formatContextualFindingLabel({
            path: 'details.offices[1].staff[0].email',
            leafLabel: 'Work email',
            groupLabel: (p) => labels[p],
            chrome,
            excludeAncestors: new Set(['details']),
        })).toBe('Offices 2 › Staff 1 — Work email');

        expect(formatContextualFindingLabel({
            path: 'secMonitoring.partA.visits.yearOne',
            leafLabel: 'Year One',
            groupLabel: (p) => labels[p],
            chrome,
            excludeAncestors: new Set(['secMonitoring']),
        })).toBe('Part A: Reviews › 8.1a. Planned Visits — Year One');

        // Numbered leaf inside a repeat row keeps the repeat row number.
        expect(formatContextualFindingLabel({
            path: 'details.offices[1].code',
            leafLabel: '1.1. Office Code',
            groupLabel: (p) => labels[p],
            chrome,
            excludeAncestors: new Set(['details']),
        })).toBe('Offices 2 — 1.1. Office Code');
    });

    it('includes outer parent breadcrumbs for group and repeat-row findings', () => {
        expect(formatContextualFindingLabel({
            path: 'details.offices[1].staff[0]',
            leafLabel: null,
            groupLabel: (p) => labels[p],
            chrome,
            excludeAncestors: new Set(['details']),
        })).toBe('Offices 2 › Staff 1');

        expect(formatContextualFindingLabel({
            path: 'secMonitoring.partA.visits',
            leafLabel: null,
            groupLabel: (p) => labels[p],
            chrome,
        })).toBe('Section 1: Oversight › Part A: Reviews › 8.1a. Planned Visits');
    });
});
