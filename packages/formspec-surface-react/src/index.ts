/**
 * @filedesc `@formspec-org/surface-react` — the React binding for the Surface shell.
 *
 * `@formspec-org/surface` plans; this renders. The split is the same one
 * `formspec-react` and `formspec-webcomponent` already have, and it exists for
 * the same reason: the slot taxonomy, the route graph and the theme boundary are
 * not React facts, and a second renderer must not have to re-derive them.
 */

export {
  SurfaceApp,
  SurfaceNav,
  useSurfaceApp,
  type FireTransition,
  type SurfaceTransitionSource,
  type SurfaceTransitionOutcome,
  type SurfaceCurrentRouteState,
  type SurfaceAppModel,
  type SurfaceAppProps,
  type SurfaceNavProps,
  type UseSurfaceAppInput,
} from './SurfaceApp.js';
export {
  BrowserSurfaceApp,
  type SurfaceHostAdapters,
  type BrowserSurfaceAppProps,
  type SurfaceBrowserVisit,
  type SurfacePreviewEdition,
} from './BrowserSurfaceApp.js';
export { createSurfacePreviewEdition } from './preview-host.js';
export { useBrowserLocation, type SurfaceBrowserMode } from './browser-location.js';
export { SURFACE_APPEARANCE_SCRIPT } from './browser-appearance.js';

export { SurfaceRouteView, type SurfaceRouteViewProps } from './SurfaceRoute.js';
export {
  createSurfaceSemanticOutputScopeResolver,
  surfaceSemanticOutputSubjectRef,
  useSurfaceSemanticOutputs,
  type SurfaceSemanticOutputPairing,
  type SurfaceSemanticOutputScopeRequest,
  type SurfaceSemanticOutputScopeResolver,
} from './semantic-output.js';
export {
  SurfaceSlot,
  SurfaceSlotFrame,
  completedWidgetAction,
  createSurfaceSemanticControlScopeResolver,
  renderDefaultDefinitionForm,
  rendersOwnHeading,
  type ResolvedDefinitionFormPlan,
  type SurfaceDefinitionFormRenderer,
  type SurfaceDefinitionFormInitialData,
  type SurfaceDefinitionFormRenderInput,
  type SurfaceSemanticControlScopeRequest,
  type SurfaceSemanticControlScopeResolver,
  type SurfaceSemanticControlPairing,
  type SurfaceSlotProps,
  type SurfaceSaveNotice,
} from './SurfaceSlot.js';
export { SurfaceTransitions, type SurfaceTransitionsProps } from './SurfaceTransitions.js';
export { Heading, nextLevel, type HeadingProps } from './heading.js';
export {
  MODULE_WIDGET_STATE_RENDERED_CONFIG_NODES,
  ModuleWidgetStateView,
  widgetDataMatchesEmptyWhen,
  type ModuleWidgetEmptyWhen,
  type ModuleWidgetOutputStateAction,
  type ModuleWidgetRetryStateAction,
  type ModuleWidgetStateAction,
  type ModuleWidgetStateName,
  type ModuleWidgetStateViewConfig,
  type ModuleWidgetStateViewProps,
  type ModuleWidgetStateViewsConfig,
} from './widget-state.js';

export type {
  SurfaceWidget,
  SurfaceWidgetAction,
  SurfaceWidgetActionExecutor,
  SurfaceWidgetActionDetail,
  SurfaceWidgetActionEmission,
  SurfaceWidgetActionFeedbackStatus,
  SurfaceWidgetActionExecutorInput,
  SurfaceWidgetResponseContext,
  SurfaceWidgetActionOutcomeKey,
  SurfaceWidgetActionOutcomeStore,
  SurfaceWidgetActionInput,
  SurfaceWidgetActionReport,
  SurfaceWidgetActionSource,
  SurfaceWidgetActionValue,
  SurfaceWidgetActionLabel,
  SurfaceWidgetStoredActionOutcome,
  SurfaceWidgetModule,
  SurfaceWidgetProps,
  SurfaceWidgetRouteContext,
  SurfaceWidgetRouteIdentity,
} from './widget-api.js';

export {
  allocateWidgetActionInvocationId,
  admitSurfaceWidgetActionInput,
  createWidgetActionCoordinator,
  createWidgetActionDelivery,
  normalizeWidgetActionResult,
  responseActionsDocumentForAction,
  type CoordinatedWidgetActionEmission,
  type CoordinatedWidgetActionResult,
  type DeliverWidgetActionRequest,
  type EmitWidgetActionRequest,
  type SurfaceWidgetActionInputAdmission,
  type WidgetActionCoordinator,
  type WidgetActionDelivery,
} from './widget-action-runtime.js';

