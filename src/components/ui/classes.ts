/** Class names shared by the redesigned views. */
export const card = 'bg-card rounded-card p-5 sm:p-6';
export const primaryBtn = 'inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold whitespace-nowrap hover:bg-primary-hover transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-default';
export const softBtn = 'inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-full bg-secondary text-foreground text-sm font-semibold whitespace-nowrap hover:bg-segmented transition-colors cursor-pointer disabled:opacity-50';
export const roundBtn = 'size-11 shrink-0 rounded-full grid place-items-center bg-secondary text-foreground hover:bg-segmented transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default';
export const linkBtn = 'inline-flex items-center gap-1 min-h-11 text-sm font-semibold text-vino hover:underline underline-offset-4 cursor-pointer';
export const softPill = (on: boolean) => `inline-flex items-center gap-1.5 min-h-11 px-4 rounded-full text-sm font-semibold transition-colors cursor-pointer ${on ? 'bg-foreground text-background' : 'bg-secondary text-foreground hover:bg-segmented'}`;
/** Text field on a card. */
export const field = 'block w-full min-w-0 min-h-12 rounded-2xl bg-secondary px-4 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary';
