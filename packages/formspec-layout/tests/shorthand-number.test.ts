/** @filedesc Shorthand amount parsing reads what it can, keeps what it can't, and round-trips ledger formatting. */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { formatLedgerNumber, ledgerFigure, parseShorthandNumber } from '../src/index';

const valueOf = (raw: string, options?: Parameters<typeof parseShorthandNumber>[1]) => {
    const result = parseShorthandNumber(raw, options);
    return result.ok ? result.value : undefined;
};

describe('parseShorthandNumber', () => {
    it.each([
        ['185000', 185000],
        ['185,000', 185000],
        ['$185,000', 185000],
        ['  $ 185,000  ', 185000],
        ['185 000', 185000],
        ['1 100 000', 1100000],
        ['185,000$', 185000],
        ['650k', 650000],
        ['650K', 650000],
        ['1.1m', 1100000],
        ['1.1M', 1100000],
        ['2b', 2000000000],
        ['.5k', 500],
        ['1.2345k', 1234.5],
        ['1,200.50', 1200.5],
        ['100.', 100],
        ['0', 0],
    ])('reads %j as %d', (raw, expected) => {
        expect(parseShorthandNumber(raw)).toEqual({ ok: true, raw, value: expected });
    });

    it('applies k/m/b by shifting digits, so no float noise appears', () => {
        expect(valueOf('1.1m')).toBe(1_100_000);
        expect(valueOf('0.3m')).toBe(300_000);
        expect(valueOf('2.675k')).toBe(2675);
    });

    it.each([
        ['(1,200)', -1200],
        ['-1200', -1200],
        ['−1200', -1200],
        ['-$1,200', -1200],
        ['$-1,200', -1200],
        ['($1,200)', -1200],
        ['(1.5k)', -1500],
    ])('reads the negative %j', (raw, expected) => {
        expect(valueOf(raw)).toBe(expected);
    });

    it('refuses negatives when the field does not allow them, and keeps the text', () => {
        const result = parseShorthandNumber('(1,200)', { allowNegative: false });
        expect(result).toMatchObject({ ok: false, raw: '(1,200)', empty: false });
        expect(!result.ok && result.hint).toMatch(/without a minus sign/);
        expect(valueOf('-0', { allowNegative: false })).toBe(0);
    });

    it.each([
        'abt 70', '12k3', 'NaN', 'Infinity', '1e3', '1,5', '12,34,567', '$', 'k', '1.2.3', '--5', '-(5)', '5kk',
        // Spaces between digits group in threes, like commas; anything else is two numbers run together.
        '1 5', '12 34k', '100 200 3', '1,234 56',
        // Only horizontal spaces group; a newline or tab inside a figure is two entries.
        '1\n234', '1\t234', '1\r\n234',
        // The mark is stripped once, so a second mark is unreadable text, not decoration.
        '$$5', '5$$', '-$5$', '$-5$', '($5$)',
    ])(
        'refuses the unreadable %j verbatim with plain guidance',
        raw => {
            const result = parseShorthandNumber(raw);
            expect(result.ok).toBe(false);
            if (result.ok) return;
            expect(result.raw).toBe(raw);
            expect(result.empty).toBe(false);
            expect(result.hint).toBe(`Can’t read “${raw.trim()}”. Try 70000 or 70k. Your text is kept.`);
        },
    );

    it('quotes the user text exactly in the hint', () => {
        const result = parseShorthandNumber('abt 70');
        expect(!result.ok && result.hint).toBe('Can’t read “abt 70”. Try 70000 or 70k. Your text is kept.');
    });

    it('reports empty input as empty with no hint', () => {
        expect(parseShorthandNumber('')).toEqual({ ok: false, raw: '', empty: true, hint: '' });
        expect(parseShorthandNumber('   ')).toEqual({ ok: false, raw: '   ', empty: true, hint: '' });
    });

    it.each(['9999999999b', '9007199254740990.7', '0.12345678901234567'])(
        'refuses %j rather than rounding it silently',
        raw => {
            const result = parseShorthandNumber(raw);
            expect(result).toMatchObject({ ok: false, empty: false });
            expect(!result.ok && result.hint).toMatch(/too large or too precise/);
        },
    );

    it('lets ordinary whitespace pad the ends', () => {
        expect(valueOf('\t1,234\n')).toBe(1234);
        expect(valueOf('1\u00A0234')).toBe(1234);
        expect(valueOf('1\u202F234')).toBe(1234);
    });

    it('strips a configured mark at most once', () => {
        expect(valueOf('569X', { currencySymbol: 'X' })).toBe(569);
        expect(valueOf('X569X', { currencySymbol: 'X' })).toBeUndefined();
        expect(valueOf('569XX', { currencySymbol: 'X' })).toBeUndefined();
        expect(valueOf('-X569X', { currencySymbol: 'X' })).toBeUndefined();
    });

    it('honours a configured currency or unit mark', () => {
        expect(valueOf('€1,200', { currencySymbol: '€' })).toBe(1200);
        expect(valueOf('12%', { currencySymbol: '%' })).toBe(12);
        expect(valueOf('£1,200', { currencySymbol: '€' })).toBeUndefined();
        expect(valueOf('CHF 1,200', { currencySymbol: 'CHF' })).toBe(1200);
    });

    it('reads locale grouping and decimal marks, and refuses the other locale’s marks', () => {
        expect(valueOf('1.200,50', { locale: 'de-DE' })).toBe(1200.5);
        expect(valueOf('1,5k', { locale: 'de-DE' })).toBe(1500);
        expect(valueOf('1.5', { locale: 'de-DE' })).toBeUndefined();
        expect(valueOf('1 200,5', { locale: 'fr-FR' })).toBe(1200.5);
        expect(valueOf('1,00,000', { locale: 'en-IN' })).toBe(100000);
        expect(valueOf('100,000', { locale: 'en-IN' })).toBeUndefined();
        expect(valueOf('1’200.5', { locale: 'de-CH' })).toBe(1200.5);
    });
});

