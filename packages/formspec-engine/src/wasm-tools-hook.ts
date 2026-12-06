/** @filedesc Zero-dependency hook cell connecting optional tools WASM to runtime callers without statically importing `wasm-bridge-tools`. */

export interface WasmToolsHook {
    isReady(): boolean;
    executeMappingDoc(
        doc: unknown,
        source: unknown,
        direction: 'forward' | 'reverse',
    ): { direction: string; output: any; rulesApplied: number; diagnostics: any[] };
}

let _hook: WasmToolsHook | null = null;

/** Called by `wasm-bridge-tools` once the tools WASM module is loaded. */
export function registerWasmToolsHook(hook: WasmToolsHook): void {
    _hook = hook;
}

/** Whether tools WASM has been loaded and registered in this JS realm. */
export function isRegisteredWasmToolsReady(): boolean {
    return _hook?.isReady() ?? false;
}

/** Execute a mapping document through the registered tools WASM module (for `sourceSchema` validation). */
export function executeRegisteredToolsMappingDoc(
    doc: unknown,
    source: unknown,
    direction: 'forward' | 'reverse',
): { direction: string; output: any; rulesApplied: number; diagnostics: any[] } {
    if (!_hook || !_hook.isReady()) {
        throw new Error(
            'Formspec tools WASM is not loaded. Call await initFormspecEngineTools() after await initFormspecEngine().',
        );
    }
    return _hook.executeMappingDoc(doc, source, direction);
}
