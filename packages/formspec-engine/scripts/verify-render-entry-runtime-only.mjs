#!/usr/bin/env node
/** @filedesc Assert compiled `engine-render-entry.js` has no static `fel-api` / tools bridge / tools wasm paths (ADR 0050 §8). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const filesToCheck = [
    ['engine-render-entry.js', join(here, '..', 'dist', 'engine-render-entry.js')],
    ['core-exports.js', join(here, '..', 'dist', 'core-exports.js')],
    ['mapping/RuntimeMappingEngine.js', join(here, '..', 'dist', 'mapping', 'RuntimeMappingEngine.js')],
];

for (const [label, filePath] of filesToCheck) {
    const src = readFileSync(filePath, 'utf8');
    assert.ok(!src.includes('./fel/fel-api'), `${label} must not import fel tooling facade module`);
    assert.ok(!src.includes('wasm-bridge-tools'), `${label} must not reference tools bridge`);
    assert.ok(!src.includes('init-formspec-engine'), `${label} must not reference tools init entry`);
    assert.ok(!src.includes('wasm-pkg-tools'), `${label} must not reference tools wasm package path`);
    assert.ok(!src.includes('formspec_wasm_tools'), `${label} must not reference tools wasm module name`);
}
