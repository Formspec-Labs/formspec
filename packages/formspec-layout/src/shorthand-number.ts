/** @filedesc Reads typed amounts (commas, currency, accounting negatives, k/m/b) without refusing what it can't. */

export interface ShorthandNumberOptions {
    /** Currency or unit mark to strip before or after the figure. Default `$`. */
    currencySymbol?: string;
    /** BCP 47 locale whose grouping and decimal separators are read. Default `en-US`. */
    locale?: string;
    /** Accept `-1200`, `−1200` and `(1,200)`. Default `true`. */
    allowNegative?: boolean;
}

export type ShorthandNumberResult =
    | { ok: true; raw: string; value: number }
    /** `raw` is the user's text, verbatim; the UI keeps it and shows `hint`. `hint` is empty when `empty`. */
    | { ok: false; raw: string; empty: boolean; hint: string };

export interface FormatLedgerNumberOptions {
    /** Fixed fraction digits. Default 0: whole units. */
    decimals?: number;
    /** BCP 47 locale for separators. Default `en-US`. */
    locale?: string;
}

const DEFAULT_LOCALE = 'en-US';
const SUFFIX_EXPONENT: Record<string, number> = { k: 3, m: 6, b: 9 };
const MINUS = /^[-\u2212]/;
/** Invisible direction marks some locales put around a sign (ar: LRM before `-`); they never change a reading. */
const BIDI_MARKS = /[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/g;
/** Typed and typographic apostrophes are the same grouping mark (de-CH formats `'`, keyboards often give `’`). */
const APOSTROPHES = /['\u2019]/g;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Western digits whatever the locale's default numbering system, so formatted text always parses back. */
const LATN = { numberingSystem: 'latn' } as const;
/** Horizontal spaces only (space, NBSP, narrow NBSP): a newline or tab inside a figure is two entries, not one. */
const H_SPACE_RUN = /[ \u00A0\u202F]+/g;
const DIGIT_SPACE_DIGIT = /(\d)[ \u00A0\u202F]+(?=\d)/g;
/** Stands in for a run of spaces between two digits: a grouping mark, never something to delete. */
const GAP = '\u0001';
/** Beyond this many significant digits a double cannot hold the figure exactly. */
const MAX_SIGNIFICANT_DIGITS = 15;

interface LocaleGrammar {
    /** Non-whitespace grouping mark, or '' when the locale groups with spaces (those arrive as `GAP`). */
    group: string;
    pattern: RegExp;
    /** The locale's own grouping of a whole number: the only grouping the parser accepts. */
    grouping: Intl.NumberFormat;
}
const grammarCache = new Map<string, LocaleGrammar>();

function localeGrammar(locale: string): LocaleGrammar {
    const cached = grammarCache.get(locale);
    if (cached) return cached;
    const parts = new Intl.NumberFormat(locale, LATN).formatToParts(1234567.5);
    const rawGroup = parts.find(p => p.type === 'group')?.value ?? ',';
    const group = /^\s+$/.test(rawGroup) ? '' : rawGroup;
    const d = escapeRegExp(parts.find(p => p.type === 'decimal')?.value ?? '.');
    const sep = group ? `(?:${escapeRegExp(group)}|${GAP})` : GAP;
    const grammar: LocaleGrammar = {
        group,
        pattern: new RegExp(`^(?:(\\d+(?:${sep}\\d+)*)(?:${d}(\\d*))?|${d}(\\d+))([kmb])?$`, 'i'),
        grouping: new Intl.NumberFormat(locale, { ...LATN, useGrouping: true, maximumFractionDigits: 0 }),
    };
    grammarCache.set(locale, grammar);
    return grammar;
}

/** Grouping marks and space runs, all as `GAP`, so typed and formatted grouping compare directly. */
function canonicalGrouping(text: string, group: string): string {
    const spaced = text.replace(/\s+/g, GAP);
    return group ? spaced.split(group).join(GAP) : spaced;
}

function unreadable(raw: string): ShorthandNumberResult {
    return { ok: false, raw, empty: false, hint: `Can’t read “${raw.trim()}”. Try 70000 or 70k. Your text is kept.` };
}

function tooPrecise(raw: string): ShorthandNumberResult {
    return { ok: false, raw, empty: false, hint: 'That number is too large or too precise to keep exactly. Your text is kept.' };
}

/**
 * Parse what a person typed into an amount field. Accepts `185000`, `185,000`, `185 000`, `$185,000`, `650k`,
 * `1.1m`, `(1,200)`, `-1200`. Refuses anything it would have to guess at (`abt 70`, `12k3`, `1 5`, `1,5` in an
 * en locale), so the caller keeps the text exactly as typed and shows `hint`. Grouping, by mark or by spaces,
 * must be exactly the locale's own: a misplaced separator is more likely a decimal mark from another locale or
 * two numbers run together than a typo, and reading it either way would be silent.
 */
export function parseShorthandNumber(raw: string, options: ShorthandNumberOptions = {}): ShorthandNumberResult {
    const { currencySymbol = '$', locale = DEFAULT_LOCALE, allowNegative = true } = options;
    if (raw.trim() === '') return { ok: false, raw, empty: true, hint: '' };
    // Spaces between digits are grouping; anywhere else (around a mark, sign or suffix) they mean nothing.
    // Other whitespace may only pad the ends: inside, a newline or tab is refused rather than read as grouping.
    let s = raw.trim().replace(BIDI_MARKS, '');
    if (/\s/.test(s.replace(H_SPACE_RUN, ''))) return unreadable(raw);
    s = s.replace(DIGIT_SPACE_DIGIT, `$1${GAP}`).replace(H_SPACE_RUN, '');

    let negative = false;
    if (s.startsWith('(') && s.endsWith(')')) {
        negative = true;
        s = s.slice(1, -1);
    }
    const mark = currencySymbol.replace(/\s+/g, '');
    // One mark, once: before or after the figure, either side of the sign. `$$5` and `5$$` are refused.
    let markSeen = false;
    const stripMark = () => {
        if (!mark || markSeen) return;
        if (s.startsWith(mark)) s = s.slice(mark.length);
        else if (s.endsWith(mark)) s = s.slice(0, -mark.length);
        else return;
        markSeen = true;
    };
    stripMark();
    if (MINUS.test(s)) {
        if (negative) return unreadable(raw);
        negative = true;
        s = s.slice(1);
        stripMark();
    }

    const { group, pattern, grouping } = localeGrammar(locale);
    if (group === "'" || group === '\u2019') s = s.replace(APOSTROPHES, group);
    const match = pattern.exec(s);
    if (!match || (mark && s.includes(mark))) return unreadable(raw);

    const typedInt = match[1] ?? '0';
    const whole = typedInt.replace(/\D/g, '');
    if (whole !== typedInt && canonicalGrouping(typedInt, group) !== canonicalGrouping(grouping.format(BigInt(whole)), group)) {
        return unreadable(raw);
    }
    const fraction = match[2] ?? match[3] ?? '';
    if ((whole + fraction).replace(/^0+/, '').replace(/0+$/, '').length > MAX_SIGNIFICANT_DIGITS) return tooPrecise(raw);
    const exponent = match[4] ? SUFFIX_EXPONENT[match[4].toLowerCase()] : 0;
    // Shift the decimal point in the string, not by multiplying: 1.1 * 1e6 is 1100000.0000000002.
    const shiftedWhole = whole + fraction.slice(0, exponent).padEnd(exponent, '0');
    const shiftedFraction = fraction.slice(exponent);
    const value = Number(`${shiftedWhole}.${shiftedFraction || '0'}`);
    if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) return tooPrecise(raw);
    if (negative && value !== 0 && !allowNegative) {
        return { ok: false, raw, empty: false, hint: 'Enter the amount without a minus sign. Your text is kept.' };
    }
    return { ok: true, raw, value: negative && value !== 0 ? -value : value };
}

const formatterCache = new Map<string, Intl.NumberFormat>();

/** Whole-unit (or fixed-decimal) figure in the locale's grouping and Western digits, e.g. `185,000`, `1,200.50`. */
export function formatLedgerNumber(value: number, options: FormatLedgerNumberOptions = {}): string {
    const { decimals = 0, locale = DEFAULT_LOCALE } = options;
    const key = `${locale}|${decimals}`;
    let formatter = formatterCache.get(key);
    if (!formatter) {
        formatter = new Intl.NumberFormat(locale, {
            ...LATN,
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
            useGrouping: true,
        });
        formatterCache.set(key, formatter);
    }
    return formatter.format(value);
}

/**
 * A value as the ledger shows it: rounded to `decimals` by the same formatter that writes the text, then read
 * back, so the number a host stores and the figure a person sees can never disagree (`0.49` at 0 decimals is
 * `0` both ways), and formatting it again changes nothing. A value that rounds to zero is written `0`, not `-0`.
 */
export function ledgerFigure(value: number, options: FormatLedgerNumberOptions = {}): { value: number; text: string } {
    let text = formatLedgerNumber(value, options);
    const read = parseShorthandNumber(text, { currencySymbol: '', locale: options.locale });
    if (!read.ok) return { value, text };
    if (read.value === 0) text = formatLedgerNumber(0, options);
    return { value: read.value, text };
}
