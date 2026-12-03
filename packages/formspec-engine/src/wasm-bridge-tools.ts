/** @filedesc Tools WASM — lazy init and wrappers for `formspec_wasm_tools` (lint, mapping, assembly, FEL authoring helpers). */

import { normalizeFelAnalysisError } from './fel/normalize-fel-analysis-error.js';
import { parseJsonExact } from '@formspec-org/integrity-canonical';
import type { ResponseSelectionRecord, SelectResponses } from '@formspec-org/types';
import {
    nodeFsModuleName,
    resolveWasmAssetPathForNode,
} from './wasm-bridge-shared.js';
import { getWasmModule, isWasmReady, type FELDependencies } from './wasm-bridge-runtime.js';
import type { FELConditionGroupLiftResult } from './interfaces.js';

export type WasmToolsModule = typeof import('../wasm-pkg-tools/formspec_wasm_tools.js');

let _wasmToolsReady = false;
let _initToolsPromise: Promise<void> | null = null;
let _wasmTools: WasmToolsModule | null = null;

/** Count of `import()` executions for tools glue (excludes early-return paths). For tests only. */
let _toolsWasmDynamicImportCount = 0;

/** Return each instance's sorted paths across FEL and creation-time declarations. */
export function getDefinitionInstanceReads(definition: unknown): Record<string, string[]> {
    return JSON.parse(wasmTools().getDefinitionInstanceReads(JSON.stringify(definition)));
}

/** Whether the tools WASM module has been initialized and is ready for use. */
export function isWasmToolsReady(): boolean {
    return _wasmToolsReady;
}

/**
 * Initialize the tools WASM module (lazy-only paths: lint/registry/mapping/changelog/assembly).
 * Safe to call multiple times — subsequent calls return the same promise.
 */
export async function initWasmTools(): Promise<void> {
    if (_wasmToolsReady) return;
    if (_initToolsPromise) return _initToolsPromise;

    _initToolsPromise = (async () => {
        try {
            if (!isWasmReady()) {
                throw new Error(
                    'Cannot load tools WASM: runtime WASM is not ready. Call await initFormspecEngine() first, then await initFormspecEngineTools().',
                );
            }
            getWasmModule();

            _toolsWasmDynamicImportCount += 1;
            const tools = await import('../wasm-pkg-tools/formspec_wasm_tools.js');
            const runningInNode = typeof globalThis.process !== 'undefined'
                && globalThis.process.versions?.node;
            let wasmBytes: Uint8Array | null = null;

            if (runningInNode && typeof tools.initSync === 'function') {
                const { readFileSync } = await import(/* @vite-ignore */ nodeFsModuleName);
                const wasmPath = await resolveWasmAssetPathForNode('../wasm-pkg-tools/formspec_wasm_tools_bg.wasm');
                wasmBytes = readFileSync(wasmPath);
            }

            if (typeof tools.initSync === 'function' && wasmBytes) {
                tools.initSync({ module: wasmBytes });
            } else if (typeof tools.default === 'function') {
                await tools.default({
                    module_or_path: new URL('../wasm-pkg-tools/formspec_wasm_tools_bg.wasm', import.meta.url),
                });
            }

            _wasmTools = tools;
            verifyRuntimeToolsCompatibility(tools);
            _wasmToolsReady = true;
        } catch (e) {
            _initToolsPromise = null;
            if (e instanceof Error && e.message.startsWith('Cannot load tools WASM')) {
                throw e;
            }
            if (e instanceof Error && e.message.includes('compatibility mismatch')) {
                throw e;
            }
            const inner = e instanceof Error ? e.message : String(e);
            throw new Error(
                `Formspec tools WASM failed to load: ${inner}. Ensure wasm-pkg-tools is built (npm run build:wasm) ` +
                    'and call await initFormspecEngineTools() after the runtime is ready.',
            );
        }
    })();

    return _initToolsPromise;
}

