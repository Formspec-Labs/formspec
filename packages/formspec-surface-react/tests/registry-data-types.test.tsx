import { act, useState } from 'react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import * as engine from '@formspec-org/engine/render';
import { resolvePageSequence } from '@formspec-org/layout';
import {
  composeSurfaceApp, createThemeAuthority, dereferenceBundleExport, prepareResponseFiling, resolveSurfaceStrings,
  type DraftReviewPlan, type SlotPlan, type SurfaceRoutePlan,
} from '@formspec-org/surface';
import type { FormDefinition, FormResponse, RegistryDocument } from '@formspec-org/types';
import { BrowserSurfaceApp, type SurfaceHostAdapters } from '../src/BrowserSurfaceApp.js';
import { SurfaceApp } from '../src/SurfaceApp.js';
import { SurfaceRouteView } from '../src/SurfaceRoute.js';
import { renderDefaultDefinitionForm, SurfaceSlot } from '../src/SurfaceSlot.js';
import { createMemoryFilingStore, previewResponseRecordTools } from '../src/browser-draft-port.js';
import { loadDraftReviewInputs } from '../src/draft-review.js';
import { createDraftSession } from '../src/draft-session.js';
import { createSurfacePreviewEdition } from '../src/preview-host.js';
import type { SurfaceWidget } from '../src/widget-api.js';
import { RESPONSE_REVIEW_COPY_KEYS, RESPONSE_REVIEW_WIDGET_SHAPE } from '../src/widget-metadata.js';
import { starterWidgetModule } from '../src/widgets/index.js';
import { render } from './render.js';

const scope = 'registry-example';
const formUrl = 'https://example.test/form';
const registryUrl = 'https://example.test/registry';
const surfaceUrl = 'https://example.test/surface';
const authored = '2026-01-01T00:00:00Z';

const registry: RegistryDocument = {
  $formspecRegistry: '1.1',
  publisher: { name: 'Example', url: 'https://example.test' },
  published: authored,
  entries: [
    {
      name: 'x-example-code', category: 'dataType', baseType: 'string',
      version: '1.0.0', status: 'stable', description: 'Short uppercase code',
      compatibility: { formspecVersion: '>=1.0.0 <2.0.0' }, constraints: { pattern: '^[A-Z]+$', maxLength: 4 },
    },
    {
      name: 'x-example-score', category: 'dataType', baseType: 'integer',
      version: '1.0.0', status: 'stable', description: 'Bounded score',
      compatibility: { formspecVersion: '>=1.0.0 <2.0.0' }, constraints: { minimum: 10, maximum: 20 },
    },
  ],
};

const relaxedRegistry = {
  ...registry,
  entries: registry.entries.map(entry => entry.name === 'x-example-code'
    ? { ...entry, constraints: { pattern: '^[A-Za-z]+$', maxLength: 4 } }
    : entry),
};

const definition: FormDefinition = {
  $formspec: '1.0', url: formUrl, version: '1.0.0', title: 'Example form',
  items: [
    { type: 'field', key: 'code', label: 'Code', dataType: 'string', extensions: { 'x-example-code': true } },
    { type: 'field', key: 'score', label: 'Score', dataType: 'integer', extensions: { 'x-example-score': true } },
  ],
};

function publication(document = registry) {
  return {
    manifest: {
      $formspecBundle: '2.4', surfaces: [{ url: surfaceUrl }], entrySurface: surfaceUrl,
      definitions: [{ url: formUrl }], registries: [{ url: registryUrl }],
    },
    documents: {
      [surfaceUrl]: {
        $formspecSurface: '0.4', id: 'example', entry: 'form',
        routes: [{ id: 'form', path: '/form', title: 'Form', routeClass: 'intake',
          slots: [{ id: 'main', slotType: 'definition-form', binding: { definitionRef: formUrl } }] }],
      },
      [formUrl]: definition,
      [registryUrl]: document,
    },
  };
}

const invalidData = { code: 'ab', score: 10 };
const key = { scope, definitionUrl: formUrl };
const reviewPlan: DraftReviewPlan = {
  status: 'ready', definition, formHref: '/form',
};
const reviewContext = {
  site: { surfaceId: 'example', routeId: 'review', slotId: 'review' },
  signal: new AbortController().signal, localeDocuments: undefined, activeLocale: undefined,
};

