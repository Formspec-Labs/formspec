/**
 * AUTO-GENERATED — DO NOT EDIT
 *
 * Generated from schemas/*.schema.json by scripts/generate-types.mjs.
 * Re-run: npm run types:generate
 */

/* eslint-disable */
import type { ModuleRef, Generation } from './common.js';
/**
 * Internationalized presentation strings for one exact Definition, App Manifest, or Screener target. Locale 2.1 adds freestanding Screener targets without changing evaluation, data, authorization, or routing. Locale 2.0 remains supported with its original target kinds and closed chrome inventory.
 */
export type LocaleDocument = {
  [k: string]: unknown;
} & {
  /**
   * Locale dialect: 2.0 or 2.1. Screener targets and newly introduced chrome keys require 2.1.
   */
  $formspecLocale: '2.0' | '2.1';
  /**
   * OPTIONAL declaration of substrate modules this document depends on. Each entry is a canonical ModuleRef. Module-contributed Locale string keys use $module.<modId>.<nodeId>.<prop>. The x-formspec-surface module reserves the closed $module.x-formspec-surface.shell.<SurfaceStringKey> family for app-targeted shell text.
   */
  modules?: ModuleRef[];
  /**
   * Canonical identifier for this Locale Document. Stable across versions — the tuple (url, version) SHOULD be globally unique.
   */
  url?: string;
  /**
   * Version of this Locale Document. SemVer is RECOMMENDED. The tuple (url, version) SHOULD be unique across all published locale versions.
   */
  version: string;
  /**
   * Machine-friendly short identifier for programmatic use.
   */
  name?: string;
  /**
   * Human-readable display name for the Locale Document.
   */
  title?: string;
  /**
   * Human-readable description of the locale's purpose and target audience.
   */
  description?: string;
  /**
   * BCP 47 language tag identifying the locale this document provides strings for. Processors MUST perform case-insensitive comparison and SHOULD normalize to lowercase language with title-case region (e.g., 'fr-CA').
   */
  locale: string;
  /**
   * BCP 47 language tag of the locale to consult when a key is not found in this document's strings. Enables explicit fallback chains (e.g., fr-CA → fr). If absent, the cascade proceeds to implicit language fallback (strip region subtag) or inline defaults. Processors MUST detect circular fallback chains and terminate the cascade with a warning.
   */
  fallback?: string;
  /**
   * How this locale writes values that FEL formats by style. formats.date maps a formatDate style name (short, medium, long, full) to a pattern; a style without a pattern keeps the processor's built-in rendering for the locale. Patterns use the ICU letters yyyy, yy, MMMM, MMM, MM, M, dd, d, EEEE, EEE; every other character is literal. A Definition never carries a pattern: it names the style, the Locale decides the shape.
   */
  formats?: {
    date?: {
      short?: string;
      medium?: string;
      long?: string;
      full?: string;
    };
  };
  target: LocaleTarget;
  /**
   * Map of string keys to localized values. Shape keys include $shape.<shapeId>.message and $shape.<shapeId>.explanationPrompt (Locale §3.1.6). Values are strings and MAY contain FEL interpolation only through {{expression}} syntax. Surface-only {name} placeholders are not a second template language. Shell keys use the read-only shell variable context defined by the Locale specification.
   */
  strings: {
    [k: string]: string;
  };
  /**
   * Generation provenance keyed exactly like strings. In strict data-only authoring profiles, strings localizing a Definition or Screener node, a bound Component node, or the Definition's own text MAY inherit per Needs §10.3 from the localized node. Other strings MUST carry a same-key direct current adopted Need anchor.
   */
  stringGeneration?: {
    [k: string]: Generation;
  };
  /**
   * Extension namespace for vendor-specific or tooling-specific metadata. All keys MUST be x- prefixed. Processors MUST ignore unrecognized extensions. Extensions MUST NOT alter locale resolution semantics.
   */
  extensions?: {};
};
/**
 * Closed one-to-one mapping to SurfaceStringKey. A new shell string requires a Locale schema revision.
 *
 * This interface was referenced by `undefined`'s JSON-Schema
 * via the `definition` "SurfaceShellStringKey".
 */
