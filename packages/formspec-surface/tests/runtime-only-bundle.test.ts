// @vitest-environment node
/** @filedesc Bundling every public `@formspec-org/surface` entrypoint from source reaches only runtime WASM and never tools WASM. */
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { expect, it } from 'vitest';

it('leaves tools WASM out of all @formspec-org/surface entrypoints', async () => {
  const result = await build({
    entryPoints: {
      index: fileURLToPath(new URL('../src/index.ts', import.meta.url)),
      draftPortConformance: fileURLToPath(
        new URL('../src/draft-port-conformance.ts', import.meta.url),
      ),
    },
    tsconfig: fileURLToPath(new URL('../tsconfig.json', import.meta.url)),
    bundle: true,
    write: false,
    metafile: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    outdir: 'out',
    loader: { '.wasm': 'file' },
  });

  const inputs = Object.keys(result.metafile.inputs);
  expect(inputs.some((input) => input.endsWith('src/index.ts'))).toBe(true);
  expect(inputs.some((input) => input.endsWith('src/draft-port-conformance.ts'))).toBe(true);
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
