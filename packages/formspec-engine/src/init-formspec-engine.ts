/** @filedesc Runtime-only init subpath — must not reach the tools bridge, even by `import()`: bundlers emit its WASM (ADR 0050 §8). */

export { initFormspecEngine, isFormspecEngineInitialized } from './init-runtime.js';
export type { InitWasmOptions } from './wasm-bridge-runtime.js';
