/**
 * @filedesc Surface runtime slot planner tests for interactive workflow
 * experience-unit fail-closed diagnostics (`EXPERIENCE-UNIT-WORKFLOW-UNBOUND`).
 */
import { describe, expect, it } from 'vitest';
import type {
  ExperienceDocument,
  ResponseActionsDocument,
  SurfaceDocument,
} from '@formspec-org/types';
import { composeSurfaceApp } from '../src/composition.js';
import { planRoute } from '../src/slot-plan.js';
import { createWidgetRegistry, flattenRegistryEntries } from '../src/registry.js';
import { registryDocument, route, slot, surface } from './fixtures.js';

const StubWidget = () => 'widget';

const experienceWithActions = {
  $formspecExperience: '1.0',
  units: [
    {
      id: 'review-queue-unit',
      kind: 'review',
      title: 'Review pending submissions',
      actionRefs: [{ id: 'approve-record' }, { id: 'return-record' }],
    },
    {
      id: 'passive-note-unit',
      kind: 'review',
      title: 'Explain verification checklist',
      needRefs: [{ id: 'verify-before-submit' }],
    },
  ],
} as unknown as ExperienceDocument;

const responseActionsDoc = {
  $formspecResponseActions: '1.0',
  scope: 'app',
  actions: [
    {
      id: 'approve-record',
      label: { literal: 'Approve' },
      effect: { kind: 'mutation' },
    },
    {
      id: 'return-record',
      label: { literal: 'Return' },
      effect: { kind: 'mutation' },
    },
  ],
} as unknown as ResponseActionsDocument;

function planFor(surfaceDoc: SurfaceDocument, routeId = 'review') {
  const app = composeSurfaceApp([surfaceDoc]);
  const handle = app.routes.find((candidate) => candidate.routeId === routeId);
  if (!handle) throw new Error(`missing route ${routeId}`);
  const registry = flattenRegistryEntries([registryDocument]);
  return planRoute({
    handle,
    experiences: [experienceWithActions],
    definitions: new Map(),
    registryEntries: registry.entries,
    responseActions: [responseActionsDoc],
    widgets: createWidgetRegistry({
      modules: [{ moduleId: 'x-acme-chrome', widgets: { IntakeBanner: StubWidget } }],
      registryEntries: registry.entries,
    }),
  });
}

