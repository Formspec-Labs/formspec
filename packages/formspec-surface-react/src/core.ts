/**
 * @filedesc `@formspec-org/surface-react/core` — core production Surface runtime.
 *
 * Tree-shakeable entrypoint for production hosts that supply their own filing
 * adapters and widget modules, excluding the preview host, in-browser filing
 * store, and starter widget bundle.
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
export { DraftDefinitionForm } from './DraftDefinitionForm.js';
export { DraftStart } from './DraftStart.js';
export {
  FormStatus,
  useFormStatusObservations,
  type FormStatusNavigation,
  type FormStatusOptions,
  type FormStatusViewContext,
} from './FormStatus.js';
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

export { deriveSurfaceRuntimeGeneration, type SurfaceRuntimeGenerationInput } from './runtime-generation.js';
export type { DataSourceRevisionSelector } from './data-source-revision.js';
export type { SurfaceRouteTitleResolver } from './title-presentation.js';
export type {
  SurfaceScreenerCompletionPolicy,
  SurfaceScreenerCompletion,
  SurfaceScreenerCompletionRequest,
} from './screener-completion.js';

export { readSessionDraft } from './draft-data-source.js';
export {
  createDraftSession,
  deriveDraftSubject,
  type DraftSession,
  type FiledObservation,
  type SurfaceDraftStorage,
} from './draft-session.js';
export {
  loadDraftReviewInputs,
  type DraftReviewDelivery,
  type DraftReviewReadyDelivery,
  type DraftReviewValidationSummary,
} from './draft-review.js';
export {
  createDraftWriter,
  readCommittedExplanationsAtRevision,
  usesDraftCheckpoint,
  type CommittedExplanationsReadback,
  type DraftActionInvoker,
  type DraftActionInvokerResult,
  type DraftCheckpointPorts,
  type DraftFencedAction,
  type DraftNoticeReporter,
  type DraftWriter,
  type DraftWriterOptions,
  type SurfaceDraftFence,
} from './draft-writer.js';
export {
  readSubmitEvaluation,
  summarizeDraftProgress,
  type SubmitEvaluation,
} from './draft-progress.js';
export { fenceDraftWidgetActions } from './draft-widget-action.js';
export {
  requireDraftResponsePins,
  definitionResponseRequests,
  resolveDefinitionReads,
  responseDeliveries,
  type DraftDefinitionResponsePort,
  type DraftDefinitionResponseRead,
  type DraftDefinitionResponseResult,
} from './definition-response-reads.js';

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
