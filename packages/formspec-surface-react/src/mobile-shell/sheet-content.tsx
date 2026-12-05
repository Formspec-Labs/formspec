/** @filedesc Reusable section and findings lists for the mobile sheet. */
import type { FieldRulerTick } from '@formspec-org/layout';
import { FieldRuler, FieldRulerLegend } from '@formspec-org/react';
import { useSheetSelection } from './sheet-selection.js';

export interface SectionsSheetItem {
  id: string;
  title: string;
  ticks: readonly FieldRulerTick[];
  answeredCount: number;
  totalCount?: number;
}

export interface SectionsSheetContentProps {
  sections: readonly SectionsSheetItem[];
  currentSectionId?: string;
  onSelectSection: (id: string) => void;
}

export function SectionsSheetContent({ sections, currentSectionId, onSelectSection }: SectionsSheetContentProps) {
  const select = useSheetSelection();
  return (
    <div className="fs-surface-primitive fs-mobile-sheet__sections">
      <ul className="fs-mobile-sheet__rows">
        {sections.map(({ id, title, ticks, answeredCount, totalCount }) => (
          <li key={id}>
            <button type="button" className="fs-mobile-sheet__row" aria-current={id === currentSectionId ? 'true' : undefined}
              onClick={() => select(() => onSelectSection(id))}>
              <span>
                <strong>{title}</strong>
                <small>{answeredCount}{totalCount === undefined ? '' : ` of ${totalCount}`} answered</small>
              </span>
              <FieldRuler ticks={ticks} className="fs-mobile-sheet__ruler" />
            </button>
          </li>
        ))}
      </ul>
      <FieldRulerLegend className="fs-mobile-sheet__legend" />
    </div>
  );
}

export interface FindingsSheetItem {
  id: string;
  label: string;
  message: string;
  severity: 'warning' | 'error';
}

export interface FindingsSheetContentProps {
  findings: readonly FindingsSheetItem[];
  onSelectFinding: (id: string) => void;
}

export function FindingsSheetContent({ findings, onSelectFinding }: FindingsSheetContentProps) {
  const select = useSheetSelection();
  if (!findings.length) return <p className="fs-mobile-sheet__empty">No findings to review.</p>;
  return (
    <ul className="fs-surface-primitive fs-mobile-sheet__rows">
      {findings.map(({ id, label, message, severity }) => (
        <li key={JSON.stringify([id, severity, label, message])}>
          <button type="button" className="fs-mobile-sheet__row" data-tone={severity}
            onClick={() => select(() => onSelectFinding(id))}>
            <span>
              <strong>{label}</strong>
              <small>{severity === 'error' ? 'Error' : 'Warning'} — {message}</small>
            </span>
            <span aria-hidden="true">Go</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
