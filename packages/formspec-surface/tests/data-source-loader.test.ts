/** @filedesc Conformance suite for the one canonical DataSourceLoader port. */
import { describe, expect, it, vi } from 'vitest';
import type { DataSource, DataSourcesDocument, ResponseSelector } from '@formspec-org/types';
import {
  createDocumentResourceDataSourceLoader,
  dataSourceAvailableToWidget,
  loadWidgetDataInputs,
  resolveDataSourceDescriptor,
  type DataSourceActiveContext,
  type DataSourceDescriptor,
  type DataSourceLoader,
} from '../src/data-source-loader.js';
import {
  collectCatalogResponseList,
  responseSourceLoader,
  type PaginatedResponseSelector,
} from '../src/response-source-loader.js';

const CATALOG_REF = 'https://example.test/data/catalog';
const SURFACE_REF = 'https://example.test/surfaces/respondent';

function source(
  overrides: Partial<DataSource> = {},
): DataSource {
  return {
    id: 'resource:receipt',
    kind: 'document-resource',
    owner: 'host',
    scope: 'route',
    availability: { level: 'app' },
    runtime: {
      delivery: 'snapshot',
      cache: { mode: 'snapshot' },
      authorizationBoundary: 'host',
      failureMode: 'block-render',
      provenance: {
        kind: 'document-resource',
        source: 'https://api.example.test/receipt',
      },
    },
    ...overrides,
  };
}

function catalog(sources: DataSource[] = [source()]): DataSourcesDocument {
  return {
    $formspecDataSources: '1.0',
    id: CATALOG_REF,
    version: '1.0.0',
    sources: sources as DataSourcesDocument['sources'],
  };
}

function descriptor(value = source()): DataSourceDescriptor {
  const document = catalog([value]);
  return {
    catalogRef: CATALOG_REF,
    sourceRef: value.id,
    catalog: document,
    source: value,
  };
}

const context: DataSourceActiveContext = {
  surfaceId: 'respondent',
  surfaceRef: SURFACE_REF,
  routeId: 'receipt',
  slotId: 'panel',
  moduleId: 'x-receipts',
  widgetName: 'ReceiptPanel',
  params: { caseRef: 'case-123' },
  sessionGeneration: 'session-7',
};

describe('qualified descriptor resolution', () => {
  it('requires one exact catalog URL and one exact source id', () => {
    const document = catalog();
    expect(
      resolveDataSourceDescriptor(
        [{ catalogRef: CATALOG_REF, document }],
        { catalogRef: CATALOG_REF, sourceRef: 'resource:receipt' },
      ),
    ).toMatchObject({
      catalogRef: CATALOG_REF,
      sourceRef: 'resource:receipt',
    });
    expect(
      resolveDataSourceDescriptor(
        [{ catalogRef: CATALOG_REF, document }],
        { catalogRef: 'catalog', sourceRef: 'resource:receipt' },
      ),
    ).toBeUndefined();
    expect(
      resolveDataSourceDescriptor(
        [
          { catalogRef: CATALOG_REF, document },
          { catalogRef: CATALOG_REF, document },
        ],
        { catalogRef: CATALOG_REF, sourceRef: 'resource:receipt' },
      ),
    ).toBeUndefined();
  });
});

describe('widget availability', () => {
  it.each([
    [{ level: 'app' }, true],
    [{ level: 'surface', surfaceRef: SURFACE_REF }, true],
    [{ level: 'route', surfaceRef: SURFACE_REF, routeRef: 'receipt' }, true],
    [
      {
        level: 'slot',
        surfaceRef: SURFACE_REF,
        routeRef: 'receipt',
        slotId: 'panel',
      },
      true,
    ],
    [{ level: 'module', moduleId: 'x-receipts' }, true],
    [{ level: 'definition', definitionRef: 'urn:def' }, false],
    [{ level: 'route', surfaceRef: SURFACE_REF, routeRef: 'other' }, false],
  ] as const)('evaluates %j as %s', (availability, expected) => {
    expect(
      dataSourceAvailableToWidget(
        descriptor(source({ availability })),
        context,
      ),
    ).toBe(expected);
  });
});

