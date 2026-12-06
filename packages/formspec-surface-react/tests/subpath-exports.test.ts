/**
 * @filedesc Verifies tree-shakeable subpath exports for `@formspec-org/surface-react`.
 *
 * Ensures `./core` exposes the core production Surface runtime without pulling in
 * the preview filing store (`browser-draft-port.js`), `preview-host.js`,
 * `BrowserSurfaceApp.js`, or starter widgets (`widgets/index.js`).
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, posix, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const pkgDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = resolve(pkgDir, 'dist');

/** Recursively collects all relative `.js` imports reachable from a built file inside `dist/`. */
function collectTransitiveLocalImports(entryRelativePath: string): Set<string> {
  const visited = new Set<string>();
  const queue = [entryRelativePath];
  const specifierPattern = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;

  while (queue.length > 0) {
    const current = queue.pop()!;
    if (visited.has(current)) continue;
    visited.add(current);

    const absPath = resolve(distDir, current);
    const source = readFileSync(absPath, 'utf8');
    const currentDir = posix.dirname(current);
    for (const match of source.matchAll(specifierPattern)) {
      const target = posix.normalize(posix.join(currentDir, match[1]!));
      if (!visited.has(target) && existsSync(resolve(distDir, target))) {
        queue.push(target);
      }
    }
  }

  visited.delete(entryRelativePath);
  return visited;
}

describe('@formspec-org/surface-react subpath exports', () => {
  it('declares sideEffects and all subpath entrypoints in package.json', () => {
    const pkg = JSON.parse(readFileSync(resolve(pkgDir, 'package.json'), 'utf8')) as {
      sideEffects?: unknown;
      exports?: Record<string, unknown>;
    };

    expect(pkg.sideEffects).toEqual(['*.css']);
    expect(pkg.exports).toMatchObject({
      '.': { types: './dist/index.d.ts', default: './dist/index.js' },
      './core': { types: './dist/core.d.ts', default: './dist/core.js' },
      './preview': { types: './dist/preview.d.ts', default: './dist/preview.js' },
      './screener': { types: './dist/screener.d.ts', default: './dist/screener.js' },
      './widgets': { types: './dist/widgets/index.d.ts', default: './dist/widgets/index.js' },
      './widget-metadata': { types: './dist/widget-metadata.d.ts', default: './dist/widget-metadata.js' },
      './formspec-surface.css': './dist/formspec-surface.css',
    });

    for (const builtFile of [
      'core.js',
      'core.d.ts',
      'preview.js',
      'preview.d.ts',
      'screener.js',
      'screener.d.ts',
      'index.js',
      'index.d.ts',
      'widgets/index.js',
      'widget-metadata.js',
      'formspec-surface.css',
    ]) {
      expect(existsSync(resolve(distDir, builtFile)), `missing built file dist/${builtFile}`).toBe(true);
    }
  });

  it('keeps dist/core.js free of preview store, preview host, BrowserSurfaceApp, and starter widget imports', () => {
    const coreSource = readFileSync(resolve(distDir, 'core.js'), 'utf8');
    const directSpecifiers = [...coreSource.matchAll(/(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g)]
      .map(match => match[1]!);

    expect(directSpecifiers.length).toBeGreaterThan(0);
    for (const forbidden of [
      'browser-draft-port',
      'preview-host',
      'preview-filing-invoker',
      'BrowserSurfaceApp',
      'widgets/index',
    ]) {
      expect(
        directSpecifiers.some(spec => spec.includes(forbidden)),
        `dist/core.js must not directly import ${forbidden}`,
      ).toBe(false);
    }

    const transitive = collectTransitiveLocalImports('core.js');
    expect(transitive.size).toBeGreaterThan(0);
    for (const forbidden of [
      'browser-draft-port.js',
      'preview-host.js',
      'preview-filing-invoker.js',
      'BrowserSurfaceApp.js',
      'widgets/index.js',
      'widgets/response-review.js',
      'widgets/structured-panel.js',
      'widgets/workflow-widgets.js',
      'widgets/signing-ceremony.js',
      'widgets/queue-table.js',
      'widgets/receipt-panel.js',
      'widgets/intake-banner.js',
      'widgets/ceremony-frame.js',
    ]) {
      expect(transitive.has(forbidden), `dist/core.js must not transitively import ${forbidden}`).toBe(false);
    }
  });

  it('exposes core, preview, and screener bindings cleanly while keeping root backwards-compatible', async () => {
    const [root, core, preview, screener] = await Promise.all([
      import(pathToFileURL(resolve(distDir, 'index.js')).href),
      import(pathToFileURL(resolve(distDir, 'core.js')).href),
      import(pathToFileURL(resolve(distDir, 'preview.js')).href),
      import(pathToFileURL(resolve(distDir, 'screener.js')).href),
    ]);

    for (const name of [
      'SurfaceApp',
      'SurfaceNav',
      'useSurfaceApp',
      'SurfaceRouteView',
      'SurfaceSlot',
      'SurfaceSlotFrame',
      'DraftDefinitionForm',
      'DraftStart',
      'FormStatus',
      'useFormStatusObservations',
      'renderDefaultDefinitionForm',
      'createSurfaceSemanticControlScopeResolver',
      'createSurfaceSemanticOutputScopeResolver',
      'useSurfaceSemanticOutputs',
      'createDraftSession',
      'loadDraftReviewInputs',
      'createDraftWriter',
      'readSubmitEvaluation',
      'summarizeDraftProgress',
      'fenceDraftWidgetActions',
      'createWidgetActionCoordinator',
      'normalizeWidgetActionResult',
      'useBrowserLocation',
      'deriveSurfaceRuntimeGeneration',
    ]) {
      expect(typeof core[name], `core.${name} should be a function`).toBe('function');
    }

    expect(core.BrowserSurfaceApp).toBeUndefined();
    expect(core.createBrowserFilingStore).toBeUndefined();
    expect(core.createSurfacePreviewEdition).toBeUndefined();
    expect(core.starterWidgetModule).toBeUndefined();

    for (const name of [
      'BrowserSurfaceApp',
      'createBrowserFilingStore',
      'createMemoryFilingStore',
      'createSurfacePreviewEdition',
      'previewResponseRecordTools',
      'previewFilingInvoker',
    ]) {
      expect(typeof preview[name], `preview.${name} should be a function`).toBe('function');
    }

    expect(typeof screener.NativeScreenerSlot).toBe('function');

    // Root re-exports remain intact and share exact bindings with subpaths.
    expect(root.SurfaceApp).toBe(core.SurfaceApp);
    expect(root.SurfaceRouteView).toBe(core.SurfaceRouteView);
    expect(root.SurfaceSlot).toBe(core.SurfaceSlot);
    expect(root.renderDefaultDefinitionForm).toBe(core.renderDefaultDefinitionForm);
    expect(root.BrowserSurfaceApp).toBe(preview.BrowserSurfaceApp);
    expect(root.createBrowserFilingStore).toBe(preview.createBrowserFilingStore);
    expect(root.createMemoryFilingStore).toBe(preview.createMemoryFilingStore);
    expect(root.createSurfacePreviewEdition).toBe(preview.createSurfacePreviewEdition);
    expect(root.previewResponseRecordTools).toBe(preview.previewResponseRecordTools);
    expect(root.previewFilingInvoker).toBe(preview.previewFilingInvoker);
    expect(typeof root.starterWidgetModule).toBe('function');
  });
});
