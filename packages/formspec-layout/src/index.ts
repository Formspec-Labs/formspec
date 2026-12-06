/**
 * formspec-layout — Pure layout planning utilities for Formspec.
 *
 * Provides theme cascade resolution, token resolution, responsive breakpoint
 * merging, default component mapping, and parameter interpolation. All
 * functions are pure (no DOM, no signals, no side effects beyond warnings).
 *
 * @module
 */

// Theme cascade
export {
    resolvePresentation,
    resolveWidget,
    setTailwindMerge,
} from './theme-resolver.js';
export type {
    ThemeDocument,
    PresentationBlock,
    ItemDescriptor,
    AccessibilityBlock,
    ThemeSelector,
    SelectorMatch,
    Tier1Hints,
    FormspecDataType,
    Page,
    Region,
    LayoutHints,
    StyleHints,
} from './theme-resolver.js';

// Token resolution
export { resolveToken, emitMergedThemeCssVars, deriveSafePrimaryTokens } from './tokens.js';

// Responsive breakpoint merging
export {
    resolveResponsiveProps,
    extractBreakpointEntries,
    matchBreakpoint,
    type BreakpointSpec,
} from './responsive.js';

// Parameter interpolation (custom component expansion)
export { interpolateParams } from './params.js';

// Default component mapping
export { getDefaultComponent } from './defaults.js';

// Widget vocabulary — re-exported from @formspec-org/types as a convenience for
// consumers that already import from @formspec-org/layout.
export {
    widgetTokenToComponent,
    KNOWN_COMPONENT_TYPES,
    SPEC_WIDGET_TO_COMPONENT,
    COMPONENT_TO_HINT,
    COMPATIBILITY_MATRIX,
} from '@formspec-org/types';

// Form presentation merge (definition + component document)
export { mergeFormPresentationForPlanning } from './form-presentation.js';

// Layout planner
export {
    planComponentTree,
    planDefinitionFallback,
    planDefinitionLayout,
    planContains,
    ensureActionButton,
    ensureValidationSummary,
    createNodeIdGenerator,
    preparePlanContext,
} from './planner.js';
export type {
    EnsureActionButtonOptions,
    NodeIdGenerator,
    PlanDefinitionLayoutOptions,
    PlannedDefinitionLayout,
} from './planner.js';
export { describeWizardStep, findAuthoredPageSection, hasWizardSections, placementCovers, placementKey, planExplicitPageRoot, resolvePageSequence, resolveSectionTitlePlan } from './page-sequence.js';
export type { PageSequenceEntry, PageSequenceOptions } from './page-sequence.js';
export { planPageMode, type WorkspacePage } from './plan-page-mode.js';
export * from './form-progress.js';

// Ledger primitives: Field Ruler states and shorthand amount entry
export {
    FIELD_RULER_STATE_LABELS,
    FIELD_RULER_TICK_STATES,
    fieldRulerTicksFromProgress,
    summarizeFieldRuler,
} from './field-ruler.js';
export type { FieldRulerSummary, FieldRulerTick, FieldRulerTickState } from './field-ruler.js';
export { formatLedgerNumber, ledgerFigure, parseShorthandNumber } from './shorthand-number.js';
export type { FormatLedgerNumberOptions, ShorthandNumberOptions, ShorthandNumberResult } from './shorthand-number.js';

// Anchored overlays (Modal / Popover positioning)
export {
    positionPopupNearTrigger,
    clearPopupFixedPosition,
    POPUP_EDGE_PADDING,
    POPUP_TRIGGER_GAP,
    MODAL_FIRST_FOCUSABLE_SELECTOR,
} from './popup-position.js';
export type { PopupPlacement } from './popup-position.js';
export { bindAutoModal } from './auto-modal.js';
export type { AutoModal } from './auto-modal.js';

// TextInput character count copy (theme widgetConfig.maxLength)
export {
    characterCountLimitMessage,
    characterCountStatus,
    CHARACTER_COUNT_ANNOUNCE_DELAY_MS,
} from './character-count.js';
export type { UiStringLookup } from './character-count.js';

// Closed renderer-chrome string inventory (Locale spec §3.1.10 `$ui.<ChromeStringKey>`)
export { UI_STRINGS, fillUiParams } from './ui-strings.js';
export type { ChromeStringKey } from './ui-strings.js';
export {
    readValidationSummaryRows,
    validationResultPath,
    stripSeverityPrefix,
    dedupeSeverityPrefix,
} from './validation-summary.js';
export type { ValidationSummaryComp, ValidationSummaryRow, ValidationSummarySource } from './validation-summary.js';
export {
    collectStaticItemLabels,
    formatContextualFindingLabel,
} from './finding-label.js';
export type { ContextualFindingLabelOptions } from './finding-label.js';
export { HIDDEN_ANSWERS_OMITTED_CODE, readWarningAcknowledgementGroups, warningAcknowledgementLegend } from './warning-acknowledgement.js';
export type {
    WarningAcknowledgementGroupInput,
    WarningAcknowledgementGroupView,
    WarningAcknowledgementItem,
    WarningAcknowledgementSource,
    WarningAcknowledgementStateInput,
} from './warning-acknowledgement.js';

// Platform defaults & theme generation
export {
    platformDefaults,
    platformSelectors,
    buildPlatformTheme,
    mergePlatformAndTenantTheme,
} from './platform-defaults.js';

// UI Graph Policy route-landmark projection (shared by React + webcomponent)
export { resolveRouteLandmark } from './route-landmark-projection.js';
export type { ResolvedRouteLandmark, ResolvedRouteLandmarkRole } from './route-landmark-projection.js';

// Field help: which References qualify, which URIs are admitted (References spec §7)
export { admitFieldHelpUri, resolveFieldHelp } from './field-help.js';
export type { FieldHelpReference, FieldHelpUriAdmission, ReferencesDocumentLike } from './field-help.js';

// Rich-text subset for label / hint / display text (core §4.2.1)
export { parseRichText, isRichText, richTextToPlain } from './rich-text.js';
export type { RichBlock, RichInline } from './rich-text.js';

// Types
export type {
    ComponentGraphProjectionContext,
    LayoutHostEvidence,
    LayoutNode,
    PlanContext,
    UiGraphPolicyProjectionEvidence,
    UiGraphRoutePolicyProjection,
} from './types.js';
