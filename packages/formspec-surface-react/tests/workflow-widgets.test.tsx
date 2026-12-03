/**
 * @filedesc Fail-closed rendering tests for unbound interactive workflow
 * experience-units and the four standard domain-neutral workflow widgets:
 * ReviewQueue, DesignationConfirmation, EntityClosureGuard, AuthorizedExport.
 */
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  SURFACE_EXPERIENCE_UNIT_CODES,
  hostWidgetContractSet,
  validateAppGraph,
  type ResolvedArtifactHandle,
} from '@formspec-org/app-graph';
import {
  dereferenceBundleExport,
  type BundleExport,
  type DataSourceLoader,
} from '@formspec-org/surface';
import type {
  DataSourcesDocument,
  ExperienceDocument,
  RegistryDocument,
  ResponseActionsDocument,
  SurfaceDocument,
} from '@formspec-org/types';
import { SurfaceApp } from '../src/SurfaceApp.js';
import {
  AuthorizedExport,
  DesignationConfirmation,
  EntityClosureGuard,
  ReviewQueue,
  STARTER_WIDGETS,
  WORKFLOW_WIDGET_SHAPES,
  starterWidgetModule,
} from '../src/widgets/index.js';
import type { SurfaceWidgetAction, SurfaceWidgetProps } from '../src/widget-api.js';
import { render, textOf } from './render.js';

function clickEl(element: Element | null): void {
  if (!(element instanceof HTMLElement)) {
    throw new Error('Expected HTMLElement to click');
  }
  act(() => {
    element.click();
  });
}

async function clickAsync(element: Element | null): Promise<void> {
  if (!(element instanceof HTMLElement)) {
    throw new Error('Expected HTMLElement to click');
  }
  await act(async () => {
    element.click();
    await Promise.resolve();
  });
}

