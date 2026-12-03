/** @filedesc Engine public interfaces and shared exported types. */

import type { EngineSignal, ReadonlyEngineSignal } from './reactivity/types.js';
import type {
    EvaluatedFormState,
    FormDefinition,
    Explanation,
    FormInstance,
    FormItem,
    FormResponse,
    MappingDocument,
    NewerSelectedResponse,
    ResolvedInstanceRecord,
    ResponseSelection,
    ResponseSelectionDelivery,
    ResponseSelectionMapping,
    Sha256Digest,
    ValidationResult,
    ValidationReport,
    ValidationProfile,
    OptionEntry,
} from '@formspec-org/types';
import type {
    EnabledValidationProfile,
    ValidationReportOptions,
} from './validation/index.js';

/** JSON-compatible scalar. */
export type JsonPrimitive = string | number | boolean | null;
/** JSON-compatible value. Exact numbers use immutable raw JSON leaves; use jsonNumberText to read their digits. */
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
/** Field or instance slot value (undefined = unset). */
export type FormFieldValue = JsonValue | undefined;
/** String-keyed JSON object (response data, instance maps). */
export type JsonRecord = Record<string, JsonValue>;
import type { LocaleDocument } from './locale.js';
import type { FieldViewModel } from './field-view-model.js';
import type { FormViewModel } from './form-view-model.js';
import type { IssuerFetcher } from './issuer/IssuerFetcher.js';
import type { IssuerSource, ResolvedIssuer } from './issuer/types.js';
import type { FelTraceStep } from './fel/fel-api-runtime.js';
import type { DraftExplanation, ExplanationKey, ExplanationState } from './engine/warning-explanations.js';
import type { EvalDiagnostic } from './diff.js';
import type { ExactJsonNumber } from './json-values.js';

// ── FEL catalog types ────────────────────────────────────────────────

export interface FELBuiltinFunctionCatalogEntry {
    name: string;
    category: string;
    signature?: string;
    description?: string;
}

// ── FEL analysis / rewriting ────────────────────────────────────────

export interface FELAnalysisError {
    message: string;
    /** Byte/char index range in source (matches Rust `ParseError` / fel lexer spans). */
    span?: { start: number; end: number };
    offset?: number;
    line?: number;
    column?: number;
}

export interface FELAnalysis {
    valid: boolean;
    errors: FELAnalysisError[];
    warnings: string[];
    references: string[];
    variables: string[];
    functions: string[];
    cst?: unknown;
}

/** Operators for structured FEL conditions (mirrors Studio `fel-condition-builder`). */
export type FELConditionBuilderOperator =
    | 'eq'
    | 'neq'
    | 'gt'
    | 'gte'
    | 'lt'
    | 'lte'
    | 'is_true'
    | 'is_false'
    | 'contains'
    | 'starts_with'
    | 'is_null'
    | 'is_not_null'
    | 'is_empty'
    | 'is_present'
    | 'money_eq'
    | 'money_neq'
    | 'money_gt'
    | 'money_gte'
    | 'money_lt'
    | 'money_lte';

/** One row in a lifted condition group (`tryLiftConditionGroup`). */
export interface FELConditionGroupCondition {
    field: string;
    operator: FELConditionBuilderOperator;
    value: string;
}

export interface FELConditionGroupLifted {
    status: 'lifted';
    logic: 'and' | 'or';
    conditions: FELConditionGroupCondition[];
}

export interface FELConditionGroupUnlifted {
    status: 'unlifted';
    reason: string;
    valid: boolean;
}

export type FELConditionGroupLiftResult = FELConditionGroupLifted | FELConditionGroupUnlifted;

export interface FELRewriteOptions {
    rewriteFieldPath?: (path: string) => string;
    rewriteCurrentPath?: (path: string) => string;
    rewriteVariable?: (name: string) => string;
    rewriteInstanceName?: (name: string) => string;
    rewriteNavigationTarget?: (name: string, fn: 'prev' | 'next' | 'parent') => string;
}

// ── Schema validation types ─────────────────────────────────────────

export type DocumentType =
    | 'definition'
    | 'issuer'
    | 'theme'
    | 'component'
    | 'mapping'
    | 'validation_mapping'
    | 'response_actions'
    | 'ontology'
    | 'references'
    | 'experience'
    | 'response'
    | 'intake_handoff'
    | 'validation_report'
    | 'validation_result'
    | 'registry'
    | 'changelog'
    | 'fel_functions'
    | 'locale'
    | 'screener'
    | 'determination'
    | 'surface';

