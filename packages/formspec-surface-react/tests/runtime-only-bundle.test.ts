// @vitest-environment node
/** @filedesc Bundling `@formspec-org/surface-react` and `/core` reaches only runtime WASM and never tools WASM. */
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { expect, it } from 'vitest';

it('ships the runtime WASM and leaves the tools WASM out of root and /core builds', async () => {
  const result = await build({
    entryPoints: {
      core: fileURLToPath(new URL('../dist/core.js', import.meta.url)),
      index: fileURLToPath(new URL('../dist/index.js', import.meta.url)),
    },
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
  expect(inputs.some((input) => input.includes('formspec_wasm_runtime'))).toBe(true);
  expect(inputs.filter((input) => input.includes('wasm-pkg-tools') || input.includes('wasm-bridge-tools') || input.includes('fel-api-tools'))).toEqual([]);

  const emittedText = result.outputFiles.map((file) => file.text).join('\n');
  expect(emittedText).toContain('formspec_wasm_runtime_bg.wasm');
  expect(emittedText).not.toContain('formspec_wasm_tools');
});