export {
  CeremonyFrame,
  CEREMONY_FRAME_DELIVERY_CONTRACT_ID,
  CEREMONY_FRAME_RENDERED_CONFIG_NODES,
  IntakeBanner,
  QUEUE_TABLE_DELIVERY_CONTRACT_ID,
  QUEUE_TABLE_RENDERED_CONFIG_NODES,
  QueueTable,
  RECEIPT_PANEL_DELIVERY_CONTRACT_ID,
  RECEIPT_PANEL_RENDERED_CONFIG_NODES,
  ReceiptPanel,
  StructuredPanel,
  STRUCTURED_PANEL_DELIVERY_CONTRACT_ID,
  STRUCTURED_PANEL_RENDERED_CONFIG_NODES,
  STARTER_WIDGETS,
  WidgetEmptyState,
  readStructuredPanelPath,
  starterWidgetModule,
  starterWidgetContracts,
  ACCEPTED_RESPONSE_REVIEW_REGISTRY_ENTRY_VERSIONS,
  STRUCTURED_PANEL_REGISTRY_ENTRY_VERSIONS,
  type AcceptedResponseReviewRegistryEntryVersion,
  type StarterWidgetContractOptions,
  type StarterWidgetModuleOptions,
  type StructuredPanelRegistryEntryVersion,
  SigningCeremony,
  SIGNING_CEREMONY_CONFIG_SCHEMA,
  SIGNING_CEREMONY_REVIEW_SCHEMA,
  SIGNING_CEREMONY_WIDGET_SHAPE,
  SIGNING_CEREMONY_DELIVERY_CONTRACT_ID,
  SIGNING_CEREMONY_RENDERED_CONFIG_NODES,
  type SigningCeremonyConfig,
  type SigningCeremonyCopy,
  type SigningCeremonyData,
  type SigningCeremonyDraft,
  type SigningCeremonyResult,
  type SigningCeremonyReview,
  type CeremonyFrameConfig,
  type IntakeBannerConfig,
  type QueueColumn,
  type QueueRow,
  type QueueTableActionPayloadConfig,
  type QueueTableActionPayloadSelector,
  type QueueTableConfig,
  type QueueTableData,
  type QueueTableRowActionConfig,
  type ReceiptFact,
  type ReceiptPanelData,
  type StructuredKeyValueBlockConfig,
  type StructuredKeyValueItemConfig,
  type StructuredListBlockConfig,
  type StructuredMetricBlockConfig,
  type StructuredJsonBlockConfig,
  STRUCTURED_JSON_BLOCK_CONFIG_SCHEMA,
  STRUCTURED_PANEL_CONFIG_SCHEMA,
  type StructuredActionConfirmationConfig,
  type StructuredActionPayloadConfig,
  type StructuredActionPayloadSelector,
  type StructuredPanelActionConfig,
  type StructuredPanelBlockConfig,
  type StructuredPanelConfig,
  type StructuredProgressBlockConfig,
  type StructuredTableOrderKey,
  type StructuredTableBlockConfig,
  type StructuredTableColumnConfig,
  type StructuredTableRowActionConfig,
  ReviewQueue,
  DesignationConfirmation,
  EntityClosureGuard,
  AuthorizedExport,
  REVIEW_QUEUE_DELIVERY_CONTRACT_ID,
  REVIEW_QUEUE_RENDERED_CONFIG_NODES,
  REVIEW_QUEUE_CONFIG_SCHEMA,
  REVIEW_QUEUE_WIDGET_SHAPE,
  DESIGNATION_CONFIRMATION_DELIVERY_CONTRACT_ID,
  DESIGNATION_CONFIRMATION_RENDERED_CONFIG_NODES,
  DESIGNATION_CONFIRMATION_CONFIG_SCHEMA,
  DESIGNATION_CONFIRMATION_WIDGET_SHAPE,
  ENTITY_CLOSURE_GUARD_DELIVERY_CONTRACT_ID,
  ENTITY_CLOSURE_GUARD_RENDERED_CONFIG_NODES,
  ENTITY_CLOSURE_GUARD_CONFIG_SCHEMA,
  ENTITY_CLOSURE_GUARD_WIDGET_SHAPE,
  AUTHORIZED_EXPORT_DELIVERY_CONTRACT_ID,
  AUTHORIZED_EXPORT_RENDERED_CONFIG_NODES,
  AUTHORIZED_EXPORT_CONFIG_SCHEMA,
  AUTHORIZED_EXPORT_WIDGET_SHAPE,
  WORKFLOW_WIDGET_SHAPES,
  type WorkflowGeneratedNode,
  type WorkflowActionConfirmationConfig,
  type WorkflowPayloadSelector,
  type WorkflowPayloadConfig,
  type ReviewQueueColumnConfig,
  type ReviewQueueStatusOptionConfig,
  type ReviewQueueRowActionConfig,
  type ReviewQueueConfig,
  type ReviewQueueData,
  type DesignationSummaryFieldConfig,
  type DesignationConfirmationConfig,
  type DesignationConfirmationRecord,
  type DesignationConfirmationData,
  type EntityClosureGuardConfig,
  type EntityClosureGuardRecord,
  type EntityClosureGuardData,
  type AuthorizedExportFormatConfig,
  type AuthorizedExportConfig,
  type AuthorizedExportScope,
  type AuthorizedExportData,
} from './widgets/index.js';