function setControlValue(
  element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  value: string,
): void {
  const proto =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : element instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  act(() => {
    descriptor?.set?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function makeAction(outputName: string, literal: string, actionRef = outputName): SurfaceWidgetAction {
  return {
    outputName,
    actionRef,
    scope: 'response',
    label: { literal },
    effectKind: 'mutation',
  };
}

function makeWidgetProps(
  overrides: Partial<SurfaceWidgetProps> = {},
): SurfaceWidgetProps {
  return {
    slotId: 'workflow-slot',
    widgetName: 'ReviewQueue',
    config: {},
    data: {},
    actions: [],
    emitAction: vi.fn(),
    headingLevel: 2,
    admitsTenantTheme: true,
    ...overrides,
  };
}

describe('experience-unit fail-closed rendering in customer mode', () => {
  const experience = {
    $formspecExperience: '1.0',
    version: '1.0.0',
    units: [
      {
        id: 'review-unit',
        kind: 'review',
        title: 'Approve or return submissions',
        actionRefs: [{ id: 'approve-record' }],
      },
      {
        id: 'rationale-unit',
        kind: 'review',
        title: 'Internal rationale only',
        needRefs: [{ id: 'audit-trail' }],
      },
    ],
  } as unknown as ExperienceDocument;

  const responseActions = {
    $formspecResponseActions: '1.0',
    scope: 'app',
    actions: [
      {
        id: 'approve-record',
        label: { literal: 'Approve' },
        effect: { kind: 'mutation' },
      },
    ],
  } as unknown as ResponseActionsDocument;

  const dataSources = {
    $formspecDataSources: '1.0',
    id: 'datasources:ops',
    version: '1.0.0',
    sources: [
      {
        id: 'pending-items',
        kind: 'query',
        owner: 'host',
        scope: 'app',
        availability: { level: 'app' },
        schema: {
          type: 'array',
          items: { type: 'object' },
        },
        runtime: {
          delivery: 'snapshot',
          cache: { mode: 'snapshot' },
          authorizationBoundary: 'host',
          failureMode: 'block-render',
          provenance: {
            kind: 'query',
            source: 'https://api.example.test/pending-items',
          },
        },
      },
    ],
  } as unknown as DataSourcesDocument;

  const registry = {
    $formspecRegistry: '1.1',
    publisher: { name: 'Platform' },
    published: '2026-10-07T12:00:00Z',
    entries: [
      {
        name: 'x-workflows',
        category: 'module',
        version: '0.1.0',
        status: 'stable',
        description: 'Workflow module',
        compatibility: { formspecVersion: '>=1.0.0 <2.0.0' },
        contributes: ['x-review-queue'],
      },
      {
        name: 'x-review-queue',
        category: 'widget',
        version: '0.1.0',
        status: 'stable',
        description: 'Review queue widget',
        compatibility: { formspecVersion: '>=1.0.0 <2.0.0' },
        widgetShape: WORKFLOW_WIDGET_SHAPES[0],
      },
    ],
  } as unknown as RegistryDocument;

  it('renders an explicit unavailable notice instead of null for an unbound interactive experience-unit', () => {
    const surface = {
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
              id: 'unbound-workflow',
              slotType: 'experience-unit',
              binding: { unitRef: 'review-unit' },
            },
          ],
        },
      ],
    } as unknown as SurfaceDocument;

    const bundle: BundleExport = {
      manifest: {
        $formspecBundle: '2.0',
        surfaces: [{ url: 'surface:ops' }],
        experiences: [{ url: 'experience:ops' }],
        responseActionDocuments: [{ url: 'actions:ops' }],
      },
      documents: {
        'surface:ops': surface,
        'experience:ops': experience,
        'actions:ops': responseActions,
      },
    };

    const container = render(
      <SurfaceApp
        bundle={dereferenceBundleExport(bundle)}
        location="/review"
        onNavigate={() => {}}
        setDocumentTitle={false}
      />,
    );

    const slotEl = container.querySelector('[data-slot="unbound-workflow"]');
    expect(slotEl).not.toBeNull();
    expect(slotEl?.getAttribute('data-workflow-status')).toBe('unbound');
    expect(container.querySelector('.fs-surface-unavailable')).not.toBeNull();
  });

  it('stays silent for a bound interactive-workflow experience-unit while mounting its sibling ReviewQueue widget', async () => {
    const surface = {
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
              id: 'bound-workflow',
              slotType: 'experience-unit',
              binding: {
                unitRef: 'review-unit',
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
                config: {
                  heading: 'Pending reviews',
                  columns: [{ id: 'title', key: 'title', label: 'Record' }],
                  rowActions: [{ id: 'approve', outputName: 'approve' }],
                },
                dataBindings: {
                  items: {
                    catalogRef: 'datasources:ops',
                    sourceRef: 'pending-items',
                  },
                },
                actionBindings: {
                  approve: { actionRef: 'approve-record' },
                },
              },
            },
          ],
        },
      ],
    } as unknown as SurfaceDocument;

    const bundle: BundleExport = {
      manifest: {
        $formspecBundle: '2.0',
        surfaces: [{ url: 'surface:ops' }],
        experiences: [{ url: 'experience:ops' }],
        responseActionDocuments: [{ url: 'actions:ops' }],
        dataSources: [{ url: 'datasources:ops' }],
        registries: [{ url: 'registry:ops' }],
      },
      documents: {
        'surface:ops': surface,
        'experience:ops': experience,
        'actions:ops': responseActions,
        'datasources:ops': dataSources,
        'registry:ops': registry,
      },
    };

    const dataSourceLoader: DataSourceLoader = () => ({
      status: 'loaded',
      freshness: 'fresh',
      value: [{ id: 'rec-1', title: 'Submission A', status: 'submitted' }],
    });

    const diags: unknown[] = [];
    const container = render(
      <SurfaceApp
        bundle={dereferenceBundleExport(bundle)}
        location="/review"
        onNavigate={() => {}}
        onDiagnostics={(entries) => diags.push(...entries)}
        setDocumentTitle={false}
        widgetModules={[starterWidgetModule('x-workflows')]}
        dataSourceLoader={dataSourceLoader}
        authorizeDataSource={() => ({ status: 'authorized' })}
        validateDataSourcePayload={() => ({ valid: true })}
      />,
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(diags).toEqual([]);
    expect(container.querySelector('[data-slot="bound-workflow"]')).toBeNull();
    expect(container.querySelector('[data-widget="review-queue"]')).not.toBeNull();
    expect(container.querySelector('.fs-surface-unavailable')).toBeNull();
  });
});