function findings(form: engine.IFormEngine) {
  return form.getValidationReport({ profile: 'on-submit' }).results.map(({ path, code }) => ({ path, code }));
}

function response(status: FormResponse['status'], data: FormResponse['data'] = invalidData): FormResponse {
  return {
    $formspecResponse: '1.0', definitionUrl: formUrl, definitionVersion: definition.version,
    id: 'urn:example:response', authored, status, data,
  };
}

const originalAddress = window.location.href;
beforeAll(async () => { await engine.initFormspecEngine(); });
afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', originalAddress);
});

it('enforces all four registry constraints in a stateless definition-form and refreshes them with the bundle', async () => {
  const create = vi.spyOn(engine, 'createFormEngine');
  const initial = dereferenceBundleExport(publication());
  const relaxed = { ...initial, registries: [relaxedRegistry] };
  let replaceRegistry!: () => void;
  function Host() {
    const [bundle, setBundle] = useState(initial);
    replaceRegistry = () => setBundle(relaxed);
    return <SurfaceApp bundle={bundle} location="/form" onNavigate={() => {}} />;
  }
  const container = render(<Host />);
  expect(container.querySelector('[data-slot-type="definition-form"] input')).not.toBeNull();
  const form = create.mock.results[0]!.value as engine.IFormEngine;
  act(() => {
    form.setValue('code', 'ab');
    form.setValue('score', 9);
  });
  expect(findings(form)).toEqual([
    { path: 'code', code: 'PATTERN_MISMATCH' },
    { path: 'score', code: 'RANGE_UNDERFLOW' },
  ]);
  act(() => {
    form.setValue('code', 'ABCDE');
    form.setValue('score', 21);
  });
  expect(findings(form)).toEqual([
    { path: 'code', code: 'MAX_LENGTH_EXCEEDED' },
    { path: 'score', code: 'RANGE_OVERFLOW' },
  ]);
  act(() => {
    form.setValue('code', 'ABCD');
    form.setValue('score', 20);
  });
  expect(findings(form)).toEqual([]);

  act(() => replaceRegistry());
  expect(create).toHaveBeenCalledTimes(2);
  const updated = create.mock.results[1]!.value as engine.IFormEngine;
  act(() => updated.setValue('code', 'ab'));
  expect(findings(updated)).toEqual([]);
});

it.each(['live bundle', 'preview override'] as const)('opens drafts with bundle registries and refreshes a changed %s', async mode => {
  const initial = dereferenceBundleExport(publication());
  const relaxed = { ...initial, registries: [relaxedRegistry] };
  const store = createMemoryFilingStore({
    scope,
    definitions: initial.definitions,
    registryEntries: registry.entries,
    fixtures: { drafts: [{ definitionUrl: formUrl, data: invalidData }] },
  });
  await store.ready();
  const create = vi.spyOn(engine, 'createFormEngine');
  const load = vi.spyOn(store.drafts, 'load');
  window.history.replaceState(null, '', mode === 'live bundle' ? '/form' : '/#/form');

  let update!: (registryChanged: boolean) => void;
  function Host() {
    const [state, setState] = useState({ registryChanged: false });
    update = registryChanged => setState({ registryChanged });
    const registryEntries = mode === 'preview override' && state.registryChanged ? relaxedRegistry.entries : undefined;
    const adapters: SurfaceHostAdapters = {
      draftStorage: { scope, port: store.drafts, registryEntries },
      widgetModules: [],
    };
    if (mode === 'preview override') {
      return <BrowserSurfaceApp previewEditions={[{ scope, bundle: initial, initialPath: '/form', adapters }]} />;
    }
    return <BrowserSurfaceApp bundle={state.registryChanged ? relaxed : initial} adapters={adapters} />;
  }
  const container = render(<Host />);
  await act(async () => {});
  expect(container.querySelector<HTMLInputElement>('[data-slot-type="definition-form"] input')?.value).toBe('ab');
  expect(create).toHaveBeenCalledTimes(1);
  const opened = create.mock.results[0]!.value as engine.IFormEngine;
  expect(findings(opened)).toEqual([{ path: 'code', code: 'PATTERN_MISMATCH' }]);
  expect(load).toHaveBeenCalledTimes(1);

  await act(async () => update(false));
  expect(load).toHaveBeenCalledTimes(1);

  await act(async () => update(true));
  expect(load).toHaveBeenCalledTimes(2);
  const reopened = create.mock.results.at(-1)!.value as engine.IFormEngine;
  expect(reopened).not.toBe(opened);
  expect(findings(reopened)).toEqual([]);
});

