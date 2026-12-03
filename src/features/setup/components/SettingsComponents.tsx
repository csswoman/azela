import React, { useId } from 'react';
import { Icon } from '@/components/ui/Icon';

/* Shared look for the settings page: white cards, soft pink icon tiles, pill inputs. */

export const inputCls =
    'w-full h-14 rounded-full bg-secondary px-6 text-base text-foreground placeholder:text-text-tertiary border border-transparent focus:outline-none focus:border-primary focus:bg-card transition-colors disabled:opacity-60';
export const btnPrimary =
    'inline-flex items-center justify-center gap-2 min-h-12 px-7 rounded-full bg-primary text-primary-foreground font-bold hover:bg-primary-hover transition-colors disabled:bg-primary/25 disabled:cursor-not-allowed';
export const btnSoft =
    'inline-flex items-center justify-center gap-2 min-h-12 px-6 rounded-full bg-card text-foreground font-bold border border-border shadow-sm hover:bg-surface-hover transition-colors disabled:opacity-50';
export const btnMuted =
    'inline-flex items-center justify-center gap-2 min-h-12 px-6 rounded-full bg-secondary text-foreground font-bold hover:bg-surface-hover transition-colors disabled:opacity-50';

interface SettingsPanelProps {
    title: string;
    icon: string;
    description?: React.ReactNode;
    danger?: boolean;
    children: React.ReactNode;
}

/** A settings card: icon tile, title and optional one-line description. */
export const SettingsPanel: React.FC<SettingsPanelProps> = ({ title, icon, description, danger, children }) => {
    const id = useId();
    return (
        <section
            aria-labelledby={id}
            className={`rounded-card bg-card p-5 sm:p-8 border ${danger ? 'border-rosa/50' : 'border-border/70'}`}
        >
            <header className="flex items-start gap-4 mb-6">
                <span className={`size-12 shrink-0 rounded-2xl flex items-center justify-center ${danger ? 'bg-destructive/10 text-destructive' : 'bg-rosa-soft text-rosa'}`}>
                    <Icon name={icon} size={22} />
                </span>
                <div className="min-w-0 pt-0.5">
                    <h2 id={id} className={`text-xl font-bold leading-tight ${danger ? 'text-destructive' : 'text-foreground'}`}>{title}</h2>
                    {description && <p className="mt-1 text-sm sm:text-base text-muted-foreground">{description}</p>}
                </div>
            </header>
            {children}
        </section>
    );
};

interface SegmentedProps<T extends string> {
    label: string;
    name: string;
    value: T | undefined;
    options: { id: T; label: string }[];
    onChange: (id: T) => void;
    /** Use on a muted surface so the track stands out. */
    onMuted?: boolean;
    hideLabel?: boolean;
}

/** Pill-shaped single choice built on real radio inputs. */
export function Segmented<T extends string>({ label, name, value, options, onChange, onMuted, hideLabel }: SegmentedProps<T>) {
    return (
        <fieldset className="min-w-0">
            <legend className={hideLabel ? 'sr-only' : 'text-sm font-bold text-foreground mb-2.5'}>{label}</legend>
            <div className={`inline-flex flex-wrap gap-1 p-1 rounded-[1.75rem] max-w-full ${onMuted ? 'bg-card' : 'bg-secondary'}`}>
                {options.map((o) => (
                    <label
                        key={o.id}
                        className={`relative min-h-11 px-4 sm:px-5 inline-flex items-center rounded-full text-sm sm:text-base cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary ${value === o.id ? 'bg-foreground text-background font-bold' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                        <input type="radio" name={name} className="sr-only" checked={value === o.id} onChange={() => onChange(o.id)} />
                        {o.label}
                    </label>
                ))}
            </div>
        </fieldset>
    );
}

interface SwitchRowProps {
    title: string;
    description?: string;
    checked: boolean;
    disabled?: boolean;
    onChange: (checked: boolean) => void;
}

/** A muted row with a title, an optional hint and an on/off switch on the right. */
export const SwitchRow: React.FC<SwitchRowProps> = ({ title, description, checked, disabled, onChange }) => (
    <label className={`flex items-center justify-between gap-4 rounded-3xl bg-secondary px-5 sm:px-6 py-5 ${disabled ? 'opacity-60' : 'cursor-pointer'}`}>
        <span className="flex flex-col gap-1 min-w-0">
            <span className="text-base font-bold text-foreground">{title}</span>
            {description && <span className="text-sm text-muted-foreground">{description}</span>}
        </span>
        <span className="relative shrink-0">
            <input
                type="checkbox"
                role="switch"
                className="peer sr-only"
                checked={checked}
                disabled={disabled}
                onChange={(e) => onChange(e.target.checked)}
            />
            <span
                aria-hidden="true"
                className="block w-[3.25rem] h-8 rounded-full border transition-colors bg-rosa-soft border-border-empty peer-checked:bg-primary peer-checked:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 ring-offset-background after:absolute after:top-1 after:left-1 after:size-6 after:rounded-full after:bg-card after:shadow after:transition-transform peer-checked:after:translate-x-5"
            />
        </span>
    </label>
);

interface FormFieldProps {
    label: string;
    hint?: string;
    htmlFor?: string;
    children: React.ReactNode;
}

export const FormField: React.FC<FormFieldProps> = ({ label, hint, htmlFor, children }) => (
    <div className="flex flex-col gap-2.5">
        <label htmlFor={htmlFor} className="text-sm font-bold text-foreground">{label}</label>
        {children}
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
);

export type Status = { type: 'success' | 'error'; text: string } | null;

export const StatusText: React.FC<{ status: Status }> = ({ status }) =>
    status ? (
        <p
            role={status.type === 'error' ? 'alert' : 'status'}
            className={`text-sm font-medium ${status.type === 'success' ? 'text-leaf' : 'text-destructive'}`}
        >
            {status.text}
        </p>
    ) : null;
