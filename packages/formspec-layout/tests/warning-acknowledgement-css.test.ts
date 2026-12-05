import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles/default.data.css', import.meta.url), 'utf8');

it('gives warning acknowledgement links a padded 24px minimum target', () => {
    const rule = css.match(/\.formspec-warning-acknowledgement-list a\s*\{([^}]*)\}/)?.[1];

    expect(rule).toMatch(/display:\s*inline-grid;/);
    expect(rule).toMatch(/box-sizing:\s*border-box;/);
    expect(rule).toMatch(/min-height:\s*var\(--formspec-hit-min, 24px\);/);
    expect(rule).toMatch(/padding-block:\s*0\.25rem;/);
});

it('draws a visible keyboard focus outline around the link target', () => {
    const rule = css.match(/\.formspec-warning-acknowledgement-list a:focus-visible\s*\{([^}]*)\}/)?.[1];

    expect(rule).toMatch(/outline:\s*2px solid var\(--formspec-default-focus\);/);
    expect(rule).toMatch(/outline-offset:\s*2px;/);
    expect(rule).toMatch(/border-radius:\s*var\(--formspec-default-radius-xs, 2px\);/);
});

it('gives workspace findings links to acknowledgements a 24px minimum target', () => {
    const navigation = readFileSync(new URL('../src/styles/default.navigation.css', import.meta.url), 'utf8');
    const rule = navigation.match(/\.formspec-workspace__findings li > a\s*\{([^}]*)\}/)?.[1];

    expect(rule).toMatch(/display:\s*block;/);
    expect(rule).toMatch(/min-height:\s*var\(--formspec-hit-min, 24px\);/);
});
