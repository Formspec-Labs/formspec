/** @filedesc Pairs response instances and catalog sources with upstream Definitions for Rust validation. */

import { exactDefinitionResolution } from './data-sources.js';
import type { ProjectionConsumer } from '@formspec-org/engine';
import type { AppGraphDocumentLinter, AppGraphDocumentLintContext } from './document-lint.js';
import { diagnosticSourceForHandle } from './report.js';
import { escapeJsonPointerToken, handlesByKind, ownProp, record, recordArray, stringProp, type JsonRecord } from './surface-widgets.js';
import type { AppGraphContext, AppGraphDiagnostic, ResolvedArtifactHandle } from './types.js';

interface UpstreamDefinitionEntry {
  document: unknown;
  handle?: ResolvedArtifactHandle;
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'null';
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((key) => obj[key] !== undefined)
    .sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(obj[key])}`).join(',')}}`;
}

function definitionContentKey(document: unknown): string {
  const version = stringProp(record(document), 'version');
  const versionTag = version === undefined ? 'none' : `ver:${version}`;
  return `${versionTag}\0${canonicalJson(document)}`;
}

function upstreamDefinitionsForUrl(context: AppGraphContext, url: string | undefined): UpstreamDefinitionEntry[] {
  if (url === undefined) return [];
  const loaded = handlesByKind(context.handles, 'definition').filter((handle) =>
    handle.ref?.url === url && stringProp(record(handle.document), 'url') === url);
  const seenCanonical = new Set<string>();
  const result: UpstreamDefinitionEntry[] = loaded.map((handle) => {
    seenCanonical.add(definitionContentKey(handle.document));
    return { document: handle.document, handle };
  });
  const historical = context.hostEvidence?.historicalDefinitions;
  if (historical?.status === 'available') {
    for (const def of historical.definitions) {
      const rec = record(def);
      if (stringProp(rec, 'url') !== url) continue;
      const key = definitionContentKey(def);
      if (seenCanonical.has(key)) continue;
      seenCanonical.add(key);
      result.push({ document: def });
    }
  }
  return result;
}

function mappingDocumentsForContext(
  context: AppGraphContext,
): Array<{ url: string; document: unknown }> {
  return handlesByKind(context.handles, 'mapping').flatMap((handle) => {
    const url = handle.ref?.url;
    return handle.status === 'loaded' && typeof url === 'string' && url.length > 0 && handle.document !== undefined
      ? [{ url, document: handle.document }]
      : [];
  });
}

function historicalUnavailableDiagnostic(
  context: AppGraphContext,
  handle: ResolvedArtifactHandle,
  pointer: string,
  targetUrlValue: string | undefined,
): AppGraphDiagnostic[] {
  const historical = context.hostEvidence?.historicalDefinitions;
  if (historical?.status !== 'unavailable') return [];
  const details: Record<string, unknown> = {};
  if (historical.reason !== undefined) details.reason = historical.reason;
  if (targetUrlValue !== undefined) details.targetUrl = targetUrlValue;
  return [{
    code: 'APP-GRAPH-HISTORICAL-DEFINITIONS-UNAVAILABLE',
    severity: 'error',
    phase: 'cross-artifact',
    origin: 'app-graph-validator',
    message: 'Historical upstream Definition versions could not be loaded to verify compatibility.',
    primarySource: diagnosticSourceForHandle(handle, pointer),
    ...(Object.keys(details).length > 0 ? { details } : {}),
  }];
}

function targetUrl(selection: JsonRecord | undefined): string | undefined {
  return stringProp(record(ownProp(selection, 'definition')), 'url');
}

function missingProjectionCheck(handle: ResolvedArtifactHandle, pointer: string): AppGraphDiagnostic {
  return {
    code: 'APP-GRAPH-PROJECTION-CHECK-MISSING',
    severity: 'error',
    phase: 'cross-artifact',
    origin: 'app-graph-validator',
    message: 'Response projection validation requires an injected engine projection check.',
    primarySource: diagnosticSourceForHandle(handle, pointer),
  };
}

function projectionDiagnostics(
  lint: AppGraphDocumentLinter,
  context: AppGraphContext,
  consumer: ResolvedArtifactHandle,
  pointer: string,
  source: JsonRecord,
  projectionConsumer: ProjectionConsumer | null,
  upstream: readonly UpstreamDefinitionEntry[],
): AppGraphDiagnostic[] {
  const lintContext: AppGraphDocumentLintContext = {
    upstreamDefinitions: upstream.map((entry) => entry.document),
    projectionConsumer,
  };
  const mappingUrl = stringProp(record(ownProp(source, 'responseSelection')), 'mapping');
  if (mappingUrl !== undefined) {
    lintContext.mappingDocuments = mappingDocumentsForContext(context);
  }
  const { instanceProjectionDiagnostics } = lint(source, lintContext);
  if (!instanceProjectionDiagnostics) {
    return [missingProjectionCheck(consumer, pointer)];
  }
  return instanceProjectionDiagnostics.map((finding) => {
    const identified = finding.upstreamVersion === null
      ? []
      : upstream.flatMap((entry) =>
          entry.handle && stringProp(record(entry.document), 'version') === finding.upstreamVersion
            ? [entry.handle]
            : []);
    const upstreamPointer = finding.jsonPointer.startsWith('/schema') ? '/items' : '';
    return {
      code: finding.code,
      severity: 'error',
      phase: 'cross-artifact',
      origin: 'x-formspec-lint',
      message: finding.message,
      primarySource: diagnosticSourceForHandle(consumer, `${pointer}${finding.jsonPointer}`),
      relatedSources: identified.map((handle) => diagnosticSourceForHandle(handle, upstreamPointer)),
      details: { upstreamVersion: finding.upstreamVersion },
    };
  });
}

