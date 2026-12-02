/** @filedesc Bundle-export dereference — typed artifacts, and absences reported not thrown. */
import { describe, expect, it } from 'vitest';
import {
  bundleIsRenderable,
  createBundleComponentResolver,
  createSessionBoundaryDataSourceAuthorizer,
  dereferenceBundleExport,
} from '../src/bundle.js';
import {
  bundleExport,
  respondentSurface,
  staffSurface,
  tenantTheme,
} from './fixtures.js';

describe('dereferenceBundleExport', () => {
  it('resolves every manifest slot into a typed artifact', () => {
    const resolved = dereferenceBundleExport(bundleExport());
    expect(resolved.surfaces.map((surface) => surface.id)).toEqual(['respondent', 'staff']);
    expect(resolved.registries).toHaveLength(1);
    expect(resolved.tenantTheme).toBe(tenantTheme);
    expect(resolved.definitions.get('https://example.test/def')).toBeDefined();
    expect(resolved.title).toBe('Test app');
    expect(resolved.diagnostics).toEqual([]);
    expect(bundleIsRenderable(resolved)).toBe(true);
  });

  it('reports a listed document the export does not carry, and keeps going', () => {
    const broken = bundleExport({
      surfaces: [{ url: 'surface:respondent' }, { url: 'surface:ghost' }],
    });
    const resolved = dereferenceBundleExport(broken);
    expect(resolved.surfaces).toHaveLength(1);
    expect(resolved.diagnostics.map((d) => d.code)).toEqual(['BUNDLE-DOCUMENT-MISSING']);
    expect(bundleIsRenderable(resolved)).toBe(false);
  });

  it('is only a structural helper and does not turn authenticity into a verdict', () => {
    const resolved = Object.assign(dereferenceBundleExport(bundleExport()), {
      verification: 'failed',
    });
    expect(bundleIsRenderable(resolved)).toBe(true);
    expect(bundleIsRenderable(resolved)).toEqual(expect.any(Boolean));
  });

  it('reports a manifest slot pointing at something that is not a document', () => {
    const bundle = bundleExport();
    const bent = { ...bundle, documents: { ...bundle.documents, 'theme:tenant': 'not a document' } };
    const resolved = dereferenceBundleExport(bent);
    expect(resolved.tenantTheme).toBeUndefined();
    expect(resolved.diagnostics.map((d) => d.code)).toEqual(['BUNDLE-DOCUMENT-SHAPE']);
  });

  it('handles a manifest with no theme, no registries and no experience', () => {
    const minimal = dereferenceBundleExport({
      manifest: { surfaces: [{ url: 'surface:respondent' }] },
      documents: bundleExport().documents,
    });
    expect(minimal.tenantTheme).toBeUndefined();
    expect(minimal.registries).toEqual([]);
    expect(minimal.experiences).toEqual([]);
    expect(minimal.references).toEqual([]);
    expect(minimal.ontologies).toEqual([]);
    expect(minimal.responseActions).toEqual([]);
    expect(minimal.diagnostics).toEqual([]);
  });

  it('loads legacy and plural target-aware companion documents in manifest order', () => {
    const organizationDefinition = 'https://example.test/organization';
    const publicDefinition = 'https://example.test/def';
    const organizationReferences = {
      $formspecReferences: '1.0',
      version: '1.0.0',
      targetDefinition: { url: organizationDefinition },
      references: [],
    };
    const publicReferences = {
      $formspecReferences: '1.0',
      version: '1.0.0',
      targetDefinition: { url: publicDefinition },
      references: [],
    };
    const organizationOntology = {
      $formspecOntology: '1.0',
      version: '1.0.0',
      targetDefinition: { url: organizationDefinition },
      concepts: {},
    };
    const publicOntology = {
      $formspecOntology: '1.0',
      version: '1.0.0',
      targetDefinition: { url: publicDefinition },
      concepts: {},
    };
    const bundle = bundleExport({
      $formspecBundle: '2.4',
      entrySurface: 'surface:respondent',
      definitions: [
        { url: publicDefinition },
        { url: organizationDefinition },
      ],
      references: { url: 'references:organization' },
      referenceDocuments: [{ url: 'references:public' }],
      ontology: { url: 'ontology:organization' },
      ontologies: [{ url: 'ontology:public' }],
    });
    const resolved = dereferenceBundleExport({
      ...bundle,
      documents: {
        ...bundle.documents,
        [organizationDefinition]: {
          $formspec: '1.0',
          url: organizationDefinition,
          items: [],
        },
        'references:organization': organizationReferences,
        'references:public': publicReferences,
        'ontology:organization': organizationOntology,
        'ontology:public': publicOntology,
      },
    });

    expect(resolved.references).toEqual([
      organizationReferences,
      publicReferences,
    ]);
    expect(resolved.ontologies).toEqual([
      organizationOntology,
      publicOntology,
    ]);
    expect(resolved.references?.map((document) => document.targetDefinition.url)).toEqual([
      organizationDefinition,
      publicDefinition,
    ]);
    expect(resolved.ontologies?.map((document) => document.targetDefinition.url)).toEqual([
      organizationDefinition,
      publicDefinition,
    ]);
    expect(resolved.diagnostics).toEqual([]);
  });

  it('loads legacy and plural Response Actions documents in manifest order', () => {
    const responseSubmit = {
      $formspecResponseActions: '1.0',
      version: '1.0.0',
      targetDefinition: { url: 'https://example.test/def' },
      actions: [{
        id: 'submit',
        intent: 'submit',
        effects: [{ type: 'hostEvent', eventName: 'response.submit' }],
      }],
    };
    const appOperations = {
      $formspecResponseActions: '1.0',
      version: '1.0.0',
      scope: 'app',
      actions: [{
        id: 'open-operations',
        intent: 'x-open-operations',
        validation: {
          profile: 'off',
          blocking: 'non-blocking',
          persistence: 'none',
        },
        effects: [{ type: 'hostEvent', eventName: 'app.operations.open' }],
      }],
    };
    const bundle = bundleExport({
      $formspecBundle: '2.4',
      entrySurface: 'surface:respondent',
      responseActions: { url: 'response-actions:submit' },
      responseActionDocuments: [{ url: 'response-actions:operations' }],
    });
    const resolved = dereferenceBundleExport({
      ...bundle,
      documents: {
        ...bundle.documents,
        'response-actions:submit': responseSubmit,
        'response-actions:operations': appOperations,
      },
    });

    expect(resolved.responseActions).toEqual([responseSubmit, appOperations]);
    expect(resolved.diagnostics).toEqual([]);
  });

  it('pairs Mapping documents with their exact App Manifest handles', () => {
    const mapping = {
      $formspecMapping: '1.0',
      version: '1.0.0',
      definitionRef: 'https://example.test/def',
      definitionVersion: '1.0.0',
      targetSchema: { format: 'json' },
      rules: [{
        sourcePath: 'name',
        targetPath: 'display_name',
        transform: 'preserve',
      }],
    };
    const bundle = bundleExport({
      mappings: [{
        url: 'https://example.test/mappings/profile',
        version: '1.0.0',
        handle: 'profileRecord',
      }],
    });
    const resolved = dereferenceBundleExport({
      ...bundle,
      documents: {
        ...bundle.documents,
        'https://example.test/mappings/profile': mapping,
      },
    });

    expect(resolved.mappings).toEqual([{
      mappingRef: 'profileRecord',
      artifactRef: 'https://example.test/mappings/profile',
      document: mapping,
    }]);
  });

  it('reads the singular `experience` slot the App Manifest actually ships', () => {
    const withExperience = bundleExport({ experience: { url: 'exp:1' } });
    const experience = { $formspecExperience: '1.0', version: '1.0.0', units: [] };
    const resolved = dereferenceBundleExport({
      ...withExperience,
      documents: { ...withExperience.documents, 'exp:1': experience },
    });
    expect(resolved.experiences).toHaveLength(1);
    expect(resolved.experienceHandles).toEqual([
      { experienceRef: 'exp:1', document: experience },
    ]);
    expect(Object.prototype.hasOwnProperty.call(experience, 'url')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(experience, 'id')).toBe(false);
  });

  it('selects the exact second Surface URL without changing route-table order in 2.4', () => {
    const resolved = dereferenceBundleExport(bundleExport({
      $formspecBundle: '2.4',
      entrySurface: 'surface:staff',
    }));

    expect(resolved.surfaces).toEqual([respondentSurface, staffSurface]);
    expect(resolved.entrySurface).toBe(staffSurface);
    expect(resolved.diagnostics).toEqual([]);
  });

  it('keeps exact entry selection stable when manifest Surface order changes', () => {
    const resolved = dereferenceBundleExport(bundleExport({
      $formspecBundle: '2.4',
      surfaces: [{ url: 'surface:staff' }, { url: 'surface:respondent' }],
      entrySurface: 'surface:respondent',
    }));

    expect(resolved.surfaces).toEqual([staffSurface, respondentSurface]);
    expect(resolved.entrySurface).toBe(respondentSurface);
  });

  it('implicitly selects the sole loaded Surface in 2.4', () => {
    const resolved = dereferenceBundleExport(bundleExport({
      $formspecBundle: '2.4',
      surfaces: [{ url: 'surface:staff' }],
    }));

    expect(resolved.entrySurface).toBe(staffSurface);
    expect(resolved.diagnostics).toEqual([]);
  });

  it('refuses a multi-Surface 2.4 manifest that omits entrySurface', () => {
    const resolved = dereferenceBundleExport(bundleExport({ $formspecBundle: '2.4' }));

    expect(resolved.entrySurface).toBeNull();
    expect(resolved.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'APP-ENTRY-AMBIGUOUS',
    );
  });

  it('refuses an explicit selector that is unresolved instead of falling back', () => {
    const resolved = dereferenceBundleExport(bundleExport({
      $formspecBundle: '2.4',
      entrySurface: 'surface:missing',
    }));

    expect(resolved.entrySurface).toBeNull();
    expect(resolved.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'APP-ENTRY-SURFACE-UNRESOLVED',
    );
  });

  it('refuses an explicit selector that ambiguously matches duplicate refs', () => {
    const resolved = dereferenceBundleExport(bundleExport({
      $formspecBundle: '2.4',
      surfaces: [{ url: 'surface:respondent' }, { url: 'surface:respondent' }],
      entrySurface: 'surface:respondent',
    }));

    expect(resolved.entrySurface).toBeNull();
    expect(resolved.diagnostics.find(
      (diagnostic) => diagnostic.code === 'APP-ENTRY-SURFACE-UNRESOLVED',
    )?.details).toMatchObject({ manifestMatches: 2, loadedMatches: 2 });
  });

  it('does not apply the 2.4 selector to an older App Manifest', () => {
    const resolved = dereferenceBundleExport(bundleExport({
      $formspecBundle: '2.3',
      entrySurface: 'surface:staff',
    }));

    expect(Object.prototype.hasOwnProperty.call(resolved, 'entrySurface')).toBe(false);
  });
});

