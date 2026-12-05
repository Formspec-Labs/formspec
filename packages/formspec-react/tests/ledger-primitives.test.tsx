/** @filedesc Ledger primitives: shapes, spoken summaries, focus recovery, shorthand entry, and an untimed change slip. */
import React, { act, useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FieldRulerTickState } from '@formspec-org/layout';
import {
    CarryFieldNote,
    ChangeSlip,
    ConsequencePill,
    FieldRuler,
    FieldRulerLegend,
    MobileLedgerCard,
    ReconciliationRibbon,
    SmartMoneyInput,
    VisibleSkipNotice,
    type CarryFieldStatus,
} from '../src/index';
import { createRoot } from 'react-dom/client';
import { actRender } from './render-utils';

const ALL_STATES: FieldRulerTickState[] = ['answered', 'carried', 'open', 'optional', 'warning', 'error', 'skipped'];

function click(el: Element | null) {
    act(() => { (el as HTMLElement).click(); });
}

function typeInto(input: HTMLInputElement, text: string) {
    act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
        input.dispatchEvent(new Event('input', { bubbles: true }));
    });
}

function blur(input: HTMLInputElement) {
    act(() => { input.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null })); });
}

/** Geometry fingerprint of one tick: element kind plus every coordinate that shapes it. */
function shapeSignature(tick: Element): string {
    const parts = tick.tagName === 'g' ? [...tick.children] : [tick];
    return `${tick.tagName}:` + parts
        .map(p => ['y', 'width', 'height', 'points'].map(a => p.getAttribute(a) ?? '').join(','))
        .join('|');
}

afterEach(() => vi.useRealTimers());

describe('server rendering', () => {
    it('renders the focus-rescuing primitives without a layout-effect warning', async () => {
        const { renderToString } = await import('react-dom/server');
        const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
        const html = renderToString(
            <>
                <CarryFieldNote status="carried" sourceLabel="Carried" onConfirm={() => {}} />
                <ChangeSlip message="Changed" onUndo={() => {}} />
            </>,
        );
        expect(html).toContain('formspec-carry-note');
        expect(errors).not.toHaveBeenCalled();
        errors.mockRestore();
    });
});