export {
  executeBrowserResourceEffect,
  resolveBrowserResourceCommand,
  type BrowserDownloadResource,
  type BrowserOpenResource,
  type BrowserResourceCommand,
  type BrowserResourceEffectInput,
  type BrowserResourcePorts,
  type BrowserResourceResolution,
  type BrowserServiceDownloadResource,
  type BrowserServiceResponse,
} from './browser-resource.js';

export * from './widgets/response-review.js';

export { deriveSurfaceRuntimeGeneration, type SurfaceRuntimeGenerationInput } from "./runtime-generation.js";

export type { DataSourceRevisionSelector } from './data-source-revision.js';

export type { SurfaceRouteTitleResolver } from './title-presentation.js';

export type { SurfaceScreenerCompletionPolicy, SurfaceScreenerCompletion, SurfaceScreenerCompletionRequest } from './screener-completion.js';

export {
  createBrowserFilingStore, createMemoryFilingStore, previewResponseRecordTools,
  type BrowserFilingStoreOptions, type OpeningResponseDependency, type PreviewFilingStore, type PreviewFilingStoreOptions, type PreviewFilingSubmitResult,
} from './browser-draft-port.js';
export { previewFilingInvoker } from './preview-filing-invoker.js';
export { readSessionDraft } from './draft-data-source.js';
export { createDraftWriter, type DraftWriter, type DraftActionInvoker, type DraftActionInvokerResult, type DraftCheckpointPorts, type DraftFencedAction, type DraftWriterOptions, type SurfaceDraftFence } from './draft-writer.js';
export type { SurfaceDraftStorage } from './draft-session.js';

export { requireDraftResponsePins, type DraftDefinitionResponsePort, type DraftDefinitionResponseRead,
  type DraftDefinitionResponseResult } from './definition-response-reads.js';

export { MobileStickyContextBar, type MobileStickyContextBarProps } from './mobile-shell/mobile-sticky-context-bar.js';
export { MobileBottomDock, type MobileBottomDockProps } from './mobile-shell/mobile-bottom-dock.js';
export { MobileSurfaceShell, type MobileSurfaceShellProps } from './mobile-shell/mobile-surface-shell.js';
export { MobileBottomSheet, type MobileBottomSheetProps } from './mobile-shell/mobile-bottom-sheet.js';
export { useSheetSelection, type SheetDismiss } from './mobile-shell/sheet-selection.js';
export {
  SectionsSheetContent,
  FindingsSheetContent,
  type SectionsSheetItem,
  type SectionsSheetContentProps,
  type FindingsSheetItem,
  type FindingsSheetContentProps,
} from './mobile-shell/sheet-content.js';
export {
  QuickJumpSheetContent,
  type QuickJumpSheetItem,
  type QuickJumpSheetContentProps,
} from './mobile-shell/quick-jump-sheet-content.js';
export { ResumeStrip, type ResumeStripProps } from './mobile-shell/resume-strip.js';
export { DependencyBadge, type DependencyBadgeProps } from './mobile-shell/dependency-badge.js';
export { LensBar, type LensBarItem, type LensBarProps } from './mobile-shell/lens-bar.js';
export { DiffTable, type DiffTableRow, type DiffTableProps } from './mobile-shell/diff-table.js';
