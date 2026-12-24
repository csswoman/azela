'use client';

import React from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useGuest } from '@/hooks/useGuest';
import { isGuestRoute } from '@/lib/guestAccess';

const COPY = {
    es: {
        title: 'Hoy con poco basta',
        body: 'Descansar también cuenta. Lo demás queda guardado para cuando quieras volver.',
        reliefTitle: 'Si te apetece',
        options: [
            { href: '/period-history?tab=relief', icon: 'hand_heart', tone: 'bg-rosa-soft text-vino', title: 'Aliviar el dolor', body: 'Ideas para sentirte más cómoda' },
            { href: '/routines?tab=phase', icon: 'waves', tone: 'bg-lila-soft text-lila-ink', title: 'Moverte muy suave', body: 'Solo si tu cuerpo lo pide' },
            { href: '/log', icon: 'edit_note', tone: 'bg-verde-soft text-verde-ink', title: 'Anotar cómo estás', body: 'Con un dato es suficiente' },
        ],
        care: 'Si el dolor es fuerte o distinto al habitual, busca atención médica.',
    },
    en: {
        title: 'A little is enough today',
        body: 'Rest counts too. Everything else is saved for when you want to come back.',
        reliefTitle: 'If you feel like it',
        options: [
            { href: '/period-history?tab=relief', icon: 'hand_heart', tone: 'bg-rosa-soft text-vino', title: 'Ease the pain', body: 'Ideas to feel more comfortable' },
            { href: '/routines?tab=phase', icon: 'waves', tone: 'bg-lila-soft text-lila-ink', title: 'Move very gently', body: 'Only if your body asks for it' },
            { href: '/log', icon: 'edit_note', tone: 'bg-verde-soft text-verde-ink', title: 'Note how you are', body: 'One detail is enough' },
        ],
        care: 'If the pain is strong or different from usual, seek medical care.',
    },
};

/**
 * Home on a difficult day: one calm panel with the check-in, then only what cannot wait next to
 * optional relief, and the cycle reduced to a line.
 */
export const DifficultDayView: React.FC<{
    lang: 'es' | 'en';
    checkin: React.ReactNode;
    agenda: React.ReactNode;
    cycle: React.ReactNode;
}> = ({ lang, checkin, agenda, cycle }) => {
    const c = COPY[lang];
    const { isGuest, promptSignup } = useGuest();
    const row = 'w-[calc(100%+1.25rem)] flex items-center gap-3 rounded-2xl px-2.5 py-1.5 -mx-2.5 text-left hover:bg-muted transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';
    return (
        <div className="flex flex-col gap-3 sm:gap-4">
            <section aria-labelledby="difficult-day-title" className="relative isolate overflow-hidden rounded-[28px] bg-lila-soft flex flex-col lg:flex-row lg:items-stretch">
                <div className="min-w-0 flex-1 p-5 sm:p-7 flex flex-col justify-center gap-5">
                    <div className="flex flex-col justify-center gap-2 max-lg:min-h-36 max-lg:pr-[44%] sm:max-lg:min-h-48">
                        <h2 id="difficult-day-title" className="text-foreground text-[26px] sm:text-[32px] leading-tight">{c.title}</h2>
                        <p className="text-base text-muted-foreground max-w-[46ch]">{c.body}</p>
                    </div>
                    {checkin}
                </div>
                {/* The photo is cut on its right and bottom edges: flush with the corner on wide screens, faded out below on narrow ones. */}
                <div aria-hidden="true" className="absolute -z-10 top-3 right-0 h-48 sm:h-60 lg:relative lg:top-auto lg:h-auto lg:w-[34%] shrink-0">
                    <img src="/home/rest-pillow.webp" alt="" className="h-full w-auto max-w-none max-lg:[mask-image:linear-gradient(to_bottom,black_70%,transparent)] lg:absolute lg:right-0 lg:bottom-0 lg:h-[95%] lg:[mask-image:linear-gradient(to_right,transparent,black_14%)]" />
                </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
                {agenda}
                <section aria-labelledby="relief-title" className="rounded-[28px] bg-card p-4 sm:p-5 flex flex-col gap-2">
                    <h2 id="relief-title" className="text-foreground text-xl">{c.reliefTitle}</h2>
                    <ul className="flex flex-col gap-1">
                        {c.options.map((o) => {
                            const content = (
                                <>
                                    <span className={`grid place-items-center size-11 shrink-0 rounded-full ${o.tone}`}><Icon name={o.icon} size={19} /></span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-base font-semibold text-foreground leading-snug">{o.title}</span>
                                        <span className="block text-sm text-muted-foreground">{o.body}</span>
                                    </span>
                                    <Icon name="chevron_right" size={20} className="text-muted-foreground" />
                                </>
                            );
                            return (
                                <li key={o.href}>
                                    {isGuest && !isGuestRoute(o.href.split('?')[0])
                                        ? <button type="button" onClick={promptSignup} className={row}>{content}</button>
                                        : <Link href={o.href} className={row}>{content}</Link>}
                                </li>
                            );
                        })}
                    </ul>
                </section>
            </div>
            {cycle}
            <p className="flex items-start gap-2.5 rounded-2xl bg-durazno-soft px-4 py-3 text-[15px] text-durazno-ink">
                <Icon name="medical_services" size={20} className="mt-0.5 shrink-0" />{c.care}
            </p>
        </div>
    );
};
