// @vitest-environment node
/** @filedesc Bundling every public `@formspec-org/react` entrypoint from source reaches only runtime WASM and never tools WASM. */
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { expect, it } from 'vitest';

it('ships runtime WASM and leaves tools WASM out of all @formspec-org/react entrypoints', async () => {
  const result = await build({
    entryPoints: {
      index: fileURLToPath(new URL('../src/index.ts', import.meta.url)),
      hooks: fileURLToPath(new URL('../src/hooks.ts', import.meta.url)),
      semanticControls: fileURLToPath(new URL('../src/semantic-controls.ts', import.meta.url)),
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
    external: ['react', 'react-dom', 'react/jsx-runtime', '@preact/signals-core'],
    loader: { '.wasm': 'file' },
  });

  const inputs = Object.keys(result.metafile.inputs);
  expect(inputs.some((input) => input.endsWith('src/index.ts'))).toBe(true);
  expect(inputs.some((input) => input.endsWith('src/hooks.ts'))).toBe(true);
  expect(inputs.some((input) => input.endsWith('src/semantic-controls.ts'))).toBe(true);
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
  expect(emittedText).not.toContain('formspec_wasm_tools');
});
