import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const css = readFileSync(resolve(process.cwd(), 'src/formspec-surface.css'), 'utf8');

it('gives review acknowledgement links a padded 24px minimum target', () => {
  const rule = css.match(/\.fs-surface-review-ack__body a\s*\{([^}]*)\}/)?.[1];

  expect(rule).toMatch(/display:\s*inline-grid;/);
  expect(rule).toMatch(/box-sizing:\s*border-box;/);
  expect(rule).toMatch(/min-height:\s*1\.5rem;/);
  expect(rule).toMatch(/padding-block:\s*0\.25rem;/);
});

it('draws a visible keyboard focus outline around the link target', () => {
  const rule = css.match(/\.fs-surface-review-ack__body a:focus-visible(?:\s*,[^{}]*)?\s*\{([^}]*)\}/)?.[1];

  expect(rule).toMatch(/outline:\s*3px solid var\(--fs-surface-focus\);/);
  expect(rule).toMatch(/outline-offset:\s*2px;/);
});