describe('loadWidgetDataInputs', () => {
  it('authorizes, loads, validates, and freezes the named object in that order', async () => {
    const calls: string[] = [];
    const value = { caseRef: 'case-123' };
    const described = descriptor(source({ schema: { type: 'object' } }));
    const result = await loadWidgetDataInputs({
      inputs: [
        {
          name: 'receipt',
          required: true,
          status: 'ready',
          descriptor: described,
        },
      ],
      context,
      authorize: () => {
        calls.push('authorize');
        return { status: 'authorized' };
      },
      loader: () => {
        calls.push('load');
        return { status: 'loaded', freshness: 'fresh', value };
      },
      validatePayload: ({ value: candidate }) => {
        calls.push('validate');
        return { valid: candidate === value };
      },
      site: { surfaceId: 'respondent', routeId: 'receipt', slotId: 'panel' },
    });

    expect(calls).toEqual(['authorize', 'load', 'validate']);
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.data).toEqual({ receipt: value });
    expect(Object.isFrozen(result.data)).toBe(true);
  });

  it('fails closed before loading when the host supplies no authorization verdict', async () => {
    const loader = vi.fn<DataSourceLoader>();
    const result = await loadWidgetDataInputs({
      inputs: [
        {
          name: 'receipt',
          required: true,
          status: 'ready',
          descriptor: descriptor(),
        },
      ],
      context,
      loader,
      site: { surfaceId: 'respondent', routeId: 'receipt', slotId: 'panel' },
    });

    expect(result.status).toBe('unavailable');
    expect(loader).not.toHaveBeenCalled();
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
      'WIDGET-DATA-REQUIRED-UNAVAILABLE',
    ]);
  });

  it('requires a payload validator when the source declares a schema', async () => {
    const result = await loadWidgetDataInputs({
      inputs: [
        {
          name: 'receipt',
          required: true,
          status: 'ready',
          descriptor: descriptor(source({ schema: { type: 'object' } })),
        },
      ],
      context,
      authorize: () => ({ status: 'authorized' }),
      loader: () => ({ status: 'loaded', freshness: 'fresh', value: {} }),
      site: { surfaceId: 'respondent', routeId: 'receipt', slotId: 'panel' },
    });

    expect(result.status).toBe('unavailable');
    if (result.status !== 'unavailable') return;
    expect(result.failures[0]?.reason).toBe('payload-invalid');
  });

  it('accepts stale payloads only when the exact source declares stale-ok', async () => {
    const run = (failureMode: DataSource['runtime']['failureMode']) =>
      loadWidgetDataInputs({
        inputs: [
          {
            name: 'receipt',
            required: true,
            status: 'ready',
            descriptor: descriptor(
              source({
                runtime: {
                  ...source().runtime,
                  failureMode,
                },
              }),
            ),
          },
        ],
        context,
        authorize: () => ({ status: 'authorized' }),
        loader: () => ({ status: 'loaded', freshness: 'stale', value: { cached: true } }),
        site: { surfaceId: 'respondent', routeId: 'receipt', slotId: 'panel' },
      });

    await expect(run('stale-ok')).resolves.toMatchObject({ status: 'ready' });
    await expect(run('block-render')).resolves.toMatchObject({
      status: 'unavailable',
      failures: [{ reason: 'stale-disallowed' }],
    });
  });

  it('omits a failed optional degraded-widget input without inventing a value', async () => {
    const result = await loadWidgetDataInputs({
      inputs: [
        {
          name: 'optional',
          required: false,
          status: 'ready',
          descriptor: descriptor(
            source({
              runtime: {
                ...source().runtime,
                failureMode: 'degraded-widget',
              },
            }),
          ),
        },
      ],
      context,
      authorize: () => ({ status: 'authorized' }),
      loader: () => ({ status: 'unavailable', reason: 'offline' }),
      site: { surfaceId: 'respondent', routeId: 'receipt', slotId: 'panel' },
    });

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.data).toEqual({});
    expect(result.degradedInputs).toMatchObject([
      { inputName: 'optional', reason: 'unavailable', failureMode: 'degraded-widget' },
    ]);
  });

  it('distinguishes an unavailable result from a loader exception', async () => {
    const run = (loader: NonNullable<Parameters<typeof loadWidgetDataInputs>[0]['loader']>) =>
      loadWidgetDataInputs({
        inputs: [{
          name: 'receipt',
          required: true,
          status: 'ready',
          descriptor: descriptor(),
        }],
        context,
        authorize: () => ({ status: 'authorized' }),
        loader,
        site: { surfaceId: 'respondent', routeId: 'receipt', slotId: 'panel' },
      });

    await expect(run(() => ({
      status: 'unavailable',
      reason: 'service is offline',
    }))).resolves.toMatchObject({
      status: 'unavailable',
      failures: [{ reason: 'unavailable' }],
    });
    await expect(run(() => {
      throw new Error('request crashed');
    })).resolves.toMatchObject({
      status: 'unavailable',
      failures: [{ reason: 'load-failed' }],
    });
  });
});

