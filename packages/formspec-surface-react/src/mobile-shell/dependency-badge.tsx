/** @filedesc Separate start and submit prerequisites, in the same order every time. */
export interface DependencyBadgeProps {
  /** Omit a prerequisite when that step is ready now. */
  toStart?: string | null;
  toSubmit?: string | null;
  className?: string;
}

export function DependencyBadge({ toStart, toSubmit, className = '' }: DependencyBadgeProps) {
  return (
    <dl className={`fs-surface-primitive fs-dependency-badge ${className}`}>
      <div>
        <dt>To start</dt>
        <dd data-ready={!toStart}>{toStart || 'Ready now'}</dd>
      </div>
      <div>
        <dt>To submit</dt>
        <dd data-ready={!toSubmit}>{toSubmit || 'Ready now'}</dd>
      </div>
    </dl>
  );
}