describe('ReviewQueue widget contract', () => {
  it('registers bare and x- names in STARTER_WIDGETS and starterWidgetModule', () => {
    expect(STARTER_WIDGETS.ReviewQueue).toBe(ReviewQueue);
    expect(STARTER_WIDGETS['x-review-queue']).toBe(ReviewQueue);
    expect(STARTER_WIDGETS.DesignationConfirmation).toBe(DesignationConfirmation);
    expect(STARTER_WIDGETS['x-designation-confirmation']).toBe(DesignationConfirmation);
    expect(STARTER_WIDGETS.EntityClosureGuard).toBe(EntityClosureGuard);
    expect(STARTER_WIDGETS['x-entity-closure-guard']).toBe(EntityClosureGuard);
    expect(STARTER_WIDGETS.AuthorizedExport).toBe(AuthorizedExport);
    expect(STARTER_WIDGETS['x-authorized-export']).toBe(AuthorizedExport);

    const mod = starterWidgetModule('x-workflows');
    expect(mod.contracts?.ReviewQueue?.deliveryContractId).toBe(WORKFLOW_WIDGET_SHAPES[0].deliveryContractId);
    expect(mod.contracts?.DesignationConfirmation?.deliveryContractId).toBe(WORKFLOW_WIDGET_SHAPES[1].deliveryContractId);
    expect(mod.contracts?.EntityClosureGuard?.deliveryContractId).toBe(WORKFLOW_WIDGET_SHAPES[2].deliveryContractId);
    expect(mod.contracts?.AuthorizedExport?.deliveryContractId).toBe(WORKFLOW_WIDGET_SHAPES[3].deliveryContractId);
  });

  it('filters by status, requires non-blank comment on return, and gates destructive actions on confirmation', async () => {
    const emitAction = vi.fn(() => ({
      invocationId: 'inv-1',
      completion: Promise.resolve({ status: 'completed' as const }),
    }));
    const container = render(
      <ReviewQueue
        {...makeWidgetProps({
          emitAction,
          config: {
            heading: 'Review Queue',
            columns: [
              { id: 'title', key: 'title', label: 'Submission' },
              { id: 'status', key: 'status', label: 'Status' },
            ],
            statuses: [
              { value: 'submitted', label: 'Submitted' },
              { value: 'approved', label: 'Approved' },
            ],
            rowActions: [
              {
                id: 'approve',
                outputName: 'approve',
                allowedStatuses: ['submitted'],
                payload: { recordId: { path: 'id' } },
                confirmation: {
                  heading: 'Approve submission',
                  body: 'Confirm acceptance of this submission.',
                  confirmLabel: 'Confirm approval',
                  cancelLabel: 'Keep pending',
                },
                successMessage: 'Submission approved.',
              },
              {
                id: 'return',
                outputName: 'return',
                allowedStatuses: ['submitted'],
                requireComment: true,
                commentField: 'rationale',
                payload: { recordId: { path: 'id' } },
                successMessage: 'Submission returned.',
              },
              {
                id: 'reopen',
                outputName: 'reopen',
                allowedStatuses: ['approved'],
                payload: { recordId: { path: 'id' } },
              },
            ],
          },
          data: {
            items: [
              { id: 'rec-1', title: 'Quarter 1 filing', status: 'submitted' },
              { id: 'rec-2', title: 'Quarter 2 filing', status: 'approved' },
            ],
          },
          actions: [
            makeAction('approve', 'Approve'),
            makeAction('return', 'Return'),
            makeAction('reopen', 'Reopen'),
          ],
        })}
      />,
    );

    expect(container.querySelectorAll('tbody tr')).toHaveLength(2);

    // Filter to submitted rows only.
    const submittedFilter = [...container.querySelectorAll('.fs-workflow-review-queue__filters button')]
      .find((btn) => textOf(btn) === 'Submitted')!;
    clickEl(submittedFilter);
    expect(container.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(container.querySelector('[data-action-output="reopen"]')).toBeNull();

    // Return requires a non-blank comment before enabling submit.
    clickEl(container.querySelector('[data-action-output="return"]'));
    const confirmBtn = container.querySelector('[data-workflow-confirm="true"]') as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);
    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    setControlValue(textarea, '   ');
    expect(confirmBtn.disabled).toBe(true);
    setControlValue(textarea, 'Missing supporting schedule');
    expect(confirmBtn.disabled).toBe(false);
    await clickAsync(confirmBtn);
    expect(emitAction).toHaveBeenCalledWith('return', {
      recordId: 'rec-1',
      rationale: 'Missing supporting schedule',
    });

    // Approve opens confirmation; cancel emits nothing, confirm emits once.
    emitAction.mockClear();
    clickEl(container.querySelector('[data-action-output="approve"]'));
    expect(emitAction).not.toHaveBeenCalled();
    clickEl(container.querySelector('[data-workflow-cancel="true"]'));
    expect(emitAction).not.toHaveBeenCalled();
    expect(container.querySelector('[data-workflow-confirmation="open"]')).toBeNull();

    clickEl(container.querySelector('[data-action-output="approve"]'));
    await clickAsync(container.querySelector('[data-workflow-confirm="true"]'));
    expect(emitAction).toHaveBeenCalledTimes(1);
    expect(emitAction).toHaveBeenCalledWith('approve', { recordId: 'rec-1' });
  });
});

