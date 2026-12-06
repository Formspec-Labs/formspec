/** @filedesc Runtime WASM — init, accessors, and wrappers that use only the runtime `formspec_wasm_runtime` module. */
import { parseJsonExact } from '@formspec-org/integrity-canonical';
import type { FormDefinition, FormResponse, ResponseSelectionDelivery, ResponseSelectionRecord, SelectResponses } from '@formspec-org/types';

/** Decode the maintained WASM protocol without rounding its numeric leaves. */
function parseWasmJson<T = any>(text: string): T { return parseJsonExact(text) as T; }


/** Parsed JSON from `fel_analysis_to_json_value` (Rust) — pass through to {@link normalizeFelAnalysisError}. */
export type WasmFelAnalysisResultJson = {
    valid: boolean;
    errors: Array<
        | string
        | {
              message: string;
              span?: { start: number; end: number } | null;
          }
    >;
    warnings: string[];
    references: string[];
    variables: string[];
    functions: string[];
};

import {
    nodeFsModuleName,
    resolveWasmAssetPathForNode,
} from './wasm-bridge-shared.js';

let _wasmReady = false;
let _initPromise: Promise<void> | null = null;

export type WasmModule = typeof import('../wasm-pkg-runtime/formspec_wasm_runtime.js');

let _wasm: WasmModule | null = null;

/** Whether the WASM module has been initialized and is ready for use. */
export function isWasmReady(): boolean {
    return _wasmReady;
}

/** How the host supplies the WASM module. */
export interface InitWasmOptions {
    /**
     * The runtime `.wasm` bytes, for a host that cannot fetch the sibling asset (a self-contained page,
     * a sandbox with no network). Used in place of the Node file read and the browser fetch.
     */
    wasmBytes?: BufferSource;
}

/**
 * Initialize the WASM module. Safe to call multiple times — subsequent calls
 * return the same promise. Resolves when WASM is ready; rejects on failure.
 *
 * With `wasmBytes`, instantiates from those bytes.
 * In Node.js, otherwise uses `initSync()` with bytes read from disk.
 * In browsers, otherwise the generated wasm-bindgen loader fetches the sibling `.wasm` asset via URL.
 */
export async function initWasm(options: InitWasmOptions = {}): Promise<void> {
    if (_wasmReady) return;
    if (_initPromise) return _initPromise;

    _initPromise = (async () => {
        try {
            const runtime = await import('../wasm-pkg-runtime/formspec_wasm_runtime.js');
            const runningInNode = typeof globalThis.process !== 'undefined'
                && globalThis.process.versions?.node;
            let wasmBytes: BufferSource | null = options.wasmBytes ?? null;

            if (!wasmBytes && runningInNode && typeof runtime.initSync === 'function') {
                const { readFileSync } = await import(/* @vite-ignore */ nodeFsModuleName);
                const wasmPath = await resolveWasmAssetPathForNode(
                    '../wasm-pkg-runtime/formspec_wasm_runtime_bg.wasm',
                );
                wasmBytes = readFileSync(wasmPath);
            }

            if (typeof runtime.initSync === 'function' && wasmBytes) {
                runtime.initSync({ module: wasmBytes });
            } else if (typeof runtime.default === 'function') {
                await runtime.default({
                    module_or_path: new URL('../wasm-pkg-runtime/formspec_wasm_runtime_bg.wasm', import.meta.url),
                });
            }

            _wasm = runtime;
            _wasmReady = true;
        } catch (e) {
            _initPromise = null;
            throw e;
        }
    })();

    return _initPromise;
}

function wasm(): WasmModule {
    if (!_wasm || !_wasmReady) {
        throw new Error(
            'Formspec runtime WASM is not initialized. Call await initFormspecEngine() (or await initWasm()) before using the engine.',
        );
    }
    return _wasm;
}

/**
 * Initialized runtime module — for `wasm-bridge-tools` only (ABI check).
 * Not re-exported from the public `wasm-bridge` barrel.
 */
export function getWasmModule(): WasmModule {
    return wasm();
}

// ---------------------------------------------------------------------------
// Typed wrappers — runtime `formspec_wasm_runtime` only
// ---------------------------------------------------------------------------

