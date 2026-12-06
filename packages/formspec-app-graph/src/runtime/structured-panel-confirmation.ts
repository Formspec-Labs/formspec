/** @filedesc Shared StructuredPanel action confirmation admission rule for renderers and lint. */

import { NEED_ANCHOR } from './need-anchor.js';
import { ownProp, record, stringProp } from './json-record.js';

const CONFIRMATION_LABELS = ['heading', 'body', 'confirmLabel', 'cancelLabel'] as const;

/** A confirmation a StructuredPanel renderer can show: every label plus its own Need trace. */
export interface AdmittedStructuredPanelConfirmation {
  heading: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  anchors: string[];
}

export type StructuredPanelConfirmationAdmission =
  | { status: 'absent' }
  | { status: 'admitted'; confirmation: AdmittedStructuredPanelConfirmation }
  | { status: 'inadmissible'; missing: string[] };

/**
 * The single admission rule for a StructuredPanel action `confirmation`, shared
 * by the renderer and this lint so neither can drift. An inadmissible
 * confirmation withholds its action; it never degrades to one click.
 */
export function structuredPanelConfirmationAdmission(
  action: unknown,
): StructuredPanelConfirmationAdmission {
  const declared = ownProp(record(action), 'confirmation');
  if (declared === undefined) return { status: 'absent' };
  const config = record(declared);
  const label = (name: (typeof CONFIRMATION_LABELS)[number]) => {
    const value = stringProp(config, name);
    return value !== undefined && value.length > 0 ? value : undefined;
  };
  const rawAnchors = ownProp(record(ownProp(config, 'x-generation')), 'anchors');
  const anchors = Array.isArray(rawAnchors)
    ? rawAnchors.filter((anchor): anchor is string =>
      typeof anchor === 'string' && NEED_ANCHOR.test(anchor)
    )
    : [];
  const missing: string[] = CONFIRMATION_LABELS.filter((name) => label(name) === undefined);
  if (anchors.length === 0) missing.push('x-generation.anchors');
  if (missing.length > 0) return { status: 'inadmissible', missing };
  return {
    status: 'admitted',
    confirmation: {
      heading: label('heading')!,
      body: label('body')!,
      confirmLabel: label('confirmLabel')!,
      cancelLabel: label('cancelLabel')!,
      anchors,
    },
  };
}
