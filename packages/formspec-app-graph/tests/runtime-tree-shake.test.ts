/**
 * @filedesc Regression guard ensuring runtime helpers re-exported by `@formspec-org/app-graph`
 * stay decoupled from authoring-time validators so bundlers can tree-shake validators away.
 */
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as root from '../src/index.js';
import { appManifestVersionAtLeast } from '../src/artifact-resolver.js';
import { resolveDraftStartTarget } from '../src/draft-start-target.js';
import {
  formStatusRepeatFieldsValid,
  formStatusRepeatSubjectBound,
  resolveFormStatusTargets,
} from '../src/form-status-targets.js';
import { structuredPanelConfirmationAdmission } from '../src/structured-panel-contracts.js';
import { parseRouteSubjectKey } from '../src/surface-definition-slots.js';
import { resolveDraftReviewTarget } from '../src/surface-draft-review.js';
import { CLOSED_RESPONSE_ACTION_INTENTS } from '../src/surface-response-action-triggers.js';
import { ROUTE_CLASS_THEME_AUTHORITY } from '../src/ui-graph-policy.js';
import { widgetContractMismatchReasons } from '../src/widget-runtime-contract.js';

const SRC_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../src');

/** Exact value exports consumed by `@formspec-org/surface` and `@formspec-org/surface-react`. */
const RUNTIME_SYMBOLS = [
  'ROUTE_CLASS_THEME_AUTHORITY',
  'CLOSED_RESPONSE_ACTION_INTENTS',
  'appManifestVersionAtLeast',
  'parseRouteSubjectKey',
  'resolveDraftStartTarget',
  'resolveDraftReviewTarget',
  'resolveFormStatusTargets',
  'formStatusRepeatFieldsValid',
  'formStatusRepeatSubjectBound',
  'resolveWidgetContribution',
  'widgetContractMismatchReasons',
  'widgetActionScopeMatches',
  'CANONICAL_RESPONSE_SCHEMA_REF',
  'structuredPanelConfirmationAdmission',
] as const;

const AUTHORING_MODULES = new Set([
  'artifact-resolver.ts',
  'data-sources.ts',
  'executable-schema-contracts.ts',
  'form-status-targets.ts',
  'locale-associations.ts',
  'module-resolver.ts',
  'need-usable-outcomes.ts',
  'needs-coverage.ts',
  'rendered-need-trace.ts',
  'report.ts',
  'section-title-duplicates.ts',
  'structured-panel-contracts.ts',
  'surface-definition-slots.ts',
  'surface-response-action-triggers.ts',
  'surface-widget-actions.ts',
  'surface-widgets.ts',
  'ui-graph-policy.ts',
  'ux-authoring-quality.ts',
  'validator.ts',
  'widget-runtime-contract.ts',
]);

const FORBIDDEN_EXTERNAL_DEPS = new Set([
  'ajv',
  'ajv/dist/2020.js',
  'ajv-formats',
  'semver',
  '@formspec-org/engine',
  '@formspec-org/engine/static-presentation',
  '@formspec-org/layout',
]);

/** Collect runtime (non-`import type` / non-`export type`) specifiers from a TS source file. */
function runtimeSpecifiers(source: string): string[] {
  const specs: string[] = [];
  const stmtRe = /^(?:import|export)\s+(?!type\b)[\s\S]*?\bfrom\s+['"]([^'"]+)['"]/gm;
  let match: RegExpExecArray | null;
  while ((match = stmtRe.exec(source)) !== null) {
    specs.push(match[1]!);
  }
  return specs;
}

describe('app-graph runtime helper decoupling', () => {
  it('routes every runtime helper in index.ts directly to pure modules without reaching authoring validators', () => {
    const indexSrc = readFileSync(resolve(SRC_DIR, 'index.ts'), 'utf8');
    const reExportRe = /export\s*\{([^}]+)\}\s*from\s*['"](\.\/[^'"]+)['"]/g;
    const entryFiles = new Set<string>();
    const foundSymbols = new Set<string>();

    let match: RegExpExecArray | null;
    while ((match = reExportRe.exec(indexSrc)) !== null) {
      const exportedNames = match[1]!
        .split(',')
        .map((part) => part.trim())
        .filter((part) => part.length > 0 && !part.startsWith('type '))
        .map((part) => part.split(/\s+as\s+/).pop()!.trim());
      for (const symbol of RUNTIME_SYMBOLS) {
        if (exportedNames.includes(symbol)) {
          foundSymbols.add(symbol);
          entryFiles.add(match[2]!.replace(/\.js$/, '.ts'));
        }
      }
    }

    expect([...foundSymbols].sort()).toEqual([...RUNTIME_SYMBOLS].sort());

    const visited = new Set<string>();
    const externals = new Set<string>();
    const queue = [...entryFiles];

    while (queue.length > 0) {
      const rel = queue.shift()!;
      const fullPath = resolve(SRC_DIR, rel);
      const key = relative(SRC_DIR, fullPath).replace(/\\/g, '/');
      if (visited.has(key)) continue;
      visited.add(key);

      const code = readFileSync(fullPath, 'utf8');
      for (const spec of runtimeSpecifiers(code)) {
        if (spec.startsWith('.')) {
          const next = relative(
            SRC_DIR,
            resolve(dirname(fullPath), spec.replace(/\.js$/, '.ts')),
          ).replace(/\\/g, '/');
          if (!visited.has(next)) queue.push(next);
        } else {
          externals.add(spec);
        }
      }
    }

    for (const file of visited) {
      expect(AUTHORING_MODULES.has(file), `runtime helpers must not reach authoring module ${file}`).toBe(false);
    }
    for (const dep of externals) {
      expect(FORBIDDEN_EXTERNAL_DEPS.has(dep), `runtime helpers must not import authoring dep ${dep}`).toBe(false);
    }

    const totalSrcBytes = [...visited].reduce(
      (sum, file) => sum + readFileSync(resolve(SRC_DIR, file)).length,
      0,
    );
    expect(totalSrcBytes).toBeLessThan(40 * 1024);
  });

  it('preserves identity between root exports and legacy module re-exports', () => {
    expect(root.ROUTE_CLASS_THEME_AUTHORITY).toBe(ROUTE_CLASS_THEME_AUTHORITY);
    expect(root.CLOSED_RESPONSE_ACTION_INTENTS).toBe(CLOSED_RESPONSE_ACTION_INTENTS);
    expect(root.appManifestVersionAtLeast).toBe(appManifestVersionAtLeast);
    expect(root.parseRouteSubjectKey).toBe(parseRouteSubjectKey);
    expect(root.resolveDraftStartTarget).toBe(resolveDraftStartTarget);
    expect(root.resolveDraftReviewTarget).toBe(resolveDraftReviewTarget);
    expect(root.resolveFormStatusTargets).toBe(resolveFormStatusTargets);
    expect(root.formStatusRepeatFieldsValid).toBe(formStatusRepeatFieldsValid);
    expect(root.formStatusRepeatSubjectBound).toBe(formStatusRepeatSubjectBound);
    expect(root.widgetContractMismatchReasons).toBe(widgetContractMismatchReasons);
    expect(root.structuredPanelConfirmationAdmission).toBe(structuredPanelConfirmationAdmission);
  });
});