function wasmTools(): WasmToolsModule {
    if (!isWasmReady()) {
        throw new Error(
            'This API needs runtime WASM first. Call await initFormspecEngine() before tools-only functions (lint, mapping, tokenize, …).',
        );
    }
    if (!_wasmTools || !_wasmToolsReady) {
        throw new Error(
            'Formspec tools WASM is not loaded. Call await initFormspecEngineTools() before lint/mapping/assembly/tokenize APIs, ' +
                'or await assembleDefinition() to load tools lazily.',
        );
    }
    return _wasmTools;
}

/** Throws unless tools WASM is ready — use before sync tools calls. */
function assertWasmToolsReadySync(): void {
    if (!isWasmReady()) {
        throw new Error(
            'This API needs runtime WASM first. Call await initFormspecEngine() before tools-only functions.',
        );
    }
    if (!_wasmToolsReady || !_wasmTools) {
        throw new Error(
            'Formspec tools WASM is not loaded. Call await initFormspecEngineTools() after await initFormspecEngine(), ' +
                'or use await assembleDefinition() to load tools lazily.',
        );
    }
}

/**
 * Validates paired runtime/tools split ABI strings (same contract as `formspecWasmSplitAbiVersion()` in WASM).
 * Exported for unit tests; `initWasmTools` uses this after loading the tools module.
 */
export function assertRuntimeToolsSplitAbiMatch(runtimeVersion: string, toolsVersion: string): void {
    if (runtimeVersion !== toolsVersion) {
        throw new Error(
            `WASM runtime/tools compatibility mismatch: runtime ABI=${runtimeVersion}, tools ABI=${toolsVersion}. ` +
                'Rebuild wasm-pkg-runtime and wasm-pkg-tools from the same formspec-wasm commit.',
        );
    }
}

function verifyRuntimeToolsCompatibility(toolsMod: WasmToolsModule): void {
    assertRuntimeToolsSplitAbiMatch(
        getWasmModule().formspecWasmSplitAbiVersion(),
        toolsMod.formspecWasmSplitAbiVersion(),
    );
}

/** @internal Test helper — dynamic `import()` count for tools JS glue. */
export function getToolsWasmDynamicImportCountForTest(): number {
    return _toolsWasmDynamicImportCount;
}

/** @internal Reset import counter (use only in isolated test processes). */
export function resetToolsWasmDynamicImportCountForTest(): void {
    _toolsWasmDynamicImportCount = 0;
}

// ---------------------------------------------------------------------------
// Typed wrappers — tools `formspec_wasm_tools` only
// ---------------------------------------------------------------------------

const verifiedObjectToken = new WeakMap<object, string>();
const verifiedRecordToken = new WeakMap<ResponseSelectionRecord, object>();

/**
 * Parse exact JSON once and return an unforgeable token proving the text is
 * one complete JSON object so `selectResponses` can embed it without re-parsing.
 */
export function parseVerifiedJsonObject(text: string): { value: Record<string, unknown>; token: object } {
    if (typeof text !== 'string') {
        throw new TypeError('A selection record must contain one Response object.');
    }
    const value: unknown = parseJsonExact(text);
    if (
        typeof value !== 'object' || value === null || Array.isArray(value)
        || Object.getPrototypeOf(value) !== Object.prototype
    ) {
        throw new TypeError('A selection record must contain one Response object.');
    }
    const token = Object.freeze({});
    verifiedObjectToken.set(token, text);
    return { value: value as Record<string, unknown>, token };
}

/** Associate a previously verified JSON object token with a shallow copy of a selection record. */
export function attachVerifiedJsonToken(
    record: ResponseSelectionRecord,
    token: object,
): ResponseSelectionRecord {
    const tagged: ResponseSelectionRecord = { ...record };
    verifiedRecordToken.set(tagged, token);
    return tagged;
}

/**
 * Execute an authorized preview Response selection after initializing tools WASM.
 * Set `context.upstreamSubject` to null when the upstream Definition has no subject.
 */