export type SurfaceShellStringKey =
  | '$module.x-formspec-surface.shell.slotUnavailableDefinitionForm'
  | '$module.x-formspec-surface.shell.slotUnavailableExperienceUnit'
  | '$module.x-formspec-surface.shell.slotUnavailableWidgetUnimplemented'
  | '$module.x-formspec-surface.shell.slotUnavailableWidgetIncompatible'
  | '$module.x-formspec-surface.shell.slotUnavailableWidgetUndeclared'
  | '$module.x-formspec-surface.shell.slotUnavailableWidgetData'
  | '$module.x-formspec-surface.shell.slotUnavailableStaticContent'
  | '$module.x-formspec-surface.shell.slotUnavailableEmbedUnresolved'
  | '$module.x-formspec-surface.shell.slotUnavailableEmbedCycle'
  | '$module.x-formspec-surface.shell.widgetEmpty'
  | '$module.x-formspec-surface.shell.notFoundTitle'
  | '$module.x-formspec-surface.shell.notFoundBody'
  | '$module.x-formspec-surface.shell.navigationLabel'
  | '$module.x-formspec-surface.shell.transitionContinue'
  | '$module.x-formspec-surface.shell.transitionPending'
  | '$module.x-formspec-surface.shell.transitionFailed'
  | '$module.x-formspec-surface.shell.transitionTargetUnresolved'
  | '$module.x-formspec-surface.shell.transitionTargetCollision'
  | '$module.x-formspec-surface.shell.transitionNoResponseActions'
  | '$module.x-formspec-surface.shell.transitionTriggerUnresolved'
  | '$module.x-formspec-surface.shell.transitionTriggerAmbiguous'
  | '$module.x-formspec-surface.shell.transitionNoExecutor'
  | '$module.x-formspec-surface.shell.transitionSuppliedBySlot'
  | '$module.x-formspec-surface.shell.transitionFireable'
  | '$module.x-formspec-surface.shell.previewEditionLabel'
  | '$module.x-formspec-surface.shell.appearanceLabel'
  | '$module.x-formspec-surface.shell.appearanceSystem'
  | '$module.x-formspec-surface.shell.appearanceLight'
  | '$module.x-formspec-surface.shell.appearanceDark'
  | '$module.x-formspec-surface.shell.saved'
  | '$module.x-formspec-surface.shell.savedLocally'
  | '$module.x-formspec-surface.shell.saveFailed'
  | '$module.x-formspec-surface.shell.draftConflict'
  | '$module.x-formspec-surface.shell.draftLoadNewer'
  | '$module.x-formspec-surface.shell.draftKeepChanges'
  | '$module.x-formspec-surface.shell.draftDiscardPrompt'
  | '$module.x-formspec-surface.shell.draftOverwritePrompt'
  | '$module.x-formspec-surface.shell.draftConfirmDiscard'
  | '$module.x-formspec-surface.shell.draftConfirmOverwrite'
  | '$module.x-formspec-surface.shell.draftCancel'
  | '$module.x-formspec-surface.shell.draftLoaded'
  | '$module.x-formspec-surface.shell.draftUnavailable'
  | '$module.x-formspec-surface.shell.draftVersionMismatch'
  | '$module.x-formspec-surface.shell.draftRestart'
  | '$module.x-formspec-surface.shell.draftConfirmRestart'
  | '$module.x-formspec-surface.shell.draftKeep'
  | '$module.x-formspec-surface.shell.formStatusNotStarted'
  | '$module.x-formspec-surface.shell.formStatusNotStartedWithSize'
  | '$module.x-formspec-surface.shell.formStatusInProgress'
  | '$module.x-formspec-surface.shell.formStatusReady'
  | '$module.x-formspec-surface.shell.formStatusReadinessUnavailable'
  | '$module.x-formspec-surface.shell.formStatusLoading'
  | '$module.x-formspec-surface.shell.formStatusDenied'
  | '$module.x-formspec-surface.shell.formStatusStale'
  | '$module.x-formspec-surface.shell.formStatusUnavailable'
  | '$module.x-formspec-surface.shell.formStatusAddressUnavailable'
  | '$module.x-formspec-surface.shell.formStatusDefinitionUnavailable'
  | '$module.x-formspec-surface.shell.formStatusSubjectUnavailable'
  | '$module.x-formspec-surface.shell.formStatusChecksUnavailable'
  | '$module.x-formspec-surface.shell.formStatusSectionCountsUnavailable'
  | '$module.x-formspec-surface.shell.formStatusFillCount'
  | '$module.x-formspec-surface.shell.formStatusSomeProgressUnavailable'
  | '$module.x-formspec-surface.shell.formStatusFixCount'
  | '$module.x-formspec-surface.shell.formStatusCheckCount'
  | '$module.x-formspec-surface.shell.formStatusAnswered'
  | '$module.x-formspec-surface.shell.formStatusStillToAnswer'
  | '$module.x-formspec-surface.shell.formStatusHasFix'
  | '$module.x-formspec-surface.shell.formStatusHasCheck'
  | '$module.x-formspec-surface.shell.formStatusSummaryAnswered'
  | '$module.x-formspec-surface.shell.formStatusSummaryToFix'
  | '$module.x-formspec-surface.shell.formStatusSummaryToCheck'
  | '$module.x-formspec-surface.shell.formStatusLegendCaption'
  | '$module.x-formspec-surface.shell.formStatusMap'
  | '$module.x-formspec-surface.shell.formStatusSections'
  | '$module.x-formspec-surface.shell.formStatusFiled'
  | '$module.x-formspec-surface.shell.formStatusReturned'
  | '$module.x-formspec-surface.shell.formStatusAccepted'
  | '$module.x-formspec-surface.shell.formStatusAcceptedWithComments'
  | '$module.x-formspec-surface.shell.formStatusBestAndFinal'
  | '$module.x-formspec-surface.shell.formStatusClosedWithoutAcceptance'
  | '$module.x-formspec-surface.shell.formStatusReopened'
  | '$module.x-formspec-surface.shell.formStatusReceiptReference'
  | '$module.x-formspec-surface.shell.formStatusFixture'
  | '$module.x-formspec-surface.shell.formStatusPreviewSubmit'
  | '$module.x-formspec-surface.shell.formStatusReviewUnavailable';
