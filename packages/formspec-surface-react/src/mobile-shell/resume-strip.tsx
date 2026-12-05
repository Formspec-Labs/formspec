/** @filedesc A ruled orientation strip for returning to a saved position. */
export interface ResumeStripProps {
  /** A phrase such as "3 days ago". */
  lastHere: string;
  /** The form, section, or line where work stopped. */
  leftOffIn: string;
  onResume: () => void;
  resumeLabel?: string;
  className?: string;
}

export function ResumeStrip({
  lastHere, leftOffIn, onResume, resumeLabel = 'Resume', className = '',
}: ResumeStripProps) {
  return (
    <div className={`fs-surface-primitive fs-resume-strip ${className}`}>
      <p>Last here {lastHere}. <span>You left off in {leftOffIn}.</span></p>
      <button type="button" className="fs-surface-action-button fs-surface-action-button--primary" onClick={onResume}>
        {resumeLabel}
      </button>
    </div>
  );
}
