/** @filedesc Public exports for the AppGraphValidator report kernel. */

export * from './types.js';
export { definitionPublicationReports, type DefinitionPublicationReportsOptions } from './definition-publication.js';
export { widgetActionScopeMatches, CANONICAL_RESPONSE_SCHEMA_REF, type WidgetActionScopeInput } from './widget-action-scope.js';
export {
  artifactIdentityKey,
  compareDiagnostics,
  createAppGraphReport,
  diagnosticSourceForHandle,
  normalizeDiagnostics,
  type CreateAppGraphReportInput,
} from './report.js';
export {
  componentNodeIdentityKey,
  type AppGraphComponentMembershipIdentity,
  type AppGraphComponentNodeIdentity,
} from './component-identity.js';
export {
  produceBundleExportAppGraphValidationReport,
  produceAppGraphValidationReport,
  type AppGraphReportProducerRequest,
  type AppGraphReportProducerResult,
  type PreparedAppGraphReportProducerResult,
  type BundleExportAppGraphReportProducerRequest,
} from './producer.js';
export {
  APP_MANIFEST_VERSIONS,
  appManifestVersionAtLeast,
  type AppManifestVersion,
} from './runtime/app-manifest-version.js';
export {
  artifactResolutionGraphInput,
  resolveArtifacts,
  resolveBundleExportArtifacts,
  type ArtifactResolutionGraphInput,
  type ArtifactLoader,
  type ArtifactLoaderDiagnosticInput,
  type ArtifactLoaderInput,
  type ArtifactLoaderOutcome,
  type ArtifactResolverRequest,
  type ArtifactResolverSupportProfile,
  type BundleExportArtifactResolverRequest,
} from './artifact-resolver.js';
export {
  evaluateActorPostureAdmission,
  evaluateModulePostureAdmission,
  type ModulePostureAdmissionResult,
  type PostureModuleField,
  type PostureModuleRef,
} from './posture-admission.js';
export {
  moduleResolverInputFromAppGraph,
  resolveModules,
  type ModulePayloadValidator,
  type ModulePayloadValidatorInput,
  type ModulePayloadValidatorResult,
  type ModulePayloadSchemaResource,
  type ModuleResolverGraphInput,
  type ModuleResolverAdmissionInput,
  type ModuleResolverContributionUse,
  type ModuleResolverDocumentInput,
  type ModuleResolverInput,
  type ModuleResolverModuleInput,
  type ModuleResolverRegistryEntry,
  type ModuleResolverRegistryInput,
  type ModuleResolverSupportInput,
} from './module-resolver.js';
export {
  validateComponentGraphContexts,
} from './component-graph-context.js';
export {
  validateAppEntry,
} from './app-entry.js';
export {
  validateComponentRouteTargets,
} from './component-routes.js';
export {
  resolveComponentRouteTarget,
  type ComponentRouteSelection,
  type ComponentRouteResolution,
  type ComponentRouteRefusal,
  type ComponentRouteResolver,
  type ComponentRouteArtifact,
  type ComponentRouteDiagnostics,
} from './component-route-resolution.js';
export {
  validateExperienceActionRefs,
} from './experience-action-refs.js';
export {
  validateExperienceReferentialIntegrity,
} from './experience-referential-integrity.js';
export {
  validateExecutableSchemaContracts,
} from './executable-schema-contracts.js';
export {
  validateDataSources,
} from './data-sources.js';
export {
  LOCALE_ASSOCIATION_CODES,
  normalizeLocaleTag,
  validateLocaleAssociations,
} from './locale-associations.js';
export {
  validateNeedsCoverage,
  type NeedsEarlFrame,
  type NeedStatus,
} from './needs-coverage.js';
export {
  NEED_COMPLETION_SHAPES,
  NEED_USABLE_OUTCOME_CODES,
  validateNeedUsableOutcomes,
  type NeedCompletionShape,
} from './need-usable-outcomes.js';
export {
  collectRenderedNeedTraceNodes,
  RENDERED_NEED_TRACE_CODES,
  runRenderedNeedTrace,
  validateRenderedNeedTrace,
  type RenderedNeedTraceAnchor,
  type RenderedNeedTraceCollectionFailure,
  type RenderedNeedTraceInvalidAnchor,
  type RenderedNeedTraceNode,
  type RenderedNeedTraceTypedNeedRef,
} from './rendered-need-trace.js';
export {
  DOCUMENT_LINT_ORIGIN,
  lintPathToJsonPointer,
  documentLintDiagnostics,
  documentLintValidator,
  type AppGraphDocumentLinter,
  type AppGraphLintDiagnostic,
  type AppGraphDocumentLintContext,
  type AppGraphInstanceProjectionDiagnostic,
  type AppGraphDocumentLintValidatorOptions,
} from './document-lint.js';
export {
  validateScreenerSurfaceTargets,
} from './screener-surface-targets.js';
export {
  validateSurfaceDefinitionSlots,
} from './surface-definition-slots.js';
export {
  SURFACE_EXPERIENCE_UNIT_CODES,
  validateSurfaceExperienceUnits,
} from './surface-experience-units.js';
export {
  CLOSED_RESPONSE_ACTION_INTENTS,
} from './runtime/response-action-intents.js';
export {
  validateSurfaceResponseActionTriggers,
} from './surface-response-action-triggers.js';
export {
  routeHasWidgetActionSource,
  validateSurfaceWidgetActions,
} from './surface-widget-actions.js';
export {
  structuredPanelConfirmationAdmission,
  type AdmittedStructuredPanelConfirmation,
  type StructuredPanelConfirmationAdmission,
} from './runtime/structured-panel-confirmation.js';
export {
  STRUCTURED_PANEL_CONTRACT_CODES,
  validateStructuredPanelContracts,
} from './structured-panel-contracts.js';
export {
  UX_AUTHORING_QUALITY_CODES,
  validateUxAuthoringQuality,
} from './ux-authoring-quality.js';
export {
  UX_TITLE_DUPLICATE_CODE,
  validateUxTitleDuplicates,
} from './ux-title-duplicates.js';
export {
  PLATFORM_BRAND_TOKEN_KEY,
  PLATFORM_TOKEN_KEYS,
} from './platform-token-keys.js';
export {
  widgetContractMismatchReasons,
  type WidgetRenderedConfigNodeContract,
  type WidgetRuntimeContract,
  type WidgetRuntimeContractEntry,
  type WidgetRuntimeContractMismatchReason,
} from './runtime/widget-contract-mismatch.js';
export {
  HOST_WIDGET_CONTRACT_CODES,
  hostWidgetContractSet,
  hostWidgetContractVariants,
  selectHostWidgetContract,
  validateHostWidgetContracts,
  type HostWidgetContractSet,
  type HostWidgetContracts,
  type HostWidgetModuleShape,
} from './widget-runtime-contract.js';
export {
  resolveWidgetContribution,
  type WidgetContributionEntry,
  type WidgetContributionIdentity,
} from './widget-contribution.js';
// `ROUTE_CLASS_THEME_AUTHORITY` is a RENDERING rule that until now only a
// validator could import: it was exported from its module but not from this
// index, and the package `exports` field only exposes `.`. A rule a renderer
// cannot reach is a rule that only fires at authoring time — which is exactly
// the state the surface-render-v10 spike measured (gap ledger
// `theme-authority-unexported`). Re-exported here so the runtime half of
// THEME-ROUTE-CLASS has an owner. Consumers MUST read the map; they MUST NOT
// restate which classes admit.
export {
  ROUTE_CLASS_THEME_AUTHORITY,
} from './runtime/route-class-theme-authority.js';
export {
  TENANT_THEMING_REFUSING_ROUTE_CLASSES,
  validateUiGraphPolicy,
} from './ui-graph-policy.js';
export {
  artifactHandlesFor,
  validateAppGraph,
} from './validator.js';

export { parseRouteSubjectKey } from './runtime/route-subject-key.js';
export { resolveDraftReviewTarget } from './runtime/draft-review-target.js';
export {
  formStatusRepeatFieldsValid,
  formStatusRepeatSubjectBound,
  formStatusEntries,
  resolveFormStatusTargets,
  type FormStatusIssue,
  type FormStatusTarget,
  type ResolvedFormStatusPredicate,
} from './runtime/form-status-targets.js';
export { validateFormStatusTargets } from './form-status-targets.js';
export { resolveDraftStartTarget } from './runtime/draft-start-target.js';
