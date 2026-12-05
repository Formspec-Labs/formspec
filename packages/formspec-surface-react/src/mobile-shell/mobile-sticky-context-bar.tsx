/** @filedesc Sticky mobile section title, field progress, and save status. */
import type { FieldRulerTick } from '@formspec-org/layout';
import { FieldRuler } from '@formspec-org/react';

export interface MobileStickyContextBarProps {
  sectionTitle: string;
  ticks?: readonly FieldRulerTick[];
  saveState?: { label: string; tone?: 'saved' | 'saving' | 'offline' | 'error' };
  onSectionClick?: () => void;
  className?: string;
}

export function MobileStickyContextBar({
  sectionTitle, ticks, saveState, onSectionClick, className = '',
}: MobileStickyContextBarProps) {
  return (
    <div className={`fs-surface-primitive fs-mobile-context ${className}`}>
      {onSectionClick ? (
        <button type="button" className="fs-mobile-context__title" title={sectionTitle}
          aria-haspopup="dialog" onClick={onSectionClick}>{sectionTitle}</button>
      ) : (
        <span className="fs-mobile-context__title" title={sectionTitle}>{sectionTitle}</span>
      )}
      {ticks && <FieldRuler ticks={ticks} className="fs-mobile-context__ruler" />}
      <span className="fs-mobile-context__save" role="status" aria-live="polite" aria-atomic="true"
        data-tone={saveState ? saveState.tone ?? 'saved' : undefined} title={saveState?.label}>
        {saveState?.label}
      </span>
    </div>
  );
}
