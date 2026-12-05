/** @filedesc FieldRuler and its legend: one shaped tick per line, read aloud as a sentence. */
import React from 'react';
import {
    FIELD_RULER_STATE_LABELS,
    FIELD_RULER_TICK_STATES,
    summarizeFieldRuler,
    type FieldRulerTick,
    type FieldRulerTickState,
} from '@formspec-org/layout';

const TICK_WIDTH = 4;
const TICK_GAP = 2;
const HEIGHT = 14;
const PITCH = TICK_WIDTH + TICK_GAP;
/** The warning diamond is 6px wide on a 4px cell; this margin keeps an end-of-row diamond inside the box. */
const BLEED = 1;

/**
 * Each state's shape, drawn in a 4×14 cell at `x`. Shape, not colour, carries the state (design-system §4.3):
 * solid bar, three dashes, hollow bar, baseline stub, diamond, bar with a gap, mid-height dash.
 */
function TickShape({ state, x }: { state: FieldRulerTickState; x: number }) {
    const className = `formspec-ruler__tick formspec-ruler__tick--${state}`;
    switch (state) {
        case 'answered':
            return <rect className={className} data-state={state} x={x} y={0} width={TICK_WIDTH} height={HEIGHT} />;
        case 'carried':
            return (
                <g className={className} data-state={state}>
                    <rect x={x} y={0} width={TICK_WIDTH} height={3} />
                    <rect x={x} y={5.5} width={TICK_WIDTH} height={3} />
                    <rect x={x} y={11} width={TICK_WIDTH} height={3} />
                </g>
            );
        case 'open':
            return <rect className={className} data-state={state} x={x + 0.5} y={0.5} width={TICK_WIDTH - 1} height={HEIGHT - 1} />;
        case 'optional':
            return <rect className={className} data-state={state} x={x} y={HEIGHT - 3} width={TICK_WIDTH} height={3} />;
        case 'warning': {
            const cx = x + TICK_WIDTH / 2;
            return <polygon className={className} data-state={state} points={`${cx},3 ${cx + 3},7 ${cx},11 ${cx - 3},7`} />;
        }
        case 'error':
            return (
                <g className={className} data-state={state}>
                    <rect x={x} y={0} width={TICK_WIDTH} height={8.5} />
                    <rect x={x} y={11} width={TICK_WIDTH} height={3} />
                </g>
            );
        case 'skipped':
            return <rect className={className} data-state={state} x={x} y={6.25} width={TICK_WIDTH} height={1.5} />;
    }
}

function RulerSvg({ states, label, className }: { states: readonly FieldRulerTickState[]; label?: string; className?: string }) {
    const width = Math.max(TICK_WIDTH, states.length * PITCH - TICK_GAP) + 2 * BLEED;
    const a11y = label === undefined ? { 'aria-hidden': true as const } : { role: 'img', 'aria-label': label };
    return (
        <svg className={className ? `formspec-ruler ${className}` : 'formspec-ruler'} viewBox={`${-BLEED} 0 ${width} ${HEIGHT}`}
            width={width} height={HEIGHT} focusable="false" {...a11y}>
            {states.map((state, i) => <TickShape key={i} state={state} x={i * PITCH} />)}
        </svg>
    );
}

export interface FieldRulerProps {
    ticks: readonly FieldRulerTick[];
    /** Replaces the generated spoken summary, e.g. to prefix the section name. */
    ariaLabel?: string;
    className?: string;
}

/** A row of ticks, one per line. `role="img"` with the full text equivalent from `summarizeFieldRuler`. */
export function FieldRuler({ ticks, ariaLabel, className }: FieldRulerProps) {
    const label = ariaLabel ?? summarizeFieldRuler(ticks).label;
    return <RulerSvg states={ticks.map(t => t.state)} label={label} className={className} />;
}

export interface FieldRulerLegendProps {
    /** Which states to explain, in canonical order by default. */
    states?: readonly FieldRulerTickState[];
    /** Replacement wording per state. */
    labels?: Partial<Record<FieldRulerTickState, string>>;
    className?: string;
}

/** A list pairing each tick shape with its words. The shapes are decorative here; the words are the content. */
export function FieldRulerLegend({ states = FIELD_RULER_TICK_STATES, labels, className }: FieldRulerLegendProps) {
    return (
        <ul className={className ? `formspec-ruler-legend ${className}` : 'formspec-ruler-legend'}>
            {states.map(state => (
                <li key={state} className="formspec-ruler-legend__item" data-state={state}>
                    <RulerSvg states={[state]} />
                    <span>{labels?.[state] ?? FIELD_RULER_STATE_LABELS[state]}</span>
                </li>
            ))}
        </ul>
    );
}
