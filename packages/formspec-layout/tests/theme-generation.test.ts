/** @filedesc Tests for platform defaults and theme generation from token registry. */
import { describe, it, expect } from 'vitest';
import registry from '../src/token-registry.json';
import { deriveSafePrimaryTokens } from '../src/index';
import {
    platformDefaults,
    platformSelectors,
    buildPlatformTheme,
    mergePlatformAndTenantTheme,
} from '../src/platform-defaults';

describe('platformDefaults', () => {
    it('sets labelPosition to top', () => {
        expect(platformDefaults.labelPosition).toBe('top');
    });

    it('sets accessibility.liveRegion to off', () => {
        expect(platformDefaults.accessibility?.liveRegion).toBe('off');
    });
});

describe('platformSelectors', () => {
    it('has exactly 4 entries', () => {
        expect(platformSelectors).toHaveLength(4);
    });

    it('matches groups with cssClass and accessibility role', () => {
        const groupSelector = platformSelectors[0];
        expect(groupSelector.match).toEqual({ type: 'group' });
        expect(groupSelector.apply.cssClass).toBe('formspec-themed-group');
        expect(groupSelector.apply.accessibility?.role).toBe('group');
    });

    it('matches display items with cssClass', () => {
        const displaySelector = platformSelectors[1];
        expect(displaySelector.match).toEqual({ type: 'display' });
        expect(displaySelector.apply.cssClass).toBe('formspec-themed-display');
    });

    it('matches field items with cssClass', () => {
        const fieldSelector = platformSelectors[2];
        expect(fieldSelector.match).toEqual({ type: 'field' });
        expect(fieldSelector.apply.cssClass).toBe('formspec-themed-field');
    });

    it('matches boolean dataType with start label position', () => {
        const booleanSelector = platformSelectors[3];
        expect(booleanSelector.match).toEqual({ dataType: 'boolean' });
        expect(booleanSelector.apply.labelPosition).toBe('start');
    });
});

describe('buildPlatformTheme', () => {
    const theme = buildPlatformTheme();

    it('returns valid ThemeDocument shape', () => {
        expect(theme.$formspecTheme).toBe('1.0');
        expect(theme.version).toBe('1.0.0');
        expect(theme.name).toBe('formspec-default');
        expect(theme.targetDefinition).toEqual({
            url: 'urn:formspec:any',
            compatibleVersions: '>=1.0.0',
        });
    });

    it('includes platform defaults and selectors', () => {
        expect(theme.defaults).toBe(platformDefaults);
        expect(theme.selectors).toBe(platformSelectors);
    });

    it('includes light-mode color tokens from the registry', () => {
        expect(theme.tokens?.['color.primary']).toBe('#1F5A45');
        expect(theme.tokens?.['color.foreground']).toBe('#18211D');
        expect(theme.tokens?.['color.background']).toBe('#F2F4F0');
    });

    it('includes dark-mode color tokens derived from darkPrefix', () => {
        expect(theme.tokens?.['color.dark.primary']).toBe('#83C5AE');
        expect(theme.tokens?.['color.dark.foreground']).toBe('#E6ECE7');
        expect(theme.tokens?.['color.dark.background']).toBe('#0F1513');
    });

    it('includes non-color tokens', () => {
        expect(theme.tokens?.['spacing.md']).toBe('1rem');
        expect(theme.tokens?.['spacing.xs']).toBe('0.25rem');
        expect(theme.tokens?.['font.family']).toContain('Archivo');
    });

    it('includes radius tokens', () => {
        expect(theme.tokens?.['radius.sm']).toBe('2px');
        expect(theme.tokens?.['radius.md']).toBe('4px');
    });

    it('includes all expected token count', () => {
        const tokenKeys = Object.keys(theme.tokens ?? {});
        // 46 declared, minus the 2 derived (color.ring / color.dark.ring) and the 2 adapter-default rhythm
        // tokens (spacing.field / spacing.section) that §2.5 forbids emitting — see the next tests.
        expect(tokenKeys.length).toBe(42);
    });

    // token-registry-spec §2.5: the rhythm tokens resolve to each adapter's design system when a Theme leaves
    // them unset. Emitted here, the default skin's 0.75rem would override USWDS's own 1.5rem field margin.
    it('omits adapter-default tokens so each design system keeps its own rhythm', () => {
        expect(theme.tokens?.['spacing.field']).toBeUndefined();
        expect(theme.tokens?.['spacing.section']).toBeUndefined();
    });

    // token-registry-spec §2.5. A derived token in the platform theme's token
    // map would give EVERY theme an explicit value for it, so the CSS chain
    // `var(--formspec-color-ring, var(--formspec-color-primary, …))` could never
    // reach its second arm — and a tenant who sets only the brand token would
    // keep the platform focus ring. surface-render-v10 measured exactly that.
    it('omits derived tokens so their fan-out can resolve', () => {
        expect(theme.tokens?.['color.ring']).toBeUndefined();
        expect(theme.tokens?.['color.dark.ring']).toBeUndefined();
        expect(theme.tokens?.['color.primary']).toBe('#1F5A45');
    });
});