describe('formatLedgerNumber', () => {
    it('writes whole units with separators by default', () => {
        expect(formatLedgerNumber(185000)).toBe('185,000');
        expect(formatLedgerNumber(1100000)).toBe('1,100,000');
        expect(formatLedgerNumber(1200.6)).toBe('1,201');
        expect(formatLedgerNumber(-1200)).toBe('-1,200');
    });

    it('writes a fixed number of decimals when asked', () => {
        expect(formatLedgerNumber(1200.5, { decimals: 2 })).toBe('1,200.50');
        expect(formatLedgerNumber(0, { decimals: 2 })).toBe('0.00');
    });

    it('round-trips through the parser for whole and two-decimal figures', () => {
        fc.assert(fc.property(fc.integer({ min: -1e12, max: 1e12 }), n => {
            expect(valueOf(formatLedgerNumber(n))).toBe(n);
            const cents = n / 100;
            expect(valueOf(formatLedgerNumber(cents, { decimals: 2 }))).toBe(cents);
        }));
    });

    it.each(['de-DE', 'en-IN', 'ar-EG', 'de-CH', 'fr-FR', 'es-ES'])('round-trips in %s', locale => {
        fc.assert(fc.property(fc.integer({ min: -1e12, max: 1e12 }), n => {
            expect(valueOf(formatLedgerNumber(n, { locale }), { locale })).toBe(n);
            const cents = n / 100;
            expect(valueOf(formatLedgerNumber(cents, { decimals: 2, locale }), { locale })).toBe(cents);
        }));
    });

    it('ledgerFigure reports the value as displayed, so a second pass changes nothing', () => {
        expect(ledgerFigure(0.49)).toEqual({ value: 0, text: '0' });
        expect(ledgerFigure(-0.4)).toEqual({ value: 0, text: '0' });
        expect(ledgerFigure(1200.5)).toEqual({ value: 1201, text: '1,201' });
        expect(ledgerFigure(1.005, { decimals: 2 }).text).toBe(formatLedgerNumber(1.005, { decimals: 2 }));
        fc.assert(fc.property(fc.double({ min: -1e9, max: 1e9, noNaN: true }), fc.integer({ min: 0, max: 3 }), (n, decimals) => {
            const once = ledgerFigure(n, { decimals });
            expect(valueOf(once.text)).toBe(once.value);
            expect(ledgerFigure(once.value, { decimals })).toEqual(once);
        }));
    });

    it('writes Western digits even where the locale defaults to others', () => {
        expect(formatLedgerNumber(1234, { locale: 'ar-EG' })).toMatch(/^1\D?234$/);
    });
});