/**
 * Closed one-to-one mapping to the renderer chrome string inventory (Locale spec §3.1.10, packages/formspec-layout/src/ui-strings.ts). A new chrome string requires a Locale schema revision.
 *
 * This interface was referenced by `undefined`'s JSON-Schema
 * via the `definition` "ChromeStringKey".
 */
export type ChromeStringKey =
  | '$ui.select.placeholder'
  | '$ui.select.clearSelection'
  | '$ui.select.selectedValues'
  | '$ui.select.selectAll'
  | '$ui.repeat.add'
  | '$ui.repeat.remove'
  | '$ui.repeat.row'
  | '$ui.repeat.rowOf'
  | '$ui.repeat.rowNamed'
  | '$ui.wizard.next'
  | '$ui.wizard.nextStep'
  | '$ui.wizard.previous'
  | '$ui.wizard.previousStep'
  | '$ui.wizard.skip'
  | '$ui.wizard.skipStep'
  | '$ui.wizard.submit'
  | '$ui.wizard.submitForm'
  | '$ui.wizard.steps'
  | '$ui.wizard.progress'
  | '$ui.wizard.step'
  | '$ui.wizard.collapseNavigation'
  | '$ui.wizard.otherItems'
  | '$ui.workspace.sections'
  | '$ui.workspace.search'
  | '$ui.workspace.matchCount'
  | '$ui.workspace.noMatches'
  | '$ui.workspace.findings'
  | '$ui.workspace.error'
  | '$ui.workspace.warning'
  | '$ui.workspace.info'
  | '$ui.workspace.filled'
  | '$ui.workspace.validationUnavailable'
  | '$ui.workspace.targetUnavailable'
  | '$ui.workspace.targetReadOnly'
  | '$ui.modal.close'
  | '$ui.alert.dismiss'
  | '$ui.validationSummary.heading'
  | '$ui.date.format'
  | '$ui.characterCount.limit'
  | '$ui.characterCount.allowed'
  | '$ui.characterCount.left'
  | '$ui.characterCount.leftOne'
  | '$ui.characterCount.over'
  | '$ui.characterCount.overOne'
  | '$ui.signature.clear'
  | '$ui.signature.canvas'
  | '$ui.money.amount'
  | '$ui.money.currency'
  | '$ui.fieldHelp.label'
  | '$ui.screener.continue'
  | '$ui.screener.required'
  | '$ui.screener.back'
  | '$ui.dataTable.addRow'
  | '$ui.dataTable.remove'
  | '$ui.dataTable.removeRow'
  | '$ui.dataTable.actions'
  | '$ui.wizard.stepTitle'
  | '$ui.wizard.stepStatus'
  | '$ui.wizard.finalStepStatus'
  | '$ui.wizard.stepAnnouncement'
  | '$ui.wizard.finalStepAnnouncement'
  | '$ui.wizard.expandNavigation'
  | '$ui.select.loadingOptions'
  | '$ui.select.remoteFallback'
  | '$ui.select.remoteFailed'
  | '$ui.modal.open'
  | '$ui.fileUpload.dropzone'
  | '$ui.fileUpload.browse'
  | '$ui.fileUpload.attachedList'
  | '$ui.fileUpload.pendingList'
  | '$ui.fileUpload.remove'
  | '$ui.fileUpload.dismissError'
  | '$ui.fileUpload.uploading'
  | '$ui.fileUpload.uploadProgress'
  | '$ui.fileUpload.deferredLibrary'
  | '$ui.fileUpload.cameraCapture'
  | '$ui.fileUpload.cameraPreview'
  | '$ui.fileUpload.captureImage'
  | '$ui.fileUpload.closeCamera'
  | '$ui.fileUpload.useCamera'
  | '$ui.fileUpload.cameraUnavailable'
  | '$ui.fileUpload.cameraOpenFailed'
  | '$ui.fileUpload.cameraCaptureFailed'
  | '$ui.fileUpload.imagesWaitingOne'
  | '$ui.fileUpload.imagesWaitingMany'
  | '$ui.fileUpload.imageReview'
  | '$ui.fileUpload.legibilityWarning'
  | '$ui.fileUpload.redactionSurface'
  | '$ui.fileUpload.previewImage'
  | '$ui.fileUpload.addRedaction'
  | '$ui.fileUpload.detectPageEdges'
  | '$ui.fileUpload.clearRedactions'
  | '$ui.fileUpload.uploadImage'
  | '$ui.fileUpload.cancel'
  | '$ui.fileUpload.browseMultiple'
  | '$ui.fileUpload.dropzoneMultiple'
  | '$ui.fileUpload.attachedOne'
  | '$ui.fileUpload.attachedMany'
  | '$ui.fileUpload.fileTooLarge'
  | '$ui.fileUpload.errorTooLarge'
  | '$ui.fileUpload.errorMimeRejected'
  | '$ui.fileUpload.errorNetwork'
  | '$ui.fileUpload.errorUnavailable'
  | '$ui.fileUpload.errorUnknown'
  | '$ui.fileUpload.imagePrepareFailed'
  | '$ui.fileUpload.edgeCleanupFailed'
  | '$ui.fileUpload.singleFileOnly'
  | '$ui.validationSummary.fixOne'
  | '$ui.validationSummary.fixMany'
  | '$ui.validationSummary.reviewOne'
  | '$ui.validationSummary.reviewMany'
  | '$ui.validationSummary.review'
  | '$ui.validationSummary.errorCountOne'
  | '$ui.validationSummary.errorCount'
  | '$ui.validationSummary.issueCountOne'
  | '$ui.validationSummary.issueCount'
  | '$ui.validationSummary.row'
  | '$ui.action.submit'
  | '$ui.action.inProgress'
  | '$ui.action.completed'
  | '$ui.action.blocked'
  | '$ui.action.failed'
  | '$ui.action.deferred'
  | '$ui.action.unresolved'
  | '$ui.action.status'
  | '$ui.action.statusReason'
  | '$ui.draft.saveUnconfirmed'
  | '$ui.screener.submit'
  | '$ui.screener.answerOne'
  | '$ui.assist.filled'
  | '$ui.localPreview.preview'
  | '$ui.localPreview.draftRestored'
  | '$ui.form.settings'
  | '$ui.form.language'
  | '$ui.form.languageSaveFailed'
  | '$ui.receipt.answersReceived'
  | '$ui.receipt.submissionId'
  | '$ui.receipt.pendingFilingAndSigning'
  | '$ui.receipt.keepRecord'
  | '$ui.receipt.printInstruction'
  | '$ui.receipt.print'
  | '$ui.receipt.clear'
  | '$ui.receipt.clearing'
  | '$ui.form.fields'
  | '$ui.draft.versionChangedTitle'
  | '$ui.draft.versionChanged'
  | '$ui.draft.startCurrent'
  | '$ui.draft.startingCurrent'
  | '$ui.draft.startCurrentFailed'
  | '$ui.draft.browserAccessNotice'
  | '$ui.receipt.clearedTitle'
  | '$ui.receipt.clearedDetail'
  | '$ui.screener.yes'
  | '$ui.screener.no'
  | '$ui.screener.titleDefault'
  | '$ui.screener.externalDefault'
  | '$ui.screener.restart'
  | '$ui.screener.noMatchTitle'
  | '$ui.screener.noMatchBody'
  | '$ui.screener.requiredMessage'
  | '$ui.screener.answerRequired'
  | '$ui.screener.completionFailed'
  | '$ui.screener.localeFailed'
  | '$ui.screener.translationWarning';