it('carries only manifest-declared Locale documents into the resolved bundle', () => {
  const bundle = bundleExport();
  const locale = { $formspecLocale: '2.1', locale: 'es-US', version: '1.0.0',
    target: { kind: 'screener', url: 'urn:test:gate' }, strings: { '$form.title': 'Elegibilidad' } };
  bundle.manifest.locales = [{ url: 'urn:test:locale:es', version: '1.0.0', locale: 'es-US' }];
  bundle.documents['urn:test:locale:es'] = locale;
  bundle.documents['urn:test:unlisted'] = { ...locale, locale: 'en' };
  const resolved = dereferenceBundleExport(bundle);
  expect(resolved.localeDocuments).toEqual([locale]);
  delete bundle.documents['urn:test:locale:es'];
  expect(dereferenceBundleExport(bundle).diagnostics.some(d => d.code === 'BUNDLE-DOCUMENT-MISSING')).toBe(true);
});

it('resolves manifested Component documents and builds slot/route/definition resolvers', () => {
  const defUrl = 'https://example.test/def';
  const shellComp = {
    $formspecComponent: '1.2',
    version: '1.0.0',
    targetDefinition: { url: defUrl },
    targetSurfaceRoutes: [{ surface: { url: 'surface:respondent' }, route: 'apply', role: 'app-shell' }],
    tree: { component: 'Heading', level: 1, text: 'Shell only' },
  };
  const routeComp = {
    $formspecComponent: '1.2',
    version: '1.0.0',
    targetDefinition: { url: defUrl },
    targetSurfaceRoutes: [{ surface: { url: 'surface:respondent' }, route: 'apply' }],
    tree: { component: 'TextInput', bind: 'name' },
  };
  const slotComp = {
    $formspecComponent: '1.2',
    version: '1.0.0',
    targetDefinition: { url: defUrl },
    targetSurfaceRoutes: [{ surface: { url: 'surface:respondent' }, route: 'apply', slot: 'form' }],
    tree: { component: 'TextInput', bind: 'slotName' },
  };
  const base = bundleExport({
    components: [{ url: 'comp:shell' }, { url: 'comp:route' }, { url: 'comp:slot' }],
  });
  base.documents['comp:shell'] = shellComp;
  base.documents['comp:route'] = routeComp;
  base.documents['comp:slot'] = slotComp;

  const resolved = dereferenceBundleExport(base);
  expect(resolved.components).toHaveLength(3);
  const definition = resolved.definitions.get(defUrl)!;
  const fromResolved = createBundleComponentResolver(resolved)!;
  const fromRaw = createBundleComponentResolver(base)!;
  expect(fromResolved({ surfaceRef: 'surface:respondent', routeId: 'apply', slotId: 'form', definition })).toBe(slotComp);
  expect(fromResolved({ surfaceRef: 'surface:respondent', routeId: 'apply', slotId: 'other', definition })).toBe(routeComp);
  expect(fromRaw({ surfaceRef: 'surface:respondent', routeId: 'other', slotId: 'form', definition })).toBeUndefined();
});