/** In-band result from `evalFEL` / `evalFELWithContext` (Locale §3.3.1 rule 2). */
export interface FelEvalResult {
    value: unknown;
    hasErrorDiagnostics: boolean;
}

function parseFelEvalEnvelope(resultJson: string): FelEvalResult {
    const parsed = parseWasmJson(resultJson) as FelEvalResult;
    if (
        parsed &&
        typeof parsed === 'object' &&
        'value' in parsed &&
        typeof parsed.hasErrorDiagnostics === 'boolean'
    ) {
        return parsed;
    }
    throw new Error(
        'evalFel returned unexpected JSON (expected { value, hasErrorDiagnostics })',
    );
}

/** Evaluate a FEL expression with optional field values. Returns the evaluated value. */
export function wasmEvalFel(expression: string, fields: Record<string, any> = {}): any {
    const fn = wasm().evalFel;
    return parseFelEvalEnvelope(fn(expression, JSON.stringify(fields))).value;
}

/** FEL evaluation context for the richer WASM evaluator. */
export interface WasmFelContext {
    fields: Record<string, any>;
    variables?: Record<string, any>;
    mipStates?: Record<string, { valid?: boolean; relevant?: boolean; readonly?: boolean; required?: boolean }>;
    repeatContext?: {
        current: any;
        index: number;
        count: number;
        collection?: any[];
        parent?: WasmFelContext['repeatContext'];
    };
    instances?: Record<string, any>;
    nowIso?: string;
    /** Active locale code (BCP 47) — backs `locale()` and default for `pluralCategory()`. */
    locale?: string;
    /** The active Locale document's `formats.date` patterns by `formatDate` style (Locale §2.4). */
    dateFormats?: Record<string, string>;
    /** Runtime metadata bag — backs `runtimeMeta(key)`. */
    meta?: Record<string, string | number | boolean>;
}

/** Evaluate a FEL expression with full FormspecEnvironment context (value + diagnostics flag). */
export function wasmEvalFelWithContextEnvelope(
    expression: string,
    context: WasmFelContext,
    extensions?: FelExtensionHost,
): FelEvalResult {
    const fn = wasm().evalFelWithContext;
    const resultJson = fn(expression, JSON.stringify(context), extensions);
    return parseFelEvalEnvelope(resultJson);
}

/** Host extension functions (Core §3.12) handed to evaluating exports; Rust calls `arity` and `invoke`. */
export type FelExtensionHost = import('../wasm-pkg-runtime/formspec_wasm_runtime.js').FelExtensionHost;

/** Host extension constraint evaluators (Core §8.1) handed to evaluating exports. */
export type ExtensionConstraintHost = import('../wasm-pkg-runtime/formspec_wasm_runtime.js').ExtensionConstraintHost;

/** Throws when `name` may not be an extension function: a FEL built-in or reserved word (Core §3.12). */
export function wasmCheckFelExtensionName(name: string): void {
    wasm().checkFelExtensionName(name);
}

/**
 * A single recorded event during FEL evaluation.
 *
 * Mirrors `fel_core::TraceStep` verbatim — the `kind` discriminant is the
 * PascalCase Rust variant name. Extend this union only when the Rust enum
 * grows a new variant; every variant here must exist in Rust.
 */
export type FelTraceStep =
    | {
        /** A `$field` reference was resolved against the environment. */
        kind: 'FieldResolved';
        /** Dotted path as written in source (e.g. `foo`, `items[2].amount`). */
        path: string;
        /** Value returned by the environment, projected to JSON. */
        value: unknown;
    }
    | {
        /** A function call completed and returned a value. */
        kind: 'FunctionCalled';
        /** Function name as written in source. */
        name: string;
        /** Argument values, in order. */
        args: unknown[];
        /** Return value. */
        result: unknown;
    }
    | {
        /** A binary operator produced a result from two operand values. */
        kind: 'BinaryOp';
        /** Operator symbol (`+`, `==`, `and`, ...). */
        op: string;
        /** Left-hand value. */
        lhs: unknown;
        /** Right-hand value. */
        rhs: unknown;
        /** Result value. */
        result: unknown;
    }
    | {
        /** A conditional selected a branch. */
        kind: 'IfBranch';
        /** The evaluated condition value. */
        condition_value: unknown;
        /** Which branch was taken: `"then"` or `"else"`. */
        branch_taken: 'then' | 'else';
    }
    | {
        /** A logical operator short-circuited; the right-hand side was not evaluated. */
        kind: 'ShortCircuit';
        /** Operator symbol (`and` or `or`). */
        op: string;
        /** Human-readable reason. */
        reason: string;
    };