describe('FieldRuler', () => {
    it('draws seven states as seven distinct shapes, one per line', () => {
        const container = actRender(<FieldRuler ticks={ALL_STATES.map(state => ({ state }))} />);
        const ticks = [...container.querySelectorAll('.formspec-ruler__tick')];
        expect(ticks.map(t => t.getAttribute('data-state'))).toEqual(ALL_STATES);
        expect(new Set(ticks.map(shapeSignature)).size).toBe(7);
        expect(ticks.every(t => t.classList.contains(`formspec-ruler__tick--${t.getAttribute('data-state')}`))).toBe(true);
    });

    it('draws carried as three dashes and error as a bar with a gap', () => {
        const container = actRender(<FieldRuler ticks={[{ state: 'carried' }, { state: 'error' }]} />);
        expect(container.querySelectorAll('[data-state="carried"] rect')).toHaveLength(3);
        const [bar, dot] = container.querySelectorAll('[data-state="error"] rect');
        expect(Number(bar.getAttribute('height'))).toBeLessThan(Number(dot.getAttribute('y')));
        expect(container.querySelector('[data-state="warning"]')).toBeNull();
    });

    it('is one image with the spoken summary, never colour alone', () => {
        const container = actRender(
            <FieldRuler ticks={[{ state: 'answered' }, { state: 'carried' }, { state: 'error' }, { state: 'answered' }, { state: 'carried' }]} />,
        );
        const svg = container.querySelector('svg')!;
        expect(svg.getAttribute('role')).toBe('img');
        expect(svg.getAttribute('aria-label')).toBe('5 lines: 2 answered, 2 carried not yet confirmed, 1 needs fixing');
        expect(svg.getAttribute('focusable')).toBe('false');
    });

    it('accepts a host label and keeps the diamond inside the box', () => {
        const container = actRender(<FieldRuler ticks={[{ state: 'warning' }]} ariaLabel="Section 2: 1 needs checking" />);
        const svg = container.querySelector('svg')!;
        expect(svg.getAttribute('aria-label')).toBe('Section 2: 1 needs checking');
        const [minX, , width] = svg.getAttribute('viewBox')!.split(' ').map(Number);
        const xs = container.querySelector('polygon')!.getAttribute('points')!.split(' ').map(p => Number(p.split(',')[0]));
        expect(Math.min(...xs)).toBeGreaterThanOrEqual(minX);
        expect(Math.max(...xs)).toBeLessThanOrEqual(minX + width);
    });

    it('legend pairs every shape with words and hides the decorative shape', () => {
        const container = actRender(<FieldRulerLegend labels={{ open: 'Required, not answered' }} />);
        const items = [...container.querySelectorAll('li')];
        expect(items.map(li => li.getAttribute('data-state'))).toEqual(ALL_STATES);
        expect(items.map(li => li.textContent)).toContain('Required, not answered');
        expect(items[0].textContent).toBe('Answered');
        for (const li of items) expect(li.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    });
});

function CarryHarness({ initial, unmountOnConfirm = false, stealFocus = false }:
    { initial: CarryFieldStatus; unmountOnConfirm?: boolean; stealFocus?: boolean }) {
    const [status, setStatus] = useState(initial);
    const [shown, setShown] = useState(true);
    const input = useRef<HTMLInputElement>(null);
    const other = useRef<HTMLButtonElement>(null);
    return (
        <>
            <input ref={input} aria-label="Mailing address" />
            <button ref={other} type="button">Elsewhere</button>
            {shown && (
                <CarryFieldNote
                    status={status}
                    sourceLabel="Carried from your 2025 filing"
                    priorValue="12 Elm St"
                    focusTargetRef={input}
                    onConfirm={() => {
                        if (stealFocus) other.current!.focus();
                        if (unmountOnConfirm) setShown(false);
                        else setStatus('confirmed');
                    }}
                    onRestoreSource={() => setStatus('carried')}
                />
            )}
        </>
    );
}

describe('CarryFieldNote', () => {
    it.each<[CarryFieldStatus, string]>([
        ['carried', 'Carried from your 2025 filing'],
        ['confirmed', 'Carried from your 2025 filing, confirmed by you'],
        ['overridden', 'Prior: 12 Elm St'],
    ])('always pairs the copy glyph with a sentence when %s', (status, sentence) => {
        const container = actRender(<CarryFieldNote status={status} sourceLabel="Carried from your 2025 filing" priorValue="12 Elm St" />);
        const note = container.querySelector('.formspec-carry-note')!;
        expect(note.getAttribute('data-status')).toBe(status);
        const glyph = note.querySelector('svg[data-glyph="copy"]')!;
        expect(glyph.getAttribute('aria-hidden')).toBe('true');
        expect(note.querySelector('.formspec-carry-note__source')!.textContent).toBe(sentence);
    });

    it('offers Still correct while carried and Use source once overridden', () => {
        const container = actRender(<CarryHarness initial="carried" />);
        expect(container.querySelector('.formspec-carry-note button')!.textContent).toBe('Still correct');
        const overridden = actRender(<CarryHarness initial="overridden" />);
        expect(overridden.querySelector('.formspec-carry-note button')!.textContent).toBe('Use source');
    });

    it('moves focus to the field when Still correct removes itself', () => {
        const container = actRender(<CarryHarness initial="carried" />);
        const button = container.querySelector<HTMLButtonElement>('.formspec-carry-note button')!;
        act(() => button.focus());
        click(button);
        expect(container.querySelector('.formspec-carry-note button')).toBeNull();
        expect(document.activeElement).toBe(container.querySelector('input'));
    });

    it('moves focus to the field when Use source swaps the button out', () => {
        const container = actRender(<CarryHarness initial="overridden" />);
        const button = container.querySelector<HTMLButtonElement>('.formspec-carry-note button')!;
        act(() => button.focus());
        click(button);
        expect(container.querySelector('.formspec-carry-note')!.getAttribute('data-status')).toBe('carried');
        expect(button.isConnected).toBe(false);
        expect(document.activeElement).toBe(container.querySelector('input'));
    });

    it('moves focus to the field when the host removes the whole note', () => {
        const container = actRender(<CarryHarness initial="carried" unmountOnConfirm />);
        const button = container.querySelector<HTMLButtonElement>('.formspec-carry-note button')!;
        act(() => button.focus());
        click(button);
        expect(container.querySelector('.formspec-carry-note')).toBeNull();
        expect(document.activeElement).toBe(container.querySelector('input'));
    });

    it('falls back to the note itself when no focus target is given', () => {
        function Harness() {
            const [status, setStatus] = useState<CarryFieldStatus>('carried');
            return <CarryFieldNote status={status} sourceLabel="Carried" onConfirm={() => setStatus('confirmed')} />;
        }
        const container = actRender(<Harness />);
        const button = container.querySelector<HTMLButtonElement>('button')!;
        act(() => button.focus());
        click(button);
        expect(document.activeElement).toBe(container.querySelector('.formspec-carry-note'));
    });

    it('forgets a press whose button survived once focus moves on', () => {
        function Harness({ hide }: { hide: boolean }) {
            const input = useRef<HTMLInputElement>(null);
            return (
                <>
                    <input ref={input} aria-label="Field" />
                    {!hide && <CarryFieldNote status="carried" sourceLabel="Carried" focusTargetRef={input} onConfirm={() => {}} />}
                </>
            );
        }
        const container = document.createElement('div');
        document.body.append(container);
        let root!: ReturnType<typeof createRoot>;
        act(() => { root = createRoot(container); root.render(<Harness hide={false} />); });
        const button = container.querySelector<HTMLButtonElement>('.formspec-carry-note button')!;
        act(() => button.focus());
        click(button);
        act(() => button.blur());
        act(() => root.render(<Harness hide={false} />));
        act(() => root.render(<Harness hide />));
        expect(document.activeElement).not.toBe(container.querySelector('input'));
        act(() => root.unmount());
    });

    it('does not pull focus back when the person left the button before it was removed', () => {
        function Harness({ hide }: { hide: boolean }) {
            const input = useRef<HTMLInputElement>(null);
            return (
                <>
                    <input ref={input} aria-label="Field" />
                    <input aria-label="Other" />
                    {!hide && <CarryFieldNote status="carried" sourceLabel="Carried" focusTargetRef={input} onConfirm={() => {}} />}
                </>
            );
        }
        const container = document.createElement('div');
        document.body.append(container);
        let root!: ReturnType<typeof createRoot>;
        act(() => { root = createRoot(container); root.render(<Harness hide={false} />); });
        const [field, other] = container.querySelectorAll('input');
        const button = container.querySelector<HTMLButtonElement>('.formspec-carry-note button')!;
        act(() => button.focus());
        click(button);
        // Straight to another control, then off it, with no commit in between; then the button goes.
        act(() => other.focus());
        act(() => other.blur());
        act(() => root.render(<Harness hide />));
        expect(document.activeElement).not.toBe(field);
        act(() => root.unmount());
    });

    it('never takes focus the host already placed elsewhere', () => {
        const container = actRender(<CarryHarness initial="carried" stealFocus />);
        const button = container.querySelector<HTMLButtonElement>('.formspec-carry-note button')!;
        act(() => button.focus());
        click(button);
        expect(document.activeElement!.textContent).toBe('Elsewhere');
    });
});

describe('ConsequencePill', () => {
    it('marks the consequence in effect and the conditional one', () => {
        const container = actRender(
            <>
                <ConsequencePill label="+1 schedule" active />
                <ConsequencePill label="?1" conditional title="May add one line, depending on the reviewer" />
                <ConsequencePill label="−1 schedule" />
            </>,
        );
        const [live, maybe, plain] = container.querySelectorAll('.formspec-consequence-pill');
        expect(live.classList.contains('formspec-consequence-pill--active')).toBe(true);
        expect(maybe.classList.contains('formspec-consequence-pill--conditional')).toBe(true);
        expect(maybe.getAttribute('title')).toMatch(/depending/);
        expect(plain.className).toBe('formspec-consequence-pill');
        expect(plain.textContent).toBe('−1 schedule');
    });
});

describe('VisibleSkipNotice', () => {
    it('says what is skipped, why, that answers are parked, and links to the controlling line', () => {
        const onJump = vi.fn();
        const container = actRender(
            <VisibleSkipNotice heading="Schedule B is skipped" reason="because you answered No on line 11."
                parkedCount={3} controlLabel="Go to line 11" onJumpToControl={onJump} />,
        );
        const notice = container.querySelector('.formspec-skip-notice')!;
        expect(notice.getAttribute('role')).toBe('note');
        expect(notice.querySelector('strong')!.textContent).toBe('Schedule B is skipped');
        expect(notice.textContent).toContain('3 draft answers are parked, not deleted');
        click(notice.querySelector('button'));
        expect(onJump).toHaveBeenCalledOnce();
    });

    it('uses the singular and omits the parked sentence and link when there is nothing to say', () => {
        const one = actRender(<VisibleSkipNotice heading="Line 12a is skipped" reason="because nothing changed." parkedCount={1} />);
        expect(one.textContent).toContain('1 draft answer is parked, not deleted, and comes back');
        expect(one.querySelector('button')).toBeNull();
        const none = actRender(<VisibleSkipNotice heading="Line 12a is skipped" reason="because nothing changed." />);
        expect(none.textContent).not.toContain('parked');
    });
});

describe('ChangeSlip', () => {
    it('announces only the message, politely, and stays until dismissed: no timer', () => {
        vi.useFakeTimers();
        const onUndo = vi.fn();
        const onDismiss = vi.fn();
        const container = actRender(<ChangeSlip message="Line 11 changed. Schedule B is skipped." onUndo={onUndo} onDismiss={onDismiss} />);
        const slip = container.querySelector('.formspec-change-slip')!;
        const live = slip.querySelector('[role="status"]')!;
        expect(live.getAttribute('aria-live')).toBe('polite');
        expect(live.querySelector('button')).toBeNull();
        act(() => { vi.advanceTimersByTime(10 * 60_000); });
        expect(slip.hasAttribute('data-open')).toBe(true);
        expect(live.textContent).toBe('Line 11 changed. Schedule B is skipped.');
        const [undo, dismiss] = slip.querySelectorAll('button');
        expect(undo.textContent).toBe('Undo');
        expect(dismiss.getAttribute('aria-label')).toBe('Dismiss');
        expect(dismiss.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
        click(undo);
        click(dismiss);
        expect(onUndo).toHaveBeenCalledOnce();
        expect(onDismiss).toHaveBeenCalledOnce();
    });

    it('keeps the empty live region mounted when there is no message', () => {
        const container = actRender(<ChangeSlip message={null} onUndo={() => {}} />);
        const slip = container.querySelector('.formspec-change-slip')!;
        expect(slip.hasAttribute('data-open')).toBe(false);
        expect(slip.querySelector('[role="status"]')!.textContent).toBe('');
        expect(slip.querySelector('button')).toBeNull();
    });

    it('keeps focus on the slip when Dismiss removes it and no target was given', () => {
        function Harness() {
            const [message, setMessage] = useState<string | null>('Line 11 changed.');
            return <ChangeSlip message={message} onDismiss={() => setMessage(null)} />;
        }
        const container = actRender(<Harness />);
        const dismiss = container.querySelector<HTMLButtonElement>('.formspec-change-slip button')!;
        act(() => dismiss.focus());
        click(dismiss);
        expect(document.activeElement).toBe(container.querySelector('.formspec-change-slip'));
    });

    it('returns focus to the changed control when Undo dismisses the slip', () => {
        function Harness() {
            const [message, setMessage] = useState<string | null>('Line 11 changed.');
            const target = useRef<HTMLInputElement>(null);
            return (
                <>
                    <input ref={target} aria-label="Line 11" />
                    <ChangeSlip message={message} onUndo={() => setMessage(null)} focusTargetRef={target} />
                </>
            );
        }
        const container = actRender(<Harness />);
        const undo = container.querySelector<HTMLButtonElement>('.formspec-change-slip button')!;
        act(() => undo.focus());
        click(undo);
        expect(document.activeElement).toBe(container.querySelector('input'));
    });
});

describe('ReconciliationRibbon', () => {
    it('lists each figure as a term and value in a polite live region, with tones as data', () => {
        const container = actRender(
            <ReconciliationRibbon ariaLabel="Schedule A totals" items={[
                { label: 'Approved ceiling', value: '$700,000' },
                { label: 'Entered so far', value: '$724,000' },
                { label: 'Over the ceiling', value: '$24,000', tone: 'error' },
                { label: 'Rows to check', value: '2 of 6', tone: 'warning' },
            ]} />,
        );
        const region = container.querySelector('[aria-live="polite"]')!;
        for (const cell of region.querySelectorAll('.formspec-reconciliation-ribbon__cell')) {
            expect(cell.getAttribute('aria-atomic')).toBe('true');
        }
        expect(region.getAttribute('aria-label')).toBe('Schedule A totals');
        const cells = [...region.querySelectorAll('.formspec-reconciliation-ribbon__cell')];
        expect(cells).toHaveLength(4);
        expect(cells.map(c => c.querySelector('dt')!.textContent)).toEqual(['Approved ceiling', 'Entered so far', 'Over the ceiling', 'Rows to check']);
        expect(cells.map(c => c.getAttribute('data-tone'))).toEqual([null, null, 'error', 'warning']);
        expect(cells[2].querySelector('dd')!.textContent).toBe('$24,000');
    });
});

describe('SmartMoneyInput', () => {
    it('is a decimal text input, never type=number, with the mark attached', () => {
        const container = actRender(<SmartMoneyInput aria-label="Amount paid" />);
        const input = container.querySelector('input')!;
        expect(input.type).toBe('text');
        expect(input.getAttribute('inputmode')).toBe('decimal');
        const mark = container.querySelector('.formspec-money-currency')!;
        expect(mark.textContent).toBe('$');
        expect(input.getAttribute('aria-describedby')).toBe(mark.id);
        expect(container.querySelector('.formspec-money.formspec-money-input')).not.toBeNull();
    });

    it('reads shorthand on blur and reformats it as ledger figures', () => {
        const onParsed = vi.fn();
        const onText = vi.fn();
        const container = actRender(<SmartMoneyInput aria-label="Amount" onParsedChange={onParsed} onTextChange={onText} />);
        const input = container.querySelector('input')!;
        typeInto(input, '650k');
        expect(input.value).toBe('650k');
        expect(onParsed).not.toHaveBeenCalled();
        blur(input);
        expect(input.value).toBe('650,000');
        expect(onParsed).toHaveBeenLastCalledWith(650000, '650,000');
        expect(onText).toHaveBeenLastCalledWith('650,000');
        typeInto(input, '1.1m');
        blur(input);
        expect(onParsed).toHaveBeenLastCalledWith(1100000, '1,100,000');
    });

    it('keeps unreadable text verbatim, marks it invalid and says what would work', () => {
        const onParsed = vi.fn();
        const onUnreadable = vi.fn();
        const container = actRender(
            <SmartMoneyInput aria-label="Amount" aria-describedby="help-1" onParsedChange={onParsed} onUnreadable={onUnreadable} />,
        );
        const input = container.querySelector('input')!;
        typeInto(input, 'abt 70');
        blur(input);
        expect(input.value).toBe('abt 70');
        expect(input.getAttribute('aria-invalid')).toBe('true');
        const hint = container.querySelector('.formspec-money-input-hint')!;
        expect(hint.textContent).toBe('Can’t read “abt 70”. Try 70000 or 70k. Your text is kept.');
        expect(input.getAttribute('aria-describedby')!.split(' ')).toEqual(expect.arrayContaining(['help-1', hint.id]));
        expect(onParsed).not.toHaveBeenCalled();
        expect(onUnreadable).toHaveBeenCalledWith('abt 70', hint.textContent);

        typeInto(input, 'abt 700');
        expect(container.querySelector('.formspec-money-input-hint')!.textContent).toBe('');
        expect(input.getAttribute('aria-describedby')!.split(' ')).not.toContain(hint.id);
        expect(input.hasAttribute('aria-invalid')).toBe(false);
    });

    it('announces the unreadable hint from a mounted polite region', () => {
        const container = actRender(<SmartMoneyInput aria-label="Amount" />);
        const hint = container.querySelector('.formspec-money-input-hint')!;
        expect(hint.getAttribute('role')).toBe('status');
        expect(hint.getAttribute('aria-live')).toBe('polite');
        expect(hint.textContent).toBe('');
        const input = container.querySelector('input')!;
        typeInto(input, 'abt 70');
        blur(input);
        expect(container.querySelector('.formspec-money-input-hint')).toBe(hint);
        expect(hint.textContent).toMatch(/^Can’t read “abt 70”/);
    });

    it('reports the value it displays, rounded to its decimals, and a second blur agrees', () => {
        const onParsed = vi.fn();
        const container = actRender(<SmartMoneyInput aria-label="Amount" onParsedChange={onParsed} />);
        const input = container.querySelector('input')!;
        typeInto(input, '0.49');
        blur(input);
        expect(input.value).toBe('0');
        expect(onParsed).toHaveBeenLastCalledWith(0, '0');
        blur(input);
        expect(onParsed).toHaveBeenLastCalledWith(0, '0');
        typeInto(input, '1,200.5');
        blur(input);
        expect(input.value).toBe('1,201');
        expect(onParsed).toHaveBeenLastCalledWith(1201, '1,201');
        typeInto(input, '-0.4');
        blur(input);
        expect(input.value).toBe('0');
        expect(onParsed).toHaveBeenLastCalledWith(0, '0');
    });

    it('drops a stale hint as soon as the host corrects the controlled text', () => {
        function Harness() {
            const [text, setText] = useState('');
            return (
                <>
                    <SmartMoneyInput aria-label="Amount" value={text} onTextChange={setText} />
                    <button type="button" onClick={() => setText('7,000')}>Reset</button>
                </>
            );
        }
        const container = actRender(<Harness />);
        const input = container.querySelector('input')!;
        typeInto(input, 'abt 70');
        blur(input);
        expect(input.getAttribute('aria-invalid')).toBe('true');
        click(container.querySelector('button'));
        expect(input.value).toBe('7,000');
        expect(input.hasAttribute('aria-invalid')).toBe(false);
        expect(container.querySelector('.formspec-money-input-hint')!.textContent).toBe('');
    });

    it('reports a cleared field as null', () => {
        const onParsed = vi.fn();
        const container = actRender(<SmartMoneyInput aria-label="Amount" defaultValue="5" onParsedChange={onParsed} />);
        const input = container.querySelector('input')!;
        typeInto(input, '');
        blur(input);
        expect(onParsed).toHaveBeenCalledWith(null, '');
        expect(input.hasAttribute('aria-invalid')).toBe(false);
    });

    it('works controlled, with a suffix mark and fixed decimals', () => {
        function Harness() {
            const [text, setText] = useState('12.5');
            return <SmartMoneyInput aria-label="Rate" value={text} onTextChange={setText} currencySymbol="%" markPosition="suffix" decimals={2} />;
        }
        const container = actRender(<Harness />);
        const input = container.querySelector('input')!;
        expect(input.nextElementSibling!.textContent).toBe('%');
        blur(input);
        expect(input.value).toBe('12.50');
        typeInto(input, '7%');
        blur(input);
        expect(input.value).toBe('7.00');
    });

    it('forwards its ref to the input so a carry note can return focus to it', () => {
        function Harness() {
            const ref = useRef<HTMLInputElement>(null);
            return (
                <>
                    <SmartMoneyInput ref={ref} aria-label="Amount" />
                    <button type="button" onClick={() => ref.current!.focus()}>Focus</button>
                </>
            );
        }
        const container = actRender(<Harness />);
        click(container.querySelector('button'));
        expect(document.activeElement).toBe(container.querySelector('input'));
    });
});

describe('MobileLedgerCard', () => {
    it('lays out a schedule row: title, variance, prior figure, entry, note and action', () => {
        const onAction = vi.fn();
        const container = actRender(
            <MobileLedgerCard title="Eastside Tenants Union" subtitle="PY-1108" varianceLabel="+62%" varianceTone="warning"
                priorLabel="Last year" priorValue="$95,000" status="warning" message="Up 62% on last year. Check the figure."
                actionLabel="Confirm figure" onAction={onAction}>
                <label htmlFor="row-1">This year</label>
                <SmartMoneyInput id="row-1" defaultValue="154,000" />
            </MobileLedgerCard>,
        );
        const card = container.querySelector('article.formspec-ledger-card')!;
        const heading = card.querySelector('.formspec-ledger-card__title')!;
        expect(card.getAttribute('aria-labelledby')).toBe(heading.id);
        expect(heading.tagName).toBe('H3');
        expect(card.getAttribute('data-tone')).toBe('warning');
        expect(card.querySelector('.formspec-badge.formspec-badge--warning')!.textContent).toBe('+62%');
        expect(card.querySelector('.formspec-ledger-card__meta')!.textContent).toBe('PY-1108Last year $95,000');
        expect(card.querySelector<HTMLInputElement>('.formspec-ledger-card__entry input')!.value).toBe('154,000');
        expect(card.querySelector('.formspec-ledger-card__message')!.textContent).toBe('Up 62% on last year. Check the figure.');
        click(card.querySelector('.formspec-ledger-card__foot button'));
        expect(onAction).toHaveBeenCalledOnce();
    });

    it('marks a row fixed under the filter with a glyph and the word, not colour alone', () => {
        const container = actRender(
            <MobileLedgerCard title="Riverbend Youth Arts" status="fixed" headingLevel={4}>
                <label htmlFor="row-2">This year</label>
                <SmartMoneyInput id="row-2" defaultValue="70,000" />
            </MobileLedgerCard>,
        );
        const card = container.querySelector('.formspec-ledger-card')!;
        expect(card.getAttribute('data-status')).toBe('fixed');
        expect(card.querySelector('h4')).not.toBeNull();
        const message = card.querySelector('.formspec-ledger-card__message')!;
        expect(message.textContent).toBe('Fixed');
        expect(message.querySelector('svg[data-glyph="check"]')!.getAttribute('aria-hidden')).toBe('true');
    });

    it('renders no nested interactive elements anywhere in the primitives', () => {
        const container = actRender(
            <>
                <CarryFieldNote status="carried" sourceLabel="Carried" onConfirm={() => {}} />
                <ChangeSlip message="Changed" onUndo={() => {}} onDismiss={() => {}} />
                <VisibleSkipNotice heading="Skipped" reason="because." controlLabel="Go" onJumpToControl={() => {}} />
                <MobileLedgerCard title="Row" actionLabel="Confirm figure" onAction={() => {}} message="Check">
                    <SmartMoneyInput aria-label="Row" />
                </MobileLedgerCard>
            </>,
        );
        const interactive = 'button, a[href], input, select, textarea';
        for (const el of container.querySelectorAll(interactive)) {
            expect(el.parentElement!.closest(interactive)).toBeNull();
        }
    });
});
