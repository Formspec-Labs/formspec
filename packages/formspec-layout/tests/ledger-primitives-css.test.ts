/** @filedesc Ledger primitive CSS stays on mode-aware tokens, clears the mobile dock, and ships in the default skin. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles/default.ledger-primitives.css', import.meta.url), 'utf8');
const skin = readFileSync(new URL('../src/formspec-skin.css', import.meta.url), 'utf8');
const responsive = readFileSync(new URL('../src/styles/layout.responsive.css', import.meta.url), 'utf8');

const mobile = (() => {
    const start = css.indexOf('@media (max-width: 768px)');
    return css.slice(start, css.indexOf('@media (prefers-reduced-motion', start));
})();

describe('default.ledger-primitives.css', () => {
    it('is part of the default skin', () => {
        expect(skin).toMatch(/@import "\.\/styles\/default\.ledger-primitives\.css";/);
    });

    it('names no literal colours, so light and dark both come from the token layer', () => {
        expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
        expect(css).not.toMatch(/\b(?:rgb|hsl|oklch)a?\(/i);
        expect(css).toMatch(/var\(--formspec-default-carry\)/);
        expect(css).toMatch(/var\(--formspec-default-carry-soft\)/);
        expect(css).toMatch(/var\(--formspec-default-carry-border\)/);
    });

    it('lifts the change slip above a host-sized dock on small screens', () => {
        expect(mobile).toContain(
            'bottom: calc(var(--formspec-dock-clearance, calc(var(--formspec-dock-height, 64px) + env(safe-area-inset-bottom, 0px))) + 0.5rem);',
        );
    });

    it('leaves the dock tokens to the host: nothing on the container shadows an ancestor’s dock size', () => {
        expect(responsive).not.toMatch(/--formspec-dock-(?:height|clearance)\s*:/);
        expect(css).not.toMatch(/--formspec-dock-(?:height|clearance)\s*:/);
    });

    it('draws the optional tick at full strength, not faded below 3:1', () => {
        const rule = /\.formspec-ruler__tick--optional\s*\{([^}]*)\}/.exec(css)![1];
        expect(rule).toMatch(/fill:\s*var\(--formspec-default-border-input\)/);
        expect(rule).not.toMatch(/opacity/);
    });

    it('folds the ribbon into two columns on small screens', () => {
        expect(mobile).toMatch(/\.formspec-reconciliation-ribbon\s*\{[^}]*grid-template-columns:\s*repeat\(2,/);
    });

    it('keeps ledger entry inputs at a 44px target and above 16px text', () => {
        const entry = /\.formspec-ledger-card__entry :is\(input, \.formspec-input\)\s*\{([^}]*)\}/.exec(css)![1];
        expect(entry).toMatch(/min-height:\s*var\(--formspec-touch-min, 44px\)/);
        expect(entry).toMatch(/font-size:\s*max\(1\.25rem, var\(--formspec-input-font-floor, 16px\)\)/);
        expect(css).toMatch(/\.formspec-ledger-action\s*\{[^}]*min-height:\s*max\([^;]*var\(--formspec-hit-min, 24px\)\)/);
    });
});
