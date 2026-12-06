/**
 * @filedesc The route plan — one matched route, fully decided, with every
 * diagnostic the deciding produced.
 *
 * `surface-shell-spec.md` defines *route plan* as "the shell core's output for
 * one matched route: the resolved slots in order, the theme grant, the
 * transition plan, and the diagnostics." Those four were produced by three
 * separate calls a binding had to make in the right order and union itself, and
 * the shipped React binding unioned three of the four: `planRoute` and
 * `planTransitions` diagnostics were computed per route and **discarded**, so
 * `SLOT-BINDING-INCOMPLETE`, `STATIC-IMAGE-NO-ALT`, `EMBED-ROUTE-*`,
 * `WIDGET-*`, per-slot `BUNDLE-DOCUMENT-MISSING` and every
 * `TRANSITION-UNFIREABLE` reached the screen and never the host. Per-route
 * stages produce most of the code set, so that delivered the minority of it.
 *
 * This module is why that cannot happen again: the union is here, once, in the
 * core, and a binding that renders a {@link SurfaceRoutePlan} has the whole
 * diagnostic list in its hand by construction. §7.1: "Every diagnostic the
 * shell produces MUST reach the host's diagnostic channel, whatever stage
 * produced it."
 *
 * It also puts the `supplied-by-slot` walk (§5.3) on the same side of the seam
 * as the slot plan it walks, which is the only place it can be got right once.
 */
import type { ScreenerDocumentHandle } from './screener-slot.js';
import type { ExperienceDocument, FormDefinition, RegistryEntry } from '@formspec-org/types';
import type { SurfaceApp, SurfaceRouteHandle } from './composition.js';
import type { SurfaceDiagnostic } from './diagnostics.js';
import type { WidgetRegistry } from './registry.js';
import type { DataSourceCatalogHandle } from './data-source-loader.js';
import type { MappingDocumentHandle } from './definition-form-initial-data.js';
import type { ExperienceDocumentHandle } from './experience-unit.js';
import { planRoute, type RoutePlan, type SlotPlan, type SurfaceDefinitionComponentResolver } from './slot-plan.js';
import type { HeadingLevel, SurfaceStaticAssetResolver } from './static-content.js';
import type { SurfaceStringOverrides, SurfaceStrings } from './strings.js';
import type { ThemeAuthority, ThemeGrant } from './theme-authority.js';
import type { FormStatusSectionLocaleLookup } from './form-status.js';
import {
  planTransitions,
  slotSuppliedTriggers,
  type PlannedTransition,
  type ResponseActionsDocumentLike,
  type TransitionConditionEvaluator,
} from './transitions.js';

export interface SurfaceRoutePlanInput<TComponent> {
  handle: SurfaceRouteHandle;
  app: SurfaceApp;
  /** Route-parameter values, from the matched path and the host. */
  params?: Readonly<Record<string, string>> | undefined;
  screenerHandles?: readonly ScreenerDocumentHandle[] | undefined;
  experiences: readonly ExperienceDocument[];
  /** Exact manifested source identity for qualified Experience bindings. */
  experienceHandles?: readonly ExperienceDocumentHandle[] | undefined;
  definitions: ReadonlyMap<string, FormDefinition>;
  registryEntries: readonly RegistryEntry[];
  widgets: WidgetRegistry<TComponent>;
  dataSources?: readonly DataSourceCatalogHandle[] | undefined;
  mappings?: readonly MappingDocumentHandle[] | undefined;
  /** Exact manifest URL for the matched Surface document. */
  surfaceRef?: string | undefined;
  resolveDefinitionComponent?: SurfaceDefinitionComponentResolver | undefined;
  resolveDefinitionLocaleString?: FormStatusSectionLocaleLookup | undefined;
  responseActions?: readonly ResponseActionsDocumentLike[] | undefined;
  themeAuthority: ThemeAuthority;
  /** Whether the host supplied a Response Actions executor. Never assumed. */
  hasExecutor?: boolean | undefined;
  /** Whether mapped widget outputs can reach a Response Actions executor. */
  hasWidgetActionExecutor?: boolean | undefined;
  /** Host-owned FEL evaluation over validated bundle state. */
  evaluateCondition?: TransitionConditionEvaluator | undefined;
  /**
   * Level this route's content starts at. `2` — the route title is the page's
   * single `h1` — unless a host that owns the page heading moves it (§3.4.1
   * obligation 3). A shell that hard-codes the outline cannot be embedded.
   */
  headingBaseLevel?: HeadingLevel | undefined;
  /** Host admission boundary for authored static image sources. */
  staticAssetResolver?: SurfaceStaticAssetResolver | undefined;
  strings?: SurfaceStrings | SurfaceStringOverrides | undefined;
  /** Optional explicit active breakpoint override for responsive Definition slot planning. */
  activeBreakpoint?: string | null | undefined;
  /** Pure viewport predicate `(minWidthPx) => boolean` for responsive Definition slot planning. */
  matchesMinWidth?: ((minWidthPx: number) => boolean) | undefined;
  /** Mounted Definition form engines keyed by slot path (`slotId` or `embedSlotId/childSlotId`) for live visibility evaluation. */
  slotFormEngines?: ReadonlyMap<string, import('@formspec-org/engine/render').IFormEngine> | undefined;
  /** Mounted Definition form reachable action refs keyed by slot path, measured from live DOM/computed styles. */
  slotRenderedActionRefs?: ReadonlyMap<string, ReadonlySet<string>> | undefined;
}

