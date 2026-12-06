/** @filedesc Runtime-only WASM initialization (`initFormspecEngine` / `isFormspecEngineInitialized`) with zero reference to tools WASM. */

import { initWasm, isWasmReady, type InitWasmOptions } from './wasm-bridge-runtime.js';

/**
 * Initialize the Formspec engine (loads and links the runtime Rust/WASM module).
 *
 * Call once during app startup (e.g. `await initFormspecEngine()` or `await initEngine()`).
 * Safe to call multiple times; concurrent calls share one load.
 *
 * Not required for `formspec-webcomponent` only: importing that package starts WASM load automatically.
 * A host with no way to fetch the `.wasm` asset passes its bytes as `wasmBytes`; they win over the
 * default load, but only if this is the first call to start one.
 */
export async function initFormspecEngine(options?: InitWasmOptions): Promise<void> {
    return initWasm(options);
}

/**
 * Whether {@link initFormspecEngine} has completed successfully in this JS realm.
 */
export function isFormspecEngineInitialized(): boolean {
    return isWasmReady();
}