describe('document-resource host bridge', () => {
  it('passes the exact HTTP provenance URL to the injected reader', async () => {
    const read = vi.fn(() => ({
      status: 'loaded' as const,
      freshness: 'fresh' as const,
      value: { ok: true },
    }));
    const loader = createDocumentResourceDataSourceLoader(read);
    await expect(loader({ descriptor: descriptor(), context })).resolves.toMatchObject({
      status: 'loaded',
      value: { ok: true },
    });
    expect(read).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'https://api.example.test/receipt' }),
    );
  });

  it('does not pass a non-URL provenance pointer to the reader', async () => {
    const read = vi.fn();
    const loader = createDocumentResourceDataSourceLoader(read);
    const nonUrl = descriptor(
      source({
        runtime: {
          ...source().runtime,
          provenance: { kind: 'document-resource', source: 'formspec-fn:receipt' },
        },
      }),
    );
    await expect(loader({ descriptor: nonUrl, context })).resolves.toMatchObject({
      status: 'unavailable',
    });
    expect(read).not.toHaveBeenCalled();
  });
});

it('hashes a catalog document once across concurrent and later selections', async () => {
  const selected = descriptor(source({
    kind: 'definition-response',
    responseSelection: {
      definition: { url: 'urn:upstream' }, subject: [],
      status: 'completed', cardinality: 'latest', pin: 'none',
    },
  }));
  const select = vi.fn<ResponseSelector['select']>(async () => new Map());
  const load = responseSourceLoader({ select });
  const digest = vi.spyOn(crypto.subtle, 'digest');
  try {
    const request = { descriptor: selected, context };
    await Promise.all([load(request), load(request)]);
    await load(request);
    expect(digest).toHaveBeenCalledTimes(1);
    const first = select.mock.calls[0]![0][0];
    expect(first).toMatchObject({ kind: 'catalog', catalogDigest: expect.stringMatching(/^sha256:[0-9a-f]{64}$/) });
    expect(select).toHaveBeenNthCalledWith(3, [first]);

    const updated = { ...selected.catalog, version: '2.0.0' };
    await load({ ...request, descriptor: { ...selected, catalog: updated } });
    expect(digest).toHaveBeenCalledTimes(2);
    expect(select.mock.calls[3]![0][0]).not.toEqual(first);

    selected.catalog.version = updated.version;
    await load(request);
    expect(digest).toHaveBeenCalledTimes(3);
    expect(select.mock.calls[4]![0][0]).toEqual(select.mock.calls[3]![0][0]);
  } finally {
    digest.mockRestore();
  }
});

it.each([
  { pin: 'none' as const, newer: undefined },
  { pin: 'at-open' as const, newer: { responseId: 'first-filing', responseHash: 'sha256:' + 'b'.repeat(64) } },
])('delivers the empty $pin selection and any newer filing notice to the widget', async ({ pin, newer }) => {
  const selected = descriptor(source({
    kind: 'definition-response',
    responseSelection: {
      definition: { url: 'urn:upstream' }, subject: [{ key: 'case', op: 'eq', from: { routeParam: 'caseRef' } }],
      status: 'completed', cardinality: 'latest', pin, whenNone: 'empty',
    },
    schema: { type: 'object' },
  }));
  const validatePayload = vi.fn();
  const loader = vi.fn(() => ({
    status: 'loaded' as const,
    freshness: 'fresh' as const,
    catalogRef: selected.catalogRef,
    sourceRef: selected.sourceRef,
    value: null,
    none: true,
    records: [],
    ...(newer && { newer }),
    valueDigest: 'sha256:' + 'a'.repeat(64),
  }));
  const result = await loadWidgetDataInputs({
    inputs: [{ name: 'prior', required: true, status: 'ready', descriptor: selected }],
    context,
    loader,
    authorize: () => ({ status: 'authorized' }),
    validatePayload,
    site: { routeId: context.routeId, slotId: context.slotId },
  });
  expect(loader).toHaveBeenCalledWith(expect.objectContaining({
    responseSelection: selected.source.responseSelection, context,
  }));
  expect(result).toMatchObject({
    status: 'ready', data: { prior: null }, selections: { prior: { none: true, records: [], ...(newer && { newer }) } },
  });
  expect(validatePayload).not.toHaveBeenCalled();
});