it.each([
  { kind: 'non-empty', entries: relaxedRegistry.entries, expected: [], reviewSummary: null },
  { kind: 'empty', entries: [], expected: [
    { path: 'code', code: 'UNRESOLVED_EXTENSION' },
    { path: 'score', code: 'UNRESOLVED_EXTENSION' },
  ], reviewSummary: 'Before submitting: 2 errors to fix.' },
])('uses a $kind draft registry override for both the browser editor and draft review', async ({ entries, expected, reviewSummary }) => {
  const moduleId = 'x-example-review';
  const source = publication({
    ...registry,
    entries: [
      ...registry.entries,
      { name: moduleId, category: 'module', version: '1.0.0', status: 'stable', contributes: ['x-review-widget'] },
      { name: 'x-review-widget', category: 'widget', version: '0.1.0', status: 'stable', widgetShape: RESPONSE_REVIEW_WIDGET_SHAPE },
    ],
  });
  const surface = source.documents[surfaceUrl];
  const bundle = dereferenceBundleExport({
    ...source,
    documents: {
      ...source.documents,
      [surfaceUrl]: {
        ...surface,
        modules: [{ id: moduleId, version: '1.0.0' }],
        routes: [...surface.routes, {
          id: 'review', path: '/review', slots: [{
            id: 'review', slotType: 'module-widget', binding: {
              moduleId, widgetName: 'ResponseReview',
              config: { copy: { en: Object.fromEntries(RESPONSE_REVIEW_COPY_KEYS.map(key => [key, key])) } },
              draftReview: { routeRef: 'form', slotRef: 'main' },
            },
          }],
        }],
      },
    },
  });
  const store = createMemoryFilingStore({
    scope, definitions: bundle.definitions,
    fixtures: { drafts: [{ definitionUrl: formUrl, data: invalidData }] },
  });
  await store.ready();
  const create = vi.spyOn(engine, 'createFormEngine');
  const renderForm = vi.fn(renderDefaultDefinitionForm);
  const reviewModule = starterWidgetModule(moduleId);
  window.history.replaceState(null, '', '/form');
  const container = render(<BrowserSurfaceApp bundle={bundle} adapters={{
    draftStorage: { scope, port: store.drafts, registryEntries: entries },
    renderDefinitionForm: renderForm,
    widgetModules: [{ ...reviewModule, widgets: { ResponseReview: () => <output>Review loaded</output> } }],
  }} />);
  await act(async () => {});
  expect(container.querySelector<HTMLInputElement>('[data-slot-type="definition-form"] input')?.value).toBe('ab');
  expect(renderForm.mock.lastCall?.[0].draftSession?.registryEntries).toEqual(entries);
  expect(findings(create.mock.results[0]!.value as engine.IFormEngine)).toEqual(expected);

  await act(async () => {
    window.history.replaceState(null, '', '/review');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  expect(container.textContent).toContain('Review loaded');
  expect(container.querySelector('.fs-surface-review-validation__summary')?.textContent ?? null).toBe(reviewSummary);
});

it.each(['empty bundle registry', 'live empty override', 'preview empty override'] as const)(
  'preserves unsaved edits across a rerender with a fresh %s', async mode => {
    const bundle = { ...dereferenceBundleExport(publication()), registries: [] };
    const store = createMemoryFilingStore({
      scope, definitions: bundle.definitions,
      fixtures: { drafts: [{ definitionUrl: formUrl, data: invalidData }] },
    });
    await store.ready();
    const create = vi.spyOn(engine, 'createFormEngine');
    const load = vi.spyOn(store.drafts, 'load');
    const save = vi.spyOn(store.drafts, 'save');
    const renderForm = vi.fn(renderDefaultDefinitionForm);
    window.history.replaceState(null, '', mode === 'preview empty override' ? '/#/form' : '/form');

    let refresh!: () => void;
    function Host() {
      const [, setRenderCount] = useState(0);
      refresh = () => setRenderCount(count => count + 1);
      const adapters: SurfaceHostAdapters = {
        draftStorage: { scope, port: store.drafts, registryEntries: mode === 'empty bundle registry' ? undefined : [] },
        renderDefinitionForm: renderForm,
      };
      return mode === 'preview empty override'
        ? <BrowserSurfaceApp previewEditions={[{ scope, bundle, initialPath: '/form', adapters }]} />
        : <BrowserSurfaceApp bundle={{ ...bundle, registries: [] }} adapters={adapters} />;
    }

    const container = render(<Host />);
    const codeInput = () => container.querySelector<HTMLInputElement>('[data-slot-type="definition-form"] input');
    await act(async () => {});
    expect(codeInput()?.value).toBe('ab');
    const session = renderForm.mock.lastCall?.[0].draftSession;
    expect(session).toBeDefined();
    const form = create.mock.results[0]!.value as engine.IFormEngine;
    act(() => form.setValue('code', 'EDIT'));
    expect(codeInput()?.value).toBe('EDIT');

    await act(async () => refresh());
    expect(renderForm.mock.lastCall?.[0].draftSession).toBe(session);
    expect(load).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
    expect(codeInput()?.value).toBe('EDIT');
  },
);

it.each(['route', 'standalone slot'] as const)('refreshes draft review when registry entries change on a %s', async mode => {
  const bundle = dereferenceBundleExport(publication());
  const handle = composeSurfaceApp(bundle.surfaces).entry!;
  const grant = createThemeAuthority({}).grantFor(handle.route);
  const slot: SlotPlan<SurfaceWidget> = {
    slotId: 'review', slotType: 'module-widget', headingBaseLevel: 2,
    key: { moduleId: 'x-example-module', widgetName: 'ExampleReview' },
    resolution: { status: 'resolved', declared: true, component: () => <output>Review loaded</output> },
    draftReview: reviewPlan, dataInputs: [], actionOutputs: [],
  };
  const plan: SurfaceRoutePlan<SurfaceWidget> = {
    handle, grant, params: {}, slots: [slot], transitions: [], diagnostics: [], headingBaseLevel: 2,
  };
  const route = { surfaceId: handle.surfaceId, routeId: handle.routeId, routeClass: 'intake' as const, params: {} };
  const strings = resolveSurfaceStrings();
  const store = createMemoryFilingStore({
    scope, definitions: bundle.definitions,
    fixtures: { drafts: [{ definitionUrl: formUrl, data: invalidData }] },
  });
  await store.ready();
  const session = createDraftSession({
    scope, port: store.drafts,
    registryEntries: mode === 'route' ? relaxedRegistry.entries : registry.entries,
  });
  const formSession = { drafts: session, appearance: 'light' as const, previewScope: scope, reportSave: () => {} };
  let updateRegistry!: (entries: RegistryDocument['entries'] | undefined) => void;
  function Host() {
    const [registryEntries, setRegistryEntries] = useState(mode === 'route' ? registry.entries : undefined);
    updateRegistry = setRegistryEntries;
    return mode === 'route'
      ? <SurfaceRouteView formSession={formSession} registryEntries={registryEntries} plan={plan} strings={strings} />
      : <SurfaceSlot formSession={formSession} registryEntries={registryEntries} plan={slot} grant={grant}
          route={route} strings={strings} />;
  }
  try {
    const container = render(<Host />);
    await act(async () => {});
    expect(container.textContent).toContain('1 error to fix');
    await act(async () => updateRegistry(relaxedRegistry.entries));
    expect(container.textContent).toContain('Review loaded');
    expect(container.textContent).not.toContain('to fix');
    await act(async () => updateRegistry([]));
    expect(container.textContent).toContain('Review loaded');
    expect(container.textContent).toContain('2 errors to fix');
  } finally {
    session.dispose();
  }
});

it('evaluates the committed draft and persists registry-aware progress when acknowledging a warning', async () => {
  const withWarning: FormDefinition = {
    ...definition,
    shapes: [{
      id: 'verifyScore', target: 'score', constraint: '$ > 10', timing: 'submit',
      code: 'CHECK_SCORE', severity: 'warning', explanation: 'acknowledge', message: 'Check the score.',
    }],
  };
  const store = createMemoryFilingStore({
    scope, definitions: new Map([[formUrl, withWarning]]),
    fixtures: { drafts: [{ definitionUrl: formUrl, data: invalidData }] },
  });
  const save = vi.spyOn(store.drafts, 'save');
  const session = createDraftSession({ scope, port: store.drafts, registryEntries: registry.entries });
  try {
    const review = await loadDraftReviewInputs({ ...reviewPlan, definition: withWarning }, { ...reviewContext, session });
    expect(review).toMatchObject({ status: 'ready', validationSummary: { toFix: 1, toCheck: 1, missing: 0 } });
    if (review.status !== 'ready') throw new Error('Expected a committed draft review');
    const group = review.warningGroups[0]!;
    expect(group.code).toBe('CHECK_SCORE');
    expect(await session.acknowledgeWarningGroup({
      definition: withWarning, subject: undefined, expectedRevision: review.revision,
      expectedBasis: group.basis!, code: group.code,
    })).toBe('saved');
    expect(save.mock.lastCall?.[0].summary?.progress.form).toMatchObject({ toFix: 1, toCheck: 0, ready: false });

    const updated = await loadDraftReviewInputs({ ...reviewPlan, definition: withWarning }, {
      ...reviewContext, session, registryEntries: relaxedRegistry.entries,
    });
    expect(updated).toMatchObject({ status: 'ready', warningGroups: [{ code: 'CHECK_SCORE', current: true }] });
    expect(updated).not.toHaveProperty('validationSummary');
  } finally {
    session.dispose();
  }
});

it('evaluates a filed response with explicit review registry entries', async () => {
  const store = createMemoryFilingStore({
    scope, definitions: new Map([[formUrl, definition]]),
    fixtures: { filings: [{ responseJson: JSON.stringify(response('completed')) }] },
  });
  const session = createDraftSession({ scope, port: store.drafts, registryEntries: relaxedRegistry.entries });
  const create = vi.spyOn(engine, 'createFormEngine');
  try {
    const review = await loadDraftReviewInputs(reviewPlan, { ...reviewContext, session, registryEntries: registry.entries });
    expect(review).toMatchObject({ status: 'ready', isFiledRecord: true, data: { response: { data: invalidData } } });
    expect(create).toHaveBeenCalledExactlyOnceWith(definition, expect.objectContaining({
      registryEntries: registry.entries, savedResponseData: invalidData,
    }));
  } finally {
    session.dispose();
  }
});

it.each(['seeded draft', 'returned filing'] as const)('precomputes registry-aware progress for a %s in a preview edition', async fixture => {
  const source = publication();
  const bundle = dereferenceBundleExport(source);
  const responseJson = JSON.stringify(response('completed'));
  const filing = prepareResponseFiling(scope, bundle.definitions, responseJson, 'fixture', await previewResponseRecordTools());
  const fixtures = fixture === 'seeded draft'
    ? { drafts: [{ definitionUrl: formUrl, data: invalidData }] }
    : {
        filings: [{ responseJson }],
        decisions: [{
          responseId: filing.responseId, responseHash: filing.responseHash,
          decision: { status: 'decided', review: 'returned', disposition: 'urn:example:return', comments: ['Check the code.'] },
        }],
      };
  const edition = await createSurfacePreviewEdition({
    scope, source, createFilingStore: createMemoryFilingStore,
    scenario: {
      $formspecSurfaceScenario: '0.1', version: '1.0.0', initialPath: '/form', defaultProfile: 'example',
      profiles: { example: { authorization: { default: 'authorized' }, sources: [], ...fixtures } },
      actions: { default: { status: 'complete' } },
    },
  });
  const storage = edition.adapters.draftStorage!;
  expect(storage.registryEntries).toEqual(registry.entries);
  const sections = resolvePageSequence(definition).map(({ id, fields }) => ({ ...(id === undefined ? {} : { id }), fields }));
  const summaries = await storage.port.readSummaries([
    { key: 'example', definitionUrl: formUrl, definitionVersion: definition.version, sections },
  ], { previewScope: scope, signal: reviewContext.signal });
  const formProgress = { status: 'current', form: { filled: 2, toFix: 1, toCheck: 0, ready: false } };
  expect(summaries.get('example')).toMatchObject(fixture === 'seeded draft'
    ? { draft: formProgress }
    : { draft: { status: 'absent' }, filing: { status: 'returned', progress: formProgress } });
});
