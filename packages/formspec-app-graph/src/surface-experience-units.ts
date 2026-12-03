/** @filedesc Surface experience-unit slot validation for app graphs. */

import {
  type AppGraphContext,
  type AppGraphDiagnostic,
  type AppGraphSourcePointer,
  type ResolvedArtifactHandle,
} from './types.js';
import { diagnosticSourceForHandle } from './report.js';
import {
  responseActionReferences,
  type ResponseActionReferences,
} from './response-action-resolution.js';

export const SURFACE_EXPERIENCE_UNIT_CODES = {
  ref: 'APP-GRAPH-SURFACE-EXPERIENCE-UNIT-REF',
  definition: 'APP-GRAPH-SURFACE-EXPERIENCE-UNIT-DEFINITION',
  workflowUnbound: 'APP-GRAPH-SURFACE-EXPERIENCE-UNIT-WORKFLOW-UNBOUND',
} as const;

const INTERACTIVE_SLOT_TYPES = new Set([
  'module-widget',
  'definition-form',
  'draft-start',
  'screener',
  'form-status',
]);

interface ResolvedRoute {
  route: Record<string, unknown>;
  index: number;
}

interface ExperienceUnitSlot {
  route: ResolvedRoute;
  slotIndex: number;
  slotId?: string;
  unitRef: string;
  experienceRef?: string;
  role?: string;
  implementedBy?: string[];
  hasImplementedBy: boolean;
}