/** Result of a traced FEL evaluation. */
export interface FelTraceResult {
    /** Evaluated value (JSON-projected — no FEL type tags). */
    value: unknown;
    /** True when error-severity diagnostics were recorded (Locale §3.3.1 rule 2). */
    hasErrorDiagnostics: boolean;
    /** Diagnostics emitted during evaluation. */
    diagnostics: Array<Record<string, unknown>>;
    /** Ordered trace steps, appended in evaluation order. */
    trace: FelTraceStep[];
}

/**
 * Evaluate a FEL expression with a structured trace of evaluation steps.
 *
 * Opt-in tracing path — use when surfacing evaluation to humans or LLMs
 * (MCP tools, error explainers). Values in the trace are projected to JSON,
 * losing FEL type fidelity (money/date) but gaining universal readability.
 */
export function wasmEvalFelWithTrace(
    expression: string,
    fields: Record<string, unknown> = {},
): FelTraceResult {
    const fn = wasm().evalFelWithTrace;
    const resultJson = fn(expression, JSON.stringify(fields));
    return parseWasmJson(resultJson);
}

/** Evaluate a FEL expression against full FormspecEnvironment context and trace each step. */
export function wasmEvalFelWithContextTrace(
    expression: string,
    context: WasmFelContext,
    extensions?: FelExtensionHost,
): FelTraceResult {
    const fn = wasm().evalFelWithContextTrace;
    const resultJson = fn(expression, JSON.stringify(context), extensions);
    return parseWasmJson(resultJson);
}

/** Interpolation result from Rust: resolved text plus one warning per expression left literal. */
export interface WasmInterpolated {
    text: string;
    warnings: Array<{ expression: string; message: string }>;
}

/** Locale §3.3.1: resolve every `{{expression}}` in `template` against a FEL context, in one call. */
export function wasmInterpolateFelTemplate(
    template: string,
    context: WasmFelContext,
    extensions?: FelExtensionHost,
): WasmInterpolated {
    const fn = wasm().interpolateFelTemplate;
    return parseWasmJson(fn(template, JSON.stringify(context), extensions));
}

/**
 * Locale §3.3.1 with a host evaluator: Rust scans the template and applies the escape, failure,
 * and coercion rules; `evaluate(expression)` returns JSON `{ value, hasErrorDiagnostics? }` or throws.
 */
export function wasmInterpolateTemplate(
    template: string,
    evaluate: (expression: string) => string,
): WasmInterpolated {
    return parseWasmJson(wasm().interpolateTemplate(template, evaluate));
}

/**
 * One form's FEL state, resident in WASM across ad-hoc reads.
 *
 * `load` replaces the form-scope snapshot; each read names only its expression and Item path, so its cost is
 * the scope it resolves against, not the size of the form. Call `free()` when the owning engine is disposed.
 */
export type WasmFelContextHandle = import('../wasm-pkg-runtime/formspec_wasm_runtime.js').FelContext;

/** Creates a resident FEL context from a Definition's leaf typing and `excludedValue: "null"` binds. */
export function wasmCreateFelContext(schema: {
    itemPaths?: string[];
    dataTypes: Record<string, string>;
    excludedValueNull: string[];
}): WasmFelContextHandle {
    return new (wasm().FelContext)(JSON.stringify(schema));
}

/** Inline `optionSet` references from `optionSets` on a definition JSON document. */
export function wasmResolveOptionSetsOnDefinition(definitionJson: string): string {
    return wasm().resolveOptionSetsOnDefinition(definitionJson);
}

/** Apply `migrations` on a definition to flat response data (FEL transforms in Rust). */
export function wasmApplyMigrationsToResponseData(
    definitionJson: string,
    responseDataJson: string,
    fromVersion: string,
    nowIso: string,
): string {
    return wasm().applyMigrationsToResponseData(definitionJson, responseDataJson, fromVersion, nowIso);
}

