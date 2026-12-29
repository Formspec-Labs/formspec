#!/usr/bin/env node
/**
 * @filedesc Assert `formspec_wasm_runtime_bg.wasm` gzipped size stays under budget.
 *
 * Baseline before Tier 3 slimming: 2,444.6 KiB raw / 987.9 KiB gzip.
 * Post-slimming measured size (with linear-time `regex-lite` in Rust, no JS `RegExp` bridge):
 * ~1,356.6 KiB raw / ~488.4 KiB gzip (-9) (~380.9 KiB brotli).
 * Budget is set to 520 KiB gzip (~6.5% headroom above measured, catching any accidental
 * re-introduction of `regex`/`semver_rs`/`fancy-regex`, `url`/`idna`/ICU tables,
 * `intl_pluralrules`, `formspec-changeset`, or `-Oz` cross-function inlining bloat).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const MAX_GZIP_KIB = 520;
const MAX_GZIP_BYTES = MAX_GZIP_KIB * 1024;

const here = dirname(fileURLToPath(import.meta.url));
const wasmPath = join(here, '..', 'wasm-pkg-runtime', 'formspec_wasm_runtime_bg.wasm');
const rawBytes = readFileSync(wasmPath);
const gzipBytes = gzipSync(rawBytes, { level: 9 });

const rawKib = (rawBytes.length / 1024).toFixed(1);
const gzipKib = (gzipBytes.length / 1024).toFixed(1);

assert.ok(
    gzipBytes.length <= MAX_GZIP_BYTES,
    `formspec_wasm_runtime_bg.wasm gzipped size ${gzipKib} KiB (${gzipBytes.length} bytes) exceeds budget of ${MAX_GZIP_KIB} KiB (${MAX_GZIP_BYTES} bytes) [raw: ${rawKib} KiB]`,
);

console.log(
    `OK: formspec_wasm_runtime_bg.wasm raw=${rawKib} KiB (${rawBytes.length} B), gzip=${gzipKib} KiB (${gzipBytes.length} B) <= ${MAX_GZIP_KIB} KiB budget`,
);
