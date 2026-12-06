/** @filedesc Render-safe public surface shared by `index.ts` and `engine-render-entry.ts` — no FEL tooling facade or tools bridge (ADR 0050 §8). */

import type {
    FormBind,
    FormDefinition,
    FormInstance,
    FormItem,
    FormShape,
    FormVariable,
    OptionEntry,
    ValidationReport as FormspecValidationReport,
    ValidationResult as FormspecValidationResult,
} from '@formspec-org/types';

export type {
    AuthoredSignatureInput,
    AuthoredSignatureSignedPayload,
    AssemblyProvenance,
    AssemblyResult,
    ComponentDocument,
    ComponentObject,
    DefinitionResolver,
    DocumentType,
    EngineNowInput,
    EngineReplayApplyResult,
    EngineReplayEvent,
    EngineReplayResult,
    ExtensionUsageIssue,
    FELAnalysis,
    FELAnalysisError,
    FELBuiltinFunctionCatalogEntry,
    FELRewriteOptions,
    FormDraftSnapshot,
    FormEngineDiagnosticsSnapshot,
    FormEngineOptions,
    FormEngineRuntimeContext,
    IFormEngine,
    InstanceSourceRequest,
    InstanceSourceResult,
    InstanceSourceLoadOutcome,
    InstanceSourceResolver,
    IRuntimeMappingEngine,
    MappingDiagnostic,
    MappingDirection,
    PinnedResponseReference,
    RegistryEntry,
    RemoteOptionsState,
    ResolvedOptionListsInput,
    ResolvedOptionListsSnapshot,
    ResolvedVocabulary,
    RewriteMap,
    RuntimeMappingResult,
    SchemaValidationError,
    SchemaValidationResult,
    SchemaValidator,
    SchemaValidatorSchemas,
    SetValueOptions,
    SubmitEvaluationSnapshot,
    VocabularyFilter,
    WriteSource,
} from './interfaces.js';
export {
    isStamped,
    matchesEntry,
    sameAnswer,
    type DraftExplanation,
    type ExplanationFinding,
    type ExplanationKey,
    type ExplanationState,
} from './engine/warning-explanations.js';
export type { EvalDiagnostic } from './diff.js';
export type { FelExtensionFunctionRegistration } from './extension-functions.js';
export type {
    ExtensionConstraintEvaluationResult,
    ExtensionConstraintEvaluatorFn,
    ExtensionConstraintRegistration,
} from './extension-constraints.js';
export type { ValidationProfile } from '@formspec-org/types';
export type {
    ActionRefFinding,
    ActionResolution,
    AutosaveActionResolution,
    ResponseAction,
    ResponseActionAsyncInvocationPorts,
    ResponseActionAutosaveOptions,
    ResponseActionEffectDispatchResult,
    ResponseActionEffectDispatchValue,
    ResponseActionEffectOutcome,
    ResponseActionEffectStatus,
    ResponseActionEffectDispatchContext,
    ResponseActionEffectExpressionContext,
    ResponseActionEffectClass,
    ResponseActionIdempotencyKeyContext,
    ResponseActionInvocationContext,
    ResponseActionInvocationPlan,
    ResponseActionInvocationPorts,
    ResponseActionInvocationResult,
    ResponseActionInvocationStatus,
    ResponseActionLifecycleKind,
    ResponseActionLifecyclePayload,
    ResponseActionOwnerFacts,
    ResponseActionPreconditionResult,
    ResponseActionSubmitOptions,
    ResponseActionValidationTuple,
    ResponseActionsDocument,
    ResponseActionsDocumentInput,
    PlannedResponseActionEffect,
    StandardResponseActionIntent,
} from './response-actions.js';
export {
    DefaultValidationProfileResolver,
    type EnabledValidationProfile,
    type ValidationReportOptions,
    type ValidationTrigger,
} from './validation/index.js';
export {
    APP_ACTION_VALIDATION_TUPLE,
    autoPlacedDefinitionActions,
    classifyResponseActionEffect,
    createResponseActionAutosaveController,
    declaresHostEvent,
    findAutosaveResponseAction,
    findResponseActionByIntent,
    invokeResponseAction,
    invokeResponseActionAsync,
    isAppActionValidationTuple,
    isBackgroundResponseAction,
    isDurableResponseActionEffect,
    isValidDefinitionResponseActionsDocument,
    isValidResponseActionIntent,
    InvalidValidationTupleError,
    missingSubmitActionFinding,
    planResponseActionEffects,
    planResponseActionInvocation,
    resolveAutosaveResponseAction,
    resolveResponseAction,
    resolveResponseActionValidationTuple,
    subscribeResponseActionAutosave,
    validationProfileForAction,
    type ResponseActionAutosaveController,
    type ResponseActionAutosaveDocumentChange,
    type ResponseActionAutosaveInvokeContext,
} from './response-actions.js';
export type {
    ExtractedServiceRequestOutputs,
    PlannedServiceRequest,
    ServiceRequestSources,
} from './service-request-runtime.js';
export {
    extractServiceRequestOutputs,
    isPlainJsonArray,
    isPlainJsonObject,
    planServiceRequest,
    resolveRuntimeValueSelector,
    resolveServiceRequest,
    ServiceRequestRuntimeError,
} from './service-request-runtime.js';
export {
    createDemoSubmitResponseActions,
    type DemoSubmitResponseActionsOptions,
} from './demo-submit-response-actions.js';
// §10 prohibits implicit-default Actions and free-string fallbacks. Renderers
// that need a submit-intent actionRef MUST call `findResponseActionByIntent`
// (exported above) and treat a null result as "no submit Action published" —
// no convenience wrapper that silently substitutes an empty string.
export {
    RESPONSE_ACTIONS_EFFECT_TIME_BINDINGS,
    RESPONSE_ACTIONS_PRECONDITION_BINDINGS,
    ResponseActionsPreconditionCatalog,
} from './precondition-catalog.js';
export type {
    CatalogValidationResult,
    PreconditionCatalogEntry,
} from './precondition-catalog.js';

