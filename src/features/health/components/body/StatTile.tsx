import React from 'react';
import { Icon } from '@/components/ui/Icon';

interface StatTileProps {
  icon: string;
  /** Tailwind text color for the icon. */
  iconClass?: string;
  label: string;
  value: React.ReactNode;
  caption: React.ReactNode;
  /** Tailwind text color for the value, e.g. green when a measure went down. */
  valueClass?: string;
  /** Small button in the corner, e.g. to edit the value shown. */
  action?: { label: string; icon?: string; onClick: () => void };
}

/** One headline number with its label and a short caption. Render inside a <dl>. */
export const StatTile: React.FC<StatTileProps> = ({ icon, iconClass = 'text-primary', label, value, caption, valueClass = 'text-foreground', action }) => (
  <div className="relative bg-card rounded-3xl px-5 py-5 sm:px-6 flex flex-col gap-1 min-w-0">
    <dt className="flex items-center gap-2 text-base text-muted-foreground pr-10">
      <Icon name={icon} size={20} weight="regular" className={iconClass} />
      {label}
    </dt>
    <dd className={`mt-2 text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums ${valueClass}`}>{value}</dd>
    <dd className="text-sm text-muted-foreground text-pretty">{caption}</dd>
    {action && (
      <dd className="absolute top-3 right-3">
        <button
          type="button"
          onClick={action.onClick}
          aria-label={action.label}
          title={action.label}
          className="size-10 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary inline-flex items-center justify-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        >
          <Icon name={action.icon ?? 'edit'} size={18} />
        </button>
      </dd>
    )}
  </div>
);
