/** @filedesc Field Ruler states, spoken summaries, and a bridge from aggregate progress counts to ruler ticks. */
import type { ProgressCounts } from './form-progress.js';

/** One line's status. Each state has its own shape in the rendered ruler, so none relies on colour. */
export type FieldRulerTickState = 'answered' | 'carried' | 'open' | 'optional' | 'warning' | 'error' | 'skipped';

export interface FieldRulerTick {
    id?: string;
    state: FieldRulerTickState;
    label?: string;
}

export interface FieldRulerSummary {
    total: number;
    counts: Record<FieldRulerTickState, number>;
    /** Text equivalent for `aria-label`, e.g. `5 lines: 2 answered, 2 carried not yet confirmed, 1 needs fixing`. */
    label: string;
}

/** Canonical order: summaries, legends and aggregate tick runs all list states this way. */
export const FIELD_RULER_TICK_STATES: readonly FieldRulerTickState[] = [
    'answered', 'carried', 'open', 'optional', 'warning', 'error', 'skipped',
];

/** Legend wording per state (sentence case, design-system §4.3). */
export const FIELD_RULER_STATE_LABELS: Readonly<Record<FieldRulerTickState, string>> = {
    answered: 'Answered',
    carried: 'Carried, not yet confirmed',
    open: 'Required, open',
    optional: 'Optional, empty',
    warning: 'Check this',
    error: 'Needs fixing',
    skipped: 'Skipped',
};

const SPOKEN: Record<FieldRulerTickState, (n: number) => string> = {
    answered: () => 'answered',
    carried: () => 'carried not yet confirmed',
    open: () => 'required open',
    optional: () => 'optional empty',
    warning: n => (n === 1 ? 'needs checking' : 'need checking'),
    error: n => (n === 1 ? 'needs fixing' : 'need fixing'),
    skipped: () => 'skipped',
};

function emptyCounts(): Record<FieldRulerTickState, number> {
    return { answered: 0, carried: 0, open: 0, optional: 0, warning: 0, error: 0, skipped: 0 };
}

/** Count ticks per state and phrase them for a screen reader. One pass over `ticks`. */
export function summarizeFieldRuler(ticks: readonly FieldRulerTick[]): FieldRulerSummary {
    const counts = emptyCounts();
    for (const tick of ticks) counts[tick.state]++;
    const total = ticks.length;
    if (total === 0) return { total, counts, label: 'No lines' };
    const parts = FIELD_RULER_TICK_STATES
        .filter(state => counts[state] > 0)
        .map(state => `${counts[state]} ${SPOKEN[state](counts[state])}`);
    return { total, counts, label: `${total} ${total === 1 ? 'line' : 'lines'}: ${parts.join(', ')}` };
}

/**
 * Approximate one tick per editable line from aggregate {@link ProgressCounts}, for hosts that have counts but
 * not per-line state. The counts cannot say which line a finding sits on, so the split is a deliberate guess:
 *
 * - Errors are drawn from required-open lines first: a blank required line that has been surfaced is counted
 *   in both `missing` and `toFix`, and drawing it twice would invent a line. Then from answered, then optional.
 * - Warnings are drawn from answered lines first (a warning is about a value), then optional, then open.
 *
 * The tick count is exact (one per editable line). Error and warning ticks are an upper bound: `toFix` and
 * `toCheck` count findings, not lines, and a finding can be form-level, sit on a read-only line, or share a line
 * with another, so a line can be shown flagged when its finding lives elsewhere. Read-only lines (`prefilled`,
 * `missingReadonly`) are outside `total` and get no tick; carried and skipped never appear, because the counts
 * do not track them. Hosts that know per-line state should pass those ticks instead.
 */
export function fieldRulerTicksFromProgress(counts: ProgressCounts): FieldRulerTick[] {
    const total = Math.max(0, counts.total);
    const pools = {
        answered: clamp(counts.filled, total),
        open: 0,
        optional: 0,
    };
    pools.open = clamp(counts.missing - counts.missingReadonly, total - pools.answered);
    pools.optional = total - pools.answered - pools.open;

    const take = (want: number, order: ReadonlyArray<keyof typeof pools>): number => {
        let taken = 0;
        for (const pool of order) {
            const n = Math.min(pools[pool], want - taken);
            pools[pool] -= n;
            taken += n;
        }
        return taken;
    };
    const error = take(Math.max(0, counts.toFix ?? 0), ['open', 'answered', 'optional']);
    const warning = take(Math.max(0, counts.toCheck ?? 0), ['answered', 'optional', 'open']);

    const tally: Record<FieldRulerTickState, number> = {
        ...emptyCounts(), answered: pools.answered, open: pools.open, optional: pools.optional, warning, error,
    };
    const ticks: FieldRulerTick[] = [];
    for (const state of FIELD_RULER_TICK_STATES) {
        for (let i = 0; i < tally[state]; i++) ticks.push({ state });
    }
    return ticks;
}

function clamp(n: number, max: number): number {
    return Math.min(Math.max(0, n), Math.max(0, max));
}
