/** @filedesc A production Vite build of each runtime-only subpath emits the runtime WASM and no tools WASM. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const dist = new URL('../dist/', import.meta.url);

/** File names Vite emits for a page that initializes the engine from `entry`. */
async function emittedFiles(entry) {
    const id = 'virtual:form-page';
    const { output } = await build({
        configFile: false,
        logLevel: 'silent',
        root: fileURLToPath(new URL('.', import.meta.url)),
        plugins: [{
            name: 'form-page',
            resolveId: (source) => (source === id ? `\0${id}` : null),
            load: (loaded) => (loaded === `\0${id}`
                ? `import { initFormspecEngine } from ${JSON.stringify(fileURLToPath(new URL(entry, dist)))};\nawait initFormspecEngine();`
                : null),
        }],
        build: { write: false, minify: false, target: 'esnext', rollupOptions: { input: id } },
    });
    return output.map(({ fileName }) => fileName);
}

const wasm = (files, name) => files.filter((file) => file.endsWith('.wasm') && file.includes(name));

// Vite emits `new URL('….wasm', import.meta.url)` for every module it reaches, including one behind an
// `import()` that tree-shaking then removes. Only an import graph without the tools bridge stays small.
for (const entry of ['init-formspec-engine.js', 'engine-render-entry.js']) {
    test(`${entry} ships the runtime WASM alone`, async () => {
        const files = await emittedFiles(entry);
        assert.equal(wasm(files, 'formspec_wasm_runtime').length, 1);
        assert.deepEqual(wasm(files, 'formspec_wasm_tools'), []);
    });
}