/** Coerce an inbound field value (whitespace, numeric strings, money, precision). */
export function wasmCoerceFieldValue(
    itemJson: string,
    bindJson: string,
    definitionJson: string,
    valueJson: string,
): string {
    return wasm().coerceFieldValue(itemJson, bindJson, definitionJson, valueJson);
}

/** Canonicalize Response `data` against a Definition's declared fields and authored Binds. */
export function wasmCanonicalizeResponseData<T = import('./interfaces.js').JsonRecord>(
    definition: unknown,
    data: T,
): T {
    return parseWasmJson(wasm().canonicalizeResponseData(
        JSON.stringify(definition),
        JSON.stringify(data),
    ));
}

/** Static FEL reads from Rust, with paths relative to each named instance. */
export interface FELDependencies {
    fields: string[];
    contextRefs: string[];
    /** Known instance names and their sorted paths, with an empty path for a whole-instance read. */
    instanceReads: Record<string, string[]>;
    /** Paths relative to the current field, with an empty path for the field itself. */
    selfReads: string[];
    mipDeps: string[];
    hasSelfRef: boolean;
    hasWildcard: boolean;
    usesPrevNext: boolean;
}

export function wasmGetFelDependencies(expression: string): FELDependencies {
    const resultJson = wasm().getFelDependencies(expression);
    return parseWasmJson(resultJson);
}

/** Normalize a dotted path by stripping repeat indices. */
export function wasmNormalizeIndexedPath(path: string): string {
    return wasm().normalizeIndexedPath(path);
}

/** Resolve an item in a nested item tree by dotted path. */
export function wasmItemAtPath<T = any>(items: unknown[], path: string): T | undefined {
    const resultJson = wasm().itemAtPath(JSON.stringify(items), path);
    const result = parseWasmJson(resultJson);
    return result === null ? undefined : result;
}

/** Resolve an item's parent path, index, and value in a nested item tree. */
export function wasmItemLocationAtPath<T = any>(
    items: unknown[],
    path: string,
): { parentPath: string; index: number; item: T } | undefined {
    const resultJson = wasm().itemLocationAtPath(JSON.stringify(items), path);
    const result = parseWasmJson(resultJson);
    return result === null ? undefined : result;
}

/** Sources and Response context available during creation. */
export interface WasmCreateOptions {
    nowIso?: string;
    locale?: string;
    registryDocuments?: unknown[];
    instances?: Record<string, unknown>;
    pendingInstances?: string[];
    pendingPaths?: string[];
    subjectType?: string | null;
    subjectKeys?: import('./interfaces.js').ResponseSubjectKeys;
}

export interface WasmCreation {
    refused: boolean;
    data: import('./interfaces.js').JsonRecord;
    pending: string[];
    diagnostics: Array<import('./diff.js').EvalDiagnostic & { code: string }>;
}

/** Assemble the Response instance and explanation evidence before the candidate is signed. */
export function wasmAssembleCandidate(
    definition: FormDefinition,
    response: FormResponse,
    resolution: Readonly<Record<string, ResponseSelectionDelivery>>,
    evaluation?: { candidateExplanations?: import('./engine/warning-explanations.js').DraftExplanation[] } | null,
): FormResponse {
    return parseWasmJson(wasm().assembleCandidate(
        JSON.stringify(definition),
        JSON.stringify(response),
        JSON.stringify(evaluation ?? null),
        JSON.stringify(resolution),
    ));
}

/**
 * Derive Core's subject id (`Response.subject.id`) from a subject type and exact typed keys.
 * Throws for untyped keys or an integer outside the I-JSON range.
 */
export function wasmResponseSubjectId(
    subjectType: string,
    keys: import('./interfaces.js').ResponseSubjectKeys,
): string {
    return wasm().subjectIdJson(subjectType, JSON.stringify(keys));
}

/** Apply creation-time values to a new Response or resolve its pending values. */
export function wasmCreateResponse(
    definition: unknown,
    data: Record<string, unknown>,
    context?: WasmCreateOptions,
    extensions?: FelExtensionHost,
): WasmCreation {
    return parseWasmJson(wasm().createResponse(
        JSON.stringify(definition), JSON.stringify(data), JSON.stringify(context), extensions,
    ));
}