export interface SchemaValidationError {
    path: string;
    message: string;
    raw?: unknown;
}

export interface SchemaValidationResult {
    documentType: DocumentType | null;
    errors: SchemaValidationError[];
}

export interface SchemaValidatorSchemas {
    definition?: object;
    issuer?: object;
    theme?: object;
    component?: object;
    mapping?: object;
    validation_mapping?: object;
    response_actions?: object;
    ontology?: object;
    references?: object;
    experience?: object;
    response?: object;
    intake_handoff?: object;
    validation_report?: object;
    validation_result?: object;
    registry?: object;
    changelog?: object;
    fel_functions?: object;
    locale?: object;
    screener?: object;
    determination?: object;
    surface?: object;
}

export interface SchemaValidator {
    validate(document: unknown, documentType?: DocumentType | null): SchemaValidationResult;
}

// ── Extension usage types ───────────────────────────────────────────

export interface ExtensionUsageIssue {
    path: string;
    extension: string;
    severity: 'error' | 'warning' | 'info';
    code: 'UNRESOLVED_EXTENSION' | 'EXTENSION_RETIRED' | 'EXTENSION_DEPRECATED';
    message: string;
}

export interface ValidateExtensionUsageOptions {
    resolveEntry: (name: string) => RegistryEntry | undefined;
}

// ── Definition assembly types ───────────────────────────────────────

export interface AssemblyProvenance {
    url: string;
    version: string;
    keyPrefix?: string;
    fragment?: string;
}

export type DefinitionResolver = (
    url: string,
    version?: string,
) => FormDefinition | Promise<FormDefinition>;

export interface AssemblyResult {
    definition: FormDefinition;
    assembledFrom: AssemblyProvenance[];
}

export interface RewriteMap {
    fragmentRootKey: string;
    hostGroupKey: string;
    importedKeys: Set<string>;
    keyPrefix: string;
}

export type {
    ComponentDocument,
    CustomComponentRef,
    AnyComponent as ComponentObject,
} from '@formspec-org/types';

// ── Engine-level shared types ───────────────────────────────────────

export interface RemoteOptionsState {
    loading: boolean;
    error: string | null;
}

/** Host-supplied resolved option lists for remote `optionSets` and URI-string `Item.options` (Core §4.6, §4.2.3). */
export interface ResolvedOptionListsInput {
    optionSets?: Readonly<Record<string, ReadonlyArray<string | OptionEntry>>>;
    uris?: Readonly<Record<string, ReadonlyArray<string | OptionEntry>>>;
}

/** Canonical value-only snapshot of resolved remote option lists suitable for recheck forwarding. */
export interface ResolvedOptionListsSnapshot {
    optionSets: Record<string, string[]>;
    uris: Record<string, string[]>;
}

export type EngineNowInput = Date | string | number;

export interface FormEngineRuntimeContext {
    now?: (() => EngineNowInput) | EngineNowInput;
    locale?: string;
    timeZone?: string;
    seed?: string | number;
    meta?: Record<string, string | number | boolean>;
}

/** Detached metadata for one authored Definition-local instance source or Response instance. */
export interface InstanceSourceRequest {
    readonly instanceName: string;
    readonly source?: string;
    readonly response?: Readonly<ResponseSelection>;
    readonly subject?: Readonly<
        Partial<Omit<NonNullable<FormResponse['subject']>, 'keys'>> & { keys?: ResponseSubjectKeys }
    >;
    readonly definition: Readonly<{ url?: string; version: string }>;
    readonly schema?: Readonly<FormInstance['schema']>;
    readonly static: boolean;
    readonly readonly: boolean;
}

export type InstanceSourceResult =
    | {
        status: 'loaded';
        value: JsonValue;
        records?: readonly ResolvedInstanceRecord[];
        valueDigest?: Sha256Digest;
        none?: boolean;
        pinned?: boolean;
        mapping?: ResponseSelectionMapping;
        newer?: NewerSelectedResponse;
    }
    | { status: 'unavailable'; reason?: string };