/** @deprecated Use `FormItem` from `@formspec-org/types`. Removed in v1. */
export type FormspecItem = FormItem;
/** @deprecated Use `FormBind` from `@formspec-org/types` (and URI `Item.options` / URL-backed `optionSets` for remote options). Removed in v1. */
export type FormspecBind = FormBind;
/** @deprecated Use `FormShape` from `@formspec-org/types`. Removed in v1. */
export type FormspecShape = FormShape;
/** @deprecated Use `FormVariable` from `@formspec-org/types`. Removed in v1. */
export type FormspecVariable = FormVariable;
/** @deprecated Use `FormInstance` from `@formspec-org/types`. Removed in v1. */
export type FormspecInstance = FormInstance;
/** @deprecated Use `FormDefinition` from `@formspec-org/types`. Removed in v1. */
export type FormspecDefinition = FormDefinition;
/** @deprecated Use `OptionEntry` from `@formspec-org/types`. Removed in v1. */
export type FormspecOption = OptionEntry;
/** @deprecated Use `ValidationResult` from `@formspec-org/types`. Removed in v1. */
export type ValidationResult = FormspecValidationResult;
/** @deprecated Use `ValidationReport` from `@formspec-org/types`. Removed in v1. */
export type ValidationReport = FormspecValidationReport;

export type { EngineReactiveRuntime, EngineSignal, ReadonlyEngineSignal } from './reactivity/types.js';
export { preactReactiveRuntime } from './reactivity/preact-runtime.js';

export {
    initFormspecEngine,
    initFormspecEngine as initEngine,
    isFormspecEngineInitialized,
} from './init-runtime.js';
export type { InitWasmOptions } from './wasm-bridge-runtime.js';

export { attachAuthoredSignature, buildValidationReportEnvelope } from './engine/response-assembly.js';
export { deepEqual, toValidationResults } from './engine/helpers.js';

export type { LocaleDocument } from './locale.js';
export { normalizeBcp47, LocaleStore } from './locale.js';
export { createScreenerLocaleResolver, screenerOptionLocaleKey } from './screener-locale.js';
export type { ScreenerLocaleInput, ScreenerLocaleText, ScreenerLocaleAdmission } from './screener-locale.js';
export * from './issuer/index.js';

export { FormEngine } from './engine/FormEngine.js';
export { createFormEngine } from './engine/init.js';

export { resolveAuthoredSigningContent, signingContentBytes, hashSigningContent } from './signing-content.js';
export type { ResolveAuthoredSigningContentInput, SigningContentValidator } from './signing-content.js';

export { jsonNumberText, parseJsonNumber, jsonValueText } from './json-values.js';
export type { ExactJsonNumber } from './json-values.js';

export { clampJsonNumber, stepJsonNumber } from './numeric-input.js';

export { cloneValue as cloneJsonValue } from './json-values.js';

export {
    wasmAssembleCandidate as assembleCandidate,
    wasmCanonicalizeResponseData as canonicalizeResponseData,
    wasmCreateResponse as createResponse,
    wasmCreateRepeatRow as createRepeatRow,
} from './wasm-bridge-runtime.js';

/**
 * Core's subject id from a subject type and typed keys, using runtime WASM only. For hosts that
 * key storage by subject before an engine exists; `FormEngine` derives `Response.subject.id` itself.
 */
export {
    attachVerifiedJsonToken,
    isValidResponseAuthored,
    parseVerifiedJsonObject,
    selectResponses,
    wasmEvalFel as evalFEL,
    wasmEvaluateScreenerDocument,
    wasmResolveVocabulary as resolveVocabulary,
    wasmResponseSubjectId as responseSubjectId,
} from './wasm-bridge-runtime.js';

export { createMappingEngine, RuntimeMappingEngine } from './mapping/RuntimeMappingEngine.js';

export {
    isNumericType, isDateType, isChoiceType, isTextType, isBinaryType, isBooleanType,
    isMoneyType, isUriType,
} from './taxonomy.js';

export { interpolateMessage } from './interpolate-message.js';
export type { InterpolateResult, InterpolationWarning } from './interpolate-message.js';

export type { LocaleTargetIdentity, LookupResult } from './locale.js';

export { optionMatchesComboboxQuery } from './combobox-option-filter.js';
export type { ComboboxOptionSearchShape } from './combobox-option-filter.js';

export type { FieldViewModel, FieldViewModelDeps, ResolvedValidationResult, ResolvedOption } from './field-view-model.js';
export type { FormViewModel, FormViewModelDeps } from './form-view-model.js';

export { evaluateResponseActionEffectExpression } from './response-action-effect-expression.js';