describe('mergePlatformAndTenantTheme', () => {
    it('keeps platform tokens below tenant overrides and preserves tenant metadata', () => {
        const platform = buildPlatformTheme();
        const tenant = {
            $formspecTheme: '1.0' as const,
            version: '2.0.0',
            title: 'Tenant presentation',
            defaults: { labelPosition: 'start' as const },
            tokens: {
                'color.primary': '#7A1F3D',
            },
        };

        const merged = mergePlatformAndTenantTheme(platform, tenant);

        expect(merged.tokens?.['spacing.md']).toBe(platform.tokens?.['spacing.md']);
        expect(merged.tokens?.['radius.md']).toBe(platform.tokens?.['radius.md']);
        expect(merged.tokens?.['color.primary']).toBe('#7A1F3D');
        expect(merged.title).toBe('Tenant presentation');
        expect(merged.defaults).toBe(tenant.defaults);
    });

    it('does not mutate either input or share their token maps', () => {
        const platform = buildPlatformTheme();
        const tenant = {
            $formspecTheme: '1.0' as const,
            version: '2.0.0',
            tokens: { 'color.primary': '#7A1F3D' },
        };
        const platformTokens = { ...platform.tokens };
        const tenantTokens = { ...tenant.tokens };

        const merged = mergePlatformAndTenantTheme(platform, tenant);
        merged.tokens!['spacing.md'] = 'changed';

        expect(platform.tokens).toEqual(platformTokens);
        expect(tenant.tokens).toEqual(tenantTokens);
    });
});

