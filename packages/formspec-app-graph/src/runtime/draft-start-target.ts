/** @filedesc Runtime target resolution for Surface draft-start slots. */

import type { FormDefinition } from '@formspec-org/types';
import { resolveLocalDefinitionForm, type TargetRoute } from './form-status-targets.js';
import { ownProp, record } from './json-record.js';

export function resolveDraftStartTarget<R extends TargetRoute>(
  routes: readonly R[],
  source: TargetRoute,
  binding: unknown,
  lookupDefinition: (ref: string) => FormDefinition | undefined,
) {
  const start = record(binding);
  if (typeof start?.label !== 'string' || !start.label.trim() ||
      typeof start.routeRef !== 'string' || typeof start.slotRef !== 'string') return;
  const target = resolveLocalDefinitionForm(routes, start.routeRef, start.slotRef);
  if ('reason' in target && target.reason) return;
  const { route, slot } = target;
  const form = record(slot.binding);
  const definition = typeof form?.definitionRef === 'string' && lookupDefinition(form.definitionRef);
  const mapping = record(form?.subjectKeys);
  if (!definition || !definition.subject || !mapping) return;
  const fields = Object.entries(definition.subject.keys);
  if (fields.length !== Object.keys(mapping).length || !fields.some(([, field]) => field.minted)) return;
  const sourceParams = new Set(source.params?.map(param => param.name));
  const targetParams = new Set(route.params?.map(param => param.name));
  const mintedParams = new Set<string>();
  const keys: { key: string; parameter: string; dataType: 'string' | 'integer'; minted: boolean }[] = [];
  for (const [key, field] of fields) {
    const parameter = ownProp(mapping, key);
    if (typeof parameter !== 'string' || !targetParams.has(parameter)) return;
    if (field.minted) {
      if (field.dataType !== 'string' || field.authorizationParent || sourceParams.has(parameter) || mintedParams.has(parameter)) return;
      mintedParams.add(parameter);
    } else if (!sourceParams.has(parameter)) return;
    keys.push({ key, parameter, dataType: field.dataType, minted: !!field.minted });
  }
  const inherited = [...targetParams].filter(param => !mintedParams.has(param));
  if (!inherited.every(param => sourceParams.has(param))) return;
  return { route, slotId: slot.id, label: start.label, definition, type: definition.subject.type, keys, inherited };
}
