/** @filedesc Tools-side public surface — FEL facade, assembly, mapping, view-models, taxonomy, locale store, WASM eval/lint/screener (ADR 0050 §8 — excluded from `engine-render-entry`). */

export type {
    FELConditionBuilderOperator,
    FELConditionGroupCondition,
    FELConditionGroupLifted,
    FELConditionGroupLiftResult,
    FELConditionGroupUnlifted,
} from './interfaces.js';

export {
    initFormspecEngineTools,
    isFormspecEngineToolsInitialized,
    loadProjectionLinter,
} from './init-formspec-engine.js';

export {
    normalizeIndexedPath,
    itemAtPath,
    tokenizeFEL,
    analyzeFEL,
    normalizePathSegment,
    splitNormalizedPath,
    itemLocationAtPath,
    rewriteFELReferences,
    rewriteMessageTemplate,
    lintDocument,
    parseRegistry,
    findRegistryEntry,
    validateLifecycleTransition,
    wellKnownRegistryUrl,
    generateChangelog,
    computeDependencyGroups,
    printFEL,
    tryLiftConditionGroup,
    evaluateDefinition,
    evaluateFiled,
    getBuiltinFELFunctionCatalog,
    getFELDependencies,
    isValidFELIdentifier,
    sanitizeFELIdentifier,
    validateExtensionUsage,
    createSchemaValidator,
    rewriteFEL,
} from './fel/fel-api.js';

export type { FELDependencies, TreeItemLike, ItemLocation } from './fel/fel-api.js';
export { analyzeExpressionInDefinition, getDefinitionInstanceReads, checkInstanceProjection, type InstanceProjectionDiagnostic, type ProjectionConsumer } from './fel/fel-api-tools.js';

/** @deprecated Use `lintDocument(doc, { registryDocuments })`. */
export { wasmLintDocumentWithRegistries as lintDocumentWithRegistries } from './wasm-bridge-tools.js';

export type { EvalValidation } from './diff.js';

export { assembleDefinition, assembleDefinitionSync } from './assembly/assembleDefinition.js';

export {
    analyzeExperience,
    coverageFindings,
    referentialIntegrityFindings,
    targetDefinitionFindings,
    unresolvedItemRefFindings,
} from './experience.js';
export type { ExperienceAnalysis, ExperienceFinding, ExperienceFindingCode } from './experience.js';

export { createFieldViewModel } from './field-view-model.js';

export { createFormViewModel } from './form-view-model.js';

export type { FormspecEnginePackage } from './package-interface.js';

export { prepareDocumentAttestations, finalizeDocumentAttestations, verifyDocumentAttestations } from './document-attestations.js';
export type { DocumentAttestationWitness, DocumentAttestationVerification, VerifiedDocumentAttestations } from './document-attestations.js';