it('authorizes exclusively formspec-session Data Sources and refuses outside boundaries fail-closed', () => {
  const catalogUrl = 'urn:example:catalog';
  const base = bundleExport({
    dataSources: [{ url: catalogUrl }],
  });
  base.documents[catalogUrl] = {
    $formspecDataSources: '1.0',
    id: catalogUrl,
    version: '1.0.0',
    sources: [
      { id: 'query:allowed', kind: 'query-result', owner: 'host', scope: 'route', runtime: { authorizationBoundary: 'formspec-session' } },
      { id: 'query:restricted', kind: 'query-result', owner: 'host', scope: 'route', runtime: { authorizationBoundary: 'privileged-admin' } },
    ],
  };
  const resolved = dereferenceBundleExport(base);
  const authorizer = createSessionBoundaryDataSourceAuthorizer(resolved);
  const ctx = { surfaceId: 'respondent', routeId: 'home', slotId: 'form', params: {}, sessionGeneration: '1' };
  expect(authorizer({
    descriptor: { catalogRef: catalogUrl, sourceRef: 'query:allowed', source: resolved.dataSources![0]!.document.sources[0]! },
    context: ctx,
  })).toEqual({ status: 'authorized' });
  expect(authorizer({
    descriptor: { catalogRef: catalogUrl, sourceRef: 'query:restricted', source: resolved.dataSources![0]!.document.sources[1]! },
    context: ctx,
  })).toEqual({ status: 'refused', reason: 'Data source outside admitted session boundary' });
});
