/** @filedesc Surface mobile shell controls, overlay interactions, and multi-form ledger semantics. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { act, StrictMode, useState, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DependencyBadge, DiffTable, FindingsSheetContent, LensBar, MobileBottomDock, MobileBottomSheet,
  MobileStickyContextBar, MobileSurfaceShell, QuickJumpSheetContent, ResumeStrip, SectionsSheetContent,
  useSheetSelection, type SheetDismiss,
} from '../src/index.js';
import { render, textOf } from './render.js';

function click(element: HTMLElement) {
  act(() => element.click());
}

function key(element: HTMLElement, value: string, options?: KeyboardEventInit) {
  act(() => {
    element.dispatchEvent(new KeyboardEvent('keydown', { ...options, bubbles: true, cancelable: true, key: value }));
  });
}

function useFallback(mode: 'absent' | 'throws' = 'absent') {
  const proto = HTMLDialogElement.prototype;
  const previous = Object.getOwnPropertyDescriptor(proto, 'showModal');
  Object.defineProperty(proto, 'showModal', {
    configurable: true,
    value: mode === 'throws' ? () => { throw new Error('showModal not supported'); } : undefined,
  });
  return () => {
    if (previous) Object.defineProperty(proto, 'showModal', previous);
    else Reflect.deleteProperty(proto, 'showModal');
  };
}

function SheetHarness({ children, onClose }: { children: ReactNode; onClose: (() => void) | undefined }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" id="sheet-opener" onClick={() => setOpen(true)}>Open sheet</button>
      <button type="button" id="destination">Destination</button>
      <MobileBottomSheet open={open} title="Navigate the form" onClose={() => { onClose?.(); setOpen(false); }}>
        {children}
      </MobileBottomSheet>
    </>
  );
}

function openSheet(children: ReactNode, onClose?: () => void) {
  const el = render(<StrictMode><SheetHarness onClose={onClose}>{children}</SheetHarness></StrictMode>);
  const opener = el.querySelector<HTMLButtonElement>('#sheet-opener')!;
  const dialog = el.querySelector('dialog')!;
  opener.focus();
  click(opener);
  expect(dialog.open).toBe(true);
  return { el, opener, dialog, close: dialog.querySelector<HTMLButtonElement>('.fs-mobile-sheet__close')! };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('mobile context and dock', () => {
  it('updates the spoken ruler and save state without replacing the live region', () => {
    const open = vi.fn();
    const sectionTitle = 'Reporting, organization details, and certification contacts';
    function Context() {
      const [saved, setSaved] = useState(false);
      return (
        <MobileStickyContextBar sectionTitle={sectionTitle} ticks={[{ state: saved ? 'answered' : 'open' }]}
          saveState={saved ? { label: 'Saved' } : { label: 'Saving', tone: 'saving' }}
          onSectionClick={() => { open(); setSaved(true); }} />
      );
    }
    const el = render(<Context />);
    const section = el.querySelector('button')!;
    const ruler = el.querySelector('[role="img"]')!;
    const status = el.querySelector('[role="status"]')!;
    expect(section.textContent).toBe(sectionTitle);
    expect(section.title).toBe(sectionTitle);
    expect(ruler.getAttribute('aria-label')).toBe('1 line: 1 required open');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toBe('Saving');
    click(section);
    expect(open).toHaveBeenCalledOnce();
    expect(ruler.getAttribute('aria-label')).toBe('1 line: 1 answered');
    expect(el.querySelector('[role="status"]')).toBe(status);
    expect(status.textContent).toBe('Saved');
  });

  it('renders a plain title when there is no section action', () => {
    const el = render(<MobileStickyContextBar sectionTitle="Contacts" />);
    expect(textOf(el)).toBe('Contacts');
    expect(el.querySelector('button, svg')).toBeNull();
  });

  it('calls each action and honors a disabled primary action', () => {
    const sections = vi.fn();
    const findings = vi.fn();
    const jump = vi.fn();
    const primary = vi.fn();
    const el = render(<MobileBottomDock sectionsLabel="Contents" onOpenSections={sections}
      onOpenFindings={findings} onOpenJump={jump}
      primaryAction={{ label: 'Next', ariaLabel: 'Next section', onClick: primary }} />);
    expect(el.querySelector('nav')?.getAttribute('aria-label')).toBe('Form actions');
    const buttons = [...el.querySelectorAll('button')];
    expect(buttons.map(textOf)).toEqual(['Contents', 'Findings', 'Jump', 'Next']);
    expect(buttons[3]?.getAttribute('aria-label')).toBe('Next section');
    buttons.forEach(click);
    [sections, findings, jump, primary].forEach((action) => expect(action).toHaveBeenCalledOnce());

    const disabled = render(<MobileBottomDock primaryAction={{ label: 'Next', onClick: primary, disabled: true }} />);
    const button = disabled.querySelector('button')!;
    expect(button.disabled).toBe(true);
    click(button);
    expect(primary).toHaveBeenCalledOnce();
  });

  it.each([
    [3, 'error', '3'],
    [2, 'warning', '2'],
    [1, 'none', '1'],
    [0, 'warning', null],
  ] as const)('renders count %s with %s severity', (count, severity, text) => {
    const el = render(<MobileBottomDock onOpenFindings={() => {}} findingsCount={count} findingsSeverity={severity} />);
    const badge = el.querySelector('.fs-mobile-dock__badge');
    if (text === null) expect(badge).toBeNull();
    else {
      expect(badge?.textContent).toBe(text);
      expect(badge?.getAttribute('data-tone')).toBe(severity);
    }
  });

  it('places dock clearance on a shared shell only when a dock is present', () => {
    const empty = render(<MobileSurfaceShell dockHeight="80px"><main /></MobileSurfaceShell>);
    expect(empty.querySelector('[data-has-dock]')).toBeNull();
    expect(empty.querySelector<HTMLElement>('.fs-surface-mobile-shell')?.style.length).toBe(0);
    const full = render(<MobileSurfaceShell dockHeight="80px" dock={{ onOpenJump: () => {} }}><main /></MobileSurfaceShell>);
    const host = full.querySelector<HTMLElement>('[data-has-dock="true"]')!;
    expect(host.style.getPropertyValue('--fs-surface-dock-size')).toBe('80px');
    expect(host.querySelector('main + .fs-mobile-dock')).not.toBeNull();
  });
});

describe('mobile sheet', () => {
  it('uses the native modal API and closes on cancel with focus restored', () => {
    const show = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const finish = vi.spyOn(HTMLDialogElement.prototype, 'close');
    const onClose = vi.fn();
    const { dialog, opener, close } = openSheet(<p>Details</p>, onClose);
    expect(show).toHaveBeenCalledOnce();
    expect(dialog.hasAttribute('data-modal-fallback')).toBe(false);
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toBe('Navigate the form');
    expect(document.activeElement).toBe(close);

    const cancel = new Event('cancel', { cancelable: true });
    act(() => { dialog.dispatchEvent(cancel); });
    expect(cancel.defaultPrevented).toBe(true);
    expect(finish).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it.each(['Escape', 'backdrop', 'close button'] as const)('falls back and restores focus after %s', (method) => {
    const restore = useFallback(method === 'close button' ? 'throws' : 'absent');
    try {
      const onClose = vi.fn();
      const { el, dialog, opener, close } = openSheet(<button type="button">Last item</button>, onClose);
      expect(dialog.hasAttribute('data-modal-fallback')).toBe(true);
      expect(document.activeElement).toBe(close);
      const last = dialog.querySelectorAll('button')[1]!;
      key(close, 'Tab', { shiftKey: true });
      expect(document.activeElement).toBe(last);
      key(last, 'Tab');
      expect(document.activeElement).toBe(close);

      if (method === 'Escape') {
        key(document.body, 'Escape', { isComposing: true });
        expect(dialog.open).toBe(true);
        key(document.body, 'Escape');
      }
      else if (method === 'backdrop') click(el.querySelector<HTMLElement>('.fs-mobile-sheet__backdrop')!);
      else click(close);
      expect(dialog.open).toBe(false);
      expect(onClose).toHaveBeenCalledOnce();
      expect(document.activeElement).toBe(opener);
      key(document.body, 'Escape');
      expect(onClose).toHaveBeenCalledOnce();
    } finally {
      restore();
    }
  });

  it('lets custom sheet children dismiss through the public hook before focusing a field', () => {
    const focusDestination = vi.fn(() => {
      expect(dialog.open).toBe(false);
      expect(document.activeElement).toBe(opener);
      field.focus();
    });
    function CustomContent() {
      const select: SheetDismiss = useSheetSelection();
      return <button type="button" id="go-to-field" onClick={() => select(focusDestination)}>Go to field</button>;
    }
    const field = document.createElement('input');
    document.body.appendChild(field);
    const { dialog, opener } = openSheet(<CustomContent />);
    click(dialog.querySelector<HTMLButtonElement>('#go-to-field')!);
    expect(focusDestination).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(field);
  });

  it('renders shared destination IDs without React key collisions', () => {
    const errors = vi.spyOn(console, 'error');
    const el = render(<>
      <QuickJumpSheetContent onSelectItem={() => {}} items={[
        { id: 'contact', kind: 'line', label: 'Contact line' },
        { id: 'contact', kind: 'finding', label: 'Contact finding' },
      ]} />
      <FindingsSheetContent onSelectFinding={() => {}} findings={[
        { id: 'contact', severity: 'error', label: 'Contact', message: 'Missing first name' },
        { id: 'contact', severity: 'error', label: 'Contact', message: 'Missing last name' },
        { id: 'contact', severity: 'warning', label: 'Contact', message: 'Check title' },
      ]} />
    </>);
    expect(el.querySelectorAll('[role="option"]')).toHaveLength(2);
    expect(el.querySelectorAll('button.fs-mobile-sheet__row')).toHaveLength(3);
    expect(errors).not.toHaveBeenCalled();
  });

  it('only treats native clicks on the dialog itself as backdrop clicks', () => {
    const { dialog, opener } = openSheet(<button type="button" id="inside">Inside</button>);
    click(dialog.querySelector<HTMLButtonElement>('#inside')!);
    expect(dialog.open).toBe(true);
    click(dialog);
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('shows section progress and its legend, then selects and dismisses', () => {
    const select = vi.fn();
    const { dialog, opener } = openSheet(<SectionsSheetContent currentSectionId="report"
      sections={[{ id: 'report', title: 'Reporting', answeredCount: 1, totalCount: 2,
        ticks: [{ state: 'answered' }, { state: 'open' }] }]} onSelectSection={select} />);
    const row = dialog.querySelector<HTMLButtonElement>('.fs-mobile-sheet__row')!;
    expect(row.getAttribute('aria-current')).toBe('true');
    expect(textOf(row)).toContain('1 of 2 answered');
    expect(row.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('2 lines: 1 answered, 1 required open');
    expect(dialog.querySelectorAll('.formspec-ruler-legend li')).toHaveLength(7);
    click(row);
    expect(select).toHaveBeenCalledWith('report');
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('shows both finding severities and lets the destination take focus after dismissal', () => {
    const select = vi.fn(() => {
      document.querySelector<HTMLButtonElement>('#destination')!.focus();
    });
    const { el, dialog } = openSheet(<FindingsSheetContent onSelectFinding={select} findings={[
      { id: 'ref', label: 'Registration reference', message: 'Enter a number', severity: 'error' },
      { id: 'cost', label: 'Cost', message: 'Check the amount', severity: 'warning' },
    ]} />);
    const rows = [...dialog.querySelectorAll<HTMLButtonElement>('.fs-mobile-sheet__row')];
    expect(rows.map((row) => row.dataset.tone)).toEqual(['error', 'warning']);
    expect(textOf(rows[0]!)).toContain('Error — Enter a number');
    expect(rows[0]?.lastElementChild?.textContent).toBe('Go');
    expect(el.querySelector('button :is(button, a, input, select, [role="button"])')).toBeNull();
    click(rows[0]!);
    expect(select).toHaveBeenCalledWith('ref');
    expect(dialog.open).toBe(false);
    expect(document.activeElement?.id).toBe('destination');
  });

  it('filters all jump kinds and navigates results with the input retaining focus', () => {
    const select = vi.fn();
    const { dialog, opener } = openSheet(<QuickJumpSheetContent onSelectItem={select} items={[
      { id: 'fix', label: 'Correct address', kind: 'finding' },
      { id: 'section', label: 'Contact information', kind: 'section' },
      { id: 'line', label: 'Line 4 Contacts', kind: 'line' },
      { id: 'review', label: 'Review and certify', kind: 'view', keywords: 'submit' },
    ]} />);
    const input = dialog.querySelector<HTMLInputElement>('[role="combobox"]')!;
    const active = () => document.getElementById(input.getAttribute('aria-activedescendant')!);
    const query = (value: string) => act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    expect(document.activeElement).toBe(input);
    const empty = dialog.querySelector<HTMLElement>('[role="status"]')!;
    expect(empty.hidden).toBe(false);
    expect(empty.textContent).toBe('');
    expect(dialog.querySelectorAll('[role="option"]')).toHaveLength(4);
    query('contact');
    expect(dialog.querySelectorAll('[role="option"]')).toHaveLength(2);
    expect(textOf(active())).toContain('Contact information');
    key(input, 'ArrowDown');
    expect(textOf(active())).toContain('Line 4 Contacts');
    expect(active()?.getAttribute('aria-selected')).toBe('true');
    key(input, 'ArrowUp');
    expect(textOf(active())).toContain('Contact information');
    query('no result');
    expect(dialog.querySelector('[role="status"]')).toBe(empty);
    expect(empty.hidden).toBe(false);
    expect(empty.textContent).toBe('No destinations match.');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.hasAttribute('aria-activedescendant')).toBe(false);
    query('view submit');
    expect(empty.textContent).toBe('');
    expect(textOf(active())).toContain('Review and certify');
    expect(document.activeElement).toBe(input);
    key(input, 'Enter');
    expect(select).toHaveBeenCalledWith('review');
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('server-renders an initially requested sheet with no browser globals or modal side effects', () => {
    vi.stubGlobal('window', undefined);
    vi.stubGlobal('document', undefined);
    vi.stubGlobal('HTMLDialogElement', undefined);
    const markup = renderToString(<MobileBottomSheet open title="Jump" onClose={() => {}}>
      <QuickJumpSheetContent items={[]} onSelectItem={() => {}} />
    </MobileBottomSheet>);
    expect(markup).toContain('<dialog');
    expect(markup).toContain('aria-modal="true"');
    expect(markup).not.toMatch(/<dialog[^>]*\sopen(?:[\s=>])/);
  });
});

describe('multi-form orientation', () => {
  it('provides a single Resume action and separate start and submit prerequisites', () => {
    const resume = vi.fn();
    const el = render(<>
      <ResumeStrip lastHere="3 days ago" leftOffIn="Annual report, line 10" onResume={resume} />
      <DependencyBadge toSubmit="Signed annual report" />
    </>);
    expect(el.querySelector('.fs-resume-strip p')?.textContent).toBe('Last here 3 days ago. You left off in Annual report, line 10.');
    expect(el.querySelectorAll('button')).toHaveLength(1);
    click(el.querySelector('button')!);
    expect(resume).toHaveBeenCalledOnce();
    expect([...el.querySelectorAll('dt')].map(textOf)).toEqual(['To start', 'To submit']);
    expect([...el.querySelectorAll('dd')].map(textOf)).toEqual(['Ready now', 'Signed annual report']);
  });

  it('keeps lens counts and the controlled pressed state in sync', () => {
    const select = vi.fn();
    const lenses = [
      { id: 'all', label: 'All lines', count: 23 }, { id: 'my', label: 'My turn', count: 7 },
      { id: 'returned', label: 'Returned', count: 1 }, { id: 'open', label: 'Open questions', count: 2 },
    ];
    function Lenses() {
      const [selected, setSelected] = useState('all');
      return <LensBar lenses={lenses} selectedId={selected} onSelectLens={(id) => { select(id); setSelected(id); }} />;
    }
    const el = render(<Lenses />);
    const buttons = [...el.querySelectorAll('button')];
    expect(el.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('Show lines');
    expect(buttons.map(textOf)).toEqual(['All lines 23', 'My turn 7', 'Returned 1', 'Open questions 2']);
    expect(buttons[0]?.getAttribute('aria-pressed')).toBe('true');
    click(buttons[1]!);
    expect(select).toHaveBeenCalledWith('my');
    expect(buttons[0]?.getAttribute('aria-pressed')).toBe('false');
    expect(buttons[1]?.getAttribute('aria-pressed')).toBe('true');
  });

  it('compares prior and current values with scoped headers and stacks text rather than squeezing it', () => {
    const el = render(<DiffTable caption="Changed since last filing" priorLabel="2025" currentLabel="2026" rows={[
      { id: 'email', line: 'Email', prior: 'reports@northfield.example', current: 'admin@northfield.example', note: 'Edited by you' },
      { id: 'money', line: 'Cash', prior: '$185,000', current: '$190,000' },
      { id: 'date', line: 'Date', prior: '02/27/2025', current: '2026-02-27' },
      { id: 'url', line: 'Website', prior: 'example.org/a', current: 'example.org/b' },
      { id: 'text', line: 'Program', prior: 'Northfield summer program', current: 'Winter program' },
    ]} />);
    expect(textOf(el.querySelector('caption'))).toBe('Changed since last filing');
    expect([...el.querySelectorAll('thead th[scope="col"]')].map(textOf)).toEqual(['Line', '2025', '2026', 'Note']);
    const rows = [...el.querySelectorAll<HTMLTableRowElement>('tbody tr')];
    expect(rows.map((row) => row.dataset.diffLayout)).toEqual(['stacked', 'pair', 'pair', 'stacked', 'stacked']);
    expect(rows[0]?.querySelector('th[scope="row"]')?.textContent).toBe('Email');
    expect(rows[0]?.querySelector('del')?.textContent).toBe('reports@northfield.example');
    expect(rows[1]?.querySelector('strong')?.textContent).toBe('$190,000');
  });
});

describe('mobile shell CSS', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/formspec-surface.css'), 'utf8');

  it('maps standalone shell ink, panel and severity colors in system dark and both explicit appearances', () => {
    const system = css.slice(css.indexOf('@media (prefers-color-scheme: dark)'), css.indexOf('/* Let the browser'));
    const explicit = (scheme: 'dark' | 'light') => css.slice(css.indexOf(`.fs-surface-route[data-fs-appearance='${scheme}'],`)).split('}')[0]!;
    for (const rules of [system, explicit('dark'), explicit('light')]) {
      expect(rules).toMatch(/\.fs-surface-primitive[^{}]*\{/);
      for (const alias of ['ink', 'panel', 'danger', 'warning', 'success', 'carry']) {
        expect(rules).toContain(`--fs-surface-${alias}:`);
      }
    }
    expect(system).toMatch(/--fs-surface-ink: var\(--formspec-color-dark-foreground/);
    expect(explicit('light')).toMatch(/--fs-surface-ink: var\(--formspec-color-foreground/);
  });

  it('enforces a 44px mobile/coarse chrome floor while keeping 48px rows and dock actions', () => {
    const floor = css.slice(css.indexOf('@media (pointer: coarse), (max-width: 768px) {')).split('@media')[1]!;
    for (const selector of ['.fs-surface-header', '.fs-surface-nav', '.fs-surface-transition__button', '.fs-mobile-dock button', '.fs-mobile-sheet__row']) {
      expect(floor).toContain(selector);
    }
    expect(floor).toContain('min-height: var(--formspec-touch-min, 44px);');
    expect(floor).toContain('min-width: var(--formspec-touch-min, 44px);');
    expect(css).toMatch(/\.fs-mobile-dock__trigger \{[^}]*min-width: 52px;[^}]*min-height: 48px;/);
    expect(css).toMatch(/\.fs-mobile-sheet__row \{[^}]*min-height: 48px;/);
  });

  it('reserves the dock clearance for focus scrolling and limits notch padding to the drawer', () => {
    const mobile = css.split('@media (max-width: 768px) {')[1]?.split('\n@media ')[0] ?? '';
    expect(mobile).toMatch(/\.fs-surface-mobile-shell\[data-has-dock="true"\] :is\(input, select, textarea, button, a\[href\], \[tabindex\]\) \{\s*scroll-margin-block-end: calc\(var\(--formspec-dock-clearance, 64px\) \+ 0.5rem\);/);
    expect(mobile).toMatch(/max-height: 86vh;\s*max-height: 86dvh;/);
    expect(mobile).toMatch(/\.fs-mobile-sheet__panel \{\s*padding-block-start: 0;/);
    expect(css).toMatch(/\.fs-mobile-sheet \{[^}]*inset-inline-end: 0;/);
    expect(css).toMatch(/@media \(width > 64rem\) \{\s*\.fs-mobile-context \{\s*top: var\(--fs-surface-header-height, 0px\);/);
  });

  it('uses the touch token and preserves visible selection rules in forced colors', () => {
    for (const selector of ['button.fs-mobile-context__title', '.fs-mobile-sheet__close', '.fs-lens-bar button', '.fs-resume-strip button']) {
      const rules = css.split(`\n${selector} {`).slice(1).map((rule) => rule.split('}')[0]);
      expect(rules.join('\n')).toContain('min-height: var(--formspec-touch-min, 44px);');
    }
    const forced = css.split('@media (forced-colors: active) {').at(-1)?.split('\n@media ')[0];
    for (const selector of ['[role="option"][aria-selected="true"]', '.fs-mobile-sheet__row[aria-current="true"]', '.fs-lens-bar button[aria-pressed="true"]']) {
      expect(forced).toContain(selector);
    }
    expect(forced).toContain('outline: 2px solid Highlight;');
    expect(forced).toMatch(/\.fs-mobile-context::after \{[^}]*border-block-end: 1px solid CanvasText;/);
  });

  it('shares a 64px-floored dock clearance, bridges ChangeSlip tokens, and updates sticky offset for the context bar', () => {
    expect(css).toMatch(/\.fs-surface-mobile-shell\[data-has-dock="true"\],\s*\.fs-mobile-dock \{\s*--formspec-dock-height: max\(64px, var\(--fs-surface-dock-size, 64px\)\);\s*--formspec-dock-clearance: calc\(var\(--formspec-dock-height, 64px\) \+ env\(safe-area-inset-bottom, 0px\)\);/);
    expect(css).toMatch(/:is\(\.fs-surface-mobile-shell, \.fs-mobile-context, \.fs-mobile-sheet__sections\) \{[^}]*--formspec-default-text: var\(--fs-surface-ink\);[^}]*--formspec-default-bg: var\(--fs-surface-panel\);/);
    expect(css).toMatch(/\.fs-surface-mobile-shell:has\(\.fs-mobile-context\) \{\s*--formspec-sticky-offset: calc\(var\(--formspec-touch-min, 44px\) \+ 0.75rem\);/);
    expect(css).toMatch(/@media \(width > 64rem\) \{[\s\S]*?\.fs-surface-mobile-shell:has\(\.fs-mobile-context\) \{\s*--formspec-sticky-offset: calc\(var\(--fs-surface-header-height, 0px\) \+ var\(--formspec-touch-min, 44px\) \+ 1rem\);/);
    expect(css).toMatch(/\.fs-diff-table tr\[data-diff-layout="stacked"\][^{}]*\{\s*grid-column: 1 \/ -1;/);
  });
});
