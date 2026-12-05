/** @filedesc Moves focus to a related control when the button just pressed is removed by its own action. */
import { useEffect, useLayoutEffect, useRef, type MouseEvent, type RefObject } from 'react';

type FocusRef = RefObject<HTMLElement | null>;

/** Layout timing in the browser; on the server React 18 warns about useLayoutEffect, and there is no focus. */
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Returns `press(handler)`, a click-handler factory. After the press, once the pressed button has left the DOM
 * (re-rendered away, or the whole primitive unmounted), focus moves to `target`, else to `fallback` (the
 * primitive's own root, `tabIndex={-1}`) — but only if focus actually fell to the page. The press is forgotten
 * the moment focus leaves the button for anywhere else, so a later removal never pulls focus back.
 */
export function useFocusRescue(target: FocusRef | undefined, fallback: FocusRef) {
    const pressed = useRef<HTMLElement | null>(null);
    const release = useRef<(() => void) | null>(null);

    const forget = () => {
        release.current?.();
        release.current = null;
        pressed.current = null;
    };

    const rescue = () => {
        const button = pressed.current;
        if (!button || button.isConnected) return;
        forget();
        const active = document.activeElement;
        if (active && active !== document.body && active !== button) return;
        const next = target?.current?.isConnected ? target.current : fallback.current;
        if (next?.isConnected) next.focus();
    };

    // After every commit: the parent may apply the change in this render or a later one.
    useIsomorphicLayoutEffect(rescue);
    // Passive cleanup runs after the unmounted DOM is gone, so `isConnected` is already false.
    const latest = useRef(rescue);
    latest.current = rescue;
    useEffect(() => () => latest.current(), []);

    return (handler: () => void) => (event: MouseEvent<HTMLElement>) => {
        forget();
        const button = event.currentTarget;
        // Focus leaving a button that is still in the page, or leaving it for a named element, is the person
        // moving on. A removal-time focusout (no related target, button already detached) is what we rescue.
        const onFocusOut = (focusEvent: FocusEvent) => {
            if (focusEvent.relatedTarget || button.isConnected) forget();
        };
        button.addEventListener('focusout', onFocusOut);
        release.current = () => button.removeEventListener('focusout', onFocusOut);
        pressed.current = button;
        handler();
    };
}