export const selectResponses: SelectResponses = (records, selection, context) => {
    const recordJson = records.map(record => {
        if (record.responseJson === undefined) return JSON.stringify(record);
        const { scope, kind, recordId, implicitSubjectId, responseJson } = record;
        // Validate one complete object before embedding it. A bracket check alone
        // would allow the text to inject sibling record fields. Pass the original
        // text to Rust as RawValue so digits and duplicate members stay visible.
        const token = verifiedRecordToken.get(record);
        if (token === undefined || verifiedObjectToken.get(token) !== responseJson) {
            if (typeof responseJson !== 'string') {
                throw new TypeError('A selection record must contain one Response object.');
            }
            const parsed: unknown = JSON.parse(responseJson);
            if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
                throw new TypeError('A selection record must contain one Response object.');
            }
        }
        const metadata = JSON.stringify({ scope, kind, recordId, implicitSubjectId });
        return `${metadata.slice(0, -1)},"response":${responseJson}}`;
    });
    const resultJson = wasmTools().selectResponsesJson(
        `[${recordJson.join(',')}]`,
        JSON.stringify(selection),
        JSON.stringify(context),
    );
    return parseJsonExact(resultJson) as ReturnType<SelectResponses>;
};

/** Check whether authored specifies a valid Response ordering instant. */
export function isValidResponseAuthored(authored: string): boolean {
    return wasmTools().isValidResponseAuthored(authored);
}

/** Parse a FEL expression and return whether it's valid. */
export function wasmParseFel(expression: string): boolean {
    assertWasmToolsReadySync();
    const fn = wasmTools().parseFel;
    return fn(expression);
}

/** Tokenize a FEL expression and return positioned token records. */
export function wasmTokenizeFel(expression: string): Array<{
    tokenType: string;
    text: string;
    start: number;
    end: number;
}> {
    assertWasmToolsReadySync();
    const fn = wasmTools().tokenizeFel;
    const resultJson = fn(expression);
    return JSON.parse(resultJson);
}

/** Extract full dependency info from a FEL expression. */
export function wasmExtractDependencies(expression: string): FELDependencies {
    assertWasmToolsReadySync();
    const resultJson = wasmTools().extractDependencies(expression);
    return JSON.parse(resultJson);
}

/** Detect the document type of a Formspec JSON document. */
export function wasmDetectDocumentType(doc: unknown): string | null {
    assertWasmToolsReadySync();
    return wasmTools().detectDocumentType(JSON.stringify(doc)) ?? null;
}

/** Convert a JSON Pointer into a JSONPath string. */
export function wasmJsonPointerToJsonPath(pointer: string): string {
    assertWasmToolsReadySync();
    return wasmTools().jsonPointerToJsonPath(pointer);
}

/** Plan schema validation dispatch and component-node target enumeration. */
export function wasmPlanSchemaValidation(
    doc: unknown,
    documentType?: string | null,
): {
    documentType: string | null;
    mode: 'unknown' | 'document' | 'component';
    componentTargets: Array<{
        pointer: string;
        component: string;
        node: any;
    }>;
    error?: string | null;
} {
    assertWasmToolsReadySync();
    const resultJson = wasmTools().planSchemaValidation(
        JSON.stringify(doc),
        documentType ?? undefined,
    );
    return JSON.parse(resultJson);
}

/** Assemble a definition by resolving $ref inclusions. */
export function wasmAssembleDefinition(
    definition: unknown,
    fragments: Record<string, unknown>,
): {
    definition: any;
    warnings: string[];
    errors: string[];
    assembledFrom?: Array<{
        url: string;
        version: string;
        keyPrefix?: string;
        fragment?: string;
    }>;
} {
    assertWasmToolsReadySync();
    const resultJson = wasmTools().assembleDefinition(
        JSON.stringify(definition),
        JSON.stringify(fragments),
    );
    return JSON.parse(resultJson);
}

/** Execute a mapping transform. */
export function wasmExecuteMapping(
    rules: unknown[],
    source: unknown,
    direction: 'forward' | 'reverse',
): { direction: string; output: any; rulesApplied: number; diagnostics: any[] } {
    assertWasmToolsReadySync();
    const resultJson = wasmTools().executeMappingRules(
        JSON.stringify(rules),
        JSON.stringify(source),
        direction,
    );
    return JSON.parse(resultJson);
}

