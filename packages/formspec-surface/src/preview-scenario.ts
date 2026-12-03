/**
 * @filedesc Generic, preview-only runtime state for a resolved Surface bundle.
 *
 * A scenario is data, not application code. It names one initial URL, one or
 * more runtime profiles, exact `(catalogRef, sourceRef)` outcomes, and action
 * outcomes. This module validates those names against a resolved bundle and
 * adapts a selected profile to the existing Surface runtime ports.
 */
import type {
  SurfaceScenarioActionOutcome,
  SurfaceScenarioProfile,
  SurfaceScenarioSourceOutcome,
  SurfacePreviewScenario,
} from '@formspec-org/types';
import { filingAction } from './filing-action.js';
import { composeSurfaceApp, matchRoute, routeHref } from './composition.js';
import type { ResolvedBundle } from './bundle.js';
import {
  prepareDraftFixtures,
  prepareResponseFixtures,
  validateDraftFixtures,
  validResponseAuthored,
  type PreparedDraftFixture,
  type PreparedResponseFixtures,
  type ResponseRecordTools,
} from './response-records.js';
import type {
  DataSourceAuthorizer,
  DataSourceDescriptor,
  DataSourceLoader,
  DataSourcePayloadValidationResult,
} from './data-source-loader.js';
import type { TransitionExecutor } from './transitions.js';

export const SURFACE_SCENARIO_DIAGNOSTIC_CODES = [
  'SURFACE-SCENARIO-SCHEMA',
  'SURFACE-SCENARIO-PROFILE-UNRESOLVED',
  'SURFACE-SCENARIO-INITIAL-ROUTE-UNRESOLVED',
  'SURFACE-SCENARIO-SOURCE-UNRESOLVED',
  'SURFACE-SCENARIO-SOURCE-AMBIGUOUS',
  'SURFACE-SCENARIO-ACTION-UNRESOLVED',
  'SURFACE-SCENARIO-ACTION-AMBIGUOUS',
  'SURFACE-SCENARIO-PAYLOAD-SCHEMA',
  'SURFACE-SCENARIO-FILING-FIXTURE',
  'SURFACE-SCENARIO-DRAFT-FIXTURE',
] as const;

export type SurfaceScenarioDiagnosticCode =
  (typeof SURFACE_SCENARIO_DIAGNOSTIC_CODES)[number];

export interface SurfaceScenarioDiagnostic {
  code: SurfaceScenarioDiagnosticCode;
  message: string;
  path?: string | undefined;
  profileId?: string | undefined;
  catalogRef?: string | undefined;
  sourceRef?: string | undefined;
  actionId?: string | undefined;
}

export interface SurfaceScenarioSchemaValidationResult {
  valid: boolean;
  errors?: readonly string[] | undefined;
}

/**
 * Optional host JSON-Schema validation. The package also performs a closed
 * structural check so omitting this callback never turns malformed input into
 * an admitted scenario.
 */
export type SurfaceScenarioSchemaValidator = (
  value: unknown,
) =>
  | SurfaceScenarioSchemaValidationResult
  | Promise<SurfaceScenarioSchemaValidationResult>;

export interface SurfaceScenarioPayloadValidationRequest {
  profileId: string;
  descriptor: DataSourceDescriptor;
  schema: object;
  value: unknown;
}

/** Host JSON-Schema validator for loaded values whose Data Source declares a schema. */
export type SurfaceScenarioPayloadValidator = (
  request: SurfaceScenarioPayloadValidationRequest,
) =>
  | DataSourcePayloadValidationResult
  | Promise<DataSourcePayloadValidationResult>;

export interface ValidateSurfacePreviewScenarioInput {
  scenario: unknown;
  bundle: ResolvedBundle;
  scope?: string | undefined;
  validateSchema?: SurfaceScenarioSchemaValidator | undefined;
  validatePayload?: SurfaceScenarioPayloadValidator | undefined;
  responseTools?: ResponseRecordTools | undefined;
}

export type SurfaceScenarioValidationResult =
  | {
      valid: true;
      scenario: SurfacePreviewScenario;
      preparedFixtures?: ReadonlyMap<string, PreparedResponseFixtures> | undefined;
      diagnostics: readonly [];
    }
  | {
      valid: false;
      diagnostics: readonly SurfaceScenarioDiagnostic[];
    };

export interface SurfacePreviewRuntime {
  profileId: string;
  loader: DataSourceLoader;
  withResponseLoader(load: DataSourceLoader): DataSourceLoader;
  authorize: DataSourceAuthorizer;
  actionOutcome(actionId: string): SurfaceScenarioActionOutcome;
  executeTransition: TransitionExecutor;
}