/** Independent WCAG check of the emitted, rounded hex values. */
function contrast(a: string, b: string): number {
    const luminance = (hex: string) => [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
        const channel = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
        return sum + weight * (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    }, 0);
    const [first, second] = [luminance(a), luminance(b)];
    return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

describe('Quiet Ledger default contrast', () => {
    const platform = buildPlatformTheme().tokens as Record<string, string>;

    it.each(registry.contrastPairs)('$id clears AA', ({ foregroundToken, backgroundToken, usage }) => {
        // Ring is intentionally absent from the emitted map and resolves from primary.
        const resolve = (key: string) => platform[key.replace(/\.ring$/, '.primary')];
        expect(contrast(resolve(foregroundToken), resolve(backgroundToken)))
            .toBeGreaterThanOrEqual(usage === 'normalText' ? 4.5 : 3);
    });

    it.each([
        ['color.', '#FFFFFF'],
        ['color.dark.', '#1C2026'],
    ])('keeps %s primary and input contrast on page, card, sunken surface and host', (prefix, host) => {
        for (const backdrop of [platform[prefix + 'background'], platform[prefix + 'card'], platform[prefix + 'surface'], host]) {
            expect(contrast(platform[prefix + 'primary'], backdrop)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(platform[prefix + 'input'], backdrop)).toBeGreaterThanOrEqual(3);
        }
    });

    it('keeps the dark mode brand companion readable with its foreground', () => {
        expect(contrast(platform['color.dark.primaryForeground'], platform['color.dark.primary']))
            .toBeGreaterThanOrEqual(4.5);
    });
});

describe('deriveSafePrimaryTokens', () => {
    const platform = buildPlatformTheme();
    const backdropKeys = ['color.dark.background', 'color.dark.card', 'color.dark.surface'];
    function expectDarkContrast(tokens: Record<string, string | number>) {
        for (const key of backdropKeys) {
            expect(contrast(tokens['color.dark.primary'] as string, tokens[key] as string), key)
                .toBeGreaterThanOrEqual(4.5);
        }
    }
    const merge = (tokens: Record<string, string>) => mergePlatformAndTenantTheme(platform, { tokens }).tokens;

    it.each([
        ['#1F5A45', '#FFFFFF'],
        ['#E0A800', '#18211D'],
        ['#1F4BC2', '#FFFFFF'],
        ['#777777', '#000000'],
    ])('gives %s an AA label and a usable dark primary', (primary, label) => {
        const tokens = merge({ 'color.primary': primary });
        const dark = tokens['color.dark.primary'] as string;
        expect(tokens['color.primary']).toBe(primary);
        expect(tokens['color.primaryForeground']).toBe(label);
        expect(contrast(primary, label)).toBeGreaterThanOrEqual(4.5);
        expectDarkContrast(tokens);
        expect(contrast(dark, '#FFFFFF')).toBeLessThanOrEqual(contrast(primary, '#FFFFFF'));
    });

    it.each(backdropKeys)('uses %s when it is the brightest dark backdrop', (key) => {
        const brand = { 'color.primary': '#1F4BC2' };
        const backdrop = '#404844';
        const tenant = merge({ ...brand, [key]: backdrop });
        const inherited = mergePlatformAndTenantTheme({
            tokens: { ...platform.tokens, [key]: backdrop },
        }, { tokens: brand }).tokens;
        const fallback = mergePlatformAndTenantTheme({}, { tokens: brand }).tokens;
        expect(tenant['color.dark.primary']).toBe(inherited['color.dark.primary']);
        expectDarkContrast(tenant);
        expect(fallback['color.dark.primary']).toBe(merge(brand)['color.dark.primary']);
        expect(fallback['color.dark.primary']).not.toBe(tenant['color.dark.primary']);

        const darkerOverride = mergePlatformAndTenantTheme({
            tokens: { ...platform.tokens, [key]: backdrop },
        }, { tokens: { ...brand, [key]: '#111111' } }).tokens;
        expectDarkContrast(darkerOverride);
        expect(darkerOverride['color.dark.primary']).not.toBe(inherited['color.dark.primary']);
    });

    it('preserves each authored companion independently', () => {
        const primary = { 'color.primary': '#E0A800' };
        const light = { 'color.primaryForeground': '#fefefe' };
        const dark = { 'color.dark.primary': '#012345' };
        expect(merge({ ...primary, ...light })).toMatchObject({ ...primary, ...light, 'color.dark.primary': '#E0A800' });
        expect(merge({ ...primary, ...dark })).toMatchObject({ ...primary, ...dark, 'color.primaryForeground': '#18211D' });
        expect(merge({ ...primary, ...light, ...dark })).toMatchObject({ ...primary, ...light, ...dark });
    });

    it('accepts shorthand hex without rewriting the authored value', () => {
        expect(merge({ 'color.primary': '#fc0' })).toMatchObject({
            'color.primary': '#fc0', 'color.primaryForeground': '#18211D', 'color.dark.primary': '#FFCC00',
        });
    });

    it('does not derive companions without a tenant light primary', () => {
        expect(deriveSafePrimaryTokens({ 'color.dark.card': '#404844' })).toEqual({});
        expect(merge({ 'color.dark.card': '#404844' })['color.dark.primary']).toBe('#83C5AE');
    });

    it.each(['oklch(75% 0.15 95)', '#12ABCD80', 'var(--brand)', '#nothex'])('keeps the fallback companions for %s', (primary) => {
        expect(deriveSafePrimaryTokens({ 'color.primary': primary })).toEqual({});
        expect(merge({ 'color.primary': primary })).toMatchObject({
            'color.primary': primary, 'color.primaryForeground': '#FFFFFF', 'color.dark.primary': '#83C5AE',
        });
    });

    it.each(['oklch(20% 0.02 160)', '#FFFFFF'])('derives the button label even when it cannot lighten against %s', (surface) => {
        expect(deriveSafePrimaryTokens({ 'color.primary': '#E0A800', 'color.dark.surface': surface }))
            .toEqual({ 'color.primaryForeground': '#18211D' });
    });
});
