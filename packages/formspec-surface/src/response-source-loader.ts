/** @filedesc Deliver catalog Response sources through a scoped batch or paginated list selector. */
import { canonicalJsonBytes } from '@formspec-org/integrity-canonical';
import type {
  DataSource,
  DataSourcesDocument,
  ResponseSelection,
  ResponseSelector,
  Sha256Digest,
} from '@formspec-org/types';
import type { DataSourceLoader } from './data-source-loader.js';
import { catalogResponseSelection } from './data-source-loader.js';

export interface ResponseSelectionListRequest {
  readonly catalogRef: string;
  readonly catalogDigest: string;
  readonly sourceRef: string;
  readonly routeParams?: Readonly<Record<string, string>>;
  readonly consumerSubject?: Readonly<Record<string, string | number>>;
  readonly scope?: string;
  readonly limit?: number;
  readonly cursor?: string;
}

export interface ResponseSelectionListItem {
  readonly responseId: string;
  readonly definitionVersion: string;
  readonly responseHash?: Sha256Digest | undefined;
  readonly authored?: string | undefined;
  readonly kind?: 'filing' | 'open-draft' | undefined;
  readonly subject?: {
    readonly id: string;
    readonly type: string;
    readonly keys: Readonly<Record<string, string | number>>;
  } | undefined;
  readonly data: unknown;
}

export interface ResponseSelectionListPage {
  readonly items: readonly ResponseSelectionListItem[];
  readonly nextCursor?: string | undefined;
  readonly searchIncomplete: boolean;
}

export type ResponseSelectionListOutcome =
  | ({ readonly status: 'available' } & ResponseSelectionListPage)
  | { readonly status: 'unavailable' };

export interface PaginatedResponseSelector extends ResponseSelector {
  selectList?(
    request: ResponseSelectionListRequest,
    signal?: AbortSignal,
  ): Promise<ResponseSelectionListOutcome>;
}

export interface CollectCatalogResponseListInput {
  readonly selector: PaginatedResponseSelector;
  readonly catalogRef: string;
  readonly catalog: DataSourcesDocument;
  readonly sourceRef: string;
  readonly routeParams?: Readonly<Record<string, string>>;
  readonly consumerSubject?: Readonly<Record<string, string | number>>;
  readonly scope?: string;
  readonly pageLimit?: number;
  readonly maxPages?: number;
  readonly signal?: AbortSignal;
}

export type CollectCatalogResponseListResult =
  | {
      readonly status: 'ok';
      readonly items: readonly ResponseSelectionListItem[];
      readonly truncated: boolean;
      readonly pagesLoaded: number;
    }
  | {
      readonly status: 'unavailable';
      readonly reason: string;
    };

export interface ResponseSourceLoaderOptions {
  /**
   * When true and the selector supports `selectList`, unpinned `latest-per-subject`
   * catalog sources paginate through `selectList` instead of single-shot `select`.
   */
  readonly paginateList?: boolean;
  readonly pageLimit?: number;
  readonly maxPages?: number;
}

const DEFAULT_LIST_PAGE_LIMIT = 100;
const DEFAULT_LIST_MAX_PAGES = 100;

export function catalogResponseProjection(
  schema: DataSource['schema'], cardinality: ResponseSelection['cardinality'],
): string[] | undefined {
  const shape = schema as { properties?: unknown; items?: { properties?: unknown } } | undefined;
  const properties = cardinality === 'latest-per-subject' ? shape?.items?.properties : shape?.properties;
  return properties && typeof properties === 'object' && !Array.isArray(properties)
    ? Object.keys(properties) : undefined;
}

/** Match the server's SHA-256 over integrity-canonical JSON for the entire catalog. */
export async function catalogResponseDigest(catalog: DataSourcesDocument): Promise<string> {
  return sha256Digest(canonicalJsonBytes(catalog));
}