const PROFILE_ID = /^[A-Za-z][A-Za-z0-9_-]*$/u;
const ACTION_ID = /^[A-Za-z][A-Za-z0-9-]*$/u;
const SOURCE_ID =
  /^(host|response|resource|query|conversation|route):[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*$/u;
const URI = /^[A-Za-z][A-Za-z0-9+.-]*:.+/u;
const SUBJECT_TYPE_URI = /^[A-Za-z][A-Za-z0-9+.-]*:[^\s{}]+$/u;
const SUBJECT_KEY_NAME = /^[a-zA-Z][a-zA-Z0-9_]*$/u;
const GENERATION_ANCHOR = /^(item|unit|task|action|concept|need):.+$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function own(value: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function hasOnly(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  const names = new Set(allowed);
  return Object.keys(value).every((key) => names.has(key));
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isSourceIdentity(value: Record<string, unknown>): boolean {
  return (
    typeof value.catalogRef === 'string' &&
    URI.test(value.catalogRef) &&
    typeof value.sourceRef === 'string' &&
    SOURCE_ID.test(value.sourceRef)
  );
}

function validGeneration(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return (
    !own(value, 'anchors') ||
    (
      Array.isArray(value.anchors) &&
      value.anchors.every(
        (anchor) => typeof anchor === 'string' && GENERATION_ANCHOR.test(anchor),
      )
    )
  );
}

function structureProblems(value: unknown): string[] {
  const problems: string[] = [];
  const problem = (path: string, message: string): void => {
    problems.push(`${path}: ${message}`);
  };
  if (!isRecord(value)) return ['$: expected an object'];

  if (
    !hasOnly(value, [
      '$formspecSurfaceScenario',
      'version',
      'initialPath',
      'routeParams',
      'routeParamsGeneration',
      'defaultProfile',
      'profiles',
      'actions',
      'x-generation',
    ])
  ) {
    problem('$', 'contains an unknown property');
  }
  if (value.$formspecSurfaceScenario !== '0.1') {
    problem('$.$formspecSurfaceScenario', 'expected "0.1"');
  }
  if (!isNonEmptyString(value.version)) {
    problem('$.version', 'expected a non-empty string');
  }
  if (typeof value.initialPath !== 'string' || !value.initialPath.startsWith('/')) {
    problem('$.initialPath', 'expected an absolute app path');
  }
  if (typeof value.defaultProfile !== 'string' || !PROFILE_ID.test(value.defaultProfile)) {
    problem('$.defaultProfile', 'expected a valid profile id');
  }
  if (own(value, 'routeParams')) {
    if (
      !isRecord(value.routeParams) ||
      !Object.values(value.routeParams).every((entry) => typeof entry === 'string')
    ) {
      problem('$.routeParams', 'expected an object of string values');
    }
  }
  if (own(value, 'routeParamsGeneration')) {
    if (!own(value, 'routeParams')) {
      problem(
        '$.routeParamsGeneration',
        'requires routeParams on the same scenario',
      );
    }
    if (!validGeneration(value.routeParamsGeneration)) {
      problem('$.routeParamsGeneration', 'expected generation provenance');
    }
  }
  if (own(value, 'x-generation') && !validGeneration(value['x-generation'])) {
    problem('$["x-generation"]', 'expected generation provenance');
  }

  if (!isRecord(value.profiles) || Object.keys(value.profiles).length === 0) {
    problem('$.profiles', 'expected at least one profile');
  } else {
    for (const [profileId, profileValue] of Object.entries(value.profiles)) {
      const profilePath = `$.profiles.${profileId}`;
      if (!PROFILE_ID.test(profileId)) {
        problem(profilePath, 'profile id does not match the profile-id syntax');
      }
      if (
        !isRecord(profileValue) ||
        !hasOnly(profileValue, ['authorization', 'sources', 'filings', 'decisions', 'drafts'])
      ) {
        problem(profilePath, 'expected a closed profile object');
        continue;
      }

      if (own(profileValue, 'filings') && (!Array.isArray(profileValue.filings) ||
          !profileValue.filings.every(fixture => isRecord(fixture) &&
            hasOnly(fixture, ['responseJson', 'x-generation']) && isNonEmptyString(fixture.responseJson) &&
            (!own(fixture, 'x-generation') || validGeneration(fixture['x-generation']))))) {
        problem(`${profilePath}.filings`, 'expected exact completed Response JSON text for each fixture');
      }
      if (own(profileValue, 'decisions') && (!Array.isArray(profileValue.decisions) ||
          !profileValue.decisions.every(entry => isRecord(entry) &&
            hasOnly(entry, ['responseId', 'responseHash', 'decision']) &&
            isNonEmptyString(entry.responseId) && typeof entry.responseHash === 'string' &&
            /^sha256:[0-9a-f]{64}$/u.test(entry.responseHash) && validDecision(entry.decision)))) {
        problem(`${profilePath}.decisions`, 'expected exact fixture Response identities and review decisions');
      }
      if (own(profileValue, 'drafts')) {
        if (!Array.isArray(profileValue.drafts)) {
          problem(`${profilePath}.drafts`, 'expected an array of seeded draft fixtures');
        } else {
          profileValue.drafts.forEach((entry, index) => {
            const path = `${profilePath}.drafts[${index}]`;
            if (
              !isRecord(entry) ||
              !hasOnly(entry, [
                'definitionUrl',
                'definitionVersion',
                'subject',
                'data',
                'responseId',
                'authored',
                'x-generation',
              ]) ||
              typeof entry.definitionUrl !== 'string' ||
              !URI.test(entry.definitionUrl) ||
              !isRecord(entry.data) ||
              (own(entry, 'definitionVersion') && !isNonEmptyString(entry.definitionVersion)) ||
              (own(entry, 'responseId') && !isNonEmptyString(entry.responseId)) ||
              (own(entry, 'authored') &&
                (typeof entry.authored !== 'string' || !validResponseAuthored(entry.authored))) ||
              (own(entry, 'x-generation') && !validGeneration(entry['x-generation'])) ||
              (own(entry, 'subject') && !validDraftSubject(entry.subject))
            ) {
              problem(path, 'expected a closed seeded draft fixture with definitionUrl, data object, and optional subject/metadata');
            }
          });
        }
      }

      const authorization = profileValue.authorization;
      if (
        !isRecord(authorization) ||
        !hasOnly(authorization, ['default', 'overrides']) ||
        (authorization.default !== 'authorized' &&
          authorization.default !== 'refused')
      ) {
        problem(`${profilePath}.authorization`, 'expected a closed authorization object');
      } else if (own(authorization, 'overrides')) {
        if (!Array.isArray(authorization.overrides)) {
          problem(`${profilePath}.authorization.overrides`, 'expected an array');
        } else {
          authorization.overrides.forEach((entry, index) => {
            const path = `${profilePath}.authorization.overrides[${index}]`;
            if (
              !isRecord(entry) ||
              !hasOnly(entry, ['catalogRef', 'sourceRef', 'decision']) ||
              !isSourceIdentity(entry) ||
              (entry.decision !== 'authorized' && entry.decision !== 'refused')
            ) {
              problem(path, 'expected one qualified authorization override');
            }
          });
        }
      }

      if (!Array.isArray(profileValue.sources)) {
        problem(`${profilePath}.sources`, 'expected an array');
      } else {
        profileValue.sources.forEach((entry, index) => {
          const path = `${profilePath}.sources[${index}]`;
          if (!isRecord(entry) || !isSourceIdentity(entry)) {
            problem(path, 'expected one qualified source outcome');
            return;
          }
          if (entry.status === 'loaded') {
            if (
              !hasOnly(entry, [
                'catalogRef',
                'sourceRef',
                'status',
                'freshness',
                'value',
                'x-generation',
              ]) ||
              (entry.freshness !== 'fresh' && entry.freshness !== 'stale') ||
              !own(entry, 'value') ||
              (
                own(entry, 'x-generation') &&
                !validGeneration(entry['x-generation'])
              )
            ) {
              problem(path, 'expected one closed loaded source outcome');
            }
          } else if (
            entry.status === 'unavailable' ||
            entry.status === 'error'
          ) {
            if (
              !hasOnly(entry, [
                'catalogRef',
                'sourceRef',
                'status',
                'reason',
                'x-generation',
              ]) ||
              !isNonEmptyString(entry.reason) ||
              (
                own(entry, 'x-generation') &&
                !validGeneration(entry['x-generation'])
              )
            ) {
              problem(
                path,
                `expected one closed ${entry.status} source outcome`,
              );
            }
          } else {
            problem(
              `${path}.status`,
              'expected "loaded", "unavailable", or "error"',
            );
          }
        });
      }
    }
  }

  const actions = value.actions;
  if (
    !isRecord(actions) ||
    !hasOnly(actions, ['default', 'byAction']) ||
    !validActionOutcome(actions.default)
  ) {
    problem('$.actions', 'expected a closed action-outcomes object');
  } else if (own(actions, 'byAction')) {
    if (!isRecord(actions.byAction)) {
      problem('$.actions.byAction', 'expected an object');
    } else {
      for (const [actionId, outcome] of Object.entries(actions.byAction)) {
        if (!ACTION_ID.test(actionId) || !validActionOutcome(outcome)) {
          problem(
            `$.actions.byAction.${actionId}`,
            'expected a valid action id and closed action outcome',
          );
        }
      }
    }
  }
  return problems;
}

function validDraftSubject(value: unknown): boolean {
  if (!isRecord(value) || !hasOnly(value, ['type', 'keys'])) return false;
  if (!isNonEmptyString(value.type) || !SUBJECT_TYPE_URI.test(value.type) || !isRecord(value.keys)) return false;
  return Object.entries(value.keys).every(
    ([key, entry]) =>
      SUBJECT_KEY_NAME.test(key) &&
      (typeof entry === 'string' || (typeof entry === 'number' && Number.isSafeInteger(entry))),
  );
}

function validDecision(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (value.status === 'unavailable' || value.status === 'none') return hasOnly(value, ['status']);
  return value.status === 'decided' && hasOnly(value, ['status', 'disposition', 'review', 'comments']) &&
    typeof value.disposition === 'string' && URI.test(value.disposition) &&
    (value.review === 'returned' || value.review === 'accepted' ||
      value.review === 'accepted-with-comments' || value.review === 'best-and-final' ||
      value.review === 'closed-without-acceptance' || value.review === 'reopened') &&
    Array.isArray(value.comments) && value.comments.every(comment => typeof comment === 'string');
}

function validActionOutcome(
  value: unknown,
): value is SurfaceScenarioActionOutcome {
  return (
    isRecord(value) &&
    hasOnly(value, ['status', 'message', 'x-generation']) &&
    (value.status === 'complete' ||
      value.status === 'fail' ||
      value.status === 'defer') &&
    (!own(value, 'message') || typeof value.message === 'string') &&
    (
      !own(value, 'x-generation') ||
      validGeneration(value['x-generation'])
    )
  );
}

interface ExactSourceResolution {
  descriptor?: DataSourceDescriptor | undefined;
  matches: number;
}

function exactSource(
  bundle: ResolvedBundle,
  catalogRef: string,
  sourceRef: string,
): ExactSourceResolution {
  const matches = (bundle.dataSources ?? []).flatMap((catalog) =>
    catalog.catalogRef === catalogRef
      ? catalog.document.sources
          .filter((source) => source.id === sourceRef)
          .map((source) => ({
            catalogRef,
            sourceRef,
            catalog: catalog.document,
            source,
          }))
      : [],
  );
  return {
    matches: matches.length,
    ...(matches.length === 1 ? { descriptor: matches[0] } : {}),
  };
}

function sourceDiagnostic(
  code:
    | 'SURFACE-SCENARIO-SOURCE-UNRESOLVED'
    | 'SURFACE-SCENARIO-SOURCE-AMBIGUOUS',
  profileId: string,
  catalogRef: string,
  sourceRef: string,
  path: string,
): SurfaceScenarioDiagnostic {
  return {
    code,
    message:
      code === 'SURFACE-SCENARIO-SOURCE-UNRESOLVED'
        ? `Profile "${profileId}" names source (${catalogRef}, ${sourceRef}), which is not in the resolved bundle.`
        : `Profile "${profileId}" names source (${catalogRef}, ${sourceRef}) more than once or the resolved bundle contains more than one exact match.`,
    path,
    profileId,
    catalogRef,
    sourceRef,
  };
}

/**
 * Validate one scenario against the artifacts it will preview.
 *
 * Structure, names, and exact identities fail closed. Payload schemas run only
 * when the caller supplies a validator; the Surface package deliberately does
 * not carry a second JSON-Schema implementation.
 */
export async function validateSurfacePreviewScenario(
  input: ValidateSurfacePreviewScenarioInput,
): Promise<SurfaceScenarioValidationResult> {
  const structural = structureProblems(input.scenario);
  if (input.validateSchema) {
    try {
      const schemaResult = await input.validateSchema(input.scenario);
      if (!schemaResult.valid) {
        structural.push(
          ...(schemaResult.errors?.length
            ? schemaResult.errors
            : ['host JSON-Schema validation failed']),
        );
      }
    } catch (error) {
      structural.push(
        `host JSON-Schema validator failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
  if (structural.length > 0) {
    return {
      valid: false,
      diagnostics: structural.map((message) => ({
        code: 'SURFACE-SCENARIO-SCHEMA',
        message,
      })),
    };
  }

  const scenario = input.scenario as SurfacePreviewScenario;
  const diagnostics: SurfaceScenarioDiagnostic[] = [];
  if (!own(scenario.profiles, scenario.defaultProfile)) {
    diagnostics.push({
      code: 'SURFACE-SCENARIO-PROFILE-UNRESOLVED',
      message: `defaultProfile "${scenario.defaultProfile}" does not name a scenario profile.`,
      path: '$.defaultProfile',
      profileId: scenario.defaultProfile,
    });
  }

  const app = composeSurfaceApp(input.bundle.surfaces, {
    ...(input.bundle.entrySurface === undefined
      ? {}
      : { entrySurface: input.bundle.entrySurface }),
  });
  if (matchRoute(app, scenario.initialPath).match === undefined) {
    diagnostics.push({
      code: 'SURFACE-SCENARIO-INITIAL-ROUTE-UNRESOLVED',
      message: `initialPath "${scenario.initialPath}" does not resolve to exactly one route in the bundle.`,
      path: '$.initialPath',
    });
  }

  const preparedFixtures = new Map<string, PreparedResponseFixtures>();
  for (const [profileId, profile] of Object.entries(scenario.profiles)) {
    const effectiveScope = input.scope ?? profileId;
    let filingResponseIds: ReadonlySet<string> | undefined;
    let preparedProfile: PreparedResponseFixtures | undefined;
    if (profile.filings?.length || profile.decisions?.length) {
      try {
        if (!input.responseTools) throw new Error('Fixture validation requires the shared Response tools.');
        preparedProfile = prepareResponseFixtures(
          effectiveScope,
          input.bundle.definitions,
          {
            ...(profile.filings !== undefined ? { filings: profile.filings } : {}),
            ...(profile.decisions !== undefined ? { decisions: profile.decisions } : {}),
          },
          input.responseTools,
        );
        filingResponseIds = new Set(preparedProfile.filings.map((filing) => filing.responseId));
      } catch (error) {
        diagnostics.push({
          code: 'SURFACE-SCENARIO-FILING-FIXTURE', profileId,
          path: `$.profiles.${profileId}`,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
    let preparedDrafts: readonly PreparedDraftFixture[] = [];
    if (profile.drafts?.length) {
      const issues = validateDraftFixtures(input.bundle.definitions, profile.drafts, {
        scope: effectiveScope,
        tools: input.responseTools,
        existingResponseIds: filingResponseIds,
      });
      for (const issue of issues) {
        diagnostics.push({
          code: 'SURFACE-SCENARIO-DRAFT-FIXTURE',
          profileId,
          path: `$.profiles.${profileId}.${issue.subpath}`,
          message: issue.message,
        });
      }
      if (issues.length === 0 && input.responseTools) {
        preparedDrafts = prepareDraftFixtures(
          effectiveScope,
          input.bundle.definitions,
          profile.drafts,
          input.responseTools,
          filingResponseIds,
        );
      }
    }
    if (preparedProfile || preparedDrafts.length > 0) {
      preparedFixtures.set(profileId, {
        filings: preparedProfile?.filings ?? [],
        filingSummaries: preparedProfile?.filingSummaries ?? [],
        decisions: preparedProfile?.decisions ?? new Map(),
        drafts: preparedDrafts,
      });
    }
    const seenSources = new Map<string, number>();
    const sourceEntries: {
      value: SurfaceScenarioSourceOutcome;
      path: string;
    }[] = profile.sources.map((value, index) => ({
      value,
      path: `$.profiles.${profileId}.sources[${index}]`,
    }));
    const overrides = profile.authorization.overrides ?? [];
    overrides.forEach((value, index) => {
      sourceEntries.push({
        value: {
          catalogRef: value.catalogRef,
          sourceRef: value.sourceRef,
          status: 'unavailable',
          reason: 'authorization-only identity',
        },
        path: `$.profiles.${profileId}.authorization.overrides[${index}]`,
      });
    });

    for (const { value, path } of sourceEntries) {
      const key = `${value.catalogRef}\u0000${value.sourceRef}`;
      const count = (seenSources.get(key) ?? 0) + 1;
      seenSources.set(key, count);
      const resolved = exactSource(
        input.bundle,
        value.catalogRef,
        value.sourceRef,
      );
      if (resolved.matches === 0) {
        diagnostics.push(
          sourceDiagnostic(
            'SURFACE-SCENARIO-SOURCE-UNRESOLVED',
            profileId,
            value.catalogRef,
            value.sourceRef,
            path,
          ),
        );
      } else if (resolved.matches > 1 || count > 2) {
        // One outcome and one authorization override may name the same source.
        // Repetition within either list is ambiguous; the list-specific check
        // below detects it without rejecting that valid cross-list pair.
        diagnostics.push(
          sourceDiagnostic(
            'SURFACE-SCENARIO-SOURCE-AMBIGUOUS',
            profileId,
            value.catalogRef,
            value.sourceRef,
            path,
          ),
        );
      }
    }

    for (const [collection, entries] of [
      ['sources', profile.sources],
      ['authorization.overrides', overrides],
    ] as const) {
      const counts = new Map<string, number>();
      entries.forEach((entry, index) => {
        const key = `${entry.catalogRef}\u0000${entry.sourceRef}`;
        const count = (counts.get(key) ?? 0) + 1;
        counts.set(key, count);
        if (count > 1) {
          diagnostics.push(
            sourceDiagnostic(
              'SURFACE-SCENARIO-SOURCE-AMBIGUOUS',
              profileId,
              entry.catalogRef,
              entry.sourceRef,
              `$.profiles.${profileId}.${collection}[${index}]`,
            ),
          );
        }
      });
    }

    for (let index = 0; index < profile.sources.length; index += 1) {
      const outcome = profile.sources[index];
      if (!outcome) continue;
      const resolved = exactSource(
        input.bundle,
        outcome.catalogRef,
        outcome.sourceRef,
      );
      const descriptor = resolved.descriptor;
      const schema = descriptor?.source.schema;
      if (!descriptor) continue;
      if (descriptor.source.kind === 'definition-response' && outcome.status === 'loaded') {
        diagnostics.push({
          code: 'SURFACE-SCENARIO-SOURCE-UNRESOLVED',
          message: 'The preview filing or draft store supplies this Response source.',
          path: `$.profiles.${profileId}.sources[${index}]`,
          profileId, catalogRef: outcome.catalogRef, sourceRef: outcome.sourceRef,
        });
        continue;
      }
      if (outcome.status !== 'loaded' || schema === undefined || !input.validatePayload) continue;
      let result: DataSourcePayloadValidationResult;
      try {
        result = await input.validatePayload({
          profileId,
          descriptor,
          schema,
          value: outcome.value,
        });
      } catch (error) {
        result = {
          valid: false,
          reason: error instanceof Error ? error.message : String(error),
        };
      }
      if (!result.valid) {
        diagnostics.push({
          code: 'SURFACE-SCENARIO-PAYLOAD-SCHEMA',
          message:
            result.reason ??
            `Loaded value for (${outcome.catalogRef}, ${outcome.sourceRef}) does not match its Data Source schema.`,
          path: `$.profiles.${profileId}.sources[${index}].value`,
          profileId,
          catalogRef: outcome.catalogRef,
          sourceRef: outcome.sourceRef,
        });
      }
    }
  }

  const actionCounts = new Map<string, number>();
  const submitActions = new Set<string>();
  for (const document of input.bundle.responseActions) {
    for (const action of document.actions) {
      actionCounts.set(action.id, (actionCounts.get(action.id) ?? 0) + 1);
      try {
        if (filingAction(document, action) === 'submit') submitActions.add(action.id);
      } catch (error) {
        diagnostics.push({
          code: 'SURFACE-SCENARIO-ACTION-UNRESOLVED', actionId: action.id,
          message: error instanceof Error ? error.message : 'The action’s filing operation could not be resolved.',
        });
      }
    }
  }
  for (const actionId of Object.keys(scenario.actions.byAction ?? {})) {
    const count = actionCounts.get(actionId) ?? 0;
    if (submitActions.has(actionId)) {
      diagnostics.push({
        code: 'SURFACE-SCENARIO-ACTION-UNRESOLVED',
        message: 'The preview filing store supplies this Submit outcome.',
        path: `$.actions.byAction.${actionId}`,
        actionId,
      });
    } else if (count === 0) {
      diagnostics.push({
        code: 'SURFACE-SCENARIO-ACTION-UNRESOLVED',
        message: `Action outcome "${actionId}" names no action in the resolved bundle.`,
        path: `$.actions.byAction.${actionId}`,
        actionId,
      });
    } else if (count > 1) {
      diagnostics.push({
        code: 'SURFACE-SCENARIO-ACTION-AMBIGUOUS',
        message: `Action outcome "${actionId}" names more than one action in the resolved bundle.`,
        path: `$.actions.byAction.${actionId}`,
        actionId,
      });
    }
  }

  return diagnostics.length === 0
    ? { valid: true, scenario, ...(preparedFixtures.size > 0 ? { preparedFixtures } : {}), diagnostics: [] }
    : { valid: false, diagnostics };
}

/** Start at the authored entry. Only a sidecar can supply example subjects or fixture facts. */
export function deriveSurfacePreviewScenario(bundle: ResolvedBundle): SurfacePreviewScenario {
  const app = composeSurfaceApp(bundle.surfaces, { entrySurface: bundle.entrySurface });
  if (!app.entry) throw new Error('The preview bundle has no resolved entry route.');
  const route = routeHref(app.entry);
  if (route.refusal) throw new Error([
    `The preview entry is unavailable (${route.refusal}).`, ...route.diagnostics.map(issue => issue.message),
  ].join('\n'));
  return {
    $formspecSurfaceScenario: '0.1', version: '1.0.0', initialPath: route.href,
    defaultProfile: 'local',
    profiles: { local: { authorization: { default: 'authorized' }, sources: [] } },
    actions: { default: { status: 'complete' } },
  };
}

function selectedProfile(
  scenario: SurfacePreviewScenario,
  profileId: string,
): SurfaceScenarioProfile | undefined {
  return own(scenario.profiles, profileId)
    ? scenario.profiles[profileId]
    : undefined;
}

function matchingOutcomes(
  profile: SurfaceScenarioProfile,
  descriptor: DataSourceDescriptor,
): SurfaceScenarioSourceOutcome[] {
  return profile.sources.filter(
    (outcome) =>
      outcome.catalogRef === descriptor.catalogRef &&
      outcome.sourceRef === descriptor.sourceRef,
  );
}

/**
 * Adapt a selected scenario profile to the existing loader, authorizer, and
 * transition-executor ports. Missing profiles, missing exact source outcomes,
 * and duplicate overrides all refuse rather than falling back by source id.
 */
export function createSurfacePreviewRuntime(
  scenario: SurfacePreviewScenario,
  profileId = scenario.defaultProfile,
): SurfacePreviewRuntime {
  const profile = selectedProfile(scenario, profileId);

  const withResponseLoader = (readResponse?: DataSourceLoader): DataSourceLoader => request => {
    const { descriptor } = request;
    if (!profile) {
      return {
        status: 'unavailable',
        reason: `scenario profile "${profileId}" is unavailable`,
      };
    }
    const outcomes = matchingOutcomes(profile, descriptor);
    if (descriptor.source.kind === 'definition-response' && outcomes.length === 0) {
      return readResponse?.(request) ??
        { status: 'unavailable', reason: 'The preview filing or draft store supplies this Response source.' };
    }
    if (outcomes.length !== 1) {
      return {
        status: 'unavailable',
        reason:
          outcomes.length === 0
            ? `scenario profile "${profileId}" has no outcome for (${descriptor.catalogRef}, ${descriptor.sourceRef})`
            : `scenario profile "${profileId}" has ambiguous outcomes for (${descriptor.catalogRef}, ${descriptor.sourceRef})`,
      };
    }
    const outcome = outcomes[0];
    if (!outcome) {
      return { status: 'unavailable', reason: 'scenario outcome is unavailable' };
    }
    if (outcome.status === 'loaded' && descriptor.source.kind !== 'definition-response') {
      return {
        status: 'loaded',
        freshness: outcome.freshness,
        value: outcome.value,
      };
    }
    if (outcome.status === 'error') {
      throw new Error(outcome.reason);
    }
    return { status: 'unavailable', reason: outcome.status === 'unavailable' ? outcome.reason
      : 'The preview filing or draft store supplies this Response source.' };
  };

  const authorize: DataSourceAuthorizer = ({ descriptor }) => {
    if (!profile) {
      return {
        status: 'refused',
        reason: `scenario profile "${profileId}" is unavailable`,
      };
    }
    const overrides = (profile.authorization.overrides ?? []).filter(
      (entry) =>
        entry.catalogRef === descriptor.catalogRef &&
        entry.sourceRef === descriptor.sourceRef,
    );
    if (overrides.length > 1) {
      return {
        status: 'refused',
        reason: `scenario profile "${profileId}" has ambiguous authorization for (${descriptor.catalogRef}, ${descriptor.sourceRef})`,
      };
    }
    const decision = overrides[0]?.decision ?? profile.authorization.default;
    return decision === 'authorized'
      ? { status: 'authorized' }
      : {
          status: 'refused',
          reason: `scenario profile "${profileId}" refuses (${descriptor.catalogRef}, ${descriptor.sourceRef})`,
        };
  };

  const actionOutcome = (
    actionId: string,
  ): SurfaceScenarioActionOutcome =>
    scenario.actions.byAction?.[actionId] ?? scenario.actions.default;

  const executeTransition: TransitionExecutor = async ({ transition }) => {
    if (!transition.actionId) {
      return {
        advanced: false,
        reason: 'the transition did not resolve to one action id',
      };
    }
    const outcome = actionOutcome(transition.actionId);
    return outcome.status === 'complete'
      ? { advanced: true }
      : {
          advanced: false,
          reason:
            outcome.message ??
            (outcome.status === 'defer'
              ? `preview action "${transition.actionId}" deferred`
              : `preview action "${transition.actionId}" failed`),
        };
  };

  return {
    profileId,
    loader: withResponseLoader(),
    withResponseLoader,
    authorize,
    actionOutcome,
    executeTransition,
  };
}

export interface UnfiledWalkProfileOptions {
  /** Destination profile key to populate cleanly (defaults to `'walk'`). */
  readonly profileId?: string;
  /**
   * Source profile whose authorization, host source fixtures, and (when excluding specific
   * target Definition URLs) prerequisite filings/decisions are retained.
   * Defaults to `'fresh'` when clearing all filings, or the richest profile (most accepted
   * decisions, tie-broken by decisions then filings) when excluding target Definition URL(s).
   */
  readonly baseProfileId?: string;
  /** Optional Definition URL(s) to keep unfiled while preserving prerequisite filings/decisions. */
  readonly excludeDefinitionUrls?: readonly string[];
  /** Optional resolved bundle paired with `routePath` to derive `excludeDefinitionUrls` from the route's `definition-form` slot(s). */
  readonly bundle?: ResolvedBundle;
  /** Optional app route path (e.g. `'/plans/2025/2026?slot=form'` or `'#/plans/2025/2026?slot=form'`). */
  readonly routePath?: string;
}

interface WalkProfileShape {
  authorization?: unknown;
  sources?: unknown[];
  filings?: unknown[];
  decisions?: unknown[];
  drafts?: unknown[];
}

interface SeededWalkDraft {
  readonly definitionUrl: string;
  readonly definitionVersion?: string;
  readonly subject: { readonly type: string; readonly keys: Record<string, string | number> };
  readonly data: Record<string, never>;
}

function resolveRouteWalkTargets(
  bundle: ResolvedBundle,
  routePath: string,
): { readonly definitionUrls: string[]; readonly mintedDrafts: SeededWalkDraft[] } {
  const trimmed = routePath.trim().replace(/^#/, '');
  const queryAt = trimmed.indexOf('?');
  const pathname = queryAt >= 0 ? trimmed.slice(0, queryAt) : trimmed;
  const search = queryAt >= 0 ? trimmed.slice(queryAt + 1) : '';
  if (!pathname.startsWith('/')) {
    return { definitionUrls: [], mintedDrafts: [] };
  }
  const app = composeSurfaceApp(bundle.surfaces, {
    ...(bundle.entrySurface === undefined ? {} : { entrySurface: bundle.entrySurface }),
  });
  const matched = matchRoute(app, pathname);
  if (!matched.match) {
    return { definitionUrls: [], mintedDrafts: [] };
  }
  const requestedSlot = new URLSearchParams(search).get('slot');
  const formSlots = matched.match.handle.route.slots.filter(
    (slot): slot is typeof slot & { binding: { definitionRef: string; subjectKeys?: unknown } } =>
      slot.slotType === 'definition-form' &&
      isRecord(slot.binding) &&
      typeof slot.binding.definitionRef === 'string',
  );
  const exactSlot = requestedSlot
    ? formSlots.filter((slot) => slot.id === requestedSlot)
    : [];
  const selectedSlots = exactSlot.length > 0 ? exactSlot : formSlots;
  const definitionUrls = selectedSlots.map((slot) => slot.binding.definitionRef);
  const mintedDrafts: SeededWalkDraft[] = [];
  const seenDraftKeys = new Set<string>();
  const routeParams = matched.match.params;

  for (const slot of selectedSlots) {
    const definition = bundle.definitions.get(slot.binding.definitionRef);
    const subject = definition?.subject;
    if (!subject || !isRecord(subject.keys)) continue;
    const entries = Object.entries(subject.keys);
    if (!entries.some(([, field]) => isRecord(field) && field.minted === true)) continue;

    const subjectKeyMap = isRecord(slot.binding.subjectKeys) ? slot.binding.subjectKeys : undefined;
    const keys: Record<string, string | number> = {};
    let valid = true;
    for (const [keyName, keyField] of entries) {
      const paramName =
        subjectKeyMap && typeof subjectKeyMap[keyName] === 'string'
          ? subjectKeyMap[keyName]
          : keyName;
      const raw = routeParams[paramName];
      if (typeof raw !== 'string' || raw.length === 0) {
        valid = false;
        break;
      }
      if (isRecord(keyField) && keyField.dataType === 'integer') {
        if (!/^-?[0-9]+$/u.test(raw)) {
          valid = false;
          break;
        }
        const parsed = Number.parseInt(raw, 10);
        if (!Number.isSafeInteger(parsed)) {
          valid = false;
          break;
        }
        keys[keyName] = parsed;
      } else {
        keys[keyName] = raw;
      }
    }
    if (!valid) continue;
    const dedupKey = `${definition.url}\0${JSON.stringify(keys)}`;
    if (seenDraftKeys.has(dedupKey)) continue;
    seenDraftKeys.add(dedupKey);
    mintedDrafts.push({
      definitionUrl: definition.url,
      ...(definition.version ? { definitionVersion: definition.version } : {}),
      subject: { type: subject.type, keys },
      data: {},
    });
  }

  return { definitionUrls, mintedDrafts };
}

function profileScore(profile: WalkProfileShape): readonly [number, number, number] {
  const decisions = Array.isArray(profile.decisions) ? profile.decisions : [];
  let acceptedCount = 0;
  for (const entry of decisions) {
    if (
      isRecord(entry) &&
      isRecord(entry.decision) &&
      entry.decision.status === 'decided' &&
      entry.decision.review === 'accepted'
    ) {
      acceptedCount += 1;
    }
  }
  const filingsCount = Array.isArray(profile.filings) ? profile.filings.length : 0;
  return [acceptedCount, decisions.length, filingsCount];
}

function selectRichestProfile(
  profiles: Record<string, WalkProfileShape>,
): WalkProfileShape | undefined {
  let bestProfile: WalkProfileShape | undefined;
  let bestScore: readonly [number, number, number] = [-1, -1, -1];
  for (const profile of Object.values(profiles)) {
    const score = profileScore(profile);
    if (
      score[0] > bestScore[0] ||
      (score[0] === bestScore[0] &&
        (score[1] > bestScore[1] || (score[1] === bestScore[1] && score[2] > bestScore[2])))
    ) {
      bestScore = score;
      bestProfile = profile;
    }
  }
  return bestProfile;
}

function parseFilingIdentity(
  entry: unknown,
): { readonly id?: string; readonly definitionUrl?: string } | undefined {
  if (!isRecord(entry) || typeof entry.responseJson !== 'string') {
    return undefined;
  }
  try {
    const parsed = JSON.parse(entry.responseJson) as unknown;
    if (!isRecord(parsed)) {
      return undefined;
    }
    return {
      ...(typeof parsed.id === 'string' ? { id: parsed.id } : {}),
      ...(typeof parsed.definitionUrl === 'string' ? { definitionUrl: parsed.definitionUrl } : {}),
    };
  } catch {
    return undefined;
  }
}

/**
 * Clones a preview scenario and adds an unfiled walk profile that preserves host
 * authorization and source fixtures from `baseProfileId` while keeping target
 * Definition(s) unfiled (retaining prerequisite filings/decisions when excluding
 * specific Definition URL(s) or route slots, or clearing all filings otherwise).
 */
export function withUnfiledWalkProfile(
  scenario: unknown,
  options: UnfiledWalkProfileOptions = {},
): unknown {
  const clone = structuredClone(scenario);
  if (typeof clone !== 'object' || clone === null || Array.isArray(clone)) {
    return clone;
  }
  const record = clone as {
    defaultProfile?: string;
    profiles?: Record<string, WalkProfileShape>;
  };
  const profiles = record.profiles;
  if (typeof profiles !== 'object' || profiles === null || Array.isArray(profiles)) {
    return clone;
  }
  const targetProfileId = options.profileId ?? 'walk';
  const routeTargets =
    options.bundle && options.routePath
      ? resolveRouteWalkTargets(options.bundle, options.routePath)
      : { definitionUrls: [], mintedDrafts: [] };
  const excludedUrls = new Set<string>([
    ...(options.excludeDefinitionUrls ?? []),
    ...routeTargets.definitionUrls,
  ]);

  const baseFromOption =
    options.baseProfileId && Object.hasOwn(profiles, options.baseProfileId)
      ? profiles[options.baseProfileId]
      : undefined;

  if (excludedUrls.size === 0) {
    const baseProfileId = options.baseProfileId ?? 'fresh';
    const base =
      (Object.hasOwn(profiles, baseProfileId) ? profiles[baseProfileId] : undefined) ??
      (record.defaultProfile && Object.hasOwn(profiles, record.defaultProfile)
        ? profiles[record.defaultProfile]
        : undefined) ??
      Object.values(profiles)[0];
    profiles[targetProfileId] = {
      authorization: base?.authorization ?? { default: 'authorized' },
      sources: Array.isArray(base?.sources) ? base.sources : [],
      filings: [],
      decisions: [],
      ...(routeTargets.mintedDrafts.length > 0 ? { drafts: routeTargets.mintedDrafts } : {}),
    };
    return clone;
  }

  const base =
    baseFromOption ??
    selectRichestProfile(profiles) ??
    (record.defaultProfile && Object.hasOwn(profiles, record.defaultProfile)
      ? profiles[record.defaultProfile]
      : undefined) ??
    Object.values(profiles)[0];

  const retainedFilings: unknown[] = [];
  const retainedResponseIds = new Set<string>();
  for (const entry of Array.isArray(base?.filings) ? base.filings : []) {
    const identity = parseFilingIdentity(entry);
    if (identity?.definitionUrl && excludedUrls.has(identity.definitionUrl)) {
      continue;
    }
    retainedFilings.push(entry);
    if (identity?.id) {
      retainedResponseIds.add(identity.id);
    }
  }

  const retainedDecisions = (Array.isArray(base?.decisions) ? base.decisions : []).filter(
    (entry) =>
      isRecord(entry) &&
      typeof entry.responseId === 'string' &&
      retainedResponseIds.has(entry.responseId),
  );

  profiles[targetProfileId] = {
    authorization: base?.authorization ?? { default: 'authorized' },
    sources: Array.isArray(base?.sources) ? base.sources : [],
    filings: retainedFilings,
    decisions: retainedDecisions,
    ...(routeTargets.mintedDrafts.length > 0 ? { drafts: routeTargets.mintedDrafts } : {}),
  };
  return clone;
}
