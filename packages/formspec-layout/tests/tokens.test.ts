import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolveToken, emitMergedThemeCssVars } from '../src/index';

function hexToRgb(hex: string): [number, number, number] {
    const normalized = hex.replace('#', '');
    const expanded = normalized.length === 3 ? normalized.split('').map((c) => c + c).join('') : normalized;
    const value = Number.parseInt(expanded, 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function srgbToLinear(channel: number): number {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function contrastRatio(foreground: string, background: string): number {
    const [r1, g1, b1] = hexToRgb(foreground).map(srgbToLinear);
    const [r2, g2, b2] = hexToRgb(background).map(srgbToLinear);
    const l1 = 0.2126 * r1 + 0.7152 * g1 + 0.0722 * b1;
    const l2 = 0.2126 * r2 + 0.7152 * g2 + 0.0722 * b2;
    const [lighter, darker] = l1 >= l2 ? [l1, l2] : [l2, l1];
    return (lighter + 0.05) / (darker + 0.05);
}

function readCssFallback(variableName: string): string {
    const css = readFileSync(new URL('../src/styles/default.tokens.css', import.meta.url), 'utf8');
    const escapedName = variableName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const value = css.match(new RegExp(`^\\s*${escapedName}:\\s*([^;]+);`, 'm'))?.[1];
    const hex = value?.match(/#[0-9a-fA-F]{6}\b/)?.[0];
    if (hex) return hex;
    const alias = value?.match(/^var\((--formspec-default-[\w-]+)\)$/)?.[1];
    if (alias) return readCssFallback(alias);
    throw new Error(`Could not find hex fallback for ${variableName}`);
}

function readThemeToken(tokenName: string): string {
    const theme = JSON.parse(readFileSync(new URL('../src/default-theme.json', import.meta.url), 'utf8')) as {
        tokens: Record<string, string>;
    };
    const value = theme.tokens[tokenName];
    if (!value) throw new Error(`Could not find theme token ${tokenName}`);
    return value;
}

describe('resolveToken', () => {
    it('resolves a component token', () => {
        expect(resolveToken('$token.space.lg', { 'space.lg': '32px' }, undefined)).toBe('32px');
    });

    it('falls back to theme token', () => {
        expect(resolveToken('$token.space.lg', undefined, { 'space.lg': '24px' })).toBe('24px');
    });

    it('component token takes precedence over theme token', () => {
        expect(resolveToken('$token.space.lg', { 'space.lg': '32px' }, { 'space.lg': '24px' })).toBe('32px');
    });

    it('passes through non-token values', () => {
        expect(resolveToken('16px', undefined, undefined)).toBe('16px');
        expect(resolveToken(42, undefined, undefined)).toBe(42);
        expect(resolveToken(null, undefined, undefined)).toBe(null);
    });

    it('passes through unresolved token with warning', () => {
        const warn = console.warn;
        let warned = false;
        console.warn = () => { warned = true; };
        const result = resolveToken('$token.missing', undefined, undefined);
        console.warn = warn;
        expect(result).toBe('$token.missing');
        expect(warned).toBe(true);
    });
});

describe('emitMergedThemeCssVars', () => {
    function mockElement(): { el: HTMLElement; props: Record<string, string> } {
        const props: Record<string, string> = {};
        const styleList: string[] = [];
        const el = {
            style: {
                setProperty(name: string, value: string) {
                    if (!(name in props)) styleList.push(name);
                    props[name] = value;
                },
                removeProperty(name: string) {
                    delete props[name];
                    const idx = styleList.indexOf(name);
                    if (idx >= 0) styleList.splice(idx, 1);
                },
                getPropertyValue(name: string) {
                    return props[name] ?? '';
                },
                get length() {
                    return styleList.length;
                },
                [Symbol.iterator]() {
                    return styleList[Symbol.iterator]();
                },
            },
        } as unknown as HTMLElement;
        // Index access for iteration in emitMergedThemeCssVars
        Object.defineProperty(el.style, Symbol.iterator, { value: () => styleList[Symbol.iterator]() });
        for (let i = 0; i < 100; i++) {
            Object.defineProperty(el.style, i, {
                get() { return styleList[i]; },
                configurable: true,
            });
        }
        return { el, props };
    }

    it('merges component tokens over theme tokens on the target element', () => {
        const { el } = mockElement();
        emitMergedThemeCssVars(el, {
            themeTokens: { 'color.border': '#111111', 'color.primary': '#222222' },
            componentTokens: { 'color.border': '#999999' },
        });
        expect(el.style.getPropertyValue('--formspec-color-border')).toBe('#999999');
        expect(el.style.getPropertyValue('--formspec-color-primary')).toBe('#222222');
    });

    it('removes stale tokens from a previous call', () => {
        const { el } = mockElement();
        emitMergedThemeCssVars(el, {
            themeTokens: { 'color.primary': '#111', 'color.accent': '#222' },
        });
        expect(el.style.getPropertyValue('--formspec-color-accent')).toBe('#222');

        // Switch to a theme that does not have color.accent
        emitMergedThemeCssVars(el, {
            themeTokens: { 'color.primary': '#333' },
        });
        expect(el.style.getPropertyValue('--formspec-color-primary')).toBe('#333');
        expect(el.style.getPropertyValue('--formspec-color-accent')).toBe('');
    });

    it('derives contrast companions for a component primary against the effective dark backdrops', () => {
        const { el } = mockElement();
        const primary = '#E0A800';
        const themeTokens = {
            'color.primary': '#1F5A45',
            'color.primaryForeground': '#FFFFFF',
            'color.dark.primary': '#83C5AE',
            'color.dark.background': '#0F1513',
            'color.dark.card': '#404844',
            'color.dark.surface': '#1B2420',
        };
        const componentTokens = { 'color.primary': primary, 'color.dark.surface': '#606660' };
        const read = (property: string) => el.style.getPropertyValue(`--formspec-color-${property}`);

        emitMergedThemeCssVars(el, { themeTokens, componentTokens });
        expect(read('primary')).toBe(primary);
        expect(read('primaryForeground')).toBe('#18211D');
        expect(contrastRatio(read('primaryForeground'), primary)).toBeGreaterThanOrEqual(4.5);
        for (const backdrop of ['dark-background', 'dark-card', 'dark-surface']) {
            expect(contrastRatio(read('dark-primary'), read(backdrop)), backdrop).toBeGreaterThanOrEqual(4.5);
        }

        emitMergedThemeCssVars(el, { themeTokens, componentTokens: {
            ...componentTokens, 'color.primaryForeground': '#222222', 'color.dark.primary': '#ABCDEF',
        } });
        expect(read('primaryForeground')).toBe('#222222');
        expect(read('dark-primary')).toBe('#ABCDEF');

        emitMergedThemeCssVars(el, { themeTokens });
        expect(read('primaryForeground')).toBe('#FFFFFF');
        expect(read('dark-primary')).toBe('#83C5AE');
    });

    it('preserves non-formspec inline styles', () => {
        const { el, props } = mockElement();
        el.style.setProperty('display', 'block');
        emitMergedThemeCssVars(el, {
            themeTokens: { 'color.primary': '#111' },
        });
        expect(props['display']).toBe('block');

        // Second call should not remove non-formspec properties
        emitMergedThemeCssVars(el, {
            themeTokens: { 'color.primary': '#222' },
        });
        expect(props['display']).toBe('block');
    });
});

describe('default theme contrast', () => {
    it('keeps quiet text tokens above AA contrast on their intended light surfaces', () => {
        const subtleFallback = readCssFallback('--formspec-default-text-subtle');
        const faintFallback = readCssFallback('--formspec-default-text-faint');
        const dangerFallback = readCssFallback('--formspec-default-danger');
        const warningFallback = readCssFallback('--formspec-default-warning');
        const bgFallback = readCssFallback('--formspec-default-bg');
        const surfaceFallback = readCssFallback('--formspec-default-surface');
        const quietFallback = readCssFallback('--formspec-default-surface-quiet');
        const dangerSurfaceSoftFallback = readCssFallback('--formspec-default-danger-surface-soft');
        const warningSurfaceFallback = readCssFallback('--formspec-default-warning-surface');

        expect(contrastRatio(subtleFallback, bgFallback)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(subtleFallback, surfaceFallback)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(faintFallback, bgFallback)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(faintFallback, quietFallback)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(dangerFallback, dangerSurfaceSoftFallback)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(warningFallback, warningSurfaceFallback)).toBeGreaterThanOrEqual(4.5);
    });

    it('ships matching theme tokens that also clear AA on the same surfaces', () => {
        const mutedForeground = readThemeToken('color.mutedForeground');
        const error = readThemeToken('color.error');
        const warning = readThemeToken('color.warning');
        const info = readCssFallback('--formspec-default-info');
        const background = readThemeToken('color.background');
        const card = readThemeToken('color.card');
        const quietSurface = readCssFallback('--formspec-default-surface-quiet');
        const dangerSurfaceSoft = readCssFallback('--formspec-default-danger-surface-soft');
        const warningSurface = readCssFallback('--formspec-default-warning-surface');
        const warningSurfaceSoft = readCssFallback('--formspec-default-warning-surface-soft');
        const infoSurfaceSoft = readCssFallback('--formspec-default-info-surface-soft');
        const faintFallback = readCssFallback('--formspec-default-text-faint');

        expect(contrastRatio(mutedForeground, background)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(mutedForeground, card)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(faintFallback, quietSurface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(error, dangerSurfaceSoft)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(warning, warningSurface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(warning, warningSurfaceSoft)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(info, infoSurfaceSoft)).toBeGreaterThanOrEqual(4.5);
    });

    it('keeps primary labels readable on the fills each appearance renders', () => {
        const primary = readThemeToken('color.primary');
        const primaryForeground = readThemeToken('color.primaryForeground');
        const tokenCss = readFileSync(
            new URL('../src/styles/default.tokens.css', import.meta.url),
            'utf8',
        );

        // Both appearances fill with color.primary, so both put color.primaryForeground on it.
        // No stylesheet reads color.dark.primaryForeground (see its registry description).
        expect(contrastRatio(primaryForeground, primary)).toBeGreaterThanOrEqual(4.5);
        expect(tokenCss).toMatch(
            /\.formspec-container\.formspec-appearance-dark[\s\S]*--formspec-default-primary-fill:\s*var\(--formspec-color-primary,/,
        );
        expect(tokenCss).toMatch(
            /\.formspec-container\.formspec-appearance-dark[\s\S]*--formspec-default-text-inverse:\s*var\(--formspec-color-primaryForeground,/,
        );
    });

    it('lightens toward a per-appearance tint base, never literal white', () => {
        // Mixed with white, dark-appearance adornments, drop zones and secondary buttons turned
        // mid-grey under light text (2.2:1 measured on a % suffix).
        const dir = new URL('../src/styles/', import.meta.url);
        for (const file of readdirSync(dir).filter((name) => name.endsWith('.css'))) {
            expect(readFileSync(new URL(file, dir), 'utf8'), file).not.toMatch(/color-mix\([^;]*,\s*white\)/);
        }
        const tokenCss = readFileSync(new URL('default.tokens.css', dir), 'utf8');
        expect(tokenCss).toMatch(
            /\.formspec-container\.formspec-appearance-dark[\s\S]*--formspec-default-tint-base:\s*var\(--formspec-default-surface\)/,
        );
    });

    it('keeps unfocused control boundaries and switch-off tracks above 3:1', () => {
        const lightInput = readThemeToken('color.input');
        const darkInput = readThemeToken('color.dark.input');
        const lightCard = readThemeToken('color.card');
        const darkCard = readThemeToken('color.dark.card');
        const dir = new URL('../src/styles/', import.meta.url);
        const css = (file: string) => readFileSync(new URL(file, dir), 'utf8');
        const inputCss = css('default.inputs.css');

        expect(contrastRatio(lightInput, lightCard)).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(darkInput, darkCard)).toBeGreaterThanOrEqual(3);
        expect(inputCss).toContain(
            '--formspec-toggle-track-off: var(--formspec-default-border-input)',
        );
        // These controls fill with the card, so their border is their only edge: soft mixes of the
        // control border measured 1.5:1 light and 2.1-2.3:1 dark. They draw the input boundary in both,
        // the table input through the base input rule.
        const rule = (file: string, selector: string) =>
            css(file).match(new RegExp(`\\n${selector.replace('.', '\\.')} \\{[^}]*\\}`))?.[0] ?? '';
        expect(rule('default.data.css', '.formspec-datatable-input')).not.toMatch(/\n\s*border:/);
        expect(css('default.base.css')).toMatch(
            /:where\(select\) \{[^}]*\n\s*border: 1px solid var\(--formspec-default-border-input\);/,
        );
        for (const [file, selector] of [
            ['default.inputs.css', '.formspec-file-drop-zone'],
            ['default.inputs.css', '.formspec-signature-clear'],
            ['default.utilities.css', '.formspec-button-secondary'],
        ]) {
            expect(rule(file, selector), selector).toMatch(/\n\s*border: 1px \w+ var\(--formspec-default-border-input\);/);
        }
        expect(inputCss).not.toMatch(
            /color-mix\([^;]*--formspec-default-border-input[^;]*white/,
        );
    });
});
