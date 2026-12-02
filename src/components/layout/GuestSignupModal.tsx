'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/stores/appStore';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';

export default function GuestSignupModal() {
  const router = useRouter();
  const { t } = useLanguage();
  const { signupPromptOpen, setSignupPromptOpen } = useAppStore();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!signupPromptOpen) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const getFocusable = () =>
      dialog
        ? Array.from(dialog.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter((el) => !el.hasAttribute('disabled'))
        : [];
    getFocusable()[0]?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSignupPromptOpen(false);
        return;
      }
      if (e.key === 'Tab') {
        const items = getFocusable();
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      prevFocus?.focus?.();
    };
  }, [signupPromptOpen, setSignupPromptOpen]);

  if (!signupPromptOpen) return null;

  const go = (path: string) => {
    setSignupPromptOpen(false);
    router.push(path);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={() => setSignupPromptOpen(false)}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="guest-modal-title"
        className="relative w-full max-w-sm rounded-[28px] border border-border bg-white dark:bg-[#201A25] p-6 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setSignupPromptOpen(false)}
          aria-label={t.guestLater}
          className="absolute top-3 right-3 grid place-items-center size-10 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer transition-colors"
        >
          <Icon name="close" size={18} />
        </button>
        <Icon name="lock" size={44} weight="regular" className="text-blossom mx-auto" />
        <h2 id="guest-modal-title" className="mt-2 text-lg font-bold text-foreground">
          {t.guestModalTitle}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">{t.guestModalBody}</p>
        <div className="mt-5 flex flex-col gap-2">
          <button
            onClick={() => go('/register')}
            className="w-full rounded-full bg-primary py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            {t.createAccount}
          </button>
          <button
            onClick={() => go('/login')}
            className="w-full rounded-full border border-border py-2.5 text-sm font-semibold text-foreground hover:bg-secondary transition-colors"
          >
            {t.guestSignIn}
          </button>
          <button
            onClick={() => setSignupPromptOpen(false)}
            className="text-xs font-medium text-muted-foreground hover:text-foreground py-1"
          >
            {t.guestLater}
          </button>
        </div>
      </div>
    </div>
  );
}