async function sha256Digest(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return 'sha256:' + Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

const sharedCatalogDigests = new WeakMap<DataSourcesDocument, {
  bytes: Uint8Array<ArrayBuffer>;
  digest: Promise<string>;
}>();

function cachedCatalogResponseDigest(
  catalog: DataSourcesDocument,
  cache = sharedCatalogDigests,
): Promise<string> {
  // Catalogs can be edited in place. Reuse a digest only for the same canonical bytes.
  const bytes = canonicalJsonBytes(catalog);
  let cached = cache.get(catalog);
  if (cached?.bytes.length !== bytes.length || !cached.bytes.every((byte, index) => byte === bytes[index])) {
    const digest = sha256Digest(bytes).catch(error => {
      if (cache.get(catalog)?.digest === digest) cache.delete(catalog);
      throw error;
    });
    cached = { bytes, digest };
    cache.set(catalog, cached);
  }
  return cached.digest;
}

/**
 * Paginates a sealed catalog `selectList` response source to completion (or `maxPages`),
 * caching canonical catalog digests and failing closed on cursor cycles or incomplete searches.
 */
export async function collectCatalogResponseList(
  input: CollectCatalogResponseListInput,
): Promise<CollectCatalogResponseListResult> {
  const selectList = input.selector.selectList;
  if (typeof selectList !== 'function') {
    return { status: 'unavailable', reason: 'Paginated response list selection is unsupported' };
  }
  const pageLimit =
    typeof input.pageLimit === 'number' && Number.isInteger(input.pageLimit) && input.pageLimit >= 1
      ? input.pageLimit
      : DEFAULT_LIST_PAGE_LIMIT;
  const maxPages =
    typeof input.maxPages === 'number' && Number.isInteger(input.maxPages) && input.maxPages >= 1
      ? input.maxPages
      : DEFAULT_LIST_MAX_PAGES;

  input.signal?.throwIfAborted();
  const catalogDigest = await cachedCatalogResponseDigest(input.catalog);
  input.signal?.throwIfAborted();

  const items: ResponseSelectionListItem[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | undefined;

  for (let pageIndex = 0; pageIndex < maxPages; pageIndex += 1) {
    input.signal?.throwIfAborted();
    const page = await selectList.call(
      input.selector,
      {
        catalogRef: input.catalogRef,
        catalogDigest,
        sourceRef: input.sourceRef,
        ...(input.routeParams ? { routeParams: input.routeParams } : {}),
        ...(input.consumerSubject ? { consumerSubject: input.consumerSubject } : {}),
        ...(input.scope !== undefined ? { scope: input.scope } : {}),
        limit: pageLimit,
        ...(cursor !== undefined ? { cursor } : {}),
      },
      input.signal,
    );
    input.signal?.throwIfAborted();
    if (page.status !== 'available' || page.searchIncomplete) {
      return { status: 'unavailable', reason: 'Paginated response list unavailable' };
    }
    items.push(...page.items);
    cursor = page.nextCursor;
    if (cursor === undefined) {
      return { status: 'ok', items, truncated: false, pagesLoaded: pageIndex + 1 };
    }
    if (seenCursors.has(cursor)) {
      return { status: 'unavailable', reason: 'Response list pagination cycle detected' };
    }
    seenCursors.add(cursor);
  }

  return { status: 'ok', items, truncated: true, pagesLoaded: maxPages };
}

export function responseSourceLoader(
  selector: PaginatedResponseSelector,
  options?: ResponseSourceLoaderOptions,
): DataSourceLoader {
  const catalogDigests = new WeakMap<DataSourcesDocument, {
    bytes: Uint8Array<ArrayBuffer>;
    digest: Promise<string>;
  }>();
  return async ({ descriptor, context, pin }) => {
    const { catalogRef, sourceRef, source, catalog } = descriptor;
    const identity = { catalogRef, sourceRef };
    const unavailable = { ...identity, status: 'unavailable' as const, reason: 'Response selection unavailable' };
    const selection = catalogResponseSelection(source);
    if (!selection) return unavailable;
    const key = sourceRef;
    try {
      if (
        options?.paginateList === true
        && selection.cardinality === 'latest-per-subject'
        && selection.pin === 'none'
        && pin === undefined
        && typeof selector.selectList === 'function'
      ) {
        const list = await collectCatalogResponseList({
          selector,
          catalogRef,
          catalog,
          sourceRef,
          routeParams: { ...context.params },
          ...(context.subject ? { consumerSubject: context.subject.keys } : {}),
          ...(options.pageLimit !== undefined ? { pageLimit: options.pageLimit } : {}),
          ...(options.maxPages !== undefined ? { maxPages: options.maxPages } : {}),
        });
        if (list.status !== 'ok' || list.truncated) return unavailable;
        return {
          ...identity,
          status: 'loaded',
          freshness: 'fresh',
          value: list.items.map((item) => item.data),
          none: list.items.length === 0,
        };
      }
      const catalogDigest = await cachedCatalogResponseDigest(catalog, catalogDigests);
      const result = (await selector.select([{
        key, kind: 'catalog', catalogRef, sourceRef, catalogDigest,
        routeParams: { ...context.params },
        ...(context.subject && { consumerSubject: context.subject.keys }),
        ...(pin && { pin }),
      }])).get(key);
      if (result?.status !== 'available') return unavailable;
      const { value, records, valueDigest, none, newer } = result;
      return { ...identity, status: 'loaded', freshness: 'fresh', value, records, valueDigest, none, newer };
    } catch {
      return unavailable;
    }
  };
}
