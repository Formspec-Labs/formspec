/** @filedesc MobileLedgerCard: one schedule row as a full-width card with prior figure, entry, note and action. */
import React, { useId } from 'react';
import { useHeadingLevel } from '../heading-level';
import { LedgerGlyph } from './glyphs';

export type LedgerCardStatus = 'default' | 'warning' | 'error' | 'fixed';
export type LedgerVarianceTone = 'neutral' | 'warning' | 'error' | 'info';

export interface MobileLedgerCardProps {
    title: string;
    /** Reference or payee id, left of the prior figure. */
    subtitle?: string;
    /** e.g. `+62%`. */
    varianceLabel?: string;
    varianceTone?: LedgerVarianceTone;
    /** e.g. `Last year`; alone it can say `No prior year`. */
    priorLabel?: string;
    priorValue?: string;
    /** Warning and error add a status rule; fixed marks a row repaired while a flagged-only filter is on. */
    status?: LedgerCardStatus;
    /** The row's note. A fixed row with no note says `Fixed`. */
    message?: string;
    /** e.g. `Confirm figure`. */
    actionLabel?: string;
    onAction?: () => void;
    /** Defaults to the surrounding group depth. */
    headingLevel?: 2 | 3 | 4 | 5 | 6;
    /** The entry: a `<label>` and its control (e.g. `SmartMoneyInput`); laid out label-left, control-right. */
    children: React.ReactNode;
    className?: string;
}

const STATUS_TONE: Record<LedgerCardStatus, string | undefined> = {
    default: undefined, warning: 'warning', error: 'error', fixed: 'success',
};

const BADGE: Record<LedgerVarianceTone, string> = {
    neutral: 'formspec-badge--default', warning: 'formspec-badge--warning', error: 'formspec-badge--error', info: 'formspec-badge--info',
};

export function MobileLedgerCard({
    title, subtitle, varianceLabel, varianceTone = 'neutral', priorLabel, priorValue, status = 'default',
    message, actionLabel, onAction, headingLevel, children, className,
}: MobileLedgerCardProps) {
    const contextLevel = useHeadingLevel();
    const Heading = `h${headingLevel ?? contextLevel}` as 'h2';
    const titleId = useId();
    const tone = STATUS_TONE[status];
    const note = message ?? (status === 'fixed' ? 'Fixed' : undefined);
    const prior = [priorLabel, priorValue].filter(Boolean).join(' ');
    return (
        <article className={className ? `formspec-ledger-card ${className}` : 'formspec-ledger-card'} aria-labelledby={titleId}
            data-status={status} data-tone={tone}>
            <div className="formspec-ledger-card__head">
                <Heading id={titleId} className="formspec-ledger-card__title">{title}</Heading>
                {varianceLabel && <span className={`formspec-badge ${BADGE[varianceTone]}`}>{varianceLabel}</span>}
            </div>
            {(subtitle || prior) && (
                <p className="formspec-ledger-card__meta">
                    <span>{subtitle}</span>
                    <span>{prior}</span>
                </p>
            )}
            <div className="formspec-ledger-card__entry">{children}</div>
            {(note || (actionLabel && onAction)) && (
                <div className="formspec-ledger-card__foot" data-tone={tone}>
                    {note && (
                        <p className="formspec-ledger-card__message">
                            {status === 'fixed' && <LedgerGlyph name="check" />}
                            {note}
                        </p>
                    )}
                    {actionLabel && onAction && (
                        <button type="button" className="formspec-ledger-action" onClick={onAction}>{actionLabel}</button>
                    )}
                </div>
            )}
        </article>
    );
}