describe('DesignationConfirmation widget contract', () => {
  it('blocks confirmation until explicitly acknowledged, reflects theme refusal, and enforces decline note', async () => {
    const emitAction = vi.fn(() => ({
      invocationId: 'inv-des',
      completion: Promise.resolve({ status: 'completed' as const }),
    }));
    const container = render(
      <DesignationConfirmation
        {...makeWidgetProps({
          widgetName: 'DesignationConfirmation',
          admitsTenantTheme: false,
          emitAction,
          config: {
            heading: 'Confirm Official Designation',
            statement: 'I confirm that the designated authority record below is accurate.',
            acknowledgementLabel: 'I have reviewed and confirm this designation.',
            summaryFields: [
              { id: 'name', label: 'Designee', path: 'designeeName' },
              { id: 'role', label: 'Role', path: 'designeeRole' },
            ],
            requireNoteOnDecline: true,
            noteLabel: 'Decline explanation',
            successMessage: 'Designation recorded.',
          },
          data: {
            designation: {
              subjectId: 'des-42',
              designeeName: 'Alex Rivera',
              designeeRole: 'Authorized Signatory',
              authorityVerified: true,
              status: 'pending',
            },
            actor: { id: 'actor-9', displayName: 'Jordan Lee' },
          },
          actions: [
            makeAction('confirm', 'Confirm designation'),
            makeAction('decline', 'Decline designation'),
          ],
        })}
      />,
    );

    const root = container.querySelector('[data-widget="designation-confirmation"]');
    expect(root?.getAttribute('data-tenant-theme')).toBe('refused');
    const checkbox = container.querySelector('input[type="checkbox"]') as HTMLInputElement;
    const confirmBtn = container.querySelector('[data-action-output="confirm"]') as HTMLButtonElement;
    const declineBtn = container.querySelector('[data-action-output="decline"]') as HTMLButtonElement;

    // Never pre-checked; confirm disabled until checked; decline disabled until note provided.
    expect(checkbox.checked).toBe(false);
    expect(confirmBtn.disabled).toBe(true);
    expect(declineBtn.disabled).toBe(true);

    clickEl(checkbox);
    expect(confirmBtn.disabled).toBe(false);
    await clickAsync(confirmBtn);
    expect(emitAction).toHaveBeenCalledWith('confirm', {
      subjectId: 'des-42',
      actorId: 'actor-9',
      acknowledged: true,
    });

    // Decline with note.
    emitAction.mockClear();
    const note = container.querySelector('textarea') as HTMLTextAreaElement;
    setControlValue(note, 'Authority letter expired');
    expect(declineBtn.disabled).toBe(false);
    await clickAsync(declineBtn);
    expect(emitAction).toHaveBeenCalledWith('decline', {
      subjectId: 'des-42',
      actorId: 'actor-9',
      note: 'Authority letter expired',
    });
  });

  it('fails closed and withholds actions when authority is unverified or revoked', () => {
    const container = render(
      <DesignationConfirmation
        {...makeWidgetProps({
          widgetName: 'DesignationConfirmation',
          config: {
            heading: 'Confirm Official Designation',
            statement: 'Confirm designation.',
            acknowledgementLabel: 'I confirm.',
            unavailableMessage: 'Authority record is not verified.',
          },
          data: {
            designation: {
              subjectId: 'des-43',
              authorityVerified: false,
              status: 'revoked',
            },
            actor: { id: 'actor-9' },
          },
          actions: [makeAction('confirm', 'Confirm'), makeAction('decline', 'Decline')],
        })}
      />,
    );

    expect(container.querySelector('[data-designation-status="blocked"]')).not.toBeNull();
    expect(container.querySelector('[data-action-output="confirm"]')).toBeNull();
    expect(container.querySelector('[data-action-output="decline"]')).toBeNull();
    expect(container.textContent).toContain('Authority record is not verified.');
  });
});

