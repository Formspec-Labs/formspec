/** @filedesc ChangeSlip: what just changed, with Undo; stays until dismissed or replaced, never on a timer. */
import React, { useRef } from 'react';
import { LedgerGlyph } from './glyphs';
import { useFocusRescue } from './use-focus-rescue';

export interface ChangeSlipProps {
    /** `null` or empty hides the slip; its live region stays mounted so the next message is announced. */
    message: string | null;
    onUndo?: () => void;
    onDismiss?: () => void;
    /** Default `Undo`. */
    undoLabel?: string;
    /** Accessible name of the close button. Default `Dismiss`. */
    dismissLabel?: string;
    /** Where focus goes when Undo or Dismiss removes the slip (normally the control that changed); else the slip. */
    focusTargetRef?: React.RefObject<HTMLElement | null>;
    className?: string;
}

/**
 * Timed undo fails people who read slowly or use a switch (design-system §6), so there is no timer. On small
 * screens the slip sits above `--formspec-dock-clearance`, never on the bottom dock.
 */
export function ChangeSlip({
    message, onUndo, onDismiss, undoLabel = 'Undo', dismissLabel = 'Dismiss', focusTargetRef, className,
}: ChangeSlipProps) {
    const root = useRef<HTMLDivElement>(null);
    const press = useFocusRescue(focusTargetRef, root);
    const open = message !== null && message !== '';
    // Only the message is the live region, so it is announced without the button names after it.
    return (
        <div ref={root} tabIndex={-1} className={className ? `formspec-change-slip ${className}` : 'formspec-change-slip'}
            data-open={open || undefined}>
            <p className="formspec-change-slip__message" role="status" aria-live="polite">{open ? message : ''}</p>
            {open && onUndo && (
                <button type="button" className="formspec-ledger-action formspec-change-slip__action" onClick={press(onUndo)}>
                    {undoLabel}
                </button>
            )}
            {open && onDismiss && (
                <button type="button" className="formspec-ledger-action formspec-change-slip__action" aria-label={dismissLabel}
                    onClick={press(onDismiss)}>
                    <LedgerGlyph name="close" />
                </button>
            )}
        </div>
    );
}