/**
 * Engine admission only; a loaded outcome does not establish provider authority.
 * `failed` means applying a source unexpectedly failed: the engine has disposed
 * itself and must be replaced. Its primary state may be partially seeded.
 */
export type InstanceSourceLoadOutcome = Readonly<{
    status: 'loaded' | 'unavailable' | 'aborted' | 'failed';
    reason?: string;
    records?: readonly ResolvedInstanceRecord[];
    valueDigest?: Sha256Digest;
    none?: boolean;
    pinned?: boolean;
    mapping?: ResponseSelectionMapping;
    newer?: NewerSelectedResponse;
}>;

/** Host owns source qualification and a bounded deadline; disposal aborts the signal. */
export type InstanceSourceResolver = (
    request: Readonly<InstanceSourceRequest>,
    options: Readonly<{ signal: AbortSignal }>,
) => InstanceSourceResult | Promise<InstanceSourceResult>;

/** Options for [`FormEngine`](./engine/FormEngine.ts) construction and [`createFormEngine`](./engine/init.ts). */
export interface FormEngineOptions {
    runtimeContext?: FormEngineRuntimeContext;
    /** Set false to evaluate retained data without loading instance sources or remote options. */
    loadExternalSources?: boolean;
    /** Exclusive source loader when supplied; injected values never use the shared URL cache. */
    instanceSourceResolver?: InstanceSourceResolver;
    registryEntries?: RegistryEntry[];
    /** FEL extension functions by name (Core §3.12), registered before the first evaluation. */
    extensionFunctions?: Record<string, import('./extension-functions.js').FelExtensionFunctionRegistration>;
    /** Host extension constraint evaluators by name (Core §8.1), tried before built-in handlers. */
    extensionConstraints?: Record<
        string,
        | import('./extension-constraints.js').ExtensionConstraintRegistration
        | import('./extension-constraints.js').ExtensionConstraintEvaluatorFn
    >;
    reactiveRuntime?: import('./reactivity/types.js').EngineReactiveRuntime;
    issuerFetcher?: IssuerFetcher;
    issuerOverride?: IssuerSource;
    /** Host prefill for a new Response. Present values win over creation defaults. */
    responseData?: JsonRecord;
    /** Resume saved Response data without applying creation defaults. */
    savedResponseData?: JsonRecord;
    /** Resume an editable snapshot with a Definition pin. Supply only one data input. */
    draftSnapshot?: FormDraftSnapshot;
    /** Warning entries from the saved Response paired with these answers. */
    savedExplanations?: Explanation[];
    /**
     * Host-supplied Response identity, available to FEL from the first evaluation. For a subject-declaring
     * Definition the engine derives `id` once from the validated `type` and `keys` and ignores a supplied
     * `id`; while the subject is refused (`hasSubjectRefusal()`), Response reads throw and the report keeps the
     * typed finding. Otherwise `id` is required and names the host entity.
     */
    responseSubject?: Partial<Omit<NonNullable<FormResponse['subject']>, 'keys'>> & { keys?: ResponseSubjectKeys };
    /** Available, host-qualified deliveries of Definition Response instances, keyed by instance name. */
    responseInstanceResolutions?: Readonly<Record<string, ResponseSelectionDelivery>>;
    /** Referenced row keys per `(groupPath, keyField)` enforced against removal on Submit (Core §4.2.2.2). */
    referencedRowKeys?: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
    /** Host-supplied resolved option lists for remote `optionSets` and URI-string `Item.options`. */
    resolvedOptions?: ResolvedOptionListsInput;
}

/** Editable data pinned to a Definition, including hidden answers and exact repeat arrays. */
export interface FormDraftSnapshot {
    definitionUrl: string;
    definitionVersion: string;
    data: JsonRecord;
    explanations?: DraftExplanation[];
}

/** Filing-unit keys, including exact integers represented by raw JSON numbers. */
export type ResponseSubjectKeys = Readonly<Record<string, string | number | ExactJsonNumber>>;

export interface VocabularyFilter {
    ancestor?: string;
    maxDepth?: number;
    include?: string[];
    exclude?: string[];
}

export interface ResolvedVocabulary {
    system: string;
    version?: string;
    filter?: VocabularyFilter;
    registryEntry?: string;
    metadata?: JsonRecord;
}