describe('EntityClosureGuard widget contract', () => {
  const baseConfig = {
    heading: 'Close or Remove Entity',
    referencedGuardMessage: 'Referenced records cannot be removed; record a closure date instead.',
    closedOnLabel: 'Closure date',
    closeConfirmation: {
      heading: 'Confirm entity closure',
      body: 'Closing marks this entity inactive on the selected date.',
      confirmLabel: 'Confirm closure',
      cancelLabel: 'Cancel',
    },
    removeConfirmation: {
      heading: 'Confirm permanent removal',
      body: 'Permanent removal cannot be undone.',
      confirmLabel: 'Remove permanently',
      cancelLabel: 'Cancel',
    },
  };

  it('fails closed when referenceCount is missing, negative, or non-integer', () => {
    for (const badCount of [undefined, -1, 1.5, Number.NaN]) {
      const container = render(
        <EntityClosureGuard
          {...makeWidgetProps({
            widgetName: 'EntityClosureGuard',
            config: baseConfig,
            data: { entity: { id: 'ent-1', name: 'North Unit', referenceCount: badCount } },
            actions: [makeAction('close', 'Close entity'), makeAction('remove', 'Remove entity')],
          })}
        />,
      );
      expect(container.querySelector('[data-guard-state="unavailable"]')).not.toBeNull();
      expect(container.querySelector('[data-action-output="close"]')).toBeNull();
      expect(container.querySelector('[data-action-output="remove"]')).toBeNull();
    }
  });

  it('withholds remove completely when referenceCount > 0 and validates ISO calendar dates for close', async () => {
    const emitAction = vi.fn(() => ({
      invocationId: 'inv-close',
      completion: Promise.resolve({ status: 'completed' as const }),
    }));
    const container = render(
      <EntityClosureGuard
        {...makeWidgetProps({
          widgetName: 'EntityClosureGuard',
          emitAction,
          config: baseConfig,
          data: {
            entity: {
              id: 'ent-7',
              name: 'South Branch',
              referenceCount: 3,
              referencedBy: ['Annual Report 2025', 'Audit Log 2026'],
            },
          },
          actions: [makeAction('close', 'Close entity'), makeAction('remove', 'Remove entity')],
        })}
      />,
    );

    // Hard remove is withheld from the DOM completely.
    expect(container.querySelector('[data-guard-state="referenced"]')).not.toBeNull();
    expect(container.querySelector('[data-action-output="remove"]')).toBeNull();
    expect(container.querySelector('[data-probe="closure-reference-guard"]')?.textContent).toContain(
      'Annual Report 2025',
    );

    const dateInput = container.querySelector('input[type="date"]') as HTMLInputElement;
    const closeBtn = container.querySelector('[data-action-output="close"]') as HTMLButtonElement;
    expect(closeBtn.disabled).toBe(true);

    // Reject impossible calendar date 2026-02-30.
    setControlValue(dateInput, '2026-02-30');
    expect(closeBtn.disabled).toBe(true);

    // Accept valid ISO date + two-step confirmation.
    setControlValue(dateInput, '2026-06-30');
    expect(closeBtn.disabled).toBe(false);
    clickEl(closeBtn);
    expect(emitAction).not.toHaveBeenCalled();
    await clickAsync(container.querySelector('[data-workflow-confirm="true"]'));
    expect(emitAction).toHaveBeenCalledWith('close', {
      entityId: 'ent-7',
      closedOn: '2026-06-30',
    });
  });

  it('requires removeConfirmation when referenceCount === 0 and emits remove only after confirmation', async () => {
    const emitAction = vi.fn(() => ({
      invocationId: 'inv-rm',
      completion: Promise.resolve({ status: 'completed' as const }),
    }));

    // Missing removeConfirmation -> withhold remove even at referenceCount === 0.
    const { removeConfirmation: _omitted, ...configWithoutRemoveConf } = baseConfig;
    const withoutConf = render(
      <EntityClosureGuard
        {...makeWidgetProps({
          widgetName: 'EntityClosureGuard',
          emitAction,
          config: configWithoutRemoveConf,
          data: { entity: { id: 'ent-8', name: 'Draft Unit', referenceCount: 0 } },
          actions: [makeAction('close', 'Close entity'), makeAction('remove', 'Remove entity')],
        })}
      />,
    );
    expect(withoutConf.querySelector('[data-action-output="remove"]')).toBeNull();

    // With valid removeConfirmation -> two-step remove works.
    const withConf = render(
      <EntityClosureGuard
        {...makeWidgetProps({
          widgetName: 'EntityClosureGuard',
          emitAction,
          config: baseConfig,
          data: { entity: { id: 'ent-8', name: 'Draft Unit', referenceCount: 0 } },
          actions: [makeAction('close', 'Close entity'), makeAction('remove', 'Remove entity')],
        })}
      />,
    );
    clickEl(withConf.querySelector('[data-action-output="remove"]'));
    expect(emitAction).not.toHaveBeenCalled();
    await clickAsync(withConf.querySelector('[data-workflow-confirm="true"]'));
    expect(emitAction).toHaveBeenCalledWith('remove', { entityId: 'ent-8' });
  });
});

