/** @filedesc Token tier merge, `$token.` resolution, theme CSS var emission, safe-primary derivation. */
import tokenRegistry from './token-registry.json' with { type: 'json' };

type ThemeTokens = Readonly<Record<string, string | number>>;

/** Merge a token tier and derive companions for a primary authored at that tier. */
export function mergeThemeTokenTiers(
    base: ThemeTokens = {},
    overrides: ThemeTokens = {},
): Record<string, string | number> {
    return { ...base, ...deriveSafePrimaryTokens(overrides, base), ...overrides };
}

/**
 * Resolve a `$token.xxx` reference against component and theme token maps.
 *
 * Component tokens take precedence over theme tokens. Values that are not
 * `$token.` prefixed strings pass through unchanged. Logs a warning when
 * a token reference cannot be resolved in either map.
 *
 * @param val             - The value to resolve. Only strings starting with `$token.` are looked up.
 * @param componentTokens - Token map from the component document (higher priority).
 * @param themeTokens     - Token map from the theme document (lower priority).
 * @returns The resolved token value, or the original value if it is not a token reference.
 */
export function resolveToken(
    val: any,
    componentTokens: Record<string, string | number> | undefined,
    themeTokens: Record<string, string | number> | undefined,
): any {
    if (typeof val === 'string' && val.startsWith('$token.')) {
        const tokenKey = val.substring(7);
        if (componentTokens && componentTokens[tokenKey] !== undefined) {
            return componentTokens[tokenKey];
        }
        if (themeTokens && themeTokens[tokenKey] !== undefined) {
            return themeTokens[tokenKey];
        }
        console.warn(`Unresolved token reference: ${val}`);
    }
    return val;
}

/**
 * Emit merged theme + component tokens as `--formspec-*` CSS custom properties on `target`.
 * Component tokens override theme tokens (same merge order as `emitTokenProperties` in the web component).
 */
export function emitMergedThemeCssVars(
    target: HTMLElement,
    options: {
        themeTokens?: Record<string, string | number> | null;
        componentTokens?: Record<string, string | number> | null;
    },
): void {
    const merged = mergeThemeTokenTiers(options.themeTokens ?? undefined, options.componentTokens ?? undefined);
    const nextKeys = new Set(
        Object.keys(merged).map((k) => `--formspec-${k.replace(/\./g, '-')}`),
    );
    for (let i = target.style.length - 1; i >= 0; i--) {
        const prop = target.style[i];
        if (prop.startsWith('--formspec-') && !nextKeys.has(prop)) {
            target.style.removeProperty(prop);
        }
    }
    for (const [key, value] of Object.entries(merged)) {
        target.style.setProperty(`--formspec-${key.replace(/\./g, '-')}`, String(value));
    }
}
const WHITE = '#FFFFFF';
const LEDGER_INK = '#18211D';
const BLACK = '#000000';
const AA_TEXT = 4.5;
const DARK_BACKDROPS = ['background', 'card', 'surface'] as const;

function hexChannels(value: string | number | undefined): number[] | undefined {
    if (typeof value !== 'string') return undefined;
    const hex = value.trim();
    if (!/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(hex)) return undefined;
    const digits = hex.slice(1);
    return digits.match(digits.length === 3 ? /./g : /../g)!
        .map((part) => parseInt(part.length === 1 ? part.repeat(2) : part, 16));
}

/** WCAG relative luminance for opaque sRGB colours. */
function luminance(channels: number[]): number {
    const weights = [0.2126, 0.7152, 0.0722];
    return channels.reduce((sum, value, i) => {
        const channel = value / 255;
        const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
        return sum + weights[i] * linear;
    }, 0);
}

function contrast(a: number, b: number): number {
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * Return only the missing brand companions for an opaque hex primary override.
 * The foreground is for buttons filled with the light primary in either
 * appearance. The dark primary is an ink/focus colour for all three dark backdrops.
 * Unsupported CSS colours keep the existing fallback for that comparison.
 */
export function deriveSafePrimaryTokens(
    overrides: ThemeTokens,
    base: ThemeTokens = {},
): Record<string, string> {
    const primary = hexChannels(overrides['color.primary']);
    if (!primary) return {};

    const derived: Record<string, string> = {};
    const primaryLuminance = luminance(primary);
    if (!Object.prototype.hasOwnProperty.call(overrides, 'color.primaryForeground')) {
        // Black covers the narrow midtone range where neither white nor ledger ink passes.
        derived['color.primaryForeground'] = contrast(1, primaryLuminance) >= AA_TEXT
            ? WHITE
            : contrast(luminance(hexChannels(LEDGER_INK)!), primaryLuminance) >= AA_TEXT
                ? LEDGER_INK
                : BLACK;
    }

    if (!Object.prototype.hasOwnProperty.call(overrides, 'color.dark.primary')) {
        let brightest = 0;
        for (const backdrop of DARK_BACKDROPS) {
            const key = `color.dark.${backdrop}`;
            const channels = hexChannels(overrides[key] ?? base[key]
                ?? tokenRegistry.categories.color.tokens[`color.${backdrop}`].dark);
            // Keep the lower-tier dark primary if any backdrop can't be checked.
            if (!channels) return derived;
            brightest = Math.max(brightest, luminance(channels));
        }
        const minimum = AA_TEXT * (brightest + 0.05) - 0.05;
        // Check the rounded colour we actually emit. Each step moves monotonically toward white.
        for (let percent = 0; percent <= 100 && minimum <= 1; percent++) {
            const tint = primary.map((channel) => Math.round(channel + (255 - channel) * percent / 100));
            if (luminance(tint) >= minimum) {
                derived['color.dark.primary'] = '#' + tint.map((channel) => channel.toString(16).padStart(2, '0')).join('').toUpperCase();
                break;
            }
        }
    }
    return derived;
}
