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
    <section className={`w-full flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2.5 rounded-2xl border border-border bg-card px-4 py-3 ${className}`}>
      <p className="basis-full sm:basis-0 flex-1 min-w-0 text-sm text-muted-foreground">{message}</p>
      <div className="flex items-center gap-1.5 shrink-0 ml-auto">
        <button
          type="button"
          onClick={promptSignup}
          className="bg-primary text-primary-foreground hover:bg-primary-hover text-sm font-semibold px-4 min-h-10 rounded-full transition-colors cursor-pointer"
        >
          {t.createAccount}
        </button>
        <button
          type="button"
          onClick={close}
          aria-label={language === 'en' ? 'Dismiss' : 'Cerrar'}
          className="size-10 -mr-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary flex items-center justify-center transition-colors cursor-pointer"
        >
          <span aria-hidden className="material-symbols-outlined !text-xl">close</span>
        </button>
      </div>
    </section>
  );
}
