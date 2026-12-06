/** @filedesc Resolves Surface form-status references for validation and planning. */
import type { FormStatusParamSource } from '@formspec-org/types';
import { bindingFailure } from './data-sources.js';
import { diagnosticSourceForHandle } from './report.js';
import {
  formStatusEntries,
  formStatusRepeatFieldIssues,
  formStatusRepeatFieldsValid,
  formStatusRepeatSubjectBound,
  resolveFormStatusTargets,
  resolveLocalDefinitionForm,
  type FormStatusIssue,
  type FormStatusTarget,
  type ResolvedFormStatusPredicate,
  type TargetRoute,
  type TargetSlot,
} from './runtime/form-status-targets.js';
import { record } from './runtime/json-record.js';
import { parseRouteSubjectKey } from './runtime/route-subject-key.js';
import type { AppGraphContext, AppGraphDiagnostic } from './types.js';

export {
  formStatusEntries,
  formStatusRepeatFieldsValid,
  formStatusRepeatSubjectBound,
  resolveFormStatusTargets,
  resolveLocalDefinitionForm,
  type FormStatusIssue,
  type FormStatusTarget,
  type ResolvedFormStatusPredicate,
  type TargetRoute,
};

function subjectSourceIdentity(
  target: FormStatusTarget<TargetRoute, TargetSlot>, definition: unknown,
): { ok: true; identity: string } | {
  ok: false;
  reason: 'invalid-subject-value' | 'invalid-subject-predicate';
  pointerSuffix?: string;
  key?: string;
} | undefined {
  const document = record(definition);
  if (!document) return undefined;
  const subject = record(document.subject);
  if (!subject) {
    return target.subject
      ? { ok: false, reason: 'invalid-subject-predicate', pointerSuffix: '/subject' }
      : { ok: true, identity: 'implicit-respondent' };
  }
  const keys = record(subject.keys);
  const mapping = record(record(target.slot.binding)?.subjectKeys);
  if (!keys || (!mapping && Object.keys(keys).length)) {
    return target.subject
      ? { ok: false, reason: 'invalid-subject-predicate', pointerSuffix: '/subject' }
      : undefined; // Definition-form validation owns incomplete subjectKeys.
  }
  const sources = [];
  for (const key of Object.keys(keys).sort()) {
    const param = mapping?.[key];
    const source: FormStatusParamSource | undefined =
      typeof param === 'string' && Object.prototype.hasOwnProperty.call(target.entry.params ?? {}, param)
        ? target.entry.params?.[param] : undefined;
    const dataType = record(keys[key])?.dataType;
    const value = source && 'value' in source ? source.value : undefined;
    if (value !== undefined && parseRouteSubjectKey(dataType, value) === undefined) {
      return { ok: false, reason: 'invalid-subject-value', ...(typeof param === 'string' ? { pointerSuffix: `/params/${param}`, key } : { key }) };
    }
    sources.push([key, dataType, value === undefined ? source : ['value', value]]);
  }
  const predicates = [];
  for (const [predicateIndex, predicate] of (target.subject ?? []).entries()) {
    const pointerSuffix = `/subject/${predicateIndex}`;
    const declared = record(keys[predicate.key]);
    if (!declared) return { ok: false, reason: 'invalid-subject-predicate', pointerSuffix, key: predicate.key };
    const dataType = declared.dataType;
    if ((predicate.op === 'le' || predicate.op === 'ge' || predicate.offset !== undefined) && dataType !== 'integer') {
      return { ok: false, reason: 'invalid-subject-predicate', pointerSuffix, key: predicate.key };
    }
    const literal = 'value' in predicate.from ? predicate.from.value : undefined;
    if (literal !== undefined) {
      const parsed = parseRouteSubjectKey(dataType, literal);
      if (parsed === undefined || (typeof parsed === 'number' && predicate.offset !== undefined && !Number.isSafeInteger(parsed + predicate.offset))) {
        return { ok: false, reason: 'invalid-subject-value', pointerSuffix, key: predicate.key };
      }
      predicates.push([predicate.key, dataType, predicate.op, predicate.offset ?? 0, ['value', parsed]]);
    } else {
      predicates.push([predicate.key, dataType, predicate.op, predicate.offset ?? 0, predicate.from]);
    }
  }
  predicates.sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));
  return { ok: true, identity: JSON.stringify([subject.type, sources, predicates]) };
}

