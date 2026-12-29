// @vitest-environment node
/** @filedesc Bundling every public `@formspec-org/surface-react` entrypoint from source reaches only runtime WASM and never tools WASM. */
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { expect, it } from 'vitest';

it('ships the runtime WASM and leaves the tools WASM out of all public entrypoints', async () => {
  const result = await build({
    entryPoints: {
      index: fileURLToPath(new URL('../src/index.ts', import.meta.url)),
      core: fileURLToPath(new URL('../src/core.ts', import.meta.url)),
      preview: fileURLToPath(new URL('../src/preview.ts', import.meta.url)),
      screener: fileURLToPath(new URL('../src/screener.ts', import.meta.url)),
      widgets: fileURLToPath(new URL('../src/widgets/index.ts', import.meta.url)),
      widgetMetadata: fileURLToPath(new URL('../src/widget-metadata.ts', import.meta.url)),
    },
    tsconfig: fileURLToPath(new URL('../tsconfig.json', import.meta.url)),
    jsx: 'automatic',
    bundle: true,
    write: false,
    metafile: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    outdir: 'out',
    external: ['react', 'react-dom', 'react/jsx-runtime'],
    loader: { '.wasm': 'file', '.css': 'file' },
  });

  const inputs = Object.keys(result.metafile.inputs);
  expect(inputs.some((input) => input.endsWith('src/SurfaceSlot.tsx'))).toBe(true);
  expect(inputs.some((input) => input.endsWith('src/screener.ts'))).toBe(true);
  expect(inputs.some((input) => input.includes('formspec_wasm_runtime'))).toBe(true);
  expect(
    inputs.filter(
      (input) =>
        input.includes('wasm-pkg-tools') ||
        input.includes('wasm-bridge-tools') ||
        input.includes('fel-api-tools'),
    ),
  ).toEqual([]);

  const emittedText = result.outputFiles.map((file) => file.text).join('\n');
  expect(emittedText).toContain('formspec_wasm_runtime_bg.wasm');
  expect(emittedText).not.toContain('formspec_wasm_tools');
});
