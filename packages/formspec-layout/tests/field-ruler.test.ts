/** @filedesc Field Ruler summaries speak every state, and progress counts bridge to one tick per editable line. */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
    FIELD_RULER_STATE_LABELS,
    FIELD_RULER_TICK_STATES,
    fieldRulerTicksFromProgress,
    summarizeFieldRuler,
    type FieldRulerTick,
    type FieldRulerTickState,
    type ProgressCounts,
} from '../src/index';

const ticks = (...states: FieldRulerTickState[]): FieldRulerTick[] => states.map(state => ({ state }));

function counts(overrides: Partial<ProgressCounts>): ProgressCounts {
    return {
        total: 0, filled: 0, prefilled: 0, missing: 0, missingReadonly: 0, toFix: 0, toCheck: 0,
        followUps: 0, valid: 0, required: 0, requiredFilled: 0, ...overrides,
    };
}

const tally = (list: FieldRulerTick[]) => summarizeFieldRuler(list).counts;

describe('summarizeFieldRuler', () => {
    it('speaks the design-system example', () => {
        const summary = summarizeFieldRuler(ticks('answered', 'carried', 'error', 'answered', 'carried'));
        expect(summary.total).toBe(5);
        expect(summary.label).toBe('5 lines: 2 answered, 2 carried not yet confirmed, 1 needs fixing');
    });

    it('names every state in canonical order, with singular and plural verbs', () => {
        const summary = summarizeFieldRuler(ticks(...[...FIELD_RULER_TICK_STATES].reverse(), 'warning', 'error'));
        expect(summary.label).toBe(
            '9 lines: 1 answered, 1 carried not yet confirmed, 1 required open, 1 optional empty, '
            + '2 need checking, 2 need fixing, 1 skipped',
        );
        expect(summary.counts).toEqual({ answered: 1, carried: 1, open: 1, optional: 1, warning: 2, error: 2, skipped: 1 });
    });

    it('handles one line and no lines', () => {
        expect(summarizeFieldRuler(ticks('open')).label).toBe('1 line: 1 required open');
        expect(summarizeFieldRuler([])).toMatchObject({ total: 0, label: 'No lines' });
    });

    it('has a legend label for each of the seven states', () => {
        expect(FIELD_RULER_TICK_STATES).toHaveLength(7);
        expect(Object.keys(FIELD_RULER_STATE_LABELS).sort()).toEqual([...FIELD_RULER_TICK_STATES].sort());
    });
});

describe('fieldRulerTicksFromProgress', () => {
    it('splits editable lines into answered, required-open and optional-empty', () => {
        const list = fieldRulerTicksFromProgress(counts({ total: 6, filled: 3, missing: 2, required: 4, requiredFilled: 2 }));
        expect(list).toHaveLength(6);
        expect(tally(list)).toMatchObject({ answered: 3, open: 2, optional: 1, error: 0, warning: 0 });
        expect(list.map(t => t.state)).toEqual(['answered', 'answered', 'answered', 'open', 'open', 'optional']);
    });

    it('leaves read-only lines out: they are outside total', () => {
        const list = fieldRulerTicksFromProgress(counts({ total: 2, filled: 1, missing: 2, missingReadonly: 1, prefilled: 3 }));
        expect(tally(list)).toMatchObject({ answered: 1, open: 1, optional: 0 });
    });

    it('turns a surfaced blank required line into one error, not an error plus an open line', () => {
        // At Review every blank required line is both `missing` and `toFix`.
        const list = fieldRulerTicksFromProgress(counts({ total: 3, filled: 1, missing: 2, toFix: 2 }));
        expect(tally(list)).toMatchObject({ answered: 1, open: 0, error: 2 });
    });

    it('draws warnings from answered lines first', () => {
        const list = fieldRulerTicksFromProgress(counts({ total: 4, filled: 2, missing: 1, toCheck: 1 }));
        expect(tally(list)).toMatchObject({ answered: 1, warning: 1, open: 1, optional: 1 });
    });

    it('treats unavailable validation as no findings', () => {
        const list = fieldRulerTicksFromProgress(counts({ total: 2, filled: 1, toFix: null, toCheck: null, valid: null }));
        expect(tally(list)).toMatchObject({ answered: 1, optional: 1, error: 0, warning: 0 });
    });

    it('yields one tick per editable line, and never more flagged ticks than findings or lines', () => {
        const n = fc.nat({ max: 60 });
        fc.assert(fc.property(n, n, n, n, fc.option(n), fc.option(n), (total, filled, missing, missingReadonly, toFix, toCheck) => {
            const list = fieldRulerTicksFromProgress(counts({ total, filled, missing, missingReadonly, toFix, toCheck }));
            expect(list).toHaveLength(total);
            const c = tally(list);
            expect(c.carried + c.skipped).toBe(0);
            expect(c.error).toBeLessThanOrEqual(Math.min(toFix ?? 0, total));
            expect(c.warning).toBeLessThanOrEqual(toCheck ?? 0);
        }));
    });
});
