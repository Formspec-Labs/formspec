import { act } from 'react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import * as engine from '@formspec-org/engine/render';
import { dereferenceBundleExport, resolveSurfaceStrings } from '@formspec-org/surface';
import type { FormDefinition, RegistryDocument } from '@formspec-org/types';
import { BrowserSurfaceApp } from '../src/BrowserSurfaceApp.js';
import { SurfaceApp } from '../src/SurfaceApp.js';
import { createMemoryFilingStore } from '../src/browser-draft-port.js';
import { createSurfacePreviewEdition } from '../src/preview-host.js';
import { RESPONSE_REVIEW_COPY_KEYS, RESPONSE_REVIEW_WIDGET_SHAPE } from '../src/widget-metadata.js';
import { starterWidgetModule } from '../src/widgets/index.js';
import { render } from './render.js';

const scope = 'extensions-example';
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
      name: 'x-example-tag',
      category: 'constraint',
      version: '1.0.0',
      status: 'stable',
      description: 'Requires TAG- prefix.',
      compatibility: { formspecVersion: '>=1.0.0 <2.0.0' },
      parameters: [{ name: 'value', type: 'string' }],
    },
    {
      name: 'x-example-wrap',
      category: 'function',
      version: '1.0.0',
      status: 'stable',
      description: 'Wraps a string value in brackets.',
      compatibility: { formspecVersion: '>=1.0.0 <2.0.0' },
      parameters: [{ name: 'value', type: 'string' }],
      returns: 'string',
    },
  ],
};

const definition: FormDefinition = {
  $formspec: '1.0',
  url: formUrl,
  version: '1.0.0',
  title: 'Example Extensions Form',
  items: [
    {
      type: 'field',
      key: 'tag',
      label: 'Tag',
      dataType: 'string',
      extensions: { 'x-example-tag': true },
    },
    {
      type: 'field',
      key: 'wrapped',
      label: 'Wrapped',
      dataType: 'string',
    },
  ],
  binds: [
    { path: 'tag', required: 'true' },
    { path: 'wrapped', calculate: 'x_example_wrap($tag)', readonly: 'true' },
  ],
};

const moduleId = 'x-example-review';

function buildPublication() {
  return {
    manifest: {
      $formspecBundle: '2.4',
      surfaces: [{ url: surfaceUrl }],
      entrySurface: surfaceUrl,
      definitions: [{ url: formUrl }],
      registries: [{ url: registryUrl }],
      modules: [{ id: moduleId, version: '1.0.0' }],
    },
    documents: {
      [surfaceUrl]: {
        $formspecSurface: '0.4',
        id: 'example',
        entry: 'form',
        modules: [{ id: moduleId, version: '1.0.0' }],
        routes: [
          {
            id: 'form',
            path: '/form',
            title: 'Form',
            routeClass: 'intake',
            slots: [{ id: 'main', slotType: 'definition-form', binding: { definitionRef: formUrl } }],
          },
          {
            id: 'review',
            path: '/review',
            title: 'Review',
            routeClass: 'operation',
            slots: [
              {
                id: 'review',
                slotType: 'module-widget',
                binding: {
                  moduleId,
                  widgetName: 'ResponseReview',
                  config: {
                    copy: {
                      en: Object.fromEntries(RESPONSE_REVIEW_COPY_KEYS.map((key) => [key, key])),
                    },
                  },
                  draftReview: { routeRef: 'form', slotRef: 'main' },
                },
              },
            ],
          },
        ],
      },
      [formUrl]: definition,
      [registryUrl]: {
        ...registry,
        entries: [
          ...registry.entries,
          {
            name: moduleId,
            category: 'module',
            version: '1.0.0',
            status: 'stable',
            description: 'Review module',
            compatibility: { formspecVersion: '>=1.0.0 <2.0.0' },
            contributes: ['x-review-widget'],
          },
          {
            name: 'x-review-widget',
            category: 'widget',
            version: '0.1.0',
            status: 'stable',
            description: 'Response review widget',
            compatibility: { formspecVersion: '>=1.0.0 <2.0.0' },
            widgetShape: RESPONSE_REVIEW_WIDGET_SHAPE,
          },
        ],
      },
    },
  };
}