/** Create a new row at the end of the given repeat. */
export function wasmCreateRepeatRow(
    definition: unknown,
    data: Record<string, unknown>,
    groupPath: string,
    context?: WasmCreateOptions,
    extensions?: FelExtensionHost,
): WasmCreation | null {
    return parseWasmJson(wasm().createRepeatRow(
        JSON.stringify(definition), JSON.stringify(data), groupPath, JSON.stringify(context), extensions,
    ));
}

type WasmEvaluationContext = {
    nowIso?: string;
    locale?: string;
    trigger?: 'continuous' | 'submit' | 'demand' | 'disabled';
    previousNonRelevant?: string[];
    instances?: Record<string, unknown>;
    explanations?: import('./engine/warning-explanations.js').DraftExplanation[];
    registryDocuments?: unknown[];
    /** Host-supplied resolved option lists for remote `optionSets` and URI-string `Item.options`. */
    resolvedOptions?: import('./interfaces.js').ResolvedOptionListsInput;
    /** The current Response's subject type. Null means a subject was supplied without a type. */
    subjectType?: string | null;
    /** The current Response's subject keys, available to `subject(key)`. */
    subjectKeys?: import('./interfaces.js').ResponseSubjectKeys;
    /** Referenced row keys per `(groupPath, keyField)` enforced against removal on Submit. */
    referencedRowKeys?: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
    /** Ask for resolved Item text (Core §4.2.1); `localeStrings` are cascade-resolved Locale strings. */
    itemText?: { localeStrings?: Record<string, string> };
};

type WasmEvaluation = {
    /** The Definition or inputs were refused before Recalculate. */
    refused: boolean;
    /** Flat state keyed by path (`group.field`, `rows[0].name`), like `required` and `readonly`. */
    values: any;
    /** The Response projection of `values` after `nonRelevantBehavior`: groups are objects, repeats are arrays of row objects. */
    data: any;
    /** Sorted Response `data` instance paths present in the input that no Definition Item declares. */
    undeclaredDataPaths: string[];
    validations: any[];
    explanationFindings?: import('./engine/warning-explanations.js').ExplanationFinding[];
    candidateExplanations?: import('./engine/warning-explanations.js').DraftExplanation[];
    diagnostics: import('./diff.js').EvalDiagnostic[];
    nonRelevant: string[];
    heldNonRelevantValues?: Record<string, unknown>;
    variables: any;
    required: Record<string, boolean>;
    readonly: Record<string, boolean>;
    /**
     * Resolved Item text by instance path; present only when `context.itemText` asked for it.
     *
     * `label` / `description` / `hint` are the context-less resolutions; `labels` / `descriptions` /
     * `hints` carry the per-display-context ones (Locale §3.1.2), each omitted when empty.
     */
    itemText?: Record<string, {
        label: string;
        labels?: Record<string, string>;
        description?: string;
        descriptions?: Record<string, string>;
        hint?: string;
        hints?: Record<string, string>;
    }>;
};

/** Evaluate a Formspec definition against provided data. */
export function wasmEvaluateDefinition(
    definition: unknown,
    data: Record<string, unknown>,
    context?: WasmEvaluationContext,
    extensions?: FelExtensionHost,
    constraints?: ExtensionConstraintHost,
): WasmEvaluation {
    return runWasmEvaluation(wasm().evaluateDefinition, definition, data, context, extensions, constraints);
}

/** Prepare stable Response data and its submit verdict. Throws if the data do not converge. */
export function wasmEvaluateFiled(
    definition: unknown,
    data: Record<string, unknown>,
    context?: WasmEvaluationContext,
    extensions?: FelExtensionHost,
    constraints?: ExtensionConstraintHost,
): WasmEvaluation {
    return runWasmEvaluation(wasm().evaluateFiled, definition, data, context, extensions, constraints);
}

function runWasmEvaluation(
    evaluate: WasmModule['evaluateDefinition'],
    definition: unknown,
    data: Record<string, unknown>,
    context?: WasmEvaluationContext,
    extensions?: FelExtensionHost,
    constraints?: ExtensionConstraintHost,
): WasmEvaluation {
    const resultJson = evaluate(
        JSON.stringify(definition),
        JSON.stringify(data),
        context ? JSON.stringify(context) : undefined,
        extensions,
        constraints,
    );
    const parsed = parseWasmJson(resultJson) as WasmEvaluation;
    parsed.undeclaredDataPaths ??= [];
    return parsed;
}