export interface RegistryEntry {
    name: string;
    category?: string;
    version?: string;
    status?: string;
    description?: string;
    compatibility?: { formspecVersion?: string; mappingDslVersion?: string };
    deprecationNotice?: string;
    baseType?: string;
    constraints?: Record<string, JsonValue> & {
        pattern?: string;
        maxLength?: number;
    };
    vocabularySystem?: string;
    vocabularyVersion?: string;
    filter?: VocabularyFilter;
    conceptUri?: string;
    conceptSystem?: string;
    conceptCode?: string;
    parameters?: Array<{ name: string; type: string; description?: string }>;
    returns?: string;
    metadata?: JsonRecord;
    [key: string]: unknown;
}

export interface PinnedResponseReference {
    definitionUrl: string;
    definitionVersion: string;
}

export interface AuthoredSignatureIdentityBinding {
    method: string;
    assuranceLevel: 'none' | 'low' | 'standard' | 'high' | 'very-high';
    providerRef?: string;
    externalAttestationRef?: string;
}

export interface AuthoredSignatureSignedPayload {
    canonicalization: 'formspec-response-signing-v1';
    digestAlgorithm: 'sha-256';
    digest: string;
    responseId: string;
    definitionUrl: string;
    definitionVersion: string;
    signedAt: string;
    signingIntent: string;
}

export interface VerificationReceiptInput {
    result: 'verified' | 'failed' | 'unsupported';
    method: string;
    methodRegistryVersion: string;
    adapter: {
        id: string;
        version: string;
    };
    key: {
        ref: string;
        version?: string;
        snapshot?: string;
    };
    verifiedAt: string;
    context?: {
        revocation?: {
            kind: 'ocsp' | 'crl' | 'witness';
            responseHash: string;
        };
        timestamping?: {
            authority: string;
            receiptHash: string;
        };
        witness?: {
            anchor: {
                eventHash: string;
                ledgerScope: string;
            };
        };
    };
    receiptBytes?: string;
}

export interface AuthoredSignatureInput {
    /** Declared-document claims require the atomic tools-side signing route. */
    signingActId?: string;
    documentRef?: import('@formspec-org/types').DocumentReference;
    presentationHash?: string;
    witnessedSignatureRef?: import('@formspec-org/types').WitnessedSignatureReference | null;
    signatureId: string;
    documentId: string;
    signingIntent: string;
    signatureValue: string;
    signerEvidence?: NonNullable<FormResponse['authoredSignatures']>[number]['signerEvidence'];
    verificationReceipt?: string | VerificationReceiptInput;
    signerId?: string;
    signerName?: string;
    signedAt: string;
    consentAccepted: boolean;
    consentTextRef: string;
    consentVersion: string;
    affirmationText: string;
    signedPayload: AuthoredSignatureSignedPayload;
    documentHash: string;
    documentHashAlgorithm: string;
    identityProofRef?: string;
    identityBinding?: AuthoredSignatureIdentityBinding;
    signatureProvider: string;
    ceremonyId: string;
}

export interface FormEngineDiagnosticsSnapshot {
    definition: { url: string; version: string; title: string };
    timestamp: string;
    structureVersion: number;
    repeats: Record<string, number>;
    values: JsonRecord;
    mips: Record<string, { relevant: boolean; required: boolean; readonly: boolean; error: string | null }>;
    validation: ValidationReport | null;
    /** Expression errors from the evaluation behind `validation` (the latest live evaluation when `profile: 'off'`). */
    evaluationDiagnostics: EvalDiagnostic[];
    runtimeContext: { now: string; locale?: string; timeZone?: string; seed?: string | number };
}

export type EngineReplayEvent =
    | { type: 'setValue'; path: string; value: FormFieldValue }
    | { type: 'addRepeatInstance'; path: string }
    | { type: 'removeRepeatInstance'; path: string; index: number }
    | { type: 'evaluateShape'; shapeId: string }
    | { type: 'getValidationReport'; profile?: ValidationProfile }
    | { type: 'getResponse'; profile?: ValidationProfile };

export interface EngineReplayApplyResult {
    ok: boolean;
    event: EngineReplayEvent;
    output?: unknown;
    error?: string;
}

export interface EngineReplayResult {
    applied: number;
    results: EngineReplayApplyResult[];
    errors: Array<{ index: number; event: EngineReplayEvent; error: string }>;
}

export interface RelevanceExplanation {
    bindId: string | null;
    expression: string | null;
    dependsOn: string[];
    evaluatedAs: boolean;
}