export interface SurfaceRoutePlan<TComponent> {
  handle: SurfaceRouteHandle;
  surfaceRef?: string | undefined;
  params: Readonly<Record<string, string>>;
  slots: readonly SlotPlan<TComponent>[];
  bands?: RoutePlan<TComponent>['bands'];
  grant: ThemeGrant;
  transitions: readonly PlannedTransition[];
  headingBaseLevel: HeadingLevel;
  /** Slot, theme and transition diagnostics, in the order the stages ran. */
  diagnostics: readonly SurfaceDiagnostic[];
}

export function planMatchedRoute<TComponent>(
  input: SurfaceRoutePlanInput<TComponent>,
): SurfaceRoutePlan<TComponent> {
  const headingBaseLevel = input.headingBaseLevel ?? 2;
  const site = { surfaceId: input.handle.surfaceId, routeId: input.handle.routeId };

  // The grant is resolved HERE, once, at the route boundary — never per slot
  // and never for an embedded route (§4.4). An embedded route's own class is a
  // floor on its protection, never a ceiling on its host's.
  const grant = input.themeAuthority.grantFor(input.handle.route, site);

  const route = planRoute<TComponent>({
    handle: input.handle,
    params: input.params,
    experiences: input.experiences,
    screenerHandles: input.screenerHandles,
    formStatus: { app: input.app, themeAuthority: input.themeAuthority, resolveDefinitionLocaleString: input.resolveDefinitionLocaleString },
    experienceHandles: input.experienceHandles,
    definitions: input.definitions,
    registryEntries: input.registryEntries,
    widgets: input.widgets,
    dataSources: input.dataSources,
    mappings: input.mappings,
    surfaceRef: input.surfaceRef,
    resolveDefinitionComponent: input.resolveDefinitionComponent,
    responseActions: input.responseActions,
    headingBaseLevel,
    staticAssetResolver: input.staticAssetResolver,
  });

  const responseActions = input.responseActions ?? [];
  const transitions = planTransitions({
    handle: input.handle,
    app: input.app,
    responseActions,
    hasExecutor: input.hasExecutor ?? false,
    params: input.params ?? {},
    slotSuppliedTriggers: slotSuppliedTriggers(route.slots, responseActions, {
      includeWidgetActions: input.hasWidgetActionExecutor ?? false,
      themeDocument: grant.themeDocument,
      ...(input.activeBreakpoint !== undefined ? { activeBreakpoint: input.activeBreakpoint } : {}),
      ...(input.matchesMinWidth !== undefined ? { matchesMinWidth: input.matchesMinWidth } : {}),
      ...(input.slotFormEngines !== undefined ? { slotFormEngines: input.slotFormEngines } : {}),
      ...(input.slotRenderedActionRefs !== undefined ? { slotRenderedActionRefs: input.slotRenderedActionRefs } : {}),
    }),
    ...(input.evaluateCondition !== undefined
      ? { evaluateCondition: input.evaluateCondition }
      : {}),
    ...(input.strings !== undefined ? { strings: input.strings } : {}),
  });

  return {
    handle: input.handle,
    surfaceRef: input.surfaceRef,
    params: input.params ?? {},
    slots: route.slots,
    bands: route.bands,
    grant,
    transitions: transitions.transitions,
    headingBaseLevel,
    diagnostics: [...route.diagnostics, ...grant.diagnostics, ...transitions.diagnostics],
  };
}
