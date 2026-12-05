/** @filedesc Thumb-reachable section, findings, jump, and primary actions. */
export interface MobileBottomDockProps {
  sectionsLabel?: string;
  onOpenSections?: () => void;
  findingsCount?: number;
  findingsSeverity?: 'none' | 'warning' | 'error';
  findingsLabel?: string;
  onOpenFindings?: () => void;
  jumpLabel?: string;
  onOpenJump?: () => void;
  primaryAction?: { label: string; onClick: () => void; disabled?: boolean; ariaLabel?: string };
  className?: string;
}

const ICONS = {
  sections: 'M3 4h14M3 10h14M3 16h14',
  findings: 'M4 18V3m0 1h11l-2.5 3L15 10H4',
  jump: 'M13 13l4 4M14 8.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0Z',
} as const;

function DockIcon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 20 20"
      fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name]} />
    </svg>
  );
}

export function MobileBottomDock({
  sectionsLabel = 'Sections', onOpenSections, findingsCount = 0, findingsSeverity = 'none',
  findingsLabel = 'Findings', onOpenFindings, jumpLabel = 'Jump', onOpenJump, primaryAction, className = '',
}: MobileBottomDockProps) {
  return (
    <nav className={`fs-surface-primitive fs-mobile-dock ${className}`} aria-label="Form actions">
      {onOpenSections && (
        <button type="button" className="fs-mobile-dock__trigger" aria-haspopup="dialog" onClick={onOpenSections}>
          <DockIcon name="sections" />
          <span className="fs-mobile-dock__label">{sectionsLabel}</span>
        </button>
      )}
      {onOpenFindings && (
        <button type="button" className="fs-mobile-dock__trigger" aria-haspopup="dialog" onClick={onOpenFindings}>
          <DockIcon name="findings" />
          <span className="fs-mobile-dock__label">{findingsLabel}</span>
          {findingsCount > 0 && (
            <>
              <span className="fs-mobile-dock__badge" data-tone={findingsSeverity} aria-hidden="true">{findingsCount}</span>
              <span className="fs-surface-visually-hidden">
                {findingsCount} {findingsSeverity === 'error' ? 'including blocking errors'
                  : findingsSeverity === 'warning' ? 'warnings' : 'total'}
              </span>
            </>
          )}
        </button>
      )}
      {onOpenJump && (
        <button type="button" className="fs-mobile-dock__trigger" aria-haspopup="dialog" onClick={onOpenJump}>
          <DockIcon name="jump" />
          <span className="fs-mobile-dock__label">{jumpLabel}</span>
        </button>
      )}
      {primaryAction && (
        <button type="button" className="fs-surface-action-button fs-surface-action-button--primary fs-mobile-dock__primary"
          onClick={primaryAction.onClick} disabled={primaryAction.disabled} aria-label={primaryAction.ariaLabel}>
          <span className="fs-mobile-dock__label">{primaryAction.label}</span>
        </button>
      )}
    </nav>
  );
}