const extensionFunctions: NonNullable<engine.FormEngineOptions['extensionFunctions']> = {
  x_example_wrap: {
    minArgs: 1,
    maxArgs: 1,
    implementation: (value: unknown) => `[${String(value ?? '')}]`,
  },
};

const extensionConstraints: NonNullable<engine.FormEngineOptions['extensionConstraints']> = {
  'x-example-tag': (value) =>
    typeof value === 'string' && value.startsWith('TAG-')
      ? { valid: true }
      : { valid: false, message: 'Tag must start with TAG-' },
};

const originalAddress = window.location.href;
beforeAll(async () => {
  await engine.initFormspecEngine();
});
afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', originalAddress);
});

it('threads extensionFunctions and extensionConstraints through standalone SurfaceApp', async () => {
  const create = vi.spyOn(engine, 'createFormEngine');
  const bundle = dereferenceBundleExport(buildPublication());
  const container = render(
    <SurfaceApp
      bundle={bundle}
      location="/form"
      onNavigate={() => {}}
      strings={resolveSurfaceStrings()}
      widgetModules={[starterWidgetModule(moduleId)]}
      extensionFunctions={extensionFunctions}
      extensionConstraints={extensionConstraints}
    />,
  );
  const form = create.mock.results[0]!.value as engine.IFormEngine;
  act(() => {
    form.setValue('tag', 'bad');
  });
  expect(form.signals.wrapped?.value).toBe('[bad]');
  expect(form.getValidationReport({ profile: 'on-submit' }).results).toEqual([
    expect.objectContaining({
      path: 'tag',
      code: 'CONSTRAINT_FAILED',
      message: 'Tag must start with TAG-',
    }),
  ]);
  expect(container.querySelector<HTMLInputElement>('input[name="wrapped"]')?.value).toBe('[bad]');

  act(() => {
    form.setValue('tag', 'TAG-77');
  });
  expect(form.signals.wrapped?.value).toBe('[TAG-77]');
  expect(form.getValidationReport({ profile: 'on-submit' }).results).toEqual([]);
});

it('threads extensionFunctions and extensionConstraints across createSurfacePreviewEdition, BrowserSurfaceApp, and draft review', async () => {
  const create = vi.spyOn(engine, 'createFormEngine');
  const source = buildPublication();
  window.history.replaceState(null, '', '/#/form');

  const edition = await createSurfacePreviewEdition({
    scope,
    source,
    createFilingStore: createMemoryFilingStore,
    extensionFunctions,
    extensionConstraints,
    scenario: {
      $formspecSurfaceScenario: '0.1',
      version: '1.0.0',
      initialPath: '/form',
      defaultProfile: 'example',
      profiles: {
        example: {
          authorization: { default: 'authorized' },
          sources: [],
          drafts: [{ definitionUrl: formUrl, data: { tag: 'bad' } }],
        },
      },
      actions: { default: { status: 'complete' } },
    },
  });

  const baseModule = edition.adapters.widgetModules![0]!;
  expect(baseModule).toBeDefined();

  const container = render(<BrowserSurfaceApp previewEditions={[edition]} />);
  await act(async () => {});

  expect(container.querySelector<HTMLInputElement>('input[name="wrapped"]')?.value).toBe('[bad]');
  const openedEngine = create.mock.results[0]!.value as engine.IFormEngine;
  expect(openedEngine.getValidationReport({ profile: 'on-submit' }).results).toEqual([
    expect.objectContaining({
      path: 'tag',
      code: 'CONSTRAINT_FAILED',
      message: 'Tag must start with TAG-',
    }),
  ]);

  // Navigate to draft review and confirm loadDraftReviewInputs also runs extensionConstraints + extensionFunctions
  await act(async () => {
    window.history.replaceState(null, '', '/#/review');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  await act(async () => {});
  expect(container.textContent).toContain('1 error to fix');
  expect(container.textContent).toContain('[bad]');

  // Switch back to form, fix the tag, and verify both pass
  await act(async () => {
    window.history.replaceState(null, '', '/#/form');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  await act(async () => {});
  const editorEngine = create.mock.results.at(-1)!.value as engine.IFormEngine;
  act(() => {
    editorEngine.setValue('tag', 'TAG-99');
  });
  expect(editorEngine.signals.wrapped?.value).toBe('[TAG-99]');
  expect(editorEngine.getValidationReport({ profile: 'on-submit' }).results).toEqual([]);
});
