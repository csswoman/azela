import Link from 'next/link';
import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import { getAiConsents, AI_CONSENT_CHANGED_EVENT, AI_CONSENT_REVOKED_EVENT } from '@/lib/ai/consent';
import { AI_CONSENT_SCOPES, type AiConsentState } from '@/lib/ai/consentKey';
import { Icon } from '@/components/ui/Icon';
import {
    SettingsPanel, FormField, StatusText, Segmented, SwitchRow, btnPrimary, btnSoft, inputCls, type Status,
} from './components/SettingsComponents';
import HealthWebhookSettings from './HealthWebhookSettings';
import PrivacySettings from './PrivacySettings';
import PartnerSharing from './PartnerSharing';
import GoalSettings, { GOAL_META } from './GoalSettings';
import CustomizeSettings from './CustomizeSettings';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { SyncNotice } from '@/components/ui/SyncNotice';
import { SyncStateBadge } from '@/components/ui/SyncStateBadge';
import { useSyncSummary } from '@/hooks/useSyncSummary';

type TabId = 'profile' | 'goal' | 'customize' | 'display' | 'watch' | 'partner' | 'security' | 'privacy';

const TABS: { id: TabId; icon: string; es: string; en: string }[] = [
    { id: 'profile', icon: 'person', es: 'Perfil', en: 'Profile' },
    { id: 'goal', icon: 'flag', es: 'Objetivo', en: 'Goal' },
    { id: 'customize', icon: 'tune', es: 'Personalizar', en: 'Customize' },
    { id: 'display', icon: 'visibility', es: 'Visualización', en: 'Display' },
    { id: 'watch', icon: 'watch', es: 'Reloj y apps', en: 'Watch and apps' },
    { id: 'partner', icon: 'heart', es: 'Pareja', en: 'Partner' },
    { id: 'security', icon: 'shield', es: 'Seguridad', en: 'Security' },
    { id: 'privacy', icon: 'lock', es: 'Privacidad y datos', en: 'Privacy and data' },
];
const isTab = (v: string): v is TabId => TABS.some((t) => t.id === v);

const initialsOf = (name: string, email: string) => {
    const fromName = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('');
    return (fromName || email.slice(0, 1) || '?').toUpperCase();
};

const Avatar: React.FC<{ url: string | null; initials: string; className: string }> = ({ url, initials, className }) =>
    url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className={`rounded-full object-cover shrink-0 ${className}`} />
    ) : (
        <span aria-hidden="true" className={`rounded-full shrink-0 flex items-center justify-center font-bold text-white bg-[linear-gradient(140deg,#E8517E,#8E1D4A)] ${className}`}>
            {initials}
        </span>
    );

/** 0 = empty, 1 = weak, 2 = fair, 3 = strong. Only a hint; the server enforces the rules. */
const passwordStrength = (pw: string) => {
    if (!pw) return 0;
    if (pw.length < 6) return 1;
    const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
    if (pw.length >= 12 || (pw.length >= 8 && kinds >= 3)) return 3;
    if (pw.length >= 8 || kinds >= 2) return 2;
    return 1;
};

