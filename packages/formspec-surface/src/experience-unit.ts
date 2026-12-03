/**
 * @filedesc `experience-unit` — resolving the "why this screen exists" artifact.
 *
 * The Experience document says what a unit is for and whose need it serves. It
 * is arguably the most product-meaningful artifact in a bundle and had no
 * rendering anywhere in the stack (gap ledger `experience-unit-rendering`).
 *
 * The resolution is here; the presentation is the renderer binding's. What this
 * module decides is the part that is not a styling choice: **the needs a unit
 * declares are not respondent-facing copy.** `needRefs[].description` reads as an
 * internal product note — "This is the long form. It is where a dropped
 * connection costs the most." — written about the respondent, not to them. The
 * spike printed them on the intake page. A default that shows them to the person
 * filling in the form is a default that leaks the design conversation onto a
 * government service page.
 *
 * So {@link planExperienceUnit} returns the unit's title and its needs in
 * separate fields, marked by audience. A respondent renderer shows the title; an
 * authoring or review surface shows both. Neither has to guess.
 */
import type { ExperienceDocument } from '@formspec-org/types';

export type ExperienceUnit = NonNullable<ExperienceDocument['units']>[number];

/**
 * One loaded Experience paired with the exact App Manifest URL that named it.
 *
 * Source identity stays beside the document. It is not injected into the
 * Experience payload, whose schema has no document-level `url` or `id`.
 */
export interface ExperienceDocumentHandle {
  experienceRef: string;
  document: ExperienceDocument;
}

export interface ExperienceNeedSummary {
  id: string;
  description?: string;
}

export type ExperienceUnitWorkflowRole = 'rationale' | 'interactive-workflow';
export type ExperienceUnitWorkflowStatus = 'rationale' | 'bound' | 'unbound';

export interface ExperienceUnitPlan {
  unitRef: string;
  status: 'resolved' | 'unresolved';
  /** Respondent-facing. The one string a unit reliably carries for a person. */
  title?: string;
  kind?: string;
  /**
   * NOT respondent-facing. Design rationale about the person, not for them.
   * Shown on authoring and review surfaces; withheld from respondent chrome.
   */
  needs: readonly ExperienceNeedSummary[];
  unit?: ExperienceUnit;
  /** Authored slot role; defaults to 'rationale'. */
  workflowRole: ExperienceUnitWorkflowRole;
  /** Whether an interactive workflow is bound to sibling interactive slots or fails closed. */
  workflowStatus: ExperienceUnitWorkflowStatus;
  /** Sibling interactive slot IDs named by binding.implementedBy when role is 'interactive-workflow'. */
  implementedBy?: readonly string[];
  /** Resolved unit actionRefs not bound by any interactive slot on the route. */
  unboundActionRefs?: readonly string[];
  /** Machine-readable refusal reason when workflowStatus is 'unbound'. */
  workflowReason?: string;
}

export interface ExperienceUnitPlanInput {
  unitRef: string;
  /** `binding.experienceRef` — disambiguates when a bundle carries several. */
  experienceRef?: string | undefined;
  experiences: readonly ExperienceDocument[];
  /** Exact manifested source identity for qualified `experienceRef` matching. */
  experienceHandles?: readonly ExperienceDocumentHandle[] | undefined;
}

export function planExperienceUnit(input: ExperienceUnitPlanInput): ExperienceUnitPlan {
  let candidates: readonly ExperienceDocument[];
  if (input.experienceRef === undefined) {
    candidates = input.experiences;
  } else {
    const sourceMatches = (input.experienceHandles ?? []).filter(
      (handle) => handle.experienceRef === input.experienceRef,
    );
    if (sourceMatches.length !== 1) {
      return {
        unitRef: input.unitRef,
        status: 'unresolved',
        needs: [],
        workflowRole: 'rationale',
        workflowStatus: 'rationale',
      };
    }
    const matched = sourceMatches[0];
    candidates = matched === undefined ? [] : [matched.document];
  }

  for (const experience of candidates) {
    const unit = experience.units?.find((candidate) => candidate.id === input.unitRef);
    if (!unit) continue;
    const needs = (unit.needRefs ?? []).map((need) => {
      const summary = need as { id?: unknown; description?: unknown };
      const id = typeof summary.id === 'string' ? summary.id : '';
      return typeof summary.description === 'string'
        ? { id, description: summary.description }
        : { id };
    });
    const plan: ExperienceUnitPlan = {
      unitRef: input.unitRef,
      status: 'resolved',
      needs,
      unit,
      workflowRole: 'rationale',
      workflowStatus: 'rationale',
    };
    if (typeof unit.title === 'string') plan.title = unit.title;
    if (typeof unit.kind === 'string') plan.kind = unit.kind;
    return plan;
  }

  return {
    unitRef: input.unitRef,
    status: 'unresolved',
    needs: [],
    workflowRole: 'rationale',
    workflowStatus: 'rationale',
  };
}