/**
 * Extension object whose keys must be prefixed with x-.
 */
export interface Extensions {}
/**
 * Exact Definition, App Manifest, or Screener target. Loaded Locale identity is (target.kind, target.url, normalized locale). A processor MUST NOT apply this document to another target or cross target identity during fallback.
 */
export interface LocaleTarget {
  /**
   * Exact target artifact kind; screener requires Locale2.1.
   */
  kind: 'definition' | 'app' | 'screener';
  /**
   * Canonical absolute URL of the target Definition, App Manifest, or Screener.
   */
  url: string;
  /**
   * Optional SemVer range checked against the selected target's version.
   */
  compatibleVersions?: string;
}
/**
 * Authoring identity per ADR 0150 §5.4. Distinct from `respondent-ledger-event.Actor` (respondent-identity) and `experience.Actor` (workflow-role) — three Actor $defs by design. `kind` and `actChannel` are terminal-closed enums; product nuance (e.g. discriminating Wireframes-MCP from Forms-MCP, both `actChannel: 'mcp'`) rides URN-encoded into `id`, not via new enum values.
 */
export interface AuthorActor {
  /**
   * Stable actor URN (urn:formspec:actor:... scheme). Product nuance rides URN-encoded (e.g. urn:formspec:actor:mcp:wireframes:agent-7).
   */
  id: string;
  /**
   * Terminal-closed per §5.4 (NOT §4.5-extensible). Answers 'what kind of authoring entity'.
   */
  kind: 'human' | 'ai-agent' | 'service';
  /**
   * Terminal-closed per §5.4. Orthogonal to kind. Answers 'through what channel'. An ai-agent MAY have actChannel:'mcp' (mediated via MCP) OR 'agent' (autonomous). A human MAY have actChannel:'human' (direct editor) OR 'mcp' (CLI-driven MCP).
   */
  actChannel: 'human' | 'mcp' | 'agent' | 'service';
  /**
   * Optional human-readable label for timeline/support views.
   */
  display?: string;
  extensions?: Extensions;
}
/**
 * Graph-wide Component node identity for x-generation movedFrom/copiedFrom provenance. Mirrors the app-graph Component node identity tuple: Component membership, Surface sibling identity, route, absolute route-scoped nodePath, and optional public/structural node ids. This is provenance metadata only; it does not authorize, execute, or resolve runtime behavior.
 */
export interface ComponentNodeIdentityRef {
  component: {
    /**
     * App Manifest components[] membership handle.
     */
    handle: string;
    /**
     * Canonical URL of the Component document when available.
     */
    url?: string;
    /**
     * Component document version evidence when available.
     */
    version?: string;
  };
  surface: {
    /**
     * Canonical URL of the Surface document.
     */
    url: string;
    /**
     * Surface document version evidence when available.
     */
    version?: string;
  };
  /**
   * Surface routes[].id for the route-scoped node.
   */
  route: string;
  /**
   * Absolute route-scoped Component node path built from stable node segments.
   */
  nodePath: string;
  /**
   * Optional ComponentBase.id evidence for the node.
   */
  id?: string;
  /**
   * Optional structural authoring identity for the node.
   */
  nodeId?: string;
}
/**
 * Legacy same-runtime route + intra-document node path. Retained for Studio/kernel compatibility; it is not sufficient graph-wide Component provenance once multiple Surfaces or Component documents are loaded.
 */
export interface CrossComponentRef {
  route: string;
  nodePath: string;
}
