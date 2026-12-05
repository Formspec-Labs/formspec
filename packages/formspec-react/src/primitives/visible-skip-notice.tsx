/** @filedesc VisibleSkipNotice: a dashed note where skipped content was, saying why and that answers are parked. */
import React from 'react';

export interface VisibleSkipNoticeProps {
    /** e.g. `Schedule B is skipped`. */
    heading: string;
    /** e.g. `because you answered No on line 11.` */
    reason: string;
    /** Draft answers under the skipped content: kept, and restored if the controlling answer changes. */
    parkedCount?: number;
    /** e.g. `Go to line 11`. Shown with `onJumpToControl`. */
    controlLabel?: string;
    onJumpToControl?: () => void;
    className?: string;
}

function parkedSentence(n: number): string {
    return n === 1
        ? '1 draft answer is parked, not deleted, and comes back if that changes.'
        : `${n} draft answers are parked, not deleted, and come back if that changes.`;
}

export function VisibleSkipNotice({ heading, reason, parkedCount = 0, controlLabel, onJumpToControl, className }: VisibleSkipNoticeProps) {
    return (
        <div className={className ? `formspec-skip-notice ${className}` : 'formspec-skip-notice'} role="note">
            <p className="formspec-skip-notice__text">
                <strong className="formspec-skip-notice__heading">{heading}</strong> {reason}
                {parkedCount > 0 && <> {parkedSentence(parkedCount)}</>}
            </p>
            {onJumpToControl && controlLabel && (
                <button type="button" className="formspec-ledger-action" onClick={onJumpToControl}>{controlLabel}</button>
            )}
        </div>
    );
}
