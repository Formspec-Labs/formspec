/** @filedesc Public `initFormspecEngine` / `initFormspecEngineTools` — runtime WASM only until tools APIs run (ADR 0050 §8). */

import { initFormspecEngine, isFormspecEngineInitialized } from './init-runtime.js';
import { isRegisteredWasmToolsReady } from './wasm-tools-hook.js';
import type { wasmLintDocument as WasmLintDocumentFn } from './wasm-bridge-tools.js';

export { initFormspecEngine, isFormspecEngineInitialized };

/**
 * Initialize the tools WASM module used by lint/registry-authoring/changelog/sourceSchema helpers.
 * Runtime-first and preview flows do not need this.
 */
export async function initFormspecEngineTools(): Promise<void> {
    const { initWasmTools } = await import('./wasm-bridge-tools.js');
    return initWasmTools();
}

/** Whether the tools WASM module has completed initialization. */
export function isFormspecEngineToolsInitialized(): boolean {
    return isRegisteredWasmToolsReady();
}

/** Load the native document linter for hosts performing bundle admission. */
export async function loadProjectionLinter(): Promise<typeof WasmLintDocumentFn> {
    await initFormspecEngine();
    const { initWasmTools, wasmLintDocument } = await import('./wasm-bridge-tools.js');
    await initWasmTools();
    return wasmLintDocument;
}
