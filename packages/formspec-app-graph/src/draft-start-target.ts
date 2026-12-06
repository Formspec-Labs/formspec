/** @filedesc Resolve a new draft's destination and the source of each subject key. */
import type { FormDefinition } from '@formspec-org/types';
import type { AppGraphContext, AppGraphDiagnostic } from './types.js';
import { exactDefinitionResolution } from './data-sources.js';
import { diagnosticSourceForHandle } from './report.js';
import { resolveDraftStartTarget } from './runtime/draft-start-target.js';
import type { TargetRoute } from './runtime/form-status-targets.js';
import { record } from './runtime/json-record.js';

export { resolveDraftStartTarget };

export function validateDraftStartTargets(context: AppGraphContext): AppGraphDiagnostic[] {
  const diagnostics: AppGraphDiagnostic[] = [];
  function lookup(ref: string) {
    const result = exactDefinitionResolution(context, ref);
    return result.status === 'resolved' ? result.definition?.document as FormDefinition : undefined;
  }
  for (const handle of context.handles) {
    if (handle.artifactKind !== 'surface' || handle.status !== 'loaded') continue;
    const surface = record(handle.document);
    if (surface?.$formspecSurface !== '0.4') continue;
    const routes = surface.routes;
    if (!Array.isArray(routes)) continue;
    routes.forEach((source: TargetRoute, index) => source.slots?.forEach((slot, slotIndex) => {
      if (slot.slotType !== 'draft-start' || resolveDraftStartTarget(routes, source, slot.binding, lookup)) return;
      diagnostics.push({ code: 'APP-GRAPH-SURFACE-SUBJECT-KEYS', severity: 'error', origin: 'app-graph-validator',
        phase: 'cross-artifact', message: 'The draft start must address a form with store-minted keys and resolvable parent parameters.',
        primarySource: diagnosticSourceForHandle(handle, `/routes/${index}/slots/${slotIndex}/binding`),
        details: { reason: 'draft-start-target-invalid' } });
    }));
  }
  return diagnostics;
}