describe('AuthorizedExport widget contract', () => {
  const baseConfig = {
    heading: 'Accepted Record Export',
    formatLabel: 'Document format',
    unauthorizedMessage: 'Export requires an authorized reviewer session.',
    downloadLabel: 'Download verified archive',
    formats: [
      { id: 'json', label: 'Canonical JSON' },
      { id: 'pdf', label: 'Notice PDF' },
      { id: 'csv', label: 'Tabular CSV' },
    ],
  };

  it('withholds controls and artifact links whenever exportScope.authorized !== true', () => {
    const container = render(
      <AuthorizedExport
        {...makeWidgetProps({
          widgetName: 'AuthorizedExport',
          config: baseConfig,
          data: {
            exportScope: {
              authorized: false,
              subjectId: 'sub-9',
              artifactUrl: 'https://exports.example.test/archive.json',
            },
          },
          actions: [makeAction('export', 'Generate export')],
        })}
      />,
    );

    expect(container.querySelector('[data-export-authorized="false"]')).not.toBeNull();
    expect(container.querySelector('[data-action-output="export"]')).toBeNull();
    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).toContain('Export requires an authorized reviewer session.');
  });

  it('intersects allowed formats, pins host subjectId, and withholds unsafe artifact URLs', async () => {
    const emitAction = vi.fn(() => ({
      invocationId: 'inv-exp',
      completion: Promise.resolve({ status: 'completed' as const }),
    }));
    const unsafe = render(
      <AuthorizedExport
        {...makeWidgetProps({
          widgetName: 'AuthorizedExport',
          emitAction,
          config: baseConfig,
          data: {
            exportScope: {
              authorized: true,
              subjectId: 'sub-44',
              scopeLabel: 'Accepted records (2026)',
              availableFormats: ['pdf', 'csv'],
              recordCount: 12,
              artifactUrl: 'javascript:alert(1)',
            },
          },
          actions: [makeAction('export', 'Generate export')],
        })}
      />,
    );

    // Format list intersected with host availableFormats: only pdf & csv, never json.
    const options = [...unsafe.querySelectorAll('select option')].map((opt) => (opt as HTMLOptionElement).value);
    expect(options).toEqual(['pdf', 'csv']);
    // Unsafe URL is withheld.
    expect(unsafe.querySelector('[data-probe="export-artifact"]')).toBeNull();

    // Select csv and emit export — subjectId comes from host exportScope.
    const select = unsafe.querySelector('select') as HTMLSelectElement;
    setControlValue(select, 'csv');
    await clickAsync(unsafe.querySelector('[data-action-output="export"]'));
    expect(emitAction).toHaveBeenCalledWith('export', {
      format: 'csv',
      subjectId: 'sub-44',
    });

    // Safe https artifact URL renders with digest and timestamp.
    const safe = render(
      <AuthorizedExport
        {...makeWidgetProps({
          widgetName: 'AuthorizedExport',
          config: baseConfig,
          data: {
            exportScope: {
              authorized: true,
              subjectId: 'sub-44',
              availableFormats: ['json'],
              artifactUrl: 'https://exports.example.test/sub-44.json',
              artifactDigest: 'sha256:abcdef1234',
              exportedAt: '2026-10-07T12:00:00Z',
            },
          },
          actions: [makeAction('export', 'Generate export')],
        })}
      />,
    );
    const link = safe.querySelector('[data-probe="export-artifact"] a') as HTMLAnchorElement;
    expect(link?.getAttribute('href')).toBe('https://exports.example.test/sub-44.json');
    expect(safe.textContent).toContain('sha256:abcdef1234');
  });
});