describe('planRoute — experience-unit interactive workflow binding', () => {
  it('marks a passive rationale experience-unit without actionRefs as workflowStatus=rationale', () => {
    const doc = {
      ...surface('ops', 'review', [
        route({
          id: 'review',
          path: '/review',
          title: 'Review',
          slots: [
            slot({
              id: 'why',
              slotType: 'experience-unit',
              binding: { unitRef: 'passive-note-unit' },
            }),
          ] as never,
        }),
      ]),
      $formspecSurface: '0.4',
    } as unknown as SurfaceDocument;

    const plan = planFor(doc);
    const slotPlan = plan.slots.find((s) => s.slotId === 'why');
    expect(slotPlan?.slotType).toBe('experience-unit');
    if (slotPlan?.slotType !== 'experience-unit') return;
    expect(slotPlan.unit.workflowRole).toBe('rationale');
    expect(slotPlan.unit.workflowStatus).toBe('rationale');
    expect(plan.diagnostics.filter((d) => d.code === 'EXPERIENCE-UNIT-WORKFLOW-UNBOUND')).toEqual([]);
  });

  it('fails closed with EXPERIENCE-UNIT-WORKFLOW-UNBOUND when an experience-unit carries unbound actionRefs', () => {
    const doc = {
      ...surface('ops', 'review', [
        route({
          id: 'review',
          path: '/review',
          title: 'Review',
          slots: [
            slot({
              id: 'workflow-unit',
              slotType: 'experience-unit',
              binding: { unitRef: 'review-queue-unit' },
            }),
          ] as never,
        }),
      ]),
      $formspecSurface: '0.4',
    } as unknown as SurfaceDocument;

    const plan = planFor(doc);
    const slotPlan = plan.slots.find((s) => s.slotId === 'workflow-unit');
    expect(slotPlan?.slotType).toBe('experience-unit');
    if (slotPlan?.slotType !== 'experience-unit') return;
    expect(slotPlan.unit.workflowStatus).toBe('unbound');
    expect(slotPlan.unit.unboundActionRefs).toEqual(['approve-record', 'return-record']);
    expect(plan.diagnostics.map((d) => d.code)).toContain('EXPERIENCE-UNIT-WORKFLOW-UNBOUND');
  });

  it('fails closed when role=interactive-workflow has missing or non-interactive implementedBy', () => {
    const doc = {
      ...surface('ops', 'review', [
        route({
          id: 'review',
          path: '/review',
          title: 'Review',
          slots: [
            slot({
              id: 'note',
              slotType: 'static-content',
              binding: { kind: 'paragraph', content: 'Intro copy' },
            }),
            slot({
              id: 'workflow-unit',
              slotType: 'experience-unit',
              binding: {
                unitRef: 'review-queue-unit',
                role: 'interactive-workflow',
                implementedBy: ['note'],
              },
            }),
          ] as never,
        }),
      ]),
      $formspecSurface: '0.4',
    } as unknown as SurfaceDocument;

    const plan = planFor(doc);
    const slotPlan = plan.slots.find((s) => s.slotId === 'workflow-unit');
    expect(slotPlan?.slotType).toBe('experience-unit');
    if (slotPlan?.slotType !== 'experience-unit') return;
    expect(slotPlan.unit.workflowRole).toBe('interactive-workflow');
    expect(slotPlan.unit.workflowStatus).toBe('unbound');
    expect(plan.diagnostics.map((d) => d.code)).toContain('EXPERIENCE-UNIT-WORKFLOW-UNBOUND');
  });

  it('marks role=interactive-workflow as bound when sibling module-widget binds every actionRef', () => {
    const doc = {
      ...surface('ops', 'review', [
        route({
          id: 'review',
          path: '/review',
          title: 'Review',
          slots: [
            slot({
              id: 'workflow-unit',
              slotType: 'experience-unit',
              binding: {
                unitRef: 'review-queue-unit',
                role: 'interactive-workflow',
                implementedBy: ['queue'],
              },
            }),
            slot({
              id: 'queue',
              slotType: 'module-widget',
              binding: {
                moduleId: 'x-acme-chrome',
                widgetName: 'IntakeBanner',
                actionBindings: {
                  approve: { actionRef: 'approve-record' },
                  return: { actionRef: 'return-record' },
                },
              },
            }),
          ] as never,
        }),
      ]),
      $formspecSurface: '0.4',
    } as unknown as SurfaceDocument;

    const plan = planFor(doc);
    const slotPlan = plan.slots.find((s) => s.slotId === 'workflow-unit');
    expect(slotPlan?.slotType).toBe('experience-unit');
    if (slotPlan?.slotType !== 'experience-unit') return;
    expect(slotPlan.unit.workflowRole).toBe('interactive-workflow');
    expect(slotPlan.unit.workflowStatus).toBe('bound');
    expect(slotPlan.unit.implementedBy).toEqual(['queue']);
    expect(plan.diagnostics.filter((d) => d.code === 'EXPERIENCE-UNIT-WORKFLOW-UNBOUND')).toEqual([]);
  });

  it('refuses role/implementedBy on Surface 0.3 as unbound', () => {
    const doc = {
      ...surface('ops', 'review', [
        route({
          id: 'review',
          path: '/review',
          title: 'Review',
          slots: [
            slot({
              id: 'workflow-unit',
              slotType: 'experience-unit',
              binding: {
                unitRef: 'review-queue-unit',
                role: 'interactive-workflow',
                implementedBy: ['queue'],
              },
            }),
            slot({
              id: 'queue',
              slotType: 'module-widget',
              binding: {
                moduleId: 'x-acme-chrome',
                widgetName: 'IntakeBanner',
                actionBindings: {
                  approve: { actionRef: 'approve-record' },
                  return: { actionRef: 'return-record' },
                },
              },
            }),
          ] as never,
        }),
      ]),
      $formspecSurface: '0.3',
    } as unknown as SurfaceDocument;

    const plan = planFor(doc);
    const slotPlan = plan.slots.find((s) => s.slotId === 'workflow-unit');
    expect(slotPlan?.slotType).toBe('experience-unit');
    if (slotPlan?.slotType !== 'experience-unit') return;
    expect(slotPlan.unit.workflowStatus).toBe('unbound');
    expect(plan.diagnostics.map((d) => d.code)).toContain('EXPERIENCE-UNIT-WORKFLOW-UNBOUND');
  });
});
