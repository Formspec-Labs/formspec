// @vitest-environment node
/** @filedesc A production Vite build of a `<formspec-render>` page emits no tools WASM. */
import { fileURLToPath } from 'node:url';
import { build, type Rollup } from 'vite';
import { expect, it } from 'vitest';

it('ships the runtime WASM and leaves the tools WASM out', async () => {
    const { output } = await build({
        configFile: false,
        logLevel: 'silent',
        build: {
            write: false,
            minify: false,
            target: 'esnext',
            rollupOptions: { input: fileURLToPath(new URL('../src/index.ts', import.meta.url)) },
        },
    }) as Rollup.RollupOutput;

    const wasm = output.map(({ fileName }) => fileName).filter((file) => file.endsWith('.wasm'));
    expect(wasm).toHaveLength(1);
    expect(wasm[0]).toContain('formspec_wasm_runtime');
}, 60_000);
