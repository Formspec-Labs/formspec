/** @filedesc ConsequencePill: what choosing an option adds or removes (`+1 line`), said before it happens. */
import React from 'react';

export interface ConsequencePillProps {
    /** e.g. `+1 line`, `−1 schedule`, `?1`. */
    label: string;
    /** The consequence now in effect: drawn in the brand colour. */
    active?: boolean;
    /** The effect depends on something else: dashed outline. */
    conditional?: boolean;
    title?: string;
    className?: string;
}

export function ConsequencePill({ label, active = false, conditional = false, title, className }: ConsequencePillProps) {
    const classes = ['formspec-consequence-pill'];
    if (active) classes.push('formspec-consequence-pill--active');
    if (conditional) classes.push('formspec-consequence-pill--conditional');
    if (className) classes.push(className);
    return <span className={classes.join(' ')} title={title}>{label}</span>;
}