const Settings: React.FC = () => {
    const { t, language, setLanguage } = useLanguage();
    const { theme, setTheme } = useTheme();
    const { hideNumbers, hidePredictions, update: updateDisplayPrefs } = useDisplayPrefs();
    const answers = useOnboardingAnswers();
    const syncSummary = useSyncSummary();
    const es = language === 'es';
    const [fullName, setFullName] = useState('');
    const [savedName, setSavedName] = useState('');
    const [email, setEmail] = useState('');
    const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [busy, setBusy] = useState<'profile' | 'avatar' | 'password' | null>(null);
    const [profileMsg, setProfileMsg] = useState<Status>(null);
    const [passwordMsg, setPasswordMsg] = useState<Status>(null);
    const [signedIn, setSignedIn] = useState<boolean | null>(null);
    const [aiConsents, setAiConsents] = useState<AiConsentState | null>(null);
    const [tab, setTab] = useState<TabId>('profile');
    const fileInputRef = useRef<HTMLInputElement>(null);
    const navRef = useRef<HTMLDivElement>(null);
    const panelsRef = useRef<HTMLDivElement>(null);

    const friendlyError = (err: any, fallback: string) => {
        const m = String(err?.message ?? '');
        if (/weak|at least|too short|characters/i.test(m)) return es ? 'La contraseña es demasiado corta o débil. Usa al menos 6 caracteres.' : 'That password is too short or weak. Use at least 6 characters.';
        if (/same password|different from the old/i.test(m)) return es ? 'La nueva contraseña debe ser distinta de la actual.' : 'The new password must differ from the current one.';
        if (/jwt|session|not authenticated|user not found|expired/i.test(m)) return es ? 'Tu sesión expiró. Vuelve a iniciar sesión.' : 'Your session expired. Sign in again.';
        if (/rate|too many/i.test(m)) return es ? 'Demasiados intentos. Espera un momento.' : 'Too many attempts. Wait a moment.';
        if (/fetch|network/i.test(m)) return es ? 'Sin conexión. Revisa tu internet e inténtalo otra vez.' : 'No connection. Check your internet and try again.';
        return fallback;
    };

    const nameDirty = signedIn === true && fullName.trim() !== savedName;
    const dirty = nameDirty || newPassword !== '' || confirmPassword !== '';
    useEffect(() => {
        if (!dirty) return;
        const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    // The open tab lives in the URL hash so links like /settings#watch land on it.
    useEffect(() => {
        const sync = () => { const h = window.location.hash.slice(1); if (isTab(h)) setTab(h); };
        sync();
        window.addEventListener('hashchange', sync);
        return () => window.removeEventListener('hashchange', sync);
    }, []);

    useEffect(() => {
        // Scroll only the chip row on small screens; scrollIntoView would also move the page.
        const nav = navRef.current;
        const chip = nav?.querySelector<HTMLElement>(`[data-tab="${tab}"]`);
        if (nav && chip && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: chip.offsetLeft - (nav.clientWidth - chip.offsetWidth) / 2, behavior: 'smooth' });
    }, [tab]);

    const selectTab = (id: TabId, focus = false) => {
        setTab(id);
        window.history.replaceState(null, '', `#${id}`);
        if (focus) document.getElementById(`tab-${id}`)?.focus();
        const top = panelsRef.current?.getBoundingClientRect().top ?? 0;
        if (top < 0) panelsRef.current?.scrollIntoView({ block: 'start' });
    };

    const onTabKey = (e: React.KeyboardEvent) => {
        const i = TABS.findIndex((x) => x.id === tab);
        const next = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        selectTab(TABS[(next + TABS.length) % TABS.length].id, true);
    };

    useEffect(() => {
        const getUserData = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            setSignedIn(!!user);
            if (user) {
                const name = user.user_metadata.full_name || '';
                setSavedName(name);
                setFullName(name);
                setEmail(user.email ?? '');
                setAvatarUrl(user.user_metadata.avatar_url || null);
            }
        };
        getUserData();
        void getAiConsents().then(setAiConsents).catch(() => setAiConsents({ food: false, labs: false, media: false, chat: false, wellbeing: false }));
        const changed = (e: Event) => {
            const detail = (e as CustomEvent<AiConsentState>).detail;
            if (detail) setAiConsents(detail);
        };
        const revoked = () => setAiConsents({ food: false, labs: false, media: false, chat: false, wellbeing: false });
        window.addEventListener(AI_CONSENT_CHANGED_EVENT, changed);
        window.addEventListener(AI_CONSENT_REVOKED_EVENT, revoked);
        return () => {
            window.removeEventListener(AI_CONSENT_CHANGED_EVENT, changed);
            window.removeEventListener(AI_CONSENT_REVOKED_EVENT, revoked);
        };
    }, []);

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
            setProfileMsg({ type: 'error', text: es ? 'Elige una imagen JPG o PNG de menos de 5 MB.' : 'Choose a JPG or PNG image under 5 MB.' });
            selectTab('profile');
            return;
        }
        setBusy('avatar');
        setProfileMsg(null);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('User not found');
            const fileExt = file.name.split('.').pop();
            const filePath = `${user.id}-${Math.random()}.${fileExt}`;
            const { error: uploadError } = await supabase.storage.from('avatars').upload(filePath, file);
            if (uploadError) throw uploadError;
            const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(filePath);
            const { error: updateError } = await supabase.auth.updateUser({ data: { avatar_url: publicUrl } });
            if (updateError) throw updateError;
            setAvatarUrl(publicUrl);
            setProfileMsg({ type: 'success', text: es ? 'Foto de perfil actualizada.' : 'Profile picture updated.' });
        } catch (err: any) {
            setProfileMsg({ type: 'error', text: friendlyError(err, es ? 'No se pudo subir la foto. Inténtalo de nuevo.' : 'Could not upload the photo. Try again.') });
        } finally {
            setBusy(null);
        }
    };

    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!nameDirty) return;
        const name = fullName.trim();
        setBusy('profile');
        setProfileMsg(null);
        try {
            const { error } = await supabase.auth.updateUser({ data: { full_name: name } });
            if (error) throw error;
            setSavedName(name);
            setFullName(name);
        } catch (err: any) {
            setProfileMsg({ type: 'error', text: friendlyError(err, es ? 'No se pudo guardar el perfil. Inténtalo de nuevo.' : 'Could not save your profile. Try again.') });
        } finally {
            setBusy(null);
        }
    };

    const pwLongEnough = newPassword.length >= 6;
    const pwMatch = newPassword !== '' && newPassword === confirmPassword;
    const strength = passwordStrength(newPassword);
    const strengthLabel = [
        '',
        es ? 'Débil' : 'Weak',
        es ? 'Aceptable' : 'Fair',
        es ? 'Fuerte' : 'Strong',
    ][strength];
    const strengthColor = ['', 'bg-destructive', 'bg-durazno', 'bg-verde'][strength];

    const handleUpdatePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!pwMatch) {
            setPasswordMsg({ type: 'error', text: t.passwordsDoNotMatch });
            return;
        }
        setBusy('password');
        setPasswordMsg(null);
        try {
            const { error } = await supabase.auth.updateUser({ password: newPassword });
            if (error) throw error;
            setPasswordMsg({ type: 'success', text: es ? 'Contraseña actualizada.' : 'Password updated.' });
            setNewPassword('');
            setConfirmPassword('');
        } catch (err: any) {
            setPasswordMsg({ type: 'error', text: friendlyError(err, es ? 'No se pudo cambiar la contraseña. Inténtalo de nuevo.' : 'Could not change your password. Try again.') });
        } finally {
            setBusy(null);
        }
    };

    const initials = initialsOf(savedName, email);
    const goalMeta = answers.goal ? GOAL_META[answers.goal] : null;
    const uploadLabel = busy === 'avatar' ? (es ? 'Subiendo…' : 'Uploading…') : avatarUrl ? (es ? 'Cambiar foto' : 'Change photo') : (es ? 'Subir foto' : 'Upload photo');
    const check = (ok: boolean, label: string) => (
        <li className={`flex items-center gap-2 ${ok ? 'text-verde-ink font-semibold' : 'text-muted-foreground'}`}>
            <Icon name={ok ? 'check_circle' : 'radio_button_unchecked'} size={18} weight={ok ? 'fill' : 'regular'} />
            {label}
        </li>
    );
    const panelProps = (id: TabId) => ({
        role: 'tabpanel' as const,
        id: `panel-${id}`,
        'aria-labelledby': `tab-${id}`,
        hidden: tab !== id,
    });

    return (
        <div className="flex-1 overflow-y-auto h-full scrollbar-hide">
            <div className="max-w-[80rem] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-10 pb-32">
                <header className="mb-6 sm:mb-8 flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">{t.settingsTitle}</h1>
                        <p className="mt-1 text-muted-foreground">{es ? 'Tu cuenta, tus preferencias y tu privacidad' : 'Your account, your preferences and your privacy'}</p>
                    </div>
                    <SyncStateBadge state={syncSummary.state} language={language} pendingCount={syncSummary.totalPending} />
                </header>

                <input type="file" ref={fileInputRef} className="hidden" accept="image/png,image/jpeg,image/webp" onChange={handleFileChange} />

                <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[23rem_minmax(0,1fr)] lg:gap-6 lg:items-start">
                    <aside className="flex flex-col gap-4 lg:gap-5 mb-4 lg:mb-0 lg:sticky lg:top-6">
                        {/* Profile card */}
                        <div className="rounded-card bg-card border border-border/70 p-5 sm:p-6 lg:p-8 flex lg:flex-col items-center gap-4 lg:gap-3 lg:text-center">
                            <div className="relative shrink-0">
                                <Avatar url={avatarUrl} initials={initials} className="size-16 text-xl lg:size-32 lg:text-5xl" />
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={signedIn !== true || busy === 'avatar'}
                                    aria-label={es ? 'Cambiar foto de perfil' : 'Change profile photo'}
                                    className="absolute -bottom-1 -right-1 lg:bottom-0 lg:right-0 size-8 lg:size-11 rounded-full bg-foreground text-background border-[3px] border-card flex items-center justify-center hover:scale-105 transition-transform disabled:opacity-60 disabled:hover:scale-100"
                                >
                                    <Icon name={busy === 'avatar' ? 'progress_activity' : 'photo_camera'} size={16} className={busy === 'avatar' ? 'animate-spin' : ''} />
                                </button>
                            </div>
                            <div className="min-w-0 flex flex-col lg:items-center gap-1">
                                <p className="text-lg lg:text-xl font-bold text-foreground truncate max-w-full">{savedName || (es ? 'Tu perfil' : 'Your profile')}</p>
                                {email && <p className="text-sm text-muted-foreground truncate max-w-full">{email}</p>}
                                {goalMeta && (
                                    <span className="mt-1.5 w-fit inline-flex items-center gap-1.5 rounded-full bg-verde-soft text-verde-ink px-3 py-1 text-sm font-semibold">
                                        <Icon name={goalMeta.icon} size={16} />
                                        {es ? 'Enfoque' : 'Focus'}: {goalMeta.focus[es ? 'es' : 'en']}
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Section menu: chips on small screens, a list on large ones */}
                        <div className="sticky top-0 z-10 -mx-4 px-4 py-2 bg-background lg:static lg:m-0 lg:p-3 lg:rounded-card lg:bg-card lg:border lg:border-border/70">
                            <div
                                ref={navRef}
                                role="tablist"
                                aria-label={t.settingsTitle}
                                aria-orientation="vertical"
                                onKeyDown={onTabKey}
                                className="flex lg:flex-col gap-2 lg:gap-1 overflow-x-auto lg:overflow-visible scrollbar-hide [mask-image:linear-gradient(to_right,black_88%,transparent)] lg:[mask-image:none]"
                            >
                                {TABS.map((item) => {
                                    const active = tab === item.id;
                                    return (
                                        <button
                                            key={item.id}
                                            id={`tab-${item.id}`}
                                            data-tab={item.id}
                                            type="button"
                                            role="tab"
                                            aria-selected={active}
                                            aria-controls={`panel-${item.id}`}
                                            tabIndex={active ? 0 : -1}
                                            onClick={() => selectTab(item.id)}
                                            className={`shrink-0 flex items-center gap-3 lg:gap-4 min-h-11 lg:min-h-14 px-4 lg:px-5 rounded-full lg:rounded-2xl text-sm lg:text-base text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary border ${active ? 'bg-foreground text-background font-bold border-foreground' : 'text-foreground border-border lg:border-transparent hover:bg-secondary'}`}
                                        >
                                            <Icon name={item.icon} size={20} />
                                            <span className="whitespace-nowrap">{es ? item.es : item.en}</span>
                                            {item.id === 'privacy' && aiConsents && AI_CONSENT_SCOPES.some((s) => aiConsents[s]) && (
                                                <span className={`hidden lg:inline ml-auto rounded-full px-2.5 py-0.5 text-sm font-semibold ${active ? 'bg-background/15 text-background' : 'bg-verde-soft text-verde-ink'}`}>
                                                    {es ? 'IA activa' : 'AI on'}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </aside>

                    <div ref={panelsRef} className="min-w-0 flex flex-col gap-5 scroll-mt-20 lg:scroll-mt-6">
                        {signedIn === false && (
                            <p role="status" className="rounded-3xl bg-card border border-border/70 px-5 py-4 text-sm text-foreground">
                                {es ? 'Inicia sesión para guardar tu perfil, cambiar la contraseña o conectar tu reloj. ' : 'Sign in to save your profile, change your password or connect your watch. '}
                                <Link href="/login" className="font-bold text-primary underline underline-offset-4">{es ? 'Iniciar sesión' : 'Sign in'}</Link>
                            </p>
                        )}

                        <div {...panelProps('profile')}>
                            <SettingsPanel icon="person" title={t.profileSection} description={es ? 'Así te verás en la app' : 'How you appear in the app'}>
                                <form onSubmit={handleUpdateProfile} className="flex flex-col gap-6">
                                    <fieldset disabled={signedIn === false} className="contents">
                                        <div className="rounded-3xl bg-secondary p-4 sm:p-6 flex flex-wrap items-center gap-4 sm:gap-6">
                                            <Avatar url={avatarUrl} initials={initials} className="size-20 text-2xl sm:size-24 sm:text-3xl" />
                                            <div className="flex-1 min-w-[10rem]">
                                                <p className="font-bold text-foreground">
                                                    {es ? 'Foto de perfil' : 'Profile photo'}
                                                    <span className="font-normal text-muted-foreground"> · {es ? 'opcional' : 'optional'}</span>
                                                </p>
                                                <p className="text-sm text-muted-foreground">{es ? 'JPG o PNG de hasta 5 MB' : 'JPG or PNG up to 5 MB'}</p>
                                            </div>
                                            <button type="button" onClick={() => fileInputRef.current?.click()} disabled={busy === 'avatar' || signedIn !== true} className={btnSoft}>
                                                <Icon name={busy === 'avatar' ? 'progress_activity' : 'upload_file'} size={18} className={busy === 'avatar' ? 'animate-spin' : ''} />
                                                {uploadLabel}
                                            </button>
                                        </div>
                                        <FormField label={t.fullNameLabel} htmlFor="settings-fullname">
                                            <input
                                                id="settings-fullname"
                                                autoComplete="name"
                                                maxLength={80}
                                                className={inputCls}
                                                value={fullName}
                                                onChange={(e) => setFullName(e.target.value)}
                                            />
                                        </FormField>
                                        <FormField label={es ? 'Correo' : 'Email'} htmlFor="settings-email" hint={undefined}>
                                            <div className="relative">
                                                <input
                                                    id="settings-email"
                                                    type="email"
                                                    readOnly
                                                    aria-describedby="settings-email-hint"
                                                    className={`${inputCls} pr-14 text-muted-foreground focus:bg-secondary`}
                                                    value={email}
                                                />
                                                <Icon name="lock" size={20} className="absolute right-6 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                                                <span id="settings-email-hint" className="sr-only">{es ? 'El correo no se puede cambiar aquí.' : 'Email cannot be changed here.'}</span>
                                            </div>
                                        </FormField>
                                        <div className="flex flex-wrap items-center gap-4">
                                            {nameDirty ? (
                                                <button type="submit" disabled={busy !== null} className={btnPrimary}>
                                                    {busy === 'profile' ? (es ? 'Guardando…' : 'Saving…') : t.saveChanges}
                                                </button>
                                            ) : (
                                                <span className="inline-flex items-center min-h-12 px-7 rounded-full bg-verde-soft text-verde-ink font-bold">
                                                    {es ? 'Guardado' : 'Saved'}
                                                </span>
                                            )}
                                            <span className="text-sm text-muted-foreground" aria-live="polite">
                                                {signedIn === false
                                                    ? (es ? 'Inicia sesión para guardar.' : 'Sign in to save.')
                                                    : nameDirty ? (es ? 'Tienes cambios sin guardar' : 'You have unsaved changes') : (es ? 'Todo al día' : 'All up to date')}
                                            </span>
                                        </div>
                                        <StatusText status={profileMsg} />
                                    </fieldset>
                                </form>
                            </SettingsPanel>
                        </div>

                        <div {...panelProps('goal')}>
                            <SettingsPanel icon="flag" title={es ? 'Tu objetivo y perfil' : 'Your goal and profile'} description={es ? 'Ajusta lo que te mostramos primero' : 'Adjust what we show you first'}>
                                <SyncNotice name="onboarding_answers" language={language} />
                                <GoalSettings language={language} />
                            </SettingsPanel>
                        </div>

                        <div {...panelProps('customize')}>
                            <SettingsPanel
                                icon="tune"
                                title={es ? 'Azela a mi manera' : 'Azela my way'}
                                description={es ? 'Elige qué cuidar, en qué orden y con qué horarios' : 'Choose what to care for, in what order and on what schedule'}
                            >
                                <CustomizeSettings
                                    language={es ? 'es' : 'en'}
                                    onOpenDisplayTab={() => selectTab('display')}
                                />
                            </SettingsPanel>
                        </div>

                        <div {...panelProps('display')}>
                            <SettingsPanel icon="visibility" title={es ? 'Cómo ves tus datos' : 'How you see your data'}>
                                <SyncNotice name="display_prefs" language={language} />
                                <div className="flex flex-col gap-5">
                                    <SwitchRow
                                        title={es ? 'Modo sin números' : 'No-numbers mode'}
                                        description={es
                                            ? 'Oculta calorías, macros, peso y cintura en la app y en el informe. También le pide al asistente que no hable de peso ni calorías.'
                                            : 'Hides calories, macros, weight and waist in the app and in the report. It also asks the assistant not to talk about weight or calories.'}
                                        checked={hideNumbers}
                                        onChange={(checked) => void updateDisplayPrefs({ hideNumbers: checked })}
                                    />
                                    <SwitchRow
                                        title={es ? 'Desactivar predicciones del ciclo' : 'Turn off cycle predictions'}
                                        description={es
                                            ? 'Oculta las fechas estimadas de próxima regla, ovulación y fase. Conservas todo tu historial de periodos, síntomas, energía y notas.'
                                            : 'Hides estimated next period, ovulation and phase dates. Keeps all your period history, symptoms, energy and notes.'}
                                        checked={hidePredictions}
                                        onChange={(checked) => void updateDisplayPrefs({ hidePredictions: checked })}
                                    />
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4" aria-label={es ? 'Vista previa' : 'Preview'} role="group">
                                        {[
                                            { label: es ? 'Así se ve tu peso' : 'How your weight looks', value: '100 kg' },
                                            { label: es ? 'Así se ve tu plato' : 'How your plate looks', value: '540 kcal · 43 g' },
                                        ].map((p) => (
                                            <div key={p.label} className="rounded-3xl border border-border px-6 py-5">
                                                <p className="text-sm text-muted-foreground">{p.label}</p>
                                                {hideNumbers ? (
                                                    <p className="mt-1 flex items-center gap-2 text-2xl sm:text-3xl font-bold text-text-tertiary">
                                                        <Icon name="visibility_off" size={26} />
                                                        {es ? 'Oculto' : 'Hidden'}
                                                    </p>
                                                ) : (
                                                    <p className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{p.value}</p>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                    <div className="rounded-3xl bg-secondary px-5 sm:px-6 py-4 flex flex-col gap-2">
                                        <p className="text-sm font-semibold text-foreground">
                                            {es ? 'Qué se oculta en cada parte de la app' : 'What is hidden across the app'}
                                        </p>
                                        <ul className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                                            {(es
                                                ? [
                                                    ['Inicio y hábitos', 'oculta pasos, sueño y contadores; muestra estados cualitativos de hábitos y energía.'],
                                                    ['Nutrición y comidas', 'oculta calorías, macros, puntajes y curvas de glucosa en recetas, análisis nuevos y guardados.'],
                                                    ['Cuerpo y progreso', 'oculta peso, cintura, medidas corporales y objetivos numéricos.'],
                                                    ['Informe médico (PDF)', 'excluye secciones con valores, puntajes o promedios numéricos.'],
                                                    ['Asistente IA', 'evita mencionar peso, calorías, macros o cifras corporales.'],
                                                ]
                                                : [
                                                    ['Home & habits', 'hides steps, sleep, and counters; shows qualitative habit and energy states.'],
                                                    ['Nutrition & meals', 'hides calories, macros, scores, and glucose curves in recipes and live or saved analyses.'],
                                                    ['Body & progress', 'hides weight, waist, body measurements, and numeric goals.'],
                                                    ['Medical report (PDF)', 'excludes sections with numeric values, scores, or averages.'],
                                                    ['AI assistant', 'avoids mentioning weight, calories, macros, or body figures.'],
                                                ]
                                            ).map(([area, detail]) => (
                                                <li key={area}>
                                                    <span className="font-semibold text-foreground">{area}: </span>
                                                    {detail}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                    <div className="rounded-3xl bg-secondary px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                                        <span id="settings-language" className="text-base font-bold text-foreground">{es ? 'Idioma' : 'Language'}</span>
                                        <Segmented
                                            hideLabel
                                            onMuted
                                            label={es ? 'Idioma' : 'Language'}
                                            name="language"
                                            value={language}
                                            options={[{ id: 'es', label: 'Español' }, { id: 'en', label: 'English' }]}
                                            onChange={(id) => setLanguage(id)}
                                        />
                                    </div>
                                    <SwitchRow
                                        title={es ? 'Modo oscuro' : 'Dark mode'}
                                        description={es ? 'Colores oscuros para la noche' : 'Dark colours for the night'}
                                        checked={theme === 'dark'}
                                        onChange={(checked) => setTheme(checked ? 'dark' : 'light')}
                                    />
                                </div>
                            </SettingsPanel>
                        </div>

                        <div {...panelProps('watch')}>
                            <SettingsPanel icon="watch" title={t.healthWebhookSection} description={t.healthWebhookDescription}>
                                {signedIn === false ? (
                                    <p className="rounded-3xl bg-secondary px-5 py-4 text-sm text-muted-foreground">
                                        {es ? 'Disponible al iniciar sesión.' : 'Available once you sign in.'}
                                    </p>
                                ) : signedIn === true ? (
                                    <HealthWebhookSettings />
                                ) : null}
                            </SettingsPanel>
                        </div>

                        <div {...panelProps('partner')}>
                            <PartnerSharing es={es} />
                        </div>

                        <div {...panelProps('security')}>
                            <SettingsPanel icon="shield" title={t.securitySection} description={es ? 'Cambia tu contraseña' : 'Change your password'}>
                                <form onSubmit={handleUpdatePassword} className="flex flex-col gap-5">
                                    <fieldset disabled={signedIn === false} className="contents">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <FormField label={t.newPasswordLabel} htmlFor="settings-newpw">
                                                <input
                                                    id="settings-newpw"
                                                    autoComplete="new-password"
                                                    minLength={6}
                                                    type="password"
                                                    aria-describedby="settings-pw-rules"
                                                    className={inputCls}
                                                    value={newPassword}
                                                    onChange={(e) => setNewPassword(e.target.value)}
                                                    required
                                                />
                                            </FormField>
                                            <FormField label={es ? 'Repite la contraseña' : 'Repeat the password'} htmlFor="settings-confirmpw">
                                                <input
                                                    id="settings-confirmpw"
                                                    autoComplete="new-password"
                                                    type="password"
                                                    className={inputCls}
                                                    value={confirmPassword}
                                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                                    required
                                                />
                                            </FormField>
                                        </div>
                                        <div className="flex flex-col gap-2.5">
                                            <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
                                                {[1, 2, 3].map((n) => (
                                                    <span key={n} className={`h-1.5 rounded-full transition-colors ${strength >= n ? strengthColor : 'bg-rosa-soft'}`} />
                                                ))}
                                            </div>
                                            <ul id="settings-pw-rules" className="list-none flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
                                                {check(pwLongEnough, es ? 'Al menos 6 caracteres' : 'At least 6 characters')}
                                                {check(pwMatch, es ? 'Las dos coinciden' : 'Both match')}
                                                {strength > 0 && (
                                                    <li className="ml-auto text-muted-foreground">
                                                        {es ? 'Seguridad' : 'Strength'}: <span className="font-semibold text-foreground">{strengthLabel}</span>
                                                    </li>
                                                )}
                                            </ul>
                                        </div>
                                        <button type="submit" disabled={busy !== null || !pwLongEnough || !pwMatch} className={`${btnPrimary} w-fit mt-1`}>
                                            {busy === 'password' ? (es ? 'Actualizando…' : 'Updating…') : t.updatePasswordButton}
                                        </button>
                                        <StatusText status={passwordMsg} />
                                        {signedIn === false && <p className="text-sm text-muted-foreground">{es ? 'Inicia sesión para cambiar la contraseña.' : 'Sign in to change your password.'}</p>}
                                    </fieldset>
                                </form>
                            </SettingsPanel>
                        </div>

                        <div {...panelProps('privacy')}>
                            <PrivacySettings
                                aiConsents={aiConsents}
                                onAiConsentsChange={setAiConsents}
                                onOpenTab={(target) => selectTab(target)}
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
export default Settings;