/**
 * Evaluate a standalone Screener Document against respondent inputs.
 * Returns a Determination Record (always non-null).
 *
 * `extensions` resolves host extension functions (Core §3.12) in route `condition` / `score` and
 * phase `activeWhen`; without them such a call is a definition error and the route is eliminated.
 */
export function wasmEvaluateScreenerDocument(
    screener: unknown,
    answers: Record<string, unknown>,
    context?: Record<string, unknown>,
    extensions?: FelExtensionHost,
): import('@formspec-org/types').DeterminationRecord {
    const resultJson = wasm().evaluateScreenerDocument(
        JSON.stringify(screener),
        JSON.stringify(answers),
        context ? JSON.stringify(context) : undefined,
        extensions,
    );
    return parseWasmJson(resultJson);
}

/** Analyze a FEL expression and return structural info. */
export function wasmAnalyzeFel(expression: string): WasmFelAnalysisResultJson {
    const resultJson = wasm().analyzeFel(expression);
    return parseWasmJson(resultJson) as WasmFelAnalysisResultJson;
}

/** Analyze a FEL expression with field data type context for type-mismatch warnings. */
export function wasmAnalyzeFelWithFieldTypes(
    expression: string,
    fieldTypes: Record<string, string>,
): WasmFelAnalysisResultJson {
    const resultJson = wasm().analyzeFelWithFieldTypes(
        expression,
        JSON.stringify(fieldTypes),
    );
    return parseWasmJson(resultJson) as WasmFelAnalysisResultJson;
}

/** Check if a string is a valid FEL identifier. */
export function wasmIsValidFelIdentifier(s: string): boolean {
    return wasm().isValidFelIdentifier(s);
}

/** Sanitize a string into a valid FEL identifier. */
export function wasmSanitizeFelIdentifier(s: string): string {
    return wasm().sanitizeFelIdentifier(s);
}

/** Execute a MappingRule[] array against source in runtime WASM. */
export function wasmExecuteMappingRuntime(
    rules: unknown[],
    source: unknown,
    direction: 'forward' | 'reverse',
): { direction: string; output: any; rulesApplied: number; diagnostics: any[] } {
    const resultJson = wasm().executeMappingRules(
        JSON.stringify(rules),
        JSON.stringify(source),
        direction,
    );
    return parseWasmJson(resultJson);
}

/**
 * Execute a Mapping Document in runtime WASM (without loading tools WASM).
 * Documents with an external `sourceSchema` require tools WASM for JSON Schema validation.
 */
export function wasmExecuteMappingDocRuntime(
    doc: unknown,
    source: unknown,
    direction: 'forward' | 'reverse',
): { direction: string; output: any; rulesApplied: number; diagnostics: any[] } {
    const resultJson = wasm().executeMappingDocument(
        JSON.stringify(doc),
        JSON.stringify(source),
        direction,
    );
    return parseWasmJson(resultJson);
}

/** Compute dependency groups from recorded changeset entries (JSON round-trip to Rust). */
export function wasmComputeDependencyGroups(entriesJson: string): Array<{ entries: number[]; reason: string }> {
    const resultJson = wasm().computeDependencyGroups(entriesJson);
    return parseWasmJson(resultJson);
}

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
 * Execute an authorized Response selection using runtime WASM (no tools WASM required).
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
    const resultJson = wasm().selectResponsesJson(
        `[${recordJson.join(',')}]`,
        JSON.stringify(selection),
        JSON.stringify(context),
    );
    return parseJsonExact(resultJson) as ReturnType<SelectResponses>;
};

/** Check whether authored specifies a valid Response ordering instant (runtime WASM). */
export function isValidResponseAuthored(authored: string): boolean {
    return wasm().isValidResponseAuthored(authored);
}

/** Resolve a terminology binding across Registry documents using Ontology-over-Registry precedence (runtime WASM). */
export function wasmResolveVocabulary(
    registries: unknown[],
    system: string,
    version?: string,
    filter?: import('./interfaces.js').VocabularyFilter,
): import('./interfaces.js').ResolvedVocabulary {
    const resultJson = wasm().resolveVocabulary(
        JSON.stringify(registries),
        system,
        version,
        filter ? JSON.stringify(filter) : undefined,
    );
    return JSON.parse(resultJson);
}