/** Execute a full mapping document (rules + defaults + autoMap). */
export function wasmExecuteMappingDoc(
    doc: unknown,
    source: unknown,
    direction: 'forward' | 'reverse',
): { direction: string; output: any; rulesApplied: number; diagnostics: any[] } {
    assertWasmToolsReadySync();
    const resultJson = wasmTools().executeMappingDocument(
        JSON.stringify(doc),
        JSON.stringify(source),
        direction,
    );
    return JSON.parse(resultJson);
}

/** The receiving Definition and the authored binding for a response read. */
export type ProjectionConsumer =
    | { kind: 'instance'; name: string; definition: unknown }
    | { kind: 'prefill'; mapped: boolean; definition: unknown };

export interface WasmLintDocumentOptions {
    registryDocuments?: unknown[];
    mode?: string;
    definitionDocument?: unknown;
    /** Host input for a Definition-associated Mapping. Requires the paired Definition. */
    mappingSourceContext?: {
        /** JSON Schema for the host metadata and the Definition data root. */
        schema: unknown;
        /** Dotted path to the Definition data object within the host input. */
        dataPath: string;
    };
    /** Exact paired freestanding Screener for Locale 2.1 item and target checks. */
    screenerDocument?: unknown;
    themeDocument?: unknown;
    componentDocuments?: unknown[];
    localeDocuments?: unknown[];
    appGraphValidationReport?: unknown;
    schemaOnly?: boolean;
    noFel?: boolean;
    /** For an AppGraph projection check, pass all loaded Definitions for the selected URL. */
    upstreamDefinitions?: readonly unknown[];
    /** Resolved Mapping documents paired with their canonical catalog URL for mapped catalog sources. */
    mappingDocuments?: readonly { url: string; document: unknown }[];
    /** The consuming form and how it receives data, or null for a widget. */
    projectionConsumer?: ProjectionConsumer | null;
}

/** Analyze an expression with the same Definition declarations used by document lint. */
export function analyzeExpressionInDefinition(
    definition: unknown, expression: string, registryDocuments: readonly unknown[],
    target?: string, mapping = false,
) {
    const result: import('./wasm-bridge-runtime.js').WasmFelAnalysisResultJson & {
        findings: Array<{ name: string; code: string; severity: 'error' | 'warning'; message: string; variableHint: boolean }>;
    } = JSON.parse(wasmTools().analyzeExpressionInDefinition(
        JSON.stringify(definition), expression, JSON.stringify(registryDocuments), target, mapping,
    ));
    return { ...result, errors: result.errors.map(error => normalizeFelAnalysisError(expression, error)) };
}

export interface InstanceProjectionDiagnostic {
    code: string;
    jsonPointer: string;
    upstreamVersion: string | null;
    message: string;
}

/** Check an instance or catalog source against every eligible upstream Definition. */
export function checkInstanceProjection(
    source: unknown,
    projectionConsumer: ProjectionConsumer | null,
    upstreamDefinitions: readonly unknown[],
    mappingDocuments?: readonly { url: string; document: unknown }[],
): InstanceProjectionDiagnostic[] {
    assertWasmToolsReadySync();
    return JSON.parse(wasmTools().checkResponseProjection(
        JSON.stringify(source),
        JSON.stringify(projectionConsumer),
        JSON.stringify(upstreamDefinitions),
        mappingDocuments === undefined ? undefined : JSON.stringify(mappingDocuments),
    ));
}

