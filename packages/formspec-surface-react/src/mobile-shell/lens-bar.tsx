/** @filedesc Controlled line filters with visible counts and pressed states. */
export interface LensBarItem {
  id: string;
  label: string;
  count: number;
}

export interface LensBarProps {
  lenses: readonly LensBarItem[];
  selectedId: string;
  onSelectLens: (id: string) => void;
  ariaLabel?: string;
  className?: string;
}

export function LensBar({ lenses, selectedId, onSelectLens, ariaLabel = 'Show lines', className = '' }: LensBarProps) {
  return (
    <div className={`fs-surface-primitive fs-lens-bar ${className}`} role="group" aria-label={ariaLabel}>
      {lenses.map(({ id, label, count }) => (
        <button key={id} type="button" aria-pressed={id === selectedId} onClick={() => onSelectLens(id)}>
          {label} <span>{count}</span>
        </button>
      ))}
    </div>
  );
}