describe('App Graph hostWidgetContracts compatibility for all four workflow widgets', () => {
  it('accepts all four standard workflow widgets when paired with starterWidgetContracts', () => {
    const handle = (slot: string, artifactKind: string, document: unknown): ResolvedArtifactHandle => ({
      slot,
      artifactKind,
      status: 'loaded',
      source: `memory://${slot}`,
      ref: { url: `https://example.test/${slot}`, version: '1.0.0' },
      document,
    });

    const dataSourceBinding = (sourceRef: string) => ({
      catalogRef: 'https://example.test/dataSources',
      sourceRef,
    });

    const report = validateAppGraph({
      manifest: handle('manifest', 'appManifest', {
        $formspecApp: '2.4',
        dataSources: [{ url: 'https://example.test/dataSources', version: '1.0.0' }],
      }),
      artifacts: {
        dataSources: [
          handle('dataSources', 'dataSources', {
            $formspecDataSources: '1.0',
            id: 'https://example.test/dataSources',
            version: '1.0.0',
            sources: [
              { id: 'queue-items', kind: 'query', owner: 'host', scope: 'app', availability: { level: 'app' }, schema: { type: 'array' } },
              { id: 'designation-rec', kind: 'query', owner: 'host', scope: 'app', availability: { level: 'app' }, schema: { type: 'object' } },
              { id: 'actor-rec', kind: 'query', owner: 'host', scope: 'app', availability: { level: 'app' }, schema: { type: 'object' } },
              { id: 'entity-rec', kind: 'query', owner: 'host', scope: 'app', availability: { level: 'app' }, schema: { type: 'object' } },
              { id: 'export-scope', kind: 'query', owner: 'host', scope: 'app', availability: { level: 'app' }, schema: { type: 'object' } },
            ],
          }),
        ],
        registries: [
          handle('registry', 'registry', {
            $formspecRegistry: '1.1',
            publisher: { name: 'Platform' },
            published: '2026-10-07T12:00:00Z',
            entries: [
              {
                name: 'x-workflows',
                category: 'module',
                version: '0.1.0',
                status: 'stable',
                description: 'Standard workflow module',
                compatibility: { formspecVersion: '>=1.0.0 <2.0.0' },
                contributes: [
                  'x-review-queue',
                  'x-designation-confirmation',
                  'x-entity-closure-guard',
                  'x-authorized-export',
                ],
              },
              ...WORKFLOW_WIDGET_SHAPES.map((shape) => ({
                name: `x-${shape.widgetName.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()}`,
                category: 'widget',
                version: '0.1.0',
                status: 'stable',
                description: `Workflow widget ${shape.widgetName}`,
                compatibility: { formspecVersion: '>=1.0.0 <2.0.0' },
                widgetShape: shape,
              })),
            ],
          }),
        ],
        experiences: [
          handle('experience', 'experience', {
            $formspecExperience: '1.0',
            version: '1.0.0',
            units: [
              { id: 'u-review', kind: 'review', title: 'Review queue', actionRefs: [{ id: 'approve' }] },
              { id: 'u-designation', kind: 'decision', title: 'Confirm designation', actionRefs: [{ id: 'confirm-designation' }] },
              { id: 'u-closure', kind: 'decision', title: 'Close entity', actionRefs: [{ id: 'close-entity' }] },
              { id: 'u-export', kind: 'review', title: 'Export records', actionRefs: [{ id: 'export-records' }] },
            ],
          }),
        ],
        responseActions: [
          handle('actions', 'responseActions', {
            $formspecResponseActions: '1.0',
            scope: 'app',
            actions: [
              { id: 'approve', label: { literal: 'Approve' }, effect: { kind: 'mutation' } },
              { id: 'confirm-designation', label: { literal: 'Confirm' }, effect: { kind: 'mutation' } },
              { id: 'close-entity', label: { literal: 'Close' }, effect: { kind: 'mutation' } },
              { id: 'export-records', label: { literal: 'Export' }, effect: { kind: 'mutation' } },
            ],
          }),
        ],
        surfaces: [
          handle('surface', 'surface', {
            $formspecSurface: '0.4',
            id: 'workflow-suite',
            entry: 'ops',
            routes: [
              {
                id: 'ops',
                path: '/ops',
                title: 'Operations',
                routeClass: 'operation',
                slots: [
                  { id: 'eu-review', slotType: 'experience-unit', binding: { unitRef: 'u-review', role: 'interactive-workflow', implementedBy: ['w-review'] } },
                  {
                    id: 'w-review',
                    slotType: 'module-widget',
                    binding: {
                      moduleId: 'x-workflows',
                      widgetName: 'ReviewQueue',
                      dataBindings: { items: dataSourceBinding('queue-items') },
                      actionBindings: { approve: { actionRef: 'approve' } },
                    },
                  },
                  { id: 'eu-designation', slotType: 'experience-unit', binding: { unitRef: 'u-designation', role: 'interactive-workflow', implementedBy: ['w-designation'] } },
                  {
                    id: 'w-designation',
                    slotType: 'module-widget',
                    binding: {
                      moduleId: 'x-workflows',
                      widgetName: 'DesignationConfirmation',
                      dataBindings: {
                        designation: dataSourceBinding('designation-rec'),
                        actor: dataSourceBinding('actor-rec'),
                      },
                      actionBindings: { confirm: { actionRef: 'confirm-designation' } },
                    },
                  },
                  { id: 'eu-closure', slotType: 'experience-unit', binding: { unitRef: 'u-closure', role: 'interactive-workflow', implementedBy: ['w-closure'] } },
                  {
                    id: 'w-closure',
                    slotType: 'module-widget',
                    binding: {
                      moduleId: 'x-workflows',
                      widgetName: 'EntityClosureGuard',
                      dataBindings: { entity: dataSourceBinding('entity-rec') },
                      actionBindings: { close: { actionRef: 'close-entity' } },
                    },
                  },
                  { id: 'eu-export', slotType: 'experience-unit', binding: { unitRef: 'u-export', role: 'interactive-workflow', implementedBy: ['w-export'] } },
                  {
                    id: 'w-export',
                    slotType: 'module-widget',
                    binding: {
                      moduleId: 'x-workflows',
                      widgetName: 'AuthorizedExport',
                      dataBindings: { exportScope: dataSourceBinding('export-scope') },
                      actionBindings: { export: { actionRef: 'export-records' } },
                    },
                  },
                ],
              },
            ],
          }),
        ],
      },
      schemaValidators: () => ({ ok: true }),
      hostWidgetContracts: {
        anyModule: hostWidgetContractSet([starterWidgetModule('x-workflows')]),
      },
    });

    expect(
      report.diagnostics.filter(
        (d) =>
          d.code.startsWith('WIDGET-')
          || d.code === SURFACE_EXPERIENCE_UNIT_CODES.workflowUnbound,
      ),
    ).toEqual([]);
  });
});
