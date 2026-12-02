'use client';
import { useEffect, useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { useGuest } from '@/hooks/useGuest';
import { userKey } from '@/lib/privacy/userStorage';
interface GuestPreviewBannerProps {
  /** What an account adds on this page, already in the current language. */
  message: string;
  className?: string;
}
const DISMISS_KEY = userKey(null, 'guestBannerDismissedAt');
const REAPPEAR_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
/** One-line, dismissible hint for guests. Hidden for members and for a week after being closed. */
export default function GuestPreviewBanner({ message, className = '' }: GuestPreviewBannerProps) {
  const { t, language } = useLanguage();
  const { isGuest, promptSignup } = useGuest();
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try {
      const at = Number(localStorage.getItem(DISMISS_KEY));
      setHidden(Boolean(at) && Date.now() - at < REAPPEAR_AFTER_MS);
    } catch {
      setHidden(false);
    }
  }, []);
  if (!isGuest || hidden) return null;
  const close = () => {
    setHidden(true);
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* storage blocked: hides for this visit only */ }
  };
  return (
    // Right padding keeps the buttons clear of the floating chat button.
    <section className={`w-full flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 rounded-2xl border border-primary/25 bg-primary/5 pl-4 pr-4 sm:pr-20 py-3 sm:py-2 min-h-12 ${className}`}>
      <p className="basis-full sm:basis-0 flex-1 min-w-0 text-sm text-muted-foreground">{message}</p>
      <button
        type="button"
        onClick={promptSignup}
        className="shrink-0 border border-primary/40 text-primary hover:bg-primary/10 text-sm font-bold px-3.5 min-h-10 rounded-xl transition-colors cursor-pointer"
      >
        {t.createAccount}
      </button>
      <button
        type="button"
        onClick={close}
        aria-label={language === 'en' ? 'Dismiss' : 'Cerrar'}
        className="shrink-0 size-10 -mr-2 rounded-full text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer"
      >
        <span aria-hidden className="material-symbols-outlined !text-xl">close</span>
      </button>
    </section>
  );
}