// ── Main engine interface ───────────────────────────────────────────

/** Who wrote a field: the respondent (`'user'`, the default) or an Assist tool (`'assist'`). */
export type WriteSource = 'user' | 'assist';

export interface SetValueOptions {
    /** Recorded on the field's `writeSource` signal; Assist uses it to refuse overwriting a respondent's own typing. */
    source?: WriteSource;
}

/** Evaluated Submit-profile state and warning explanation state derived from one Submit evaluation. */
export interface SubmitEvaluationSnapshot {
    evaluated: EvaluatedFormState;
    explanations: ExplanationState;
}

export interface IFormEngine {
    readonly signals: Record<string, EngineSignal<FormFieldValue>>;
    readonly relevantSignals: Record<string, EngineSignal<boolean>>;
    readonly requiredSignals: Record<string, EngineSignal<boolean>>;
    readonly readonlySignals: Record<string, EngineSignal<boolean>>;
    readonly errorSignals: Record<string, EngineSignal<string | null>>;
    readonly validationResults: Record<string, EngineSignal<ValidationResult[]>>;
    readonly shapeResults: Record<string, EngineSignal<ValidationResult[]>>;
    readonly repeats: Record<string, EngineSignal<number>>;
    readonly optionSignals: Record<string, EngineSignal<OptionEntry[]>>;
    readonly optionStateSignals: Record<string, EngineSignal<RemoteOptionsState>>;
    readonly variableSignals: Record<string, EngineSignal<FormFieldValue>>;
    readonly instanceData: JsonRecord;
    readonly instanceVersion: EngineSignal<number>;
    readonly structureVersion: EngineSignal<number>;

    readonly definition: FormDefinition;

    setRuntimeContext(context: FormEngineRuntimeContext): void;
    setIssuerOverride(source: IssuerSource | undefined): void;
    getResolvedIssuer(): Promise<ResolvedIssuer>;

    getOptions(path: string): OptionEntry[];
    getOptionsSignal(path: string): EngineSignal<OptionEntry[]> | undefined;
    getOptionsState(path: string): RemoteOptionsState;
    getOptionsStateSignal(path: string): EngineSignal<RemoteOptionsState> | undefined;
    waitForRemoteOptions(): Promise<void>;
    getResolvedOptions?(): ResolvedOptionListsSnapshot;
    waitForInstanceSources(): Promise<Readonly<Record<string, InstanceSourceLoadOutcome>>>;
    /** Replace live response-instance deliveries and re-evaluate. */
    updateResponseInstanceResolutions?(resolutions: Readonly<Record<string, ResponseSelectionDelivery>>): void;
    /** Newer completed Response reported alongside a pinned response instance, if any. */
    getResponseInstanceNewer?(instanceName: string): NewerSelectedResponse | undefined;

    setInstanceValue(name: string, path: string | undefined, value: FormFieldValue): void;
    getInstanceData(name: string, path?: string): FormFieldValue;
    getDisabledDisplay(path: string): 'hidden' | 'protected';

    getVariableValue(name: string, scopePath: string): FormFieldValue;

