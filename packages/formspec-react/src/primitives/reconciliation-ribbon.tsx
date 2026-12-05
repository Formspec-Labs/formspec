/** @filedesc ReconciliationRibbon: a schedule's running totals between ink rules; four across, two by two on phones. */
import React from 'react';

export type ReconciliationTone = 'default' | 'warning' | 'error' | 'success';

export interface ReconciliationRibbonItem {
    label: string;
    value: string;
    /** Colour follows the label's words (`Over the ceiling`), never replaces them. */
    tone?: ReconciliationTone;
}

export interface ReconciliationRibbonProps {
    items: ReadonlyArray<ReconciliationRibbonItem>;
    ariaLabel?: string;
    className?: string;
}

/** Polite live region. Each cell is atomic, so a changed figure is read with its label (`Entered so far, $724,000`). */
export function ReconciliationRibbon({ items, ariaLabel, className }: ReconciliationRibbonProps) {
    return (
        <div role="group" aria-label={ariaLabel} aria-live="polite" className={className}>
            <dl className="formspec-reconciliation-ribbon">
                {items.map((item, i) => (
                    <div key={i} className="formspec-reconciliation-ribbon__cell" aria-atomic="true"
                        data-tone={item.tone && item.tone !== 'default' ? item.tone : undefined}>
                        <dt className="formspec-reconciliation-ribbon__label">{item.label}</dt>
                        <dd className="formspec-reconciliation-ribbon__value">{item.value}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}