function catalogConsumers(
  context: AppGraphContext,
  catalog: ResolvedArtifactHandle,
  source: JsonRecord,
): Array<ProjectionConsumer | null> {
  const catalogRef = catalog.ref?.url;
  const sourceRef = stringProp(source, 'id');
  if (!catalogRef || !sourceRef) return [null];
  const forms = new Map<ResolvedArtifactHandle, boolean>();
  let widget = false;
  const matchesSource = (binding: unknown) =>
    stringProp(record(binding), 'catalogRef') === catalogRef && stringProp(record(binding), 'sourceRef') === sourceRef;
  for (const surface of handlesByKind(context.handles, 'surface')) {
    for (const route of recordArray(ownProp(record(surface.document), 'routes'))) {
      for (const slot of recordArray(ownProp(route, 'slots'))) {
        const binding = record(ownProp(slot, 'binding'));
        const type = stringProp(slot, 'slotType');
        if (type === 'definition-form' && matchesSource(ownProp(binding, 'initialData'))) {
          const ref = stringProp(binding, 'definitionRef');
          const definition = ref === undefined ? undefined : exactDefinitionResolution(context, ref).definition;
          if (definition) {
            const initialData = record(ownProp(binding, 'initialData'));
            const mapped = ownProp(initialData, 'mappingRef') !== undefined;
            // One direct binding is enough to check the receiving fields.
            forms.set(definition, mapped && (forms.get(definition) ?? true));
          }
        }
        if (type === 'module-widget' && Object.values(record(ownProp(binding, 'dataBindings')) ?? {}).some(matchesSource)) {
          widget = true;
        }
      }
    }
  }
  const consumers: Array<ProjectionConsumer | null> = Array.from(
    forms, ([form, mapped]) => ({ kind: 'prefill', definition: form.document, mapped }),
  );
  if (widget || forms.size === 0) consumers.push(null);
  return consumers;
}

function isDraft(source: JsonRecord): boolean {
  return stringProp(record(ownProp(source, 'runtime')), 'delivery') === 'draft';
}

function projectionSources(handle: ResolvedArtifactHandle): Array<{ source: JsonRecord; pointer: string; name?: string }> {
  if (handle.status !== 'loaded') return [];
  const document = record(handle.document);
  if (handle.artifactKind === 'definition') {
    const instances = record(ownProp(document, 'instances'));
    return Object.entries(instances ?? {}).flatMap(([name, value]) => {
      const source = record(value);
      return source && Object.prototype.hasOwnProperty.call(source, 'response')
        ? [{ source, name, pointer: `/instances/${escapeJsonPointerToken(name)}` }]
        : [];
    });
  }
  if (handle.artifactKind !== 'dataSources') return [];
  const sources = ownProp(document, 'sources');
  if (!Array.isArray(sources)) return [];
  return sources.flatMap((value, index) => {
    const source = record(value);
    if (!source || stringProp(source, 'kind') !== 'definition-response') return [];
    // A session draft originates from the exact Definition receiving it.
    if (isDraft(source) && ownProp(source, 'schema') === undefined) return [];
    return [{ source, pointer: `/sources/${index}` }];
  });
}

export function requiresResponseProjectionCheck(handle: ResolvedArtifactHandle): boolean {
  return projectionSources(handle).length > 0;
}

export function missingResponseProjectionChecks(handles: readonly ResolvedArtifactHandle[]): AppGraphDiagnostic[] {
  return handles.flatMap((handle) => {
    const first = projectionSources(handle)[0];
    return first ? [missingProjectionCheck(handle, first.pointer)] : [];
  });
}

export function responseProjectionDiagnostics(
  lint: AppGraphDocumentLinter,
  context: AppGraphContext,
  handle: ResolvedArtifactHandle,
): AppGraphDiagnostic[] {
  return projectionSources(handle).flatMap(({ source, pointer, name }) => {
    if (name !== undefined) {
      const url = targetUrl(record(ownProp(source, 'response')));
      const upstream = upstreamDefinitionsForUrl(context, url);
      return [
        ...historicalUnavailableDiagnostic(context, handle, pointer, url),
        ...projectionDiagnostics(
          lint,
          context,
          handle,
          pointer,
          source,
          { kind: 'instance', definition: handle.document, name },
          upstream,
        ),
      ];
    }
    if (isDraft(source)) {
      const ref = stringProp(source, 'definitionRef');
      const resolved = ref === undefined ? undefined : exactDefinitionResolution(context, ref).definition;
      if (!resolved) return [];
      const seen = new Set<string>();
      return catalogConsumers(context, handle, source).flatMap((consumer) =>
        projectionDiagnostics(
          lint,
          context,
          handle,
          pointer,
          source,
          consumer,
          [{ document: resolved.document, handle: resolved }],
        ).filter((finding) => {
          const identity = JSON.stringify([
            finding.code, finding.primarySource?.jsonPointer, finding.details?.upstreamVersion, finding.message,
          ]);
          if (seen.has(identity)) return false;
          seen.add(identity);
          return true;
        }));
    }
    const url = targetUrl(record(ownProp(source, 'responseSelection')));
    const upstream = upstreamDefinitionsForUrl(context, url);
    const seen = new Set<string>();
    return [
      ...historicalUnavailableDiagnostic(context, handle, pointer, url),
      ...catalogConsumers(context, handle, source).flatMap((consumer) =>
        projectionDiagnostics(lint, context, handle, pointer, source, consumer, upstream).filter((finding) => {
          const identity = JSON.stringify([
            finding.code, finding.primarySource?.jsonPointer, finding.details?.upstreamVersion, finding.message,
          ]);
          if (seen.has(identity)) return false;
          seen.add(identity);
          return true;
        })),
    ];
  });
}
