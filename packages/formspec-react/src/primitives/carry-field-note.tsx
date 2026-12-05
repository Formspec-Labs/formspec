/** @filedesc CarryFieldNote: says where a carried answer came from, confirms or restores it, and keeps focus. */
import React, { useRef } from 'react';
import { LedgerGlyph } from './glyphs';
import { useFocusRescue } from './use-focus-rescue';

export type CarryFieldStatus = 'carried' | 'confirmed' | 'overridden';

export interface CarryFieldNoteProps {
    status: CarryFieldStatus;
    /** e.g. `Carried from your 2025 filing`. */
    sourceLabel: string;
    /** The carried value, shown as `Prior: …` once the person has typed over it. */
    priorValue?: string;
    onConfirm?: () => void;
    onRestoreSource?: () => void;
    /** Where focus goes when the pressed button disappears (normally the field's control); else the note itself. */
    focusTargetRef?: React.RefObject<HTMLElement | null>;
    /** Default `Still correct`. */
    confirmLabel?: string;
    /** Default `Use source`. */
    restoreLabel?: string;
    /** Clause after the source once confirmed. Default `confirmed by you`. */
    confirmedLabel?: string;
    /** Default `Prior`. */
    priorLabel?: string;
    /** For the control's `aria-describedby`. */
    id?: string;
    className?: string;
}

/**
 * The note under a carried field. Carry ink is never the only signal: the copy glyph and a sentence are always
 * rendered, so it stays distinct from a blue tenant brand. When an action removes the button that was pressed,
 * focus moves to `focusTargetRef` instead of falling to the page (design-system §4.4).
 */
export function CarryFieldNote({
    status,
    sourceLabel,
    priorValue,
    onConfirm,
    onRestoreSource,
    focusTargetRef,
    confirmLabel = 'Still correct',
    restoreLabel = 'Use source',
    confirmedLabel = 'confirmed by you',
    priorLabel = 'Prior',
    id,
    className,
}: CarryFieldNoteProps) {
    const root = useRef<HTMLDivElement>(null);
    const press = useFocusRescue(focusTargetRef, root);

    let text = sourceLabel;
    let action: React.ReactNode = null;
    if (status === 'carried' && onConfirm) {
        action = (
            <button key="confirm" type="button" className="formspec-ledger-action" onClick={press(onConfirm)}>
                {confirmLabel}
            </button>
        );
    } else if (status === 'confirmed') {
        text = `${sourceLabel}, ${confirmedLabel}`;
    } else if (status === 'overridden') {
        if (priorValue !== undefined && priorValue !== '') text = `${priorLabel}: ${priorValue}`;
        if (onRestoreSource) {
            action = (
                <button key="restore" type="button" className="formspec-ledger-action" onClick={press(onRestoreSource)}>
                    {restoreLabel}
                </button>
            );
        }
    }

    return (
        <div ref={root} tabIndex={-1} id={id} className={className ? `formspec-carry-note ${className}` : 'formspec-carry-note'}
            data-status={status}>
            <span className="formspec-carry-note__source">
                <LedgerGlyph name="copy" />
                <span>{text}</span>
            </span>
            {action}
        </div>
    );
}
