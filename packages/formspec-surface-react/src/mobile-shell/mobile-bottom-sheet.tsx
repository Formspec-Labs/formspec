/** @filedesc Controlled modal sheet with a native top layer and a non-native fallback. */
import { useEffect, useId, useRef, type PointerEvent, type ReactNode } from 'react';
import { SheetDismissContext } from './sheet-selection.js';

export interface MobileBottomSheetProps {
  open: boolean;
  title: string;
  /** Set open to false. Item callbacks run after dismissal and focus restoration. */
  onClose: () => void;
  children: ReactNode;
  closeLabel?: string;
  className?: string;
}

const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [contenteditable="true"], [tabindex]';

export function MobileBottomSheet({
  open, title, onClose, children, closeLabel = 'Close', className = '',
}: MobileBottomSheetProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  const afterClose = useRef<(() => void) | undefined>(undefined);
  const pointerOnBackdrop = useRef<boolean | undefined>(undefined);
  const dragStart = useRef<number | undefined>(undefined);

  function dismiss(select?: () => void) {
    afterClose.current = select;
    onClose();
  }

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const owner = dialog.ownerDocument;
    const opener = owner.activeElement as HTMLElement | null;
    const initial = dialog.querySelector<HTMLElement>('[data-fs-sheet-initial-focus]') ?? closeRef.current;

    let native = false;
    if (typeof dialog.showModal === 'function' && typeof dialog.close === 'function') {
      try {
        dialog.showModal();
        native = dialog.open;
      } catch {
        // Partial DOM implementations can expose the method without supporting modal dialogs.
      }
    }
    const keepFocusInside = (event: FocusEvent) => {
      if (event.target && !dialog.contains(event.target as Node)) initial?.focus();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      afterClose.current = undefined;
      onCloseRef.current();
    };
    if (!native) {
      dialog.setAttribute('data-modal-fallback', '');
      dialog.setAttribute('open', '');
      owner.addEventListener('focusin', keepFocusInside);
      owner.addEventListener('keydown', closeOnEscape);
    }
    initial?.focus();

    return () => {
      owner.removeEventListener('focusin', keepFocusInside);
      owner.removeEventListener('keydown', closeOnEscape);
      if (native && dialog.open) dialog.close();
      dialog.removeAttribute('open');
      dialog.removeAttribute('data-modal-fallback');
      dialog.style.removeProperty('--fs-surface-sheet-drag');
      dragStart.current = undefined;
      pointerOnBackdrop.current = undefined;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      const select = afterClose.current;
      afterClose.current = undefined;
      select?.();
    };
  }, [open]);

  function endDrag(event: PointerEvent<HTMLDivElement>, commit: boolean) {
    const start = dragStart.current;
    if (start === undefined) return;
    dragStart.current = undefined;
    dialogRef.current?.style.removeProperty('--fs-surface-sheet-drag');
    if (commit && event.clientY - start > 80) dismiss();
  }

  return (
    <>
      <dialog ref={dialogRef} className={`fs-surface-primitive fs-mobile-sheet ${className}`}
        aria-modal="true" aria-labelledby={titleId}
        onCancel={(event) => { event.preventDefault(); dismiss(); }}
        onClose={(event) => { if (open && !event.currentTarget.open) dismiss(); }}
        onPointerDown={(event) => { pointerOnBackdrop.current = event.target === event.currentTarget; }}
        onClick={(event) => {
          if (event.target === event.currentTarget && pointerOnBackdrop.current !== false) dismiss();
          pointerOnBackdrop.current = undefined;
        }}
        onKeyDown={(event) => {
          const dialog = event.currentTarget;
          if (!dialog.hasAttribute('data-modal-fallback') || event.defaultPrevented || event.nativeEvent.isComposing) return;
          if (event.key !== 'Tab') return;
          const stops = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) =>
            element.tabIndex >= 0 && !element.matches(':disabled') && !element.closest('[hidden], [inert]') &&
            (element.checkVisibility?.() ?? true));
          const first = stops[0];
          const last = stops[stops.length - 1];
          const focused = dialog.ownerDocument.activeElement;
          if (event.shiftKey ? focused === first : focused === last) {
            event.preventDefault();
            (event.shiftKey ? last : first)?.focus();
          }
        }}>
        <SheetDismissContext.Provider value={dismiss}>
          <div className="fs-mobile-sheet__panel">
            <div className="fs-mobile-sheet__header"
              onPointerDown={(event) => {
                if (!event.isPrimary || event.button !== 0 || (event.target as Element).closest('button')) return;
                const view = event.currentTarget.ownerDocument.defaultView;
                if (!view?.matchMedia?.('(max-width: 768px)').matches ||
                    typeof event.currentTarget.setPointerCapture !== 'function') return;
                event.currentTarget.setPointerCapture(event.pointerId);
                dragStart.current = event.clientY;
              }}
              onPointerMove={(event) => {
                if (!event.isPrimary || dragStart.current === undefined) return;
                dialogRef.current?.style.setProperty('--fs-surface-sheet-drag', `${Math.max(0, event.clientY - dragStart.current)}px`);
              }}
              onPointerUp={(event) => endDrag(event, true)}
              onPointerCancel={(event) => endDrag(event, false)}
              onLostPointerCapture={(event) => endDrag(event, false)}>
              <div className="fs-mobile-sheet__grab" aria-hidden="true" />
              <h2 id={titleId}>{title}</h2>
              <button type="button" ref={closeRef} className="fs-mobile-sheet__close" onClick={() => dismiss()}>
                {closeLabel}
              </button>
            </div>
            {open && <div className="fs-mobile-sheet__body">{children}</div>}
          </div>
        </SheetDismissContext.Provider>
      </dialog>
      <div className="fs-mobile-sheet__backdrop" aria-hidden="true" onClick={() => dismiss()} />
    </>
  );
}
