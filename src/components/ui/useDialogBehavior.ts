import { useEffect, useRef, type RefObject } from 'react';

interface OpenDialog {
    panel: HTMLElement;
    close: () => void;
}

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, iframe, video[controls], [tabindex]:not([tabindex="-1"])';

/** Open dialogs, oldest first. Only the last one reacts to the keyboard. */
const stack: OpenDialog[] = [];
let overflowBefore = '';

/**
 * Where Tab should land to stay inside the dialog, or null to let the browser move focus.
 * `active` is the index of the focused item, or -1 when focus is on the panel itself.
 */
export function trapTarget(count: number, active: number, backwards: boolean): number | null {
    if (count === 0) return null;
    if (backwards) return active <= 0 ? count - 1 : null;
    return active === count - 1 ? 0 : null;
}

function onKeyDown(e: KeyboardEvent) {
    const top = stack[stack.length - 1];
    if (!top || e.defaultPrevented || e.isComposing) return;
    const focused = document.activeElement;
    const inside = top.panel.contains(focused);
    // Another modal that manages its own keyboard (sign-up, AI consent) is on top.
    if (!inside && focused?.closest('[aria-modal="true"], dialog[open]') && !stack.some((d) => d.panel.contains(focused))) return;

    if (e.key === 'Escape') {
        e.preventDefault();
        // Views underneath listen on window: one Escape closes one layer.
        e.stopPropagation();
        top.close();
        return;
    }
    if (e.key !== 'Tab') return;
    const items = Array.from(top.panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
    if (items.length === 0) {
        e.preventDefault();
        top.panel.focus();
        return;
    }
    if (!inside) {
        e.preventDefault();
        items[e.shiftKey ? items.length - 1 : 0].focus();
        return;
    }
    const target = trapTarget(items.length, items.indexOf(focused as HTMLElement), e.shiftKey);
    if (target === null) return;
    e.preventDefault();
    items[target].focus();
}

/**
 * Keyboard and scroll behavior of a modal while the component is mounted: focus moves in and stays
 * in, Escape closes the top dialog only, the page does not scroll and focus returns on close.
 * The panel needs `tabIndex={-1}`.
 */
export function useDialogBehavior(
    panelRef: RefObject<HTMLElement | null>,
    onClose: () => void,
    initialFocusRef?: RefObject<HTMLElement | null>,
) {
    const closeRef = useRef(onClose);
    useEffect(() => {
        closeRef.current = onClose;
    });

    useEffect(() => {
        const panel = panelRef.current;
        if (!panel) return;
        const previous = document.activeElement as HTMLElement | null;
        const entry: OpenDialog = { panel, close: () => closeRef.current() };
        if (stack.length === 0) {
            overflowBefore = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
            document.addEventListener('keydown', onKeyDown);
        }
        stack.push(entry);
        (initialFocusRef?.current ?? panel).focus({ preventScroll: true });

        return () => {
            stack.splice(stack.indexOf(entry), 1);
            if (stack.length === 0) {
                document.body.style.overflow = overflowBefore;
                document.removeEventListener('keydown', onKeyDown);
            }
            // Leave focus alone if the view that replaces the dialog already took it.
            const now = document.activeElement;
            if (previous?.isConnected && (!now || now === document.body || panel.contains(now))) previous.focus({ preventScroll: true });
        };
    }, [panelRef, initialFocusRef]);
}