    /** Appends a row; `undefined` when not repeatable or already at `maxRepeat`. */
    addRepeatInstance(itemName: string): number | undefined;
    removeRepeatInstance(itemName: string, index: number): void;
    /** Resumes saved Response `data`, replacing the current data without creation or repeat padding. */
    loadResponseData(data: JsonRecord, explanations?: Explanation[]): void;
    /** Restores editable data from a draft pinned to this Definition. */
    loadDraftSnapshot(snapshot: FormDraftSnapshot, explanations?: Explanation[]): void;
    /** Captures editable data without evaluation. Use exact JSON for persistence. */
    getDraftSnapshot(): FormDraftSnapshot;
    /** Read editing state, including pending answers without server stamps. */
    getExplanationEntries(): DraftExplanation[];
    /** Review warning firings evaluated against the Submit data. */
    getExplanationState(): ExplanationState;
    /** Whether any warning Shape on this Definition declares an explanation mode other than `'none'`. */
    hasWarningExplanations?(): boolean;
    /** Sorted non-display, non-calculated leaf paths holding non-empty values omitted under `remove` NRB. */
    getHeldNonRelevantPaths?(): string[];
    /** Non-display, non-calculated leaf paths and their held non-empty values omitted under `remove` NRB. */
    getHeldNonRelevantValues?(): JsonRecord;
    /** Whether any Shape on this Definition declares `timing: 'submit'`. */
    hasSubmitTimingShapes?(): boolean;
    /** Evaluates Submit once and returns both the Submit `EvaluatedFormState` and `ExplanationState`. */
    getSubmitEvaluation?(): SubmitEvaluationSnapshot;
    /** Monotonic signal incremented on each evaluation (live edits, instance updates, repeats). */
    readonly evaluationVersion?: ReadonlyEngineSignal<number>;
    /** Monotonic signal incremented when an imperative check refreshes explanation state without mutating entries. */
    readonly explanationRefreshVersion?: ReadonlyEngineSignal<number>;
    setExplanation(shapeId: string, path: string, answer: { text?: string }): void;
    /** Record a grouped blank-answer acknowledgement for `code`. When `expectedBasis` is given, returns `false` without mutating if a fresh Submit evaluation no longer matches that basis. */
    acknowledge(code: string, options?: { expectedBasis?: string }): boolean;
    removeExplanation(key: ExplanationKey): void;
    /** Apply server stamps to matching edits after an acknowledged draft save, optionally 3-way merging against a reviewed `base`. */
    acceptSavedExplanations(entries: Explanation[], options?: { mergeMissing?: boolean; base?: readonly DraftExplanation[] }): void;

    /** Update Submit-time referenced repeat row keys across `(groupPath, keyField)` pairs (Core §4.2.2.2). */
    setReferencedRowKeys?(keys: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>): void;

    compileExpression(expression: string, currentItemName?: string): () => FormFieldValue;

    setValue(name: string, value: FormFieldValue, options?: SetValueOptions): void;

    getValidationReport(): ValidationReport;
    /** Throws if the on-submit data do not converge. */
    getValidationReport(options: { profile?: EnabledValidationProfile }): ValidationReport;
    getValidationReport(options: { profile: 'off' }): null;
    getValidationReport(options: ValidationReportOptions): ValidationReport | null;
    evaluateShape(shapeId: string): ValidationResult[];
    isPathRelevant(path: string): boolean;
    whyRelevant(path: string): RelevanceExplanation;
    getDerivationTree(path: string): FelTraceStep[];
    getDownstreamImpact(path: string): string[];
    getFieldPaths(): string[];
    getEvaluatedFormState(options?: ValidationReportOptions): EvaluatedFormState;
    /** Returns data for the Response profile. Throws if on-submit data do not converge. */
    getResponse(meta?: {
        id?: string;
        author?: { id: string; name?: string };
        /** Unkeyed subject metadata. Supply subject identity through `FormEngineOptions.responseSubject`. */
        subject?: { id: string; type?: string };
        authoredSignatures?: AuthoredSignatureInput[];
        profile?: ValidationProfile;
    }): FormResponse;

    /**
     * Capture data for the Response profile and a report for the validation profile with one clock.
     * Throws if on-submit data do not converge.
     */
    getResponseSnapshot(meta?: Parameters<IFormEngine['getResponse']>[0], validationProfile?: ValidationProfile): { response: FormResponse; validationReport: ValidationReport | null };

    /**
     * Evaluate Submit once at the current clock and return either the assembled completed candidate
     * or an in-progress draft snapshot when selected candidate explanations still need server stamps.
     * Preserves unsigned-candidate guards and refreshes visible warning state on pending stamps.
     */
    captureSubmitSnapshot?(meta?: Parameters<IFormEngine['getResponse']>[0]): {
        snapshot: { response: FormResponse; validationReport: ValidationReport | null };
        pendingExplanationStamps: boolean;
    };

    getDiagnosticsSnapshot(options?: ValidationReportOptions): FormEngineDiagnosticsSnapshot;
    applyReplayEvent(event: EngineReplayEvent): EngineReplayApplyResult;
    replay(events: EngineReplayEvent[], options?: { stopOnError?: boolean }): EngineReplayResult;