it('withholds a required catalog selection when the consumer subject key is missing', async () => {
  const selected = descriptor(source({
    kind: 'definition-response',
    responseSelection: {
      definition: { url: 'urn:upstream' }, subject: [{ key: 'case', op: 'eq', from: { subject: 'case' } }],
      status: 'completed', cardinality: 'latest', pin: 'none',
    },
  }));
  const loader = vi.fn(() => ({ status: 'unavailable' as const, reason: 'fixture' }));
  await expect(loadWidgetDataInputs({
    inputs: [{ name: 'prior', required: true, status: 'ready', descriptor: selected }],
    context, loader,
    authorize: () => ({ status: 'authorized' }),
    site: { routeId: context.routeId, slotId: context.slotId },
  })).resolves.toMatchObject({ status: 'unavailable' });
  expect(loader).not.toHaveBeenCalled();
});

describe('paginated catalog response list selection', () => {
  it('paginates selectList to completion, detects cursor cycles, and marks maxPages truncation', async () => {
    const selected = descriptor(source({
      kind: 'definition-response',
      responseSelection: {
        definition: { url: 'urn:upstream' },
        subject: [],
        status: 'completed',
        cardinality: 'latest-per-subject',
        pin: 'none',
      },
    }));

    const selectList = vi.fn<NonNullable<PaginatedResponseSelector['selectList']>>(async (req) => {
      if (!req.cursor) {
        return {
          status: 'available',
          items: [{ responseId: 'r1', definitionVersion: '1.0.0', data: { id: 1 } }],
          nextCursor: 'c2',
          searchIncomplete: false,
        };
      }
      if (req.cursor === 'c2') {
        return {
          status: 'available',
          items: [{ responseId: 'r2', definitionVersion: '1.0.0', data: { id: 2 } }],
          searchIncomplete: false,
        };
      }
      return { status: 'unavailable' };
    });

    const selector: PaginatedResponseSelector = {
      select: vi.fn(async () => new Map()),
      selectList,
    };

    const collected = await collectCatalogResponseList({
      selector,
      catalogRef: selected.catalogRef,
      catalog: selected.catalog,
      sourceRef: selected.sourceRef,
      pageLimit: 50,
    });
    expect(collected).toEqual({
      status: 'ok',
      items: [
        { responseId: 'r1', definitionVersion: '1.0.0', data: { id: 1 } },
        { responseId: 'r2', definitionVersion: '1.0.0', data: { id: 2 } },
      ],
      truncated: false,
      pagesLoaded: 2,
    });
    expect(selectList).toHaveBeenCalledTimes(2);

    // responseSourceLoader with paginateList: true uses selectList automatically
    const load = responseSourceLoader(selector, { paginateList: true });
    const loaded = await load({ descriptor: selected, context });
    expect(loaded).toMatchObject({
      status: 'loaded',
      freshness: 'fresh',
      value: [{ id: 1 }, { id: 2 }],
      none: false,
    });
    expect(selector.select).not.toHaveBeenCalled();

    // Truncation at maxPages
    const truncated = await collectCatalogResponseList({
      selector,
      catalogRef: selected.catalogRef,
      catalog: selected.catalog,
      sourceRef: selected.sourceRef,
      maxPages: 1,
    });
    expect(truncated).toEqual({
      status: 'ok',
      items: [{ responseId: 'r1', definitionVersion: '1.0.0', data: { id: 1 } }],
      truncated: true,
      pagesLoaded: 1,
    });

    // Cursor cycle fails closed
    const cyclicSelector: PaginatedResponseSelector = {
      select: async () => new Map(),
      selectList: async () => ({
        status: 'available',
        items: [{ responseId: 'r1', definitionVersion: '1.0.0', data: { id: 1 } }],
        nextCursor: 'loop',
        searchIncomplete: false,
      }),
    };
    expect(await collectCatalogResponseList({
      selector: cyclicSelector,
      catalogRef: selected.catalogRef,
      catalog: selected.catalog,
      sourceRef: selected.sourceRef,
    })).toEqual({
      status: 'unavailable',
      reason: 'Response list pagination cycle detected',
    });

    // searchIncomplete fails closed
    const incompleteSelector: PaginatedResponseSelector = {
      select: async () => new Map(),
      selectList: async () => ({
        status: 'available',
        items: [],
        searchIncomplete: true,
      }),
    };
    expect(await collectCatalogResponseList({
      selector: incompleteSelector,
      catalogRef: selected.catalogRef,
      catalog: selected.catalog,
      sourceRef: selected.sourceRef,
    })).toEqual({
      status: 'unavailable',
      reason: 'Paginated response list unavailable',
    });
  });
});
