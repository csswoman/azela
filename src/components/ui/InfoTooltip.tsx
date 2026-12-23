'use client';
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

interface InfoTooltipProps {
    /** Accessible name for the "?" button. */
    label: string;
    children: React.ReactNode;
    className?: string;
    icon?: string;
    preferAbove?: boolean;
}

const WIDTH = 320;
const GAP = 8;
const MARGIN = 12;

/**
 * A "?" button that reveals longer explanatory text. Opens on hover, focus or
 * tap; closes on Escape, outside click or leaving. Rendered in a portal so card
 * `overflow-hidden` never clips it.
 */
export const InfoTooltip: React.FC<InfoTooltipProps> = ({ label, children, className = '', icon = 'help', preferAbove = false }) => {
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null);
    const btnRef = useRef<HTMLButtonElement>(null);
    const tipRef = useRef<HTMLDivElement>(null);
    const closeTimer = useRef<number | undefined>(undefined);
    const touch = useRef(false);
    const hovered = useRef(false);
    const id = useId();

    const place = useCallback(() => {
        const btn = btnRef.current;
        if (!btn) return;
        const r = btn.getBoundingClientRect();
        const w = Math.min(WIDTH, window.innerWidth - MARGIN * 2);
        const left = Math.max(MARGIN, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - MARGIN));
        const h = tipRef.current?.offsetHeight ?? 0;
        const canFitAbove = r.top - GAP - h > MARGIN;
        const above = (preferAbove && canFitAbove) || (r.bottom + GAP + h > window.innerHeight - MARGIN && canFitAbove);
        const top = above ? r.top - GAP - h : r.bottom + GAP;
        // Tall content that fits neither side is pinned inside the viewport and scrolls.
        setPos({ top: Math.max(MARGIN, Math.min(top, window.innerHeight - h - MARGIN)), left, above });
    }, [preferAbove]);

    useLayoutEffect(() => {
        if (open) place(); else setPos(null);
    }, [open, place]);

    useEffect(() => {
        if (!open) return;
        // Capture + preventDefault: Escape closes the tooltip first, not the dialog around it.
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.preventDefault();
            setOpen(false);
        };
        const onDown = (e: MouseEvent) => {
            const t = e.target as Node;
            if (!btnRef.current?.contains(t) && !tipRef.current?.contains(t)) setOpen(false);
        };
        window.addEventListener('keydown', onKey, true);
        document.addEventListener('mousedown', onDown);
        window.addEventListener('scroll', place, true);
        window.addEventListener('resize', place);
        return () => {
            window.removeEventListener('keydown', onKey, true);
            document.removeEventListener('mousedown', onDown);
            window.removeEventListener('scroll', place, true);
            window.removeEventListener('resize', place);
        };
    }, [open, place]);

    useEffect(() => () => window.clearTimeout(closeTimer.current), []);

    const show = () => {
        window.clearTimeout(closeTimer.current);
        setOpen(true);
    };
    const hide = () => {
        hovered.current = false;
        window.clearTimeout(closeTimer.current);
        closeTimer.current = window.setTimeout(() => setOpen(false), 120);
    };

    return (
        <>
            <button
                ref={btnRef}
                type="button"
                aria-label={label}
                aria-expanded={open}
                aria-describedby={open ? id : undefined}
                onClick={() => {
                    if (hovered.current) { hovered.current = false; return; }
                    setOpen((v) => !v);
                }}
                // Touch taps also fire mouseenter/focus, which would open and then the click would close it.
                onPointerDown={(e) => { touch.current = e.pointerType !== 'mouse'; }}
                onMouseEnter={() => { if (!touch.current) { hovered.current = true; show(); } }}
                onMouseLeave={hide}
                onFocus={(e) => e.currentTarget.matches(':focus-visible') && show()}
                onBlur={hide}
                className={`relative inline-flex shrink-0 items-center justify-center size-10 -my-2 rounded-full align-middle text-muted-foreground transition-colors hover:text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${open ? 'bg-secondary text-foreground' : ''} ${className}`}
            >
                <Icon name={icon} size={16} />
            </button>
            {open && typeof document !== 'undefined' && createPortal(
                <div
                    ref={tipRef}
                    id={id}
                    role="tooltip"
                    onMouseEnter={show}
                    onMouseLeave={hide}
                    style={{
                        top: pos?.top ?? 0,
                        left: pos?.left ?? 0,
                        visibility: pos ? 'visible' : 'hidden',
                        width: `min(${WIDTH}px, calc(100vw - ${MARGIN * 2}px))`,
                        transformOrigin: pos?.above ? 'bottom center' : 'top center',
                    }}
                    className={`fixed z-[57] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-2xl border border-border bg-card p-4 text-sm leading-relaxed text-foreground text-pretty flex flex-col gap-2 ${pos ? 'motion-safe:animate-tooltip-in' : 'opacity-0'}`}
                >
                    {children}
                </div>,
                document.body,
            )}
        </>
    );
};
