'use client';

import React, { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useDialogBehavior } from './useDialogBehavior';

const SIZES = {
    sm: 'sm:max-w-md',
    md: 'sm:max-w-lg',
    lg: 'sm:max-w-3xl',
    xl: 'sm:max-w-4xl',
    full: 'sm:max-w-6xl',
} as const;

interface BaseProps {
    onClose: () => void;
    size?: keyof typeof SIZES;
    role?: 'dialog' | 'alertdialog';
    /** Focused on open. Defaults to the panel, so screen readers start at the title. */
    initialFocusRef?: React.RefObject<HTMLElement | null>;
    /** On phones, take the full height from the start (long lists that get filtered). */
    tall?: boolean;
    children: React.ReactNode;
}

interface TitledProps extends BaseProps {
    title: React.ReactNode;
    description?: React.ReactNode;
    /** Controls beside the close button. */
    headerActions?: React.ReactNode;
    /** Fixed content under the title: search, filters. */
    toolbar?: React.ReactNode;
    /** Stays visible while the body scrolls. */
    footer?: React.ReactNode;
    bodyClassName?: string;
    label?: never;
    labelledBy?: never;
}

/** The content draws its own header and close button, and says how the dialog is named. */
type BareProps = BaseProps & { title?: never } & ({ label: string; labelledBy?: never } | { labelledBy: string; label?: never });

export type DialogProps = TitledProps | BareProps;

/**
 * Modal window: a sheet at the bottom on phones, a centered card from `sm` up. Render it only while
 * open. It stays under toasts, the sign-up prompt and the AI consent (z-56 and up).
 */
export const Dialog: React.FC<DialogProps> = (props) => {
    const { onClose, size = 'md', role = 'dialog', initialFocusRef, tall, children } = props;
    const { language } = useLanguage();
    const id = useId();
    const panelRef = useRef<HTMLDivElement>(null);
    const pressedBackdrop = useRef(false);
    useDialogBehavior(panelRef, onClose, initialFocusRef);

    const titled = props.title !== undefined ? (props as TitledProps) : null;

    return createPortal(
        <div
            className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
            // Dragging out of a field and releasing on the backdrop is not a click on the backdrop.
            onPointerDown={(e) => { pressedBackdrop.current = e.target === e.currentTarget; }}
            onClick={(e) => {
                // React events cross portals: keep them from reaching the view that opened the dialog.
                e.stopPropagation();
                if (pressedBackdrop.current && e.target === e.currentTarget) onClose();
            }}
        >
            <div
                ref={panelRef}
                role={role}
                aria-modal="true"
                tabIndex={-1}
                aria-label={props.label}
                aria-labelledby={titled ? `${id}-title` : props.labelledBy}
                aria-describedby={titled?.description ? `${id}-description` : undefined}
                className={`w-full ${SIZES[size]} ${tall ? 'h-[92dvh] sm:h-auto' : ''} max-h-[92dvh] sm:max-h-[88dvh] flex flex-col overflow-hidden rounded-t-card sm:rounded-card border border-border bg-card text-foreground outline-none`}
            >
                {titled ? (
                    <>
                        <header className="shrink-0 flex flex-col gap-3 border-b border-border p-4 sm:px-6 sm:py-5">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0 flex-1 flex flex-col gap-1">
                                    <h2 id={`${id}-title`} className="text-lg sm:text-xl font-semibold leading-tight text-foreground">
                                        {titled.title}
                                    </h2>
                                    {titled.description && (
                                        <div id={`${id}-description`} className="text-sm text-muted-foreground text-pretty">
                                            {titled.description}
                                        </div>
                                    )}
                                </div>
                                {titled.headerActions}
                                <button
                                    type="button"
                                    onClick={onClose}
                                    aria-label={language === 'es' ? 'Cerrar' : 'Close'}
                                    className="size-10 -mt-1.5 -mr-2 grid place-items-center shrink-0 rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring cursor-pointer"
                                >
                                    <Icon name="close" size={20} />
                                </button>
                            </div>
                            {titled.toolbar}
                        </header>
                        <div
                            className={`flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 ${titled.footer ? '' : 'pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-6'} ${titled.bodyClassName ?? 'flex flex-col gap-4'}`}
                        >
                            {children}
                        </div>
                        {titled.footer && (
                            <footer className="shrink-0 border-t border-border p-4 sm:px-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
                                {titled.footer}
                            </footer>
                        )}
                    </>
                ) : (
                    children
                )}
            </div>
        </div>,
        document.body,
    );
};
