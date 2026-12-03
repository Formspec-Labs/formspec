/**
 * @filedesc Fail-closed App Graph and JSON Schema tests for Surface 0.4
 * interactive workflow experience-unit bindings and standard workflow widgets.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import {
  SURFACE_EXPERIENCE_UNIT_CODES,
  validateAppGraph,
  type ResolvedArtifactHandle,
} from '../src/index.js';

const REPO_ROOT = resolve(fileURLToPath(new URL('../../..', import.meta.url)));

function loadSchema(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(resolve(REPO_ROOT, 'schemas', name), 'utf8')) as Record<string, unknown>;
}

function createSurfaceSchemaValidator() {
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);
  const schemasDir = resolve(REPO_ROOT, 'schemas');
  let surfaceSchemaId = '';
  for (const file of readdirSync(schemasDir)) {
    if (!file.endsWith('.schema.json')) continue;
    const schema = loadSchema(file);
    ajv.addSchema(schema);
    if (file === 'surface.schema.json') {
      surfaceSchemaId = String(schema.$id);
    }
  }
  return ajv.getSchema(surfaceSchemaId)!;
}

function handle(
  slot: string,
  artifactKind: string,
  document: unknown,
  url = `https://example.test/${slot}`,
): ResolvedArtifactHandle {
  return {
    slot,
    artifactKind,
    status: 'loaded',
    source: `memory://${slot}`,
    ref: { url, version: '1.0.0' },
    document,
  };
}

function baseExperience(units: unknown[]) {
  return {
    $formspecExperience: '1.0',
    version: '1.0.0',
    units,
  };
}

function baseResponseActions(
  actions: unknown[],
  options: { scope?: 'app' | 'response'; targetDefinition?: { url: string; version: string } } = { scope: 'app' },
) {
  return {
    $formspecResponseActions: '1.0',
    ...(options.scope ? { scope: options.scope } : {}),
    ...(options.targetDefinition ? { targetDefinition: options.targetDefinition } : {}),
    actions,
  };
}

describe('Surface 0.4 ExperienceUnitBinding schema', () => {
  const validateSurface = createSurfaceSchemaValidator();

  function surfaceDoc(version: '0.2' | '0.3' | '0.4', binding: Record<string, unknown>) {
    return {
      $formspecSurface: version,
      id: 'workflow-app',
      entry: 'review',
      routes: [
        {
          id: 'review',
          path: '/review',
          title: 'Review queue',
          routeClass: 'operation',
          slots: [
            { id: 'unit', slotType: 'experience-unit', binding },
            {
              id: 'queue',
              slotType: 'module-widget',
              binding: { moduleId: 'x-workflows', widgetName: 'ReviewQueue' },
            },
          ],
        },
      ],
    };
  }

  it('accepts interactive-workflow with implementedBy on Surface 0.4', () => {
    const ok = validateSurface(
      surfaceDoc('0.4', {
        unitRef: 'review-submissions',
        role: 'interactive-workflow',
        implementedBy: ['queue'],
      }),
    );
    expect(ok, JSON.stringify(validateSurface.errors)).toBe(true);
  });

  it('rejects interactive-workflow without implementedBy on Surface 0.4', () => {
    const ok = validateSurface(
      surfaceDoc('0.4', {
        unitRef: 'review-submissions',
        role: 'interactive-workflow',
      }),
    );
    expect(ok).toBe(false);
  });

  it('rejects implementedBy on rationale role or omitted role', () => {
    expect(
      validateSurface(
        surfaceDoc('0.4', {
          unitRef: 'review-submissions',
          role: 'rationale',
          implementedBy: ['queue'],
        }),
      ),
    ).toBe(false);
    expect(
      validateSurface(
        surfaceDoc('0.4', {
          unitRef: 'review-submissions',
          implementedBy: ['queue'],
        }),
      ),
    ).toBe(false);
  });

  it('refuses role and implementedBy on Surface 0.2 and 0.3', () => {
    for (const version of ['0.2', '0.3'] as const) {
      expect(
        validateSurface(
          surfaceDoc(version, {
            unitRef: 'review-submissions',
            role: 'rationale',
          }),
        ),
      ).toBe(false);
      expect(
        validateSurface(
          surfaceDoc(version, {
            unitRef: 'review-submissions',
            role: 'interactive-workflow',
            implementedBy: ['queue'],
          }),
        ),
      ).toBe(false);
    }
  });
});

describe('App Graph experience-unit interactive workflow fail-closed diagnostics', () => {
  const manifest = handle('manifest', 'appManifest', { $formspecApp: '1.0' });
  const responseActions = handle(
    'actions',
    'responseActions',
    baseResponseActions([
      {
        id: 'approve-record',
        label: { literal: 'Approve' },
        effect: { kind: 'mutation' },
      },
      {
        id: 'return-record',
        label: { literal: 'Return for revision' },
        effect: { kind: 'mutation' },
      },
    ]),
  );
  const intakeResponseActions = handle(
    'intake-actions',
    'responseActions',
    baseResponseActions(
      [
        {
          id: 'submit-intake',
          label: { literal: 'Submit intake' },
          effect: { kind: 'mutation' },
        },
      ],
      {
        scope: 'response',
        targetDefinition: { url: 'https://example.test/def/intake', version: '1.0.0' },
      },
    ),
  );

  it('emits APP-GRAPH-SURFACE-EXPERIENCE-UNIT-WORKFLOW-UNBOUND for a lone experience-unit with actionRefs', () => {
    const report = validateAppGraph({
      manifest,
      artifacts: {
        experiences: [
          handle(
            'experience',
            'experience',
            baseExperience([
              {
                id: 'review-queue',
                kind: 'review',
                title: 'Review submissions',
                actionRefs: [{ id: 'approve-record' }, { id: 'return-record' }],
              },
            ]),
          ),
        ],
        responseActions: [responseActions],
        surfaces: [
          handle('surface', 'surface', {
            $formspecSurface: '0.4',
            id: 'ops',
            entry: 'review',
            routes: [
              {
                id: 'review',
                path: '/review',
                title: 'Review',
                routeClass: 'operation',
                slots: [
                  {
                    id: 'unit',
                    slotType: 'experience-unit',
                    binding: { unitRef: 'review-queue' },
                  },
                ],
              },
            ],
          }),
        ],
      },
      schemaValidators: () => ({ ok: true }),
    });

    const workflowDiags = report.diagnostics.filter(
      (diag) => diag.code === SURFACE_EXPERIENCE_UNIT_CODES.workflowUnbound,
    );
    expect(report.ok).toBe(false);
    expect(workflowDiags).toHaveLength(1);
    expect(workflowDiags[0]?.details).toMatchObject({
      reason: 'experience-unit-actions-unbound',
      unboundActionRefs: ['approve-record', 'return-record'],
    });
  });

  it('rejects interactive-workflow when implementedBy targets a non-interactive slot, self, or missing slot', () => {
    const report = validateAppGraph({
      manifest,
      artifacts: {
        experiences: [
          handle(
            'experience',
            'experience',
            baseExperience([
              {
                id: 'review-queue',
                kind: 'review',
                title: 'Review submissions',
                actionRefs: [{ id: 'approve-record' }],
              },
            ]),
          ),
        ],
        responseActions: [responseActions],
        surfaces: [
          handle('surface', 'surface', {
            $formspecSurface: '0.4',
            id: 'ops',
            entry: 'review',
            routes: [
              {
                id: 'review',
                path: '/review',
                title: 'Review',
                routeClass: 'operation',
                slots: [
                  {
                    id: 'intro',
                    slotType: 'static-content',
                    binding: { kind: 'paragraph', content: 'Read-only copy' },
                  },
                  {
                    id: 'unit',
                    slotType: 'experience-unit',
                    binding: {
                      unitRef: 'review-queue',
                      role: 'interactive-workflow',
                      implementedBy: ['unit', 'intro', 'missing-slot'],
                    },
                  },
                ],
              },
            ],
          }),
        ],
      },
      schemaValidators: () => ({ ok: true }),
    });

    const workflowDiags = report.diagnostics.filter(
      (diag) => diag.code === SURFACE_EXPERIENCE_UNIT_CODES.workflowUnbound,
    );
    expect(workflowDiags).toHaveLength(1);
    expect(workflowDiags[0]?.details).toMatchObject({
      reason: 'implemented-by-unresolved',
      missingSlots: ['missing-slot'],
      nonInteractiveSlots: ['unit', 'intro'],
    });

    const nonInteractiveOnly = validateAppGraph({
      manifest,
      artifacts: {
        experiences: [
          handle(
            'experience',
            'experience',
            baseExperience([
              {
                id: 'review-queue',
                kind: 'review',
                title: 'Review submissions',
                actionRefs: [{ id: 'approve-record' }],
              },
            ]),
          ),
        ],
        responseActions: [responseActions],
        surfaces: [
          handle('surface', 'surface', {
            $formspecSurface: '0.4',
            id: 'ops',
            entry: 'review',
            routes: [
              {
                id: 'review',
                path: '/review',
                title: 'Review',
                routeClass: 'operation',
                slots: [
                  {
                    id: 'intro',
                    slotType: 'static-content',
                    binding: { kind: 'paragraph', content: 'Read-only copy' },
                  },
                  {
                    id: 'unit',
                    slotType: 'experience-unit',
                    binding: {
                      unitRef: 'review-queue',
                      role: 'interactive-workflow',
                      implementedBy: ['intro'],
                    },
                  },
                ],
              },
            ],
          }),
        ],
      },
      schemaValidators: () => ({ ok: true }),
    });
    const nonInteractiveDiags = nonInteractiveOnly.diagnostics.filter(
      (diag) => diag.code === SURFACE_EXPERIENCE_UNIT_CODES.workflowUnbound,
    );
    expect(nonInteractiveDiags).toHaveLength(1);
    expect(nonInteractiveDiags[0]?.details).toMatchObject({
      reason: 'implemented-by-not-interactive',
      nonInteractiveSlots: ['intro'],
    });
  });

  it('passes when interactive-workflow implementedBy binds all unit actionRefs through a sibling module-widget', () => {
    const report = validateAppGraph({
      manifest,
      artifacts: {
        experiences: [
          handle(
            'experience',
            'experience',
            baseExperience([
              {
                id: 'review-queue',
                kind: 'review',
                title: 'Review submissions',
                actionRefs: [{ id: 'approve-record' }, { id: 'return-record' }],
              },
            ]),
          ),
        ],
        responseActions: [responseActions],
        surfaces: [
          handle('surface', 'surface', {
            $formspecSurface: '0.4',
            id: 'ops',
            entry: 'review',
            routes: [
              {
                id: 'review',
                path: '/review',
                title: 'Review',
                routeClass: 'operation',
                slots: [
                  {
                    id: 'unit',
                    slotType: 'experience-unit',
                    binding: {
                      unitRef: 'review-queue',
                      role: 'interactive-workflow',
                      implementedBy: ['queue'],
                    },
                  },
                  {
                    id: 'queue',
                    slotType: 'module-widget',
                    binding: {
                      moduleId: 'x-workflows',
                      widgetName: 'ReviewQueue',
                      actionBindings: {
                        approve: { actionRef: 'approve-record' },
                        return: { actionRef: 'return-record' },
                      },
                    },
                  },
                ],
              },
            ],
          }),
        ],
      },
      schemaValidators: () => ({ ok: true }),
    });

    const workflowDiags = report.diagnostics.filter(
      (diag) => diag.code === SURFACE_EXPERIENCE_UNIT_CODES.workflowUnbound,
    );
    expect(workflowDiags).toEqual([]);
  });

  it('fails closed when implementedBy binds only a subset of unit actionRefs', () => {
    const report = validateAppGraph({
      manifest,
      artifacts: {
        experiences: [
          handle(
            'experience',
            'experience',
            baseExperience([
              {
                id: 'review-queue',
                kind: 'review',
                title: 'Review submissions',
                actionRefs: [{ id: 'approve-record' }, { id: 'return-record' }],
              },
            ]),
          ),
        ],
        responseActions: [responseActions],
        surfaces: [
          handle('surface', 'surface', {
            $formspecSurface: '0.4',
            id: 'ops',
            entry: 'review',
            routes: [
              {
                id: 'review',
                path: '/review',
                title: 'Review',
                routeClass: 'operation',
                slots: [
                  {
                    id: 'unit',
                    slotType: 'experience-unit',
                    binding: {
                      unitRef: 'review-queue',
                      role: 'interactive-workflow',
                      implementedBy: ['queue'],
                    },
                  },
                  {
                    id: 'queue',
                    slotType: 'module-widget',
                    binding: {
                      moduleId: 'x-workflows',
                      widgetName: 'ReviewQueue',
                      actionBindings: {
                        approve: { actionRef: 'approve-record' },
                      },
                    },
                  },
                ],
              },
            ],
          }),
        ],
      },
      schemaValidators: () => ({ ok: true }),
    });

    const workflowDiags = report.diagnostics.filter(
      (diag) => diag.code === SURFACE_EXPERIENCE_UNIT_CODES.workflowUnbound,
    );
    expect(workflowDiags).toHaveLength(1);
    expect(workflowDiags[0]?.details).toMatchObject({
      unboundActionRefs: ['return-record'],
    });
  });

  it('accepts transitive embed-route slots and definition-form response action targets', () => {
    const report = validateAppGraph({
      manifest,
      artifacts: {
        definitions: [
          handle(
            'def-intake',
            'definition',
            { $formspec: '1.0', url: 'https://example.test/def/intake', items: [] },
            'https://example.test/def/intake',
          ),
        ],
        experiences: [
          handle(
            'experience',
            'experience',
            baseExperience([
              {
                id: 'intake-step',
                kind: 'data-entry',
                title: 'Complete intake',
                actionRefs: [{ id: 'submit-intake' }],
              },
            ]),
          ),
        ],
        responseActions: [responseActions, intakeResponseActions],
        surfaces: [
          handle('surface', 'surface', {
            $formspecSurface: '0.4',
            id: 'intake',
            entry: 'start',
            routes: [
              {
                id: 'start',
                path: '/start',
                title: 'Start',
                routeClass: 'intake',
                slots: [
                  {
                    id: 'unit',
                    slotType: 'experience-unit',
                    binding: {
                      unitRef: 'intake-step',
                      role: 'interactive-workflow',
                      implementedBy: ['embedded'],
                    },
                  },
                  {
                    id: 'embedded',
                    slotType: 'embed-route',
                    binding: { routeRef: 'intake-form-route' },
                  },
                ],
              },
              {
                id: 'intake-form-route',
                path: '/intake-form',
                title: 'Intake form',
                routeClass: 'intake',
                slots: [
                  {
                    id: 'form',
                    slotType: 'definition-form',
                    binding: { definitionRef: 'https://example.test/def/intake' },
                  },
                ],
              },
            ],
          }),
        ],
      },
      schemaValidators: () => ({ ok: true }),
    });

    const workflowDiags = report.diagnostics.filter(
      (diag) => diag.code === SURFACE_EXPERIENCE_UNIT_CODES.workflowUnbound,
    );
    expect(workflowDiags).toEqual([]);
  });

  it('keeps passive rationale experience-units without actionRefs clean', () => {
    const report = validateAppGraph({
      manifest,
      artifacts: {
        experiences: [
          handle(
            'experience',
            'experience',
            baseExperience([
              {
                id: 'explain-step',
                kind: 'review',
                title: 'Review rationale',
                needRefs: [{ id: 'verify-record' }],
              },
            ]),
          ),
        ],
        surfaces: [
          handle('surface', 'surface', {
            $formspecSurface: '0.4',
            id: 'ops',
            entry: 'review',
            routes: [
              {
                id: 'review',
                path: '/review',
                title: 'Review',
                routeClass: 'operation',
                slots: [
                  {
                    id: 'why',
                    slotType: 'experience-unit',
                    binding: { unitRef: 'explain-step' },
                  },
                ],
              },
            ],
          }),
        ],
      },
      schemaValidators: () => ({ ok: true }),
    });

    expect(
      report.diagnostics.filter((d) => d.code === SURFACE_EXPERIENCE_UNIT_CODES.workflowUnbound),
    ).toEqual([]);
  });
});