export function validateFormStatusTargets(context: AppGraphContext): AppGraphDiagnostic[] {
  const diagnostics: AppGraphDiagnostic[] = [];
  const definitionsByUrl = new Map<string | undefined, unknown[]>();
  for (const handle of context.handles) {
    if (handle.artifactKind !== 'definition' || handle.status !== 'loaded') continue;
    const existing = definitionsByUrl.get(handle.ref?.url);
    if (existing) existing.push(handle.document);
    else definitionsByUrl.set(handle.ref?.url, [handle.document]);
  }
  for (const handle of context.handles) {
    const surface = record(handle.document);
    if (handle.artifactKind !== 'surface' || handle.status !== 'loaded'
        || surface?.$formspecSurface !== '0.4' || !Array.isArray(surface.routes)) continue;
    const routes = surface.routes as TargetRoute[];
    routes.forEach((route, routeIndex) => route.slots.forEach((slot, slotIndex) => {
      if (slot.slotType !== 'form-status') return;
      const resolved = resolveFormStatusTargets(routes, route, slot.binding);
      const emitted = new Set<string>();
      const report = ({ pointer, reason, key }: FormStatusIssue) => {
        const dedupeKey = JSON.stringify([pointer, reason, key ?? null]);
        if (emitted.has(dedupeKey)) return;
        emitted.add(dedupeKey);
        diagnostics.push({
          code: 'APP-GRAPH-FORM-STATUS-TARGET', severity: 'error', origin: 'app-graph-validator',
          phase: 'cross-artifact',
          message: key
            ? `Form-status slot '${slot.id}' cannot resolve subject key '${key}' (${reason}).`
            : `Form-status slot '${slot.id}' cannot resolve its forms (${reason}).`,
          primarySource: diagnosticSourceForHandle(handle, `/routes/${routeIndex}/slots/${slotIndex}/binding${pointer}`),
          details: { reason },
        });
      };
      resolved.issues.forEach(report);
      for (const { group, pointer, targets } of resolved.groups) {
        if (group.repeat) {
          const repeat = group.repeat;
          const failure = bindingFailure(context, {
            surfaceRef: handle.ref?.url, routeId: route.id, slotId: slot.id,
          }, { ...repeat });
          const catalog = context.handles.find(h => h.artifactKind === 'dataSources' && h.ref?.url === repeat.catalogRef);
          const sources = record(catalog?.document)?.sources;
          const source = Array.isArray(sources) && sources.find(value => record(value)?.id === repeat.sourceRef);
          const descriptor = record(source);
          if (record(descriptor?.runtime)?.delivery === 'draft') {
            for (const producerDoc of definitionsByUrl.get(descriptor?.definitionRef as string) ?? []) {
              const producer = record(producerDoc);
              const keys = record(record(producer?.subject)?.keys);
              if (keys && Object.keys(keys).length) {
                const forms = route.slots.filter(candidate => candidate.slotType === 'definition-form'
                  && record(candidate.binding)?.definitionRef === descriptor?.definitionRef);
                if (forms.length !== 1) report({ pointer: pointer + '/repeat', reason: 'ambiguous-repeat' });
              }
            }
          }
          const forms = targets.flatMap(({ entry, slot, pointer: targetPointer }) => {
            const loaded = definitionsByUrl.get(record(slot.binding)?.definitionRef as string);
            return (loaded?.length ? loaded : [undefined]).map(definition => ({
              entry, binding: slot.binding, definition, pointer: targetPointer,
            }));
          });
          if (failure) {
            report({ pointer: pointer + '/repeat', reason: 'invalid-repeat-source' });
          } else {
            for (const issue of formStatusRepeatFieldIssues(group, pointer, descriptor?.schema, forms)) {
              report(issue);
            }
          }
        }
        let subjectMapping: string | undefined;
        for (const target of targets) {
          const definitionRef = record(target.slot.binding)?.definitionRef;
          const loadedDefinitions = typeof definitionRef === 'string'
            ? (definitionsByUrl.get(definitionRef) ?? [])
            : [];
          if (group.repeat) {
            const candidates = loadedDefinitions.length ? loadedDefinitions : [undefined];
            if (candidates.some(definition => !formStatusRepeatSubjectBound(target.entry, target.slot.binding, definition))) {
              report({ pointer: target.pointer, reason: 'ambiguous-repeat' });
            }
          }
          for (const definition of loadedDefinitions) {
            const mapping = subjectSourceIdentity(target, definition);
            if (!mapping) continue;
            if (!mapping.ok) {
              report({
                pointer: `${target.pointer}${mapping.pointerSuffix ?? ''}`,
                reason: mapping.reason,
                ...(mapping.key !== undefined ? { key: mapping.key } : {}),
              });
              continue;
            }
            subjectMapping ??= mapping.identity;
            if (subjectMapping !== mapping.identity) report({ pointer: target.pointer, reason: 'mixed-subject-mappings' });
          }
        }
      }
    }));
  }
  return diagnostics;
}
