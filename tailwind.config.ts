import type { Config } from 'tailwindcss';

// CSS-variable colors that still support opacity modifiers (bg-primary/10).
// Tailwind v3 can't add alpha to a bare var(), so mix it with transparent.
const c = (name: string) =>
  `color-mix(in srgb, var(--${name}) calc(<alpha-value> * 100%), transparent)`;

const config: Config = {
  darkMode: 'class',
  // Astryx ships its own reset (in @layer reset). Tailwind's preflight is
  // unlayered and would override Astryx component styles, so it stays off.
  corePlugins: {
    preflight: false,
  },
  content: [
    './src/app/**/*.{ts,tsx}',
    './src/components/**/*.{ts,tsx}',
    './src/features/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      // Shared width for the main app pages (dashboard, logs, health, planner...).
      // Wide enough that two-column layouts breathe on desktop without lines getting too long.
      maxWidth: {
        page: '88rem',
      },
      colors: {
        border: c('border'),
        input: c('input'),
        ring: c('ring'),
        background: c('background'),
        foreground: c('foreground'),
        primary: {
          DEFAULT: c('primary'),
          hover: c('primary-hover'),
          foreground: c('primary-foreground'),
        },
        secondary: {
          DEFAULT: c('secondary'),
          foreground: c('secondary-foreground'),
        },
        destructive: {
          DEFAULT: c('destructive'),
          foreground: c('destructive-foreground'),
        },
        muted: {
          DEFAULT: c('muted'),
          foreground: c('muted-foreground'),
        },
        accent: {
          DEFAULT: c('accent'),
          foreground: c('accent-foreground'),
        },
        popover: {
          DEFAULT: c('popover'),
          foreground: c('popover-foreground'),
        },
        card: {
          DEFAULT: c('card'),
          foreground: c('card-foreground'),
        },
        surface: c('surface'),
        'surface-hover': c('surface-hover'),
        'text-secondary': c('muted-foreground'),
        'text-tertiary': c('text-tertiary'),
        segmented: c('segmented-bg'),
        'border-separator': c('border-separator'),
        'border-empty': c('border-empty'),
        vino: { DEFAULT: c('vino'), light: c('vino-light') },
        rosa: { DEFAULT: c('rosa'), soft: c('rosa-soft'), light: c('rosa-light') },
        verde: { DEFAULT: c('verde'), dark: c('verde-dark'), ink: c('verde-ink'), soft: c('verde-soft'), 'soft-alt': c('verde-soft-alt') },
        durazno: { DEFAULT: c('durazno'), ink: c('durazno-ink'), soft: c('durazno-soft') },
        agua: { DEFAULT: c('agua'), ink: c('agua-ink'), soft: c('agua-soft') },
        lila: { DEFAULT: c('lila'), ink: c('lila-ink'), soft: c('lila-soft') },
        blossom: { DEFAULT: c('blossom'), soft: c('blossom-soft') },
        rose: c('rose'),
        lavender: { DEFAULT: c('lavender'), ink: c('lavender-ink') },
        leaf: { DEFAULT: c('leaf'), soft: c('leaf-soft'), fresh: c('leaf-fresh') },
        coral: { DEFAULT: c('coral'), bright: c('coral-bright') },
        sun: { DEFAULT: c('sun'), ink: c('sun-ink'), on: c('sun-on') },
        bud: c('bud'),
        petal: c('petal'),
        blush: c('blush'),
        peach: c('peach'),
        sage: c('sage'),
        moss: c('moss'),
        phase: { DEFAULT: c('phase'), soft: c('phase-soft') },
      },
      fontFamily: {
        sans: ['var(--font-family-body)', 'sans-serif'],
        display: ['var(--font-family-heading)', 'sans-serif'],
        body: ['var(--font-family-body)', 'sans-serif'],
        serif: ['var(--font-family-heading)', 'sans-serif'],
        heading: ['var(--font-family-heading)', 'sans-serif'],
      },
      borderRadius: {
        DEFAULT: '0.25rem',
        lg: '1rem',
        xl: '1.25rem',
        '2xl': '1.5rem',
        '3xl': '1.75rem',
        card: '28px',
        pill: '999px',
        full: '9999px',
      },
      keyframes: {
        rise: { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        'seg-fill': { from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } },
        'bar-grow': { from: { transform: 'scaleY(0)' }, to: { transform: 'scaleY(1)' } },
        'bar-flow': { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(-100%)' } },
        'bloom-petal': { from: { transform: 'scale(0.2)', opacity: '0' }, to: { transform: 'scale(1)', opacity: '1' } },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-in-from-bottom': {
          from: { transform: 'translateY(1rem)' },
          to: { transform: 'translateY(0)' },
        },
        'zoom-in': {
          from: { transform: 'scale(0.95)' },
          to: { transform: 'scale(1)' },
        },
      },
      animation: {
        rise: 'rise 450ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'seg-fill': 'seg-fill 500ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'bar-grow': 'bar-grow 700ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'bar-flow': 'bar-flow 2.4s ease-in-out infinite',
        'bloom-petal': 'bloom-petal 550ms cubic-bezier(0.2, 1.4, 0.4, 1) backwards',
        'fade-in': 'fade-in 300ms ease both',
        'slide-up': 'slide-in-from-bottom 300ms ease both',
        'zoom-in': 'zoom-in 300ms ease both',
      },
    },
  },
  plugins: [],
};

export default config;