interface RouteDefinitionRefs {
  refs: string[];
  sources: AppGraphSourcePointer[];
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function stringProp(value: Record<string, unknown> | undefined, key: string): string | undefined {
  const candidate = value?.[key];
  return typeof candidate === 'string' ? candidate : undefined;
}

function handlesByKind(handles: readonly ResolvedArtifactHandle[], artifactKind: string): ResolvedArtifactHandle[] {
  return handles.filter((handle) => handle.artifactKind === artifactKind && handle.status === 'loaded');
}

function handleUrl(handle: ResolvedArtifactHandle): string | undefined {
  return stringProp(record(handle.ref), 'url') ?? stringProp(record(handle.identity), 'url');
}

function handleId(handle: ResolvedArtifactHandle): string | undefined {
  return stringProp(record(handle.identity), 'id');
}

function targetDefinitionUrl(handle: ResolvedArtifactHandle): string | undefined {
  return stringProp(record(record(handle.document)?.targetDefinition), 'url');
}

function surfaceUrl(handle: ResolvedArtifactHandle): string | undefined {
  return handleUrl(handle);
}

function routeId(route: ResolvedRoute): string | undefined {
  return stringProp(route.route, 'id');
}

function routeSlots(route: ResolvedRoute): unknown[] {
  const slots = route.route.slots;
  return Array.isArray(slots) ? slots : [];
}

function surfaceRoutes(handle: ResolvedArtifactHandle): ResolvedRoute[] {
  const routes = record(handle.document)?.routes;
  if (!Array.isArray(routes)) return [];
  return routes.flatMap((route, index): ResolvedRoute[] => {
    const routeRecord = record(route);
    return routeRecord ? [{ route: routeRecord, index }] : [];
  });
}

function experienceUnitSlots(route: ResolvedRoute): ExperienceUnitSlot[] {
  return routeSlots(route).flatMap((slot, slotIndex): ExperienceUnitSlot[] => {
    const slotRecord = record(slot);
    if (stringProp(slotRecord, 'slotType') !== 'experience-unit') return [];
    const binding = record(slotRecord?.binding);
    const unitRef = stringProp(binding, 'unitRef');
    if (!unitRef) return [];
    const rawImplementedBy = binding && Object.prototype.hasOwnProperty.call(binding, 'implementedBy')
      ? binding.implementedBy
      : undefined;
    const implementedBy = Array.isArray(rawImplementedBy)
      ? rawImplementedBy.filter((entry): entry is string => typeof entry === 'string')
      : undefined;
    return [{
      route,
      slotIndex,
      slotId: stringProp(slotRecord, 'id'),
      unitRef,
      experienceRef: stringProp(binding, 'experienceRef'),
      role: stringProp(binding, 'role'),
      ...(implementedBy !== undefined ? { implementedBy } : {}),
      hasImplementedBy: binding !== undefined && Object.prototype.hasOwnProperty.call(binding, 'implementedBy'),
    }];
  });
}

function experienceUnitRecord(
  experience: ResolvedArtifactHandle,
  unitRef: string,
): { unit: Record<string, unknown>; index: number } | undefined {
  const units = record(experience.document)?.units;
  if (!Array.isArray(units)) return undefined;
  for (const [index, rawUnit] of units.entries()) {
    const unit = record(rawUnit);
    if (stringProp(unit, 'id') === unitRef && unit) {
      return { unit, index };
    }
  }
  return undefined;
}

function unitActionRefIds(unit: Record<string, unknown>): string[] {
  const actionRefs = unit.actionRefs;
  if (!Array.isArray(actionRefs)) return [];
  const ids: string[] = [];
  for (const rawRef of actionRefs) {
    const id = stringProp(record(rawRef), 'id');
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function routesByIdMap(routes: readonly ResolvedRoute[]): Map<string, ResolvedRoute[]> {
  const map = new Map<string, ResolvedRoute[]>();
  for (const route of routes) {
    const id = routeId(route);
    if (id) map.set(id, [...(map.get(id) ?? []), route]);
  }
  return map;
}

function slotIsInteractive(
  routesById: ReadonlyMap<string, ResolvedRoute[]>,
  slot: Record<string, unknown>,
  visitedRoutes: ReadonlySet<Record<string, unknown>>,
): boolean {
  const slotType = stringProp(slot, 'slotType');
  if (slotType && INTERACTIVE_SLOT_TYPES.has(slotType)) return true;
  if (slotType !== 'embed-route') return false;
  const targetId = stringProp(record(slot.binding), 'routeRef');
  if (!targetId) return false;
  const targets = routesById.get(targetId) ?? [];
  if (targets.length !== 1) return false;
  const targetRoute = targets[0]!;
  if (visitedRoutes.has(targetRoute.route)) return false;
  const nextVisited = new Set(visitedRoutes);
  nextVisited.add(targetRoute.route);
  return routeSlots(targetRoute).some((child) => {
    const childRecord = record(child);
    return childRecord !== undefined && slotIsInteractive(routesById, childRecord, nextVisited);
  });
}

function collectBoundWorkflowCoverage(
  routesById: ReadonlyMap<string, ResolvedRoute[]>,
  slots: readonly Record<string, unknown>[],
  visitedRoutes: ReadonlySet<Record<string, unknown>>,
): { actionIds: Set<string>; definitionUrls: Set<string> } {
  const actionIds = new Set<string>();
  const definitionUrls = new Set<string>();
  const visitSlot = (slot: Record<string, unknown>, visited: ReadonlySet<Record<string, unknown>>): void => {
    const slotType = stringProp(slot, 'slotType');
    const binding = record(slot.binding);
    if (slotType === 'module-widget') {
      const actionBindings = record(binding?.actionBindings);
      if (actionBindings) {
        for (const rawBinding of Object.values(actionBindings)) {
          const actionRef = stringProp(record(rawBinding), 'actionRef');
          if (actionRef) actionIds.add(actionRef);
        }
      }
      return;
    }
    if (slotType === 'definition-form') {
      const definitionRef = stringProp(binding, 'definitionRef');
      if (definitionRef) definitionUrls.add(definitionRef);
      return;
    }
    if (slotType === 'embed-route') {
      const targetId = stringProp(binding, 'routeRef');
      if (!targetId) return;
      const targets = routesById.get(targetId) ?? [];
      if (targets.length !== 1) return;
      const targetRoute = targets[0]!;
      if (visited.has(targetRoute.route)) return;
      const nextVisited = new Set(visited);
      nextVisited.add(targetRoute.route);
      for (const child of routeSlots(targetRoute)) {
        const childRecord = record(child);
        if (childRecord) visitSlot(childRecord, nextVisited);
      }
    }
  };
  for (const slot of slots) {
    visitSlot(slot, visitedRoutes);
  }
  return { actionIds, definitionUrls };
}

function unboundResolvedActionRefs(
  actionRefIds: readonly string[],
  references: ResponseActionReferences,
  coverage: { actionIds: ReadonlySet<string>; definitionUrls: ReadonlySet<string> },
): string[] {
  const unbound: string[] = [];
  for (const actionId of actionRefIds) {
    const matches = references.actions.filter((candidate) => candidate.id === actionId);
    // Unresolved or ambiguous actionRefs are owned by APP-GRAPH-EXPERIENCE-ACTION-REF.
    if (matches.length !== 1) continue;
    const action = matches[0]!;
    const boundByWidget = coverage.actionIds.has(action.id);
    const boundByForm =
      action.scope === 'response'
      && action.targetDefinition !== undefined
      && coverage.definitionUrls.has(action.targetDefinition);
    if (!boundByWidget && !boundByForm) {
      unbound.push(action.id);
    }
  }
  return unbound;
}

function routeDefinitionRefs(surfaceHandle: ResolvedArtifactHandle, route: ResolvedRoute): RouteDefinitionRefs {
  const refs: string[] = [];
  const sources: AppGraphSourcePointer[] = [];
  for (const [slotIndex, slot] of routeSlots(route).entries()) {
    const slotRecord = record(slot);
    if (stringProp(slotRecord, 'slotType') !== 'definition-form') continue;
    const definitionRef = stringProp(record(slotRecord?.binding), 'definitionRef');
    const source = diagnosticSourceForHandle(
      surfaceHandle,
      `/routes/${route.index}/slots/${slotIndex}/binding/definitionRef`,
    );
    if (definitionRef) refs.push(definitionRef);
    sources.push(source);
  }
  return {
    refs,
    sources: sources.length > 0
      ? sources
      : [diagnosticSourceForHandle(surfaceHandle, `/routes/${route.index}/slots`)],
  };
}

function matchingExperienceHandles(
  handles: readonly ResolvedArtifactHandle[],
  experienceRef: string | undefined,
): ResolvedArtifactHandle[] {
  const experiences = handlesByKind(handles, 'experience');
  if (!experienceRef) return experiences;
  return experiences.filter((handle) =>
    handleUrl(handle) === experienceRef || handleId(handle) === experienceRef
  );
}

function diagnostic(
  code: string,
  message: string,
  primarySource: AppGraphSourcePointer,
  relatedSources?: AppGraphSourcePointer[],
  details?: Record<string, unknown>,
): AppGraphDiagnostic {
  return {
    code,
    severity: 'error',
    phase: 'cross-artifact',
    origin: 'app-graph-validator',
    message,
    primarySource,
    relatedSources,
    details,
  };
}

function slotSource(
  surfaceHandle: ResolvedArtifactHandle,
  slot: ExperienceUnitSlot,
  property: 'experienceRef' | 'unitRef' | 'role' | 'implementedBy',
): AppGraphSourcePointer {
  return diagnosticSourceForHandle(
    surfaceHandle,
    `/routes/${slot.route.index}/slots/${slot.slotIndex}/binding/${property}`,
  );
}

function slotDetails(
  surfaceHandle: ResolvedArtifactHandle,
  slot: ExperienceUnitSlot,
  reason: string,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    surfaceUrl: surfaceUrl(surfaceHandle),
    routeId: routeId(slot.route),
    slotId: slot.slotId,
    unitRef: slot.unitRef,
    ...(slot.experienceRef ? { experienceRef: slot.experienceRef } : {}),
    reason,
    ...extra,
  };
}

export function validateSurfaceExperienceUnits(context: AppGraphContext): AppGraphDiagnostic[] {
  const diagnostics: AppGraphDiagnostic[] = [];
  const actionRefsIndex = responseActionReferences(context.handles);

  for (const surfaceHandle of handlesByKind(context.handles, 'surface')) {
    const routes = surfaceRoutes(surfaceHandle);
    const routesById = routesByIdMap(routes);

    for (const route of routes) {
      const siblingSlots = routeSlots(route)
        .map((raw) => record(raw))
        .filter((candidate): candidate is Record<string, unknown> => candidate !== undefined);
      const siblingById = new Map<string, Record<string, unknown>[]>();
      for (const candidate of siblingSlots) {
        const id = stringProp(candidate, 'id');
        if (id) siblingById.set(id, [...(siblingById.get(id) ?? []), candidate]);
      }

      for (const slot of experienceUnitSlots(route)) {
        const experiences = matchingExperienceHandles(context.handles, slot.experienceRef);
        if (experiences.length !== 1) {
          const primary = slot.experienceRef
            ? slotSource(surfaceHandle, slot, 'experienceRef')
            : slotSource(surfaceHandle, slot, 'unitRef');
          diagnostics.push(diagnostic(
            SURFACE_EXPERIENCE_UNIT_CODES.ref,
            slot.experienceRef
              ? `Surface route '${routeId(route) ?? '<unknown>'}' references Experience '${slot.experienceRef}', but that Experience does not resolve to exactly one loaded Experience document.`
              : `Surface route '${routeId(route) ?? '<unknown>'}' contains an experience-unit slot, but the app graph has no unique loaded Experience document.`,
            primary,
            undefined,
            slotDetails(
              surfaceHandle,
              slot,
              experiences.length === 0 ? 'experience-unresolved' : 'experience-ambiguous',
            ),
          ));
          continue;
        }

        const experience = experiences[0]!;
        const unitMatch = experienceUnitRecord(experience, slot.unitRef);
        const unitSource = unitMatch
          ? diagnosticSourceForHandle(experience, `/units/${unitMatch.index}/id`)
          : undefined;
        if (!unitMatch || !unitSource) {
          diagnostics.push(diagnostic(
            SURFACE_EXPERIENCE_UNIT_CODES.ref,
            `Surface route '${routeId(route) ?? '<unknown>'}' references Experience unit '${slot.unitRef}', but no loaded Experience units[].id matches it.`,
            slotSource(surfaceHandle, slot, 'unitRef'),
            [diagnosticSourceForHandle(experience, '/units')],
            slotDetails(surfaceHandle, slot, 'unit-unresolved', {
              experienceUrl: handleUrl(experience),
            }),
          ));
          continue;
        }

        const targetDefinition = targetDefinitionUrl(experience);
        if (targetDefinition) {
          const routeDefinitions = routeDefinitionRefs(surfaceHandle, route);
          if (!routeDefinitions.refs.includes(targetDefinition)) {
            diagnostics.push(diagnostic(
              SURFACE_EXPERIENCE_UNIT_CODES.definition,
              `Surface route '${routeId(route) ?? '<unknown>'}' mounts Experience unit '${slot.unitRef}' for Definition '${targetDefinition}', but the route has no matching definition-form slot.`,
              slotSource(surfaceHandle, slot, 'unitRef'),
              [
                diagnosticSourceForHandle(experience, '/targetDefinition/url'),
                ...routeDefinitions.sources,
              ],
              slotDetails(surfaceHandle, slot, 'route-definition-mismatch', {
                experienceUrl: handleUrl(experience),
                targetDefinition,
                routeDefinitionRefs: routeDefinitions.refs,
              }),
            ));
          }
        }

        const declaredActionRefIds = unitActionRefIds(unitMatch.unit);
        const visitedRoot = new Set<Record<string, unknown>>([route.route]);

        if (slot.role === 'interactive-workflow') {
          const implementedBy = slot.implementedBy ?? [];
          if (!slot.hasImplementedBy || implementedBy.length === 0) {
            diagnostics.push(diagnostic(
              SURFACE_EXPERIENCE_UNIT_CODES.workflowUnbound,
              `Surface route '${routeId(route) ?? '<unknown>'}' marks experience-unit slot '${slot.slotId ?? slot.unitRef}' as 'interactive-workflow', but omits sibling interactive slot references in implementedBy.`,
              slotSource(surfaceHandle, slot, 'role'),
              [unitSource],
              slotDetails(surfaceHandle, slot, 'implemented-by-missing', {
                experienceUrl: handleUrl(experience),
                suggestedSlotTypes: [...INTERACTIVE_SLOT_TYPES, 'embed-route'],
              }),
            ));
            continue;
          }

          const missingSlots: string[] = [];
          const nonInteractiveSlots: string[] = [];
          const validInteractiveSlots: Record<string, unknown>[] = [];
          for (const targetSlotId of implementedBy) {
            const matches = siblingById.get(targetSlotId) ?? [];
            if (matches.length !== 1) {
              missingSlots.push(targetSlotId);
              continue;
            }
            const targetSlot = matches[0]!;
            if (
              targetSlotId === slot.slotId
              || !slotIsInteractive(routesById, targetSlot, visitedRoot)
            ) {
              nonInteractiveSlots.push(targetSlotId);
              continue;
            }
            validInteractiveSlots.push(targetSlot);
          }

          if (missingSlots.length > 0 || nonInteractiveSlots.length > 0) {
            const reason = missingSlots.length > 0
              ? 'implemented-by-unresolved'
              : 'implemented-by-not-interactive';
            diagnostics.push(diagnostic(
              SURFACE_EXPERIENCE_UNIT_CODES.workflowUnbound,
              missingSlots.length > 0
                ? `Surface route '${routeId(route) ?? '<unknown>'}' interactive-workflow slot '${slot.slotId ?? slot.unitRef}' references missing sibling slot(s) in implementedBy: ${missingSlots.join(', ')}.`
                : `Surface route '${routeId(route) ?? '<unknown>'}' interactive-workflow slot '${slot.slotId ?? slot.unitRef}' references non-interactive sibling slot(s) in implementedBy: ${nonInteractiveSlots.join(', ')}.`,
              slotSource(surfaceHandle, slot, 'implementedBy'),
              [unitSource],
              slotDetails(surfaceHandle, slot, reason, {
                experienceUrl: handleUrl(experience),
                implementedBy,
                ...(missingSlots.length > 0 ? { missingSlots } : {}),
                ...(nonInteractiveSlots.length > 0 ? { nonInteractiveSlots } : {}),
                suggestedSlotTypes: [...INTERACTIVE_SLOT_TYPES, 'embed-route'],
              }),
            ));
            continue;
          }

          if (declaredActionRefIds.length > 0) {
            const coverage = collectBoundWorkflowCoverage(routesById, validInteractiveSlots, visitedRoot);
            const unbound = unboundResolvedActionRefs(declaredActionRefIds, actionRefsIndex, coverage);
            if (unbound.length > 0) {
              diagnostics.push(diagnostic(
                SURFACE_EXPERIENCE_UNIT_CODES.workflowUnbound,
                `Surface route '${routeId(route) ?? '<unknown>'}' interactive-workflow slot '${slot.slotId ?? slot.unitRef}' names implementedBy [${implementedBy.join(', ')}], which do not bind Experience unit actionRefs: ${unbound.join(', ')}.`,
                slotSource(surfaceHandle, slot, 'implementedBy'),
                [diagnosticSourceForHandle(experience, `/units/${unitMatch.index}/actionRefs`)],
                slotDetails(surfaceHandle, slot, 'experience-unit-actions-unbound', {
                  experienceUrl: handleUrl(experience),
                  implementedBy,
                  unboundActionRefs: unbound,
                }),
              ));
            }
          }
          continue;
        }

        if (slot.hasImplementedBy) {
          diagnostics.push(diagnostic(
            SURFACE_EXPERIENCE_UNIT_CODES.workflowUnbound,
            `Surface route '${routeId(route) ?? '<unknown>'}' experience-unit slot '${slot.slotId ?? slot.unitRef}' declares implementedBy without role 'interactive-workflow'.`,
            slotSource(surfaceHandle, slot, 'implementedBy'),
            [unitSource],
            slotDetails(surfaceHandle, slot, 'implemented-by-without-interactive-role', {
              experienceUrl: handleUrl(experience),
            }),
          ));
          continue;
        }

        if (declaredActionRefIds.length > 0) {
          const coverage = collectBoundWorkflowCoverage(routesById, siblingSlots, visitedRoot);
          const unbound = unboundResolvedActionRefs(declaredActionRefIds, actionRefsIndex, coverage);
          if (unbound.length > 0) {
            diagnostics.push(diagnostic(
              SURFACE_EXPERIENCE_UNIT_CODES.workflowUnbound,
              `Surface route '${routeId(route) ?? '<unknown>'}' mounts Experience unit '${slot.unitRef}' with actionRefs [${unbound.join(', ')}], but no interactive slot on that route binds them; bind a module-widget or definition-form instead of relying on an experience-unit placeholder.`,
              slotSource(surfaceHandle, slot, 'unitRef'),
              [diagnosticSourceForHandle(experience, `/units/${unitMatch.index}/actionRefs`)],
              slotDetails(surfaceHandle, slot, 'experience-unit-actions-unbound', {
                experienceUrl: handleUrl(experience),
                unboundActionRefs: unbound,
                suggestedSlotTypes: ['module-widget', 'definition-form'],
              }),
            ));
          }
        }
      }
    }
  }

  return diagnostics;
}
