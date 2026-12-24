import React, { useId } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { toneVars, type Tone } from '@/features/skincare/ui';

export const goLink = 'inline-flex shrink-0 items-center gap-0.5 min-h-11 pl-2 text-sm font-semibold text-foreground whitespace-nowrap hover:underline underline-offset-4';

/** Card of one care area: icon, name, link to its section. */
export const CareCard: React.FC<{
  icon: string; tone: Tone; title: string; href: string; link: string; className?: string; children: React.ReactNode;
}> = ({ icon, tone, title, href, link, className = '', children }) => {
  const id = useId();
  return (
    <section aria-labelledby={id} style={toneVars(tone)} className={`rounded-card bg-card p-5 sm:p-6 min-w-0 flex flex-col gap-5 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span aria-hidden="true" className="size-11 shrink-0 rounded-full grid place-items-center bg-[var(--c1)] text-[var(--ct)]"><Icon name={icon} size={22} /></span>
          <h2 id={id} className="text-xl font-semibold tracking-tight text-foreground">{title}</h2>
        </div>
        <Link href={href} aria-label={`${link}: ${title}`} className={goLink}>{link}<Icon name="chevron_right" size={18} /></Link>
      </div>
      {children}
    </section>
  );
};

/** For an area without records: what the person will see and where to start. */
export const Invitation: React.FC<{
  icon: string; tone: Tone; title: string; text: string; href: string; action: string; drawing: React.ReactNode; className?: string;
}> = ({ icon, tone, title, text, href, action, drawing, className = '' }) => {
  const id = useId();
  return (
    <section aria-labelledby={id} style={toneVars(tone)} className={`rounded-card bg-[var(--c1)] p-5 sm:p-6 min-w-0 flex flex-col justify-between gap-4 ${className}`}>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="size-11 shrink-0 rounded-full grid place-items-center bg-card text-[var(--ct)]"><Icon name={icon} size={22} /></span>
        <h2 id={id} className="text-xl font-semibold tracking-tight text-foreground">{title}</h2>
      </div>
      <svg viewBox="0 0 280 84" aria-hidden="true" className="h-20 w-full overflow-visible" fill="none" stroke="var(--c)" strokeWidth="3" strokeLinecap="round">{drawing}</svg>
      <p className="max-w-[44ch] text-base text-foreground text-pretty">{text}</p>
      <Link href={href} className="self-start inline-flex items-center justify-center min-h-11 px-5 rounded-full bg-card text-sm font-semibold text-foreground hover:bg-segmented transition-colors">{action}</Link>
    </section>
  );
};