/** Lint a Formspec document, or check a response projection when given upstream Definitions. */
export function wasmLintDocument(
    doc: unknown,
    options?: WasmLintDocumentOptions,
): {
    documentType: string | null;
    valid: boolean;
    diagnostics: any[];
    appGraphReport?: { ok: boolean; diagnostics: any[] };
    instanceProjectionDiagnostics?: InstanceProjectionDiagnostic[];
} {
    if (options?.upstreamDefinitions !== undefined) {
        if (options.projectionConsumer === undefined) {
            throw new TypeError('Projection checks require the receiving form and binding, or null for a widget.');
        }
        const instanceProjectionDiagnostics = checkInstanceProjection(
            doc,
            options.projectionConsumer,
            options.upstreamDefinitions,
            options.mappingDocuments,
        );
        return { documentType: null, valid: instanceProjectionDiagnostics.length === 0, diagnostics: [], instanceProjectionDiagnostics };
    }
    assertWasmToolsReadySync();
    const optionsJson =
        options === undefined ? undefined : JSON.stringify(options);
    // WASM glue is regenerated by `npm run build:wasm:tools`; optional second arg matches Rust `lint_document`.
    const lintDocument = wasmTools().lintDocument as (
        docJson: string,
        optionsJson?: string,
    ) => string;
    const resultJson = lintDocument(JSON.stringify(doc), optionsJson);
    return JSON.parse(resultJson);
}

/** @deprecated Use `wasmLintDocument(doc, { registryDocuments })`. */
export function wasmLintDocumentWithRegistries(
    doc: unknown,
    registries: unknown[],
): { documentType: string | null; valid: boolean; diagnostics: any[] } {
    return wasmLintDocument(doc, { registryDocuments: registries });
}

/** Collect the rewriteable targets in a FEL expression. */
export function wasmCollectFelRewriteTargets(expression: string): {
    fieldPaths: string[];
    currentPaths: string[];
    variables: string[];
    instanceNames: string[];
    navigationTargets: Array<{ functionName: 'prev' | 'next' | 'parent'; name: string }>;
} {
    assertWasmToolsReadySync();
    const fn = wasmTools().collectFelRewriteTargets;
    const resultJson = fn(expression);
    return JSON.parse(resultJson);
}

/** Rewrite a FEL expression using explicit rewrite maps. */
export function wasmRewriteFelReferences(
    expression: string,
    rewrites: {
        fieldPaths?: Record<string, string>;
        currentPaths?: Record<string, string>;
        variables?: Record<string, string>;
        instanceNames?: Record<string, string>;
        navigationTargets?: Record<string, string>;
    },
): string {
    assertWasmToolsReadySync();
    const fn = wasmTools().rewriteFelReferences;
    return fn(expression, JSON.stringify(rewrites));
}

/** Rewrite FEL using definition-assembly `RewriteMap` JSON (fragment + host keys). */
export function wasmRewriteFelForAssembly(expression: string, mapJson: string): string {
    assertWasmToolsReadySync();
    return wasmTools().rewriteFelForAssembly(expression, mapJson);
}

/** Rewrite FEL expressions embedded in {{...}} interpolation segments. */
export function wasmRewriteMessageTemplate(
    message: string,
    rewrites: {
        fieldPaths?: Record<string, string>;
        currentPaths?: Record<string, string>;
        variables?: Record<string, string>;
        instanceNames?: Record<string, string>;
        navigationTargets?: Record<string, string>;
    },
): string {
    assertWasmToolsReadySync();
    return wasmTools().rewriteMessageTemplate(message, JSON.stringify(rewrites));
}

/** Print a FEL expression AST back to normalized source. */
export function wasmPrintFel(expression: string): string {
    assertWasmToolsReadySync();
    const fn = wasmTools().printFel;
    return fn(expression);
}

/** Parse FEL and lift a homogeneous `and` / `or` chain into Studio condition-group JSON when possible. */
export function wasmTryLiftConditionGroup(expression: string): FELConditionGroupLiftResult {
    assertWasmToolsReadySync();
    return JSON.parse(wasmTools().tryLiftConditionGroup(expression)) as FELConditionGroupLiftResult;
}

/** Return the builtin FEL function catalog exported by the Rust runtime. */
export function wasmListBuiltinFunctions(): Array<{
    name: string;
    category: string;
    signature: string;
    description: string;
}> {
    assertWasmToolsReadySync();
    const resultJson = wasmTools().listBuiltinFunctions();
    return JSON.parse(resultJson);
}