    getDefinition(): FormDefinition;
    setLabelContext(context: string | null): void;
    getLabel(item: FormItem): string;
    /** Reactive Locale-resolved, `{{}}`-interpolated label of the field, display, or group Item at `path`. */
    getItemLabelSignal(path: string): ReadonlyEngineSignal<string> | undefined;
    /** The same for the Item's `hint`; `null` when neither Locale nor Definition has one. */
    getItemHintSignal(path: string): ReadonlyEngineSignal<string | null> | undefined;
    /** The same for the Item's `description`; `null` when neither Locale nor Definition has one. */
    getItemDescriptionSignal(path: string): ReadonlyEngineSignal<string | null> | undefined;

    loadLocale(doc: LocaleDocument): void;
    setLocale(code: string): void;
    getActiveLocale(): string;
    getAvailableLocales(): string[];
    getLocaleDirection(): 'ltr' | 'rtl';
    /**
     * Reactive tick signal — increments on **active-locale** or
     * **available-locales** changes (`setLocale`, `loadLocale`). Subscribe to
     * drive re-renders that consume `getActiveLocale` / `getAvailableLocales`.
     *
     * Note: `setDirectionMode` (when exposed) bumps an internal
     * `_directionVersion` separately; if `getLocaleDirection` consumers need
     * reactivity for direction-mode changes, expose a `directionSignal` or
     * fold the two ticks. Today `direction` updates indirectly via the locale
     * cascade so single-signal subscription is sufficient.
     */
    readonly localeSignal: ReadonlyEngineSignal<number>;
    getFieldVM(path: string): FieldViewModel | undefined;
    /**
     * The message a respondent reads for `result`: its field's Locale validation-message cascade when the
     * result's path is a field instance, else the processor's `message`. Summaries use it so they read what
     * the field itself shows.
     */
    resolveValidationMessage(result: ValidationResult): string;
    getFormVM(): FormViewModel;
    /**
     * Resolve a Locale string key with fallback. `{{}}` interpolates in the binding scope
     * of `itemPath` (an instance path, e.g. `rows[1].note`); form scope when omitted.
     */
    resolveLocaleString(key: string, fallback: string, itemPath?: string): string;
    /**
     * Raw Locale string for `key` (fallback cascade, §4), or `null` when no loaded document carries it.
     * No FEL interpolation — for chrome strings (Locale §3.1.10 `$ui.<ChromeStringKey>`), whose
     * `{{$param}}` placeholders are renderer-supplied literals, not form-scope FEL.
     */
    lookupLocaleString(key: string): string | null;

    dispose(): void;

    injectExternalValidation?(results: Array<{ path: string; severity: string; code: string; message: string; source?: string }>): void;
    clearExternalValidation?(path?: string): void;

    setRegistryEntries?(entries: RegistryEntry[]): void;

    /**
     * Register a FEL extension function (Core §3.12) and re-evaluate. Throws for a FEL built-in or
     * reserved word. Unregistered calls produce the Definition finding `UNDEFINED_FUNCTION`.
     */
    registerExtensionFunction?(
        name: string,
        registration: import('./extension-functions.js').FelExtensionFunctionRegistration,
    ): void;

    /** Register a host extension constraint evaluator (Core §8.1) and re-evaluate. */
    registerExtensionConstraint?(
        name: string,
        registration:
            | import('./extension-constraints.js').ExtensionConstraintRegistration
            | import('./extension-constraints.js').ExtensionConstraintEvaluatorFn,
    ): void;

    migrateResponse(responseData: JsonRecord, fromVersion: string): JsonRecord;
}

// ── Runtime mapping ─────────────────────────────────────────────────

export type MappingDirection = 'forward' | 'reverse';

export interface MappingDiagnostic {
    ruleIndex: number;
    sourcePath?: string;
    targetPath?: string;
    errorCode:
        | 'COERCE_FAILURE'
        | 'UNMAPPED_VALUE'
        | 'FEL_RUNTIME'
        | 'PATH_NOT_FOUND'
        | 'INVALID_DOCUMENT'
        | 'ADAPTER_FAILURE'
        | 'VERSION_MISMATCH'
        | 'INVALID_FEL'
        | 'WASM_NOT_READY';
    message: string;
}

export interface RuntimeMappingResult {
    direction: MappingDirection;
    output: JsonValue | string;
    appliedRules: number;
    diagnostics: MappingDiagnostic[];
}

export interface IRuntimeMappingEngine {
    forward(source: JsonValue | string): RuntimeMappingResult;
    reverse(source: JsonValue | string): RuntimeMappingResult;
}