/** Parse and validate a registry document, returning summary metadata. */
export function wasmParseRegistry(registry: unknown): {
    publisher: {
        name?: string | Record<string, string>;
        identifier?: string | null;
        homepage?: string | null;
        url?: string | null;
        contactPoint?: Array<{
            contactType?: string | null;
            email?: string | null;
            telephone?: string | null;
            url?: string | null;
            availableLanguage?: string[];
        }>;
        contact?: string | null;
    };
    published?: string;
    entryCount: number;
    validationIssues: any[];
    warnings: Array<{
        kind: 'deprecatedField';
        field: string;
        replacement: string;
    }>;
} {
    assertWasmToolsReadySync();
    const resultJson = wasmTools().parseRegistry(JSON.stringify(registry));
    return JSON.parse(resultJson);
}

/** Find the highest-version registry entry matching a name and version constraint. */
export function wasmFindRegistryEntry(
    registry: unknown,
    name: string,
    versionConstraint = '',
): any | null {
    assertWasmToolsReadySync();
    const resultJson = wasmTools().findRegistryEntry(
        JSON.stringify(registry),
        name,
        versionConstraint,
    );
    return JSON.parse(resultJson);
}

/** One thing the JSON-LD context derivation could not honor (Ontology spec §6.2). */
export interface JsonLdContextDiagnostic {
    kind: 'collision' | 'unbound-repeatable' | 'unsupported-type';
    /** Dotted Definition path of the item that could not be honored. */
    path: string;
    /** The item's JSON key. */
    key: string;
    /** Term definition that stays in the context (collisions only). */
    existingId?: string;
    /** Term definition the item needed. */
    newId?: string;
}

/** Derive the JSON-LD `@context` for a definition from an ontology document's concept bindings (Ontology §6.2). */
export function wasmDeriveJsonLdContext(
    definition: unknown,
    ontology: unknown,
): { context: Record<string, unknown>; diagnostics: JsonLdContextDiagnostic[] } {
    assertWasmToolsReadySync();
    const resultJson = wasmTools().deriveJsonLdContext(
        JSON.stringify(definition),
        JSON.stringify(ontology),
    );
    return JSON.parse(resultJson);
}

/** Validate a lifecycle transition between two registry statuses. */
export function wasmValidateLifecycleTransition(from: string, to: string): boolean {
    assertWasmToolsReadySync();
    return wasmTools().validateLifecycleTransition(from, to);
}

/** Construct a well-known registry URL from a base URL. */
export function wasmWellKnownRegistryUrl(baseUrl: string): string {
    assertWasmToolsReadySync();
    return wasmTools().wellKnownRegistryUrl(baseUrl);
}

/** Generate a structured changelog between two definitions. */
export function wasmGenerateChangelog(
    oldDefinition: unknown,
    newDefinition: unknown,
    definitionUrl: string,
): any {
    assertWasmToolsReadySync();
    const resultJson = wasmTools().generateChangelog(
        JSON.stringify(oldDefinition),
        JSON.stringify(newDefinition),
        definitionUrl,
    );
    return JSON.parse(resultJson);
}

/** Validate enabled x-extension usage in an item tree against registry entries. */
export function wasmValidateExtensionUsage(
    items: unknown[],
    registryEntries: Record<string, unknown>,
): Array<{
    path: string;
    extension: string;
    severity: 'error' | 'warning' | 'info';
    code: 'UNRESOLVED_EXTENSION' | 'EXTENSION_RETIRED' | 'EXTENSION_DEPRECATED';
    message: string;
}> {
    assertWasmToolsReadySync();
    const resultJson = wasmTools().validateExtensionUsage(
        JSON.stringify(items),
        JSON.stringify(registryEntries),
    );
    return JSON.parse(resultJson);
}

/** Resolve a terminology binding across Registry documents using Ontology-over-Registry precedence. */
export function wasmResolveVocabulary(
    registries: unknown[],
    system: string,
    version?: string,
    filter?: import('./interfaces.js').VocabularyFilter,
): import('./interfaces.js').ResolvedVocabulary {
    assertWasmToolsReadySync();
    const resultJson = wasmTools().resolveVocabulary(
        JSON.stringify(registries),
        system,
        version,
        filter ? JSON.stringify(filter) : undefined,
    );
    return JSON.parse(resultJson);
}
