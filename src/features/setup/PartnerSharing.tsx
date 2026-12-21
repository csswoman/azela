'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AccountScope } from '@/components/AccountScope';
import { supabase } from '@/lib/supabase';
import { Icon } from '@/components/ui/Icon';
import PartnerCalendar from './PartnerCalendar';
import { toISODate } from '@/lib/planner/week';
import { recordConsentEvent } from '@/lib/privacy/consentHistory';
import { SettingsPanel, SwitchRow, btnMuted, btnPrimary, btnSoft, inputCls } from './components/SettingsComponents';

const linkBtn = 'min-h-11 text-sm font-semibold text-foreground underline underline-offset-4 decoration-border-empty hover:decoration-foreground disabled:opacity-50';

function PartnerSharingInner({ userId, es }: { userId: string | null; es: boolean }) {
  const [connected, setConnected] = useState(false);
  const [code, setCode] = useState('');
  const [invitation, setInvitation] = useState('');
  const [partnerEmail, setPartnerEmail] = useState('');
  const [invitedEmail, setInvitedEmail] = useState('');
  const [emailInvitations, setEmailInvitations] = useState<{ inviter_id: string; inviter_email: string; expires_at: string }[]>([]);
  const [message, setMessage] = useState('');
  const [received, setReceived] = useState<string[]>([]);
  const [sharePeriods, setSharePeriods] = useState(false);
  const [periodStart, setPeriodStart] = useState(() => toISODate(new Date()));
  const [shareIntimacy, setShareIntimacy] = useState(false);
  const [intimateDates, setIntimateDates] = useState<string[]>([]);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [calendar, setCalendar] = useState<{ kind: string; start_date: string; end_date: string | null }[]>([]);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const load = useCallback(async () => {
    if (!userId) return;
    const [own, incoming, signs, shared, incomingCalendar, sentInvite, pendingInvites] = await Promise.all([
      supabase.from('partner_connections').select('partner_id,message,message_expires_at,share_periods,share_periods_from,share_intimacy').eq('user_id', userId).maybeSingle(),
      supabase.rpc('read_partner_messages'),
      supabase.from('cycle_signs').select('date').eq('user_id', userId).gt('sex_count', 0).order('date', { ascending: false }),
      supabase.from('partner_shared_dates').select('date').eq('user_id', userId),
      supabase.rpc('read_partner_calendar'),
      supabase.from('partner_email_invitations').select('recipient_email,expires_at').eq('user_id', userId).maybeSingle(),
      supabase.rpc('get_partner_email_invitations'),
    ]);
    if (own.error) { setError(true); return; }
    const sent = sentInvite.error ? null : sentInvite.data;
    setInvitedEmail(sent?.expires_at && new Date(sent.expires_at).getTime() > Date.now() ? sent.recipient_email : '');
    setEmailInvitations(pendingInvites.error ? [] : pendingInvites.data ?? []);
    setConnected(!!own.data?.partner_id);
    setSharePeriods(!!own.data?.share_periods);
    setPeriodStart(own.data?.share_periods_from ?? toISODate(new Date()));
    setShareIntimacy(!!own.data?.share_intimacy);
    setIntimateDates(signs.error ? [] : (signs.data ?? []).map((row: { date: string }) => row.date));
    setSelectedDates(shared.error ? [] : (shared.data ?? []).map((row: { date: string }) => row.date));
    setCalendar(incomingCalendar.error ? [] : incomingCalendar.data ?? []);
    setMessage(own.data?.message_expires_at && new Date(own.data.message_expires_at).getTime() > Date.now() ? own.data.message ?? '' : '');
    setReceived(incoming.error ? [] : (incoming.data ?? []).map((row: { message: string }) => row.message));
  }, [userId]);
  useEffect(() => { void load(); }, [load]);
  const run = async (action: () => PromiseLike<{ error: unknown }>) => {
    setBusy(true); setError(false);
    try { const result = await action(); if (result.error) setError(true); else await load(); }
    catch { setError(true); }
    finally { setBusy(false); }
  };
  const copyCode = async () => {
    try { await navigator.clipboard.writeText(invitation); setCopied(true); window.setTimeout(() => setCopied(false), 2000); }
    catch { /* the code stays selectable */ }
  };
  const dateFmt = new Intl.DateTimeFormat(es ? 'es' : 'en', { day: 'numeric', month: 'short', year: 'numeric' });
  const formatDate = (iso: string) => dateFmt.format(new Date(`${iso}T12:00:00`));
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const title = es ? 'Compartir con tu pareja' : 'Share with your partner';
  const description = es
    ? 'Comparte una tarjeta con un código de un solo uso. Cada tarjeta dura 24 horas.'
    : 'Share a card with a single-use code. Each card lasts 24 hours.';

  if (!userId) {
    return (
      <SettingsPanel icon="heart" title={title} description={description}>
        <p className="rounded-3xl bg-secondary px-5 py-4 text-sm text-muted-foreground">
          {es ? 'Inicia sesión para vincular a tu pareja.' : 'Sign in to link your partner.'}
        </p>
      </SettingsPanel>
    );
  }

  return (
    <SettingsPanel icon="heart" title={title} description={description}>
      <div className="flex flex-col gap-5">
        {error && <p role="alert" className="text-sm font-medium text-destructive">{es ? 'No se pudo completar la acción. Comprueba el código y la conexión.' : 'Could not complete the action. Check the code and connection.'}</p>}

        <div className="rounded-3xl bg-secondary px-5 sm:px-6 py-4 flex flex-wrap items-center gap-3">
          <span className={`flex items-center gap-3 font-bold flex-1 min-w-[10rem] ${connected ? 'text-verde-ink' : 'text-foreground'}`}>
            <Icon name={connected ? 'favorite' : 'link_off'} size={22} weight={connected ? 'fill' : 'regular'} className={connected ? 'text-rosa' : 'text-muted-foreground'} />
            {connected ? (es ? 'Pareja vinculada' : 'Partner linked') : (es ? 'Sin pareja vinculada' : 'No partner linked')}
          </span>
          {connected && (
            <button
              type="button"
              disabled={busy}
              className={btnSoft}
              onClick={() => void run(async () => {
                const res = await supabase.from('partner_connections').delete().eq('user_id', userId);
                if (!res.error) {
                  recordConsentEvent(userId, {
                    scope: 'partner:unlink',
                    labelEs: 'Pareja · Vínculo',
                    labelEn: 'Partner · Link',
                    action: 'revoked',
                  });
                }
                return res;
              })}
            >
              {es ? 'Desvincular' : 'Unlink'}
            </button>
          )}
        </div>

        {emailInvitations.map((item) => (
          <div key={item.inviter_id} className="rounded-3xl border border-rosa/50 bg-rosa-soft/40 p-5 flex flex-wrap items-center gap-3">
            <Icon name="mail" size={22} className="text-rosa" />
            <p className="flex-1 min-w-[12rem] text-sm text-foreground">{es ? `${item.inviter_email} quiere compartir contigo.` : `${item.inviter_email} wants to share with you.`}</p>
            <button type="button" disabled={busy} className={btnPrimary} onClick={() => void run(async () => { const result = await supabase.rpc('accept_partner_email_invitation', { p_inviter: item.inviter_id }); return result.error || !result.data ? { error: result.error ?? 'invalid' } : result; })}>
              {es ? 'Aceptar invitación' : 'Accept invitation'}
            </button>
          </div>
        ))}

        <div className={`grid grid-cols-1 gap-4 ${connected ? "" : "md:grid-cols-2"}`}>
          {!connected && (
            <div className="rounded-3xl border border-border p-5 sm:p-6 flex flex-col gap-4">
              <h3 className="flex items-center gap-3 text-lg font-bold text-foreground">
                <Icon name="send" size={22} className="text-rosa" />
                {es ? 'Invitar a mi pareja' : 'Invite my partner'}
              </h3>
              {invitedEmail ? (
                <div className="flex flex-col gap-2 text-sm">
                  <p className="text-foreground">{es ? `Invitación pendiente para ${invitedEmail}. Puede aceptarla en Configuración con su cuenta verificada. Caduca en 7 días.` : `Invitation pending for ${invitedEmail}. They can accept it in Settings using their verified account. It expires in 7 days.`}</p>
                  <div className="flex flex-wrap gap-x-4">
                    <a className={`${linkBtn} inline-flex items-center`} href={`mailto:${encodeURIComponent(invitedEmail)}?subject=${encodeURIComponent(es ? 'Te invito a Azela' : 'Join me on Azela')}&body=${encodeURIComponent(es ? `Te invité a conectar nuestras cuentas en Azela. Inicia sesión o regístrate con este correo, verifica tu cuenta y abre Configuración para aceptar la invitación. ${origin}` : `I invited you to connect on Azela. Sign in or register with this email, verify your account, and open Settings to accept. ${origin}`)}`}>
                      {es ? 'Avisarle por correo' : 'Tell them by email'}
                    </a>
                    <button type="button" disabled={busy} className={linkBtn} onClick={() => void run(() => supabase.from('partner_email_invitations').delete().eq('user_id', userId))}>
                      {es ? 'Cancelar invitación' : 'Cancel invitation'}
                    </button>
                  </div>
                </div>
              ) : (
                <form className="flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); void run(async () => { const result = await supabase.rpc('invite_partner_by_email', { p_email: partnerEmail.trim() }); if (!result.error) setPartnerEmail(''); return result; }); }}>
                  <input type="email" autoComplete="email" maxLength={254} required className={inputCls} placeholder={es ? 'Correo de tu pareja' : "Your partner's email"} aria-label={es ? 'Correo de tu pareja' : "Your partner's email"} value={partnerEmail} onChange={(event) => setPartnerEmail(event.target.value)} />
                  <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>{es ? 'Enviar invitación' : 'Send invitation'}</button>
                </form>
              )}
              {invitation ? (
                <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-2">
                  <span className="text-xs font-semibold text-muted-foreground">{es ? 'Tu código (un solo uso)' : 'Your code (single use)'}</span>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 break-all text-sm font-semibold text-foreground select-all">{invitation}</code>
                    <button type="button" onClick={() => void copyCode()} className="shrink-0 min-h-10 px-3 rounded-full text-sm font-semibold text-foreground hover:bg-card inline-flex items-center gap-1.5">
                      <Icon name={copied ? 'check' : 'content_copy'} size={16} />
                      {copied ? (es ? 'Copiado' : 'Copied') : (es ? 'Copiar' : 'Copy')}
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" disabled={busy} className="min-h-11 text-sm font-bold text-foreground hover:underline underline-offset-4 disabled:opacity-50" onClick={() => void run(async () => { const result = await supabase.rpc('create_partner_invitation'); if (!result.error) setInvitation(result.data ?? ''); return result; })}>
                  {es ? 'O crea un código para compartir' : 'Or create a code to share'}
                </button>
              )}
            </div>
          )}

          <div className="rounded-3xl border border-border p-5 sm:p-6 flex flex-col gap-4">
            <h3 className="flex items-center gap-3 text-lg font-bold text-foreground">
              <Icon name="key" size={22} className="text-lila" />
              {es ? 'Tengo un código' : 'I have a code'}
            </h3>
            <form className="flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); void run(async () => { const result = await supabase.rpc('accept_partner_invitation', { token: code.trim() }); if (!result.error && result.data) { setCode(''); return result; } return { error: result.error ?? 'invalid' }; }); }}>
              <input className={`${inputCls} tracking-[0.15em]`} autoComplete="off" spellCheck={false} placeholder={es ? 'Código recibido' : 'Code received'} aria-label={es ? 'Código recibido' : 'Code received'} value={code} onChange={(event) => setCode(event.target.value)} required />
              <button type="submit" disabled={busy} className={`${btnMuted} w-full`}>{es ? 'Aceptar invitación' : 'Accept invitation'}</button>
            </form>
          </div>
        </div>

        <p className="rounded-3xl bg-verde-soft px-5 py-4 flex items-center gap-3 text-sm text-verde-ink">
          <Icon name="lock" size={20} className="shrink-0" />
          {es ? 'Todo empieza desactivado. Nunca se comparten tus síntomas ni tus fotos.' : 'Everything starts off. Your symptoms and photos are never shared.'}
        </p>

        {connected && (
          <form className="rounded-3xl border border-border p-5 sm:p-6 flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void run(() => supabase.from('partner_connections').update({ message: message.trim() || null, message_expires_at: message.trim() ? new Date(Date.now() + 86400000).toISOString() : null }).eq('user_id', userId)); }}>
            <label htmlFor="partner-card" className="text-lg font-bold text-foreground">{es ? 'Cómo me siento y qué necesito' : 'How I feel and what I need'}</label>
            <textarea id="partner-card" className="w-full rounded-3xl bg-secondary px-5 py-4 text-foreground placeholder:text-text-tertiary border border-transparent focus:outline-none focus:border-primary focus:bg-card" maxLength={500} rows={3} value={message} onChange={(event) => setMessage(event.target.value)} />
            <div className="flex flex-wrap gap-2" role="group" aria-label={es ? 'Ideas para tu tarjeta' : 'Ideas for your card'}>
              {(es ? ['Me gustaría compañía', 'Necesito descansar', 'Me ayudaría que te encargues de la cena'] : ['I would like company', 'I need to rest', 'It would help if you handled dinner']).map((idea) => (
                <button key={idea} type="button" className="min-h-10 rounded-full bg-secondary px-4 text-sm text-foreground hover:bg-surface-hover" onClick={() => setMessage(idea)}>{idea}</button>
              ))}
            </div>
            <button type="submit" disabled={busy} className={`${btnPrimary} w-fit`}>{es ? 'Compartir tarjeta' : 'Share card'}</button>
          </form>
        )}

        {connected && (
          <div className="flex flex-col gap-3">
            <h3 className="text-base font-bold text-foreground">{es ? 'Permisos del calendario' : 'Calendar permissions'}</h3>
            <SwitchRow
              title={es ? 'Compartir periodos registrados' : 'Share recorded periods'}
              description={es ? 'Tu pareja verá solo los días de periodo desde la fecha elegida.' : 'Your partner will only see period days from the selected date.'}
              checked={sharePeriods}
              disabled={busy || !periodStart}
              onChange={(checked) => void run(async () => {
                const res = await supabase.from('partner_connections').update({ share_periods: checked, share_periods_from: periodStart }).eq('user_id', userId);
                if (!res.error) {
                  recordConsentEvent(userId, {
                    scope: 'partner:periods',
                    labelEs: 'Pareja · Periodos registrados',
                    labelEn: 'Partner · Recorded periods',
                    action: checked ? 'granted' : 'revoked',
                  });
                }
                return res;
              })}
            />
            <div className="flex flex-wrap items-end gap-3 px-1">
              <label className="flex flex-col gap-2 text-sm font-bold text-foreground">
                {es ? 'Compartir periodos desde' : 'Share periods from'}
                <input type="date" required className={`${inputCls} h-12 w-auto`} value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} />
              </label>
              {sharePeriods && (
                <button type="button" disabled={busy || !periodStart} className={btnMuted} onClick={() => void run(() => supabase.from('partner_connections').update({ share_periods_from: periodStart }).eq('user_id', userId))}>
                  {es ? 'Guardar fecha de inicio' : 'Save start date'}
                </button>
              )}
            </div>
            <SwitchRow
              title={es ? 'Compartir fechas íntimas seleccionadas' : 'Share selected intimate dates'}
              checked={shareIntimacy}
              disabled={busy}
              onChange={(checked) => void run(async () => {
                const res = await supabase.from('partner_connections').update({ share_intimacy: checked }).eq('user_id', userId);
                if (!res.error) {
                  recordConsentEvent(userId, {
                    scope: 'partner:intimacy',
                    labelEs: 'Pareja · Fechas íntimas',
                    labelEn: 'Partner · Intimate dates',
                    action: checked ? 'granted' : 'revoked',
                  });
                }
                return res;
              })}
            />
            {shareIntimacy && (
              <fieldset className="flex flex-col gap-1 px-1">
                <legend className="text-sm text-muted-foreground mb-1">{es ? 'Elige qué fechas compartir' : 'Choose dates to share'}</legend>
                {intimateDates.length === 0 && <p className="text-sm text-muted-foreground">{es ? 'Aún no hay fechas registradas.' : 'No dates recorded yet.'}</p>}
                {intimateDates.map((date) => (
                  <label key={date} className="flex min-h-10 items-center gap-3 text-sm text-foreground">
                    <input type="checkbox" className="size-5 accent-primary" disabled={busy} checked={selectedDates.includes(date)} onChange={(event) => void run(() => event.target.checked ? supabase.from('partner_shared_dates').insert({ user_id: userId, date }) : supabase.from('partner_shared_dates').delete().eq('user_id', userId).eq('date', date))} />
                    {formatDate(date)}
                  </label>
                ))}
              </fieldset>
            )}
          </div>
        )}

        {connected && (
          <section
            aria-label={es ? 'Vista previa exacta de lo que ve tu pareja' : 'Exact preview of what your partner sees'}
            className="rounded-3xl border border-border bg-secondary/50 p-5 flex flex-col gap-2.5 text-sm"
          >
            <h3 className="font-bold text-foreground flex items-center gap-2">
              <Icon name="visibility" size={18} className="text-primary" />
              {es ? 'Vista previa exacta de lo que ve tu pareja' : 'Exact preview of what your partner sees'}
            </h3>
            <ul className="flex flex-col gap-1.5 text-xs text-foreground">
              <li>
                <strong>{es ? 'Tarjeta (24 h):' : 'Card (24 h):'}</strong>{' '}
                {message.trim()
                  ? `"${message.trim()}"`
                  : (es ? 'Ninguna tarjeta activa.' : 'No active card.')}
              </li>
              <li>
                <strong>{es ? 'Periodos registrados:' : 'Recorded periods:'}</strong>{' '}
                {sharePeriods
                  ? (es ? `Visible solo desde ${formatDate(periodStart)}.` : `Visible only from ${formatDate(periodStart)}.`)
                  : (es ? 'Oculto.' : 'Hidden.')}
              </li>
              <li>
                <strong>{es ? 'Fechas íntimas seleccionadas:' : 'Selected intimate dates:'}</strong>{' '}
                {shareIntimacy
                  ? (es ? `${selectedDates.length} fecha(s) elegida(s).` : `${selectedDates.length} selected date(s).`)
                  : (es ? 'Oculto.' : 'Hidden.')}
              </li>
            </ul>
            <p className="text-xs text-muted-foreground pt-1 border-t border-border/60">
              {es
                ? 'Nunca ve síntomas, ánimo, notas, análisis, medicación, fotos ni sensaciones de comida.'
                : 'They never see symptoms, mood, notes, labs, medications, photos, or meal feelings.'}
            </p>
          </section>
        )}

        {received.length > 0 && (
          <div className="flex flex-col gap-3">
            <h3 className="text-base font-bold text-foreground">{es ? 'Tarjetas de tu pareja' : "Your partner's cards"}</h3>
            {received.map((item, index) => (
              <div key={index} className="rounded-3xl bg-rosa-soft/50 p-5">
                <p className="whitespace-pre-wrap text-foreground">{item}</p>
                <p className="mt-2 text-sm text-muted-foreground">{es ? 'Puedes preguntarle cómo prefiere que la acompañes hoy.' : 'You can ask how they would like your support today.'}</p>
              </div>
            ))}
          </div>
        )}
        {calendar.length > 0 && <PartnerCalendar entries={calendar} es={es} />}

        <button type="button" disabled={busy} className={`${linkBtn} w-fit`} onClick={() => void run(() => supabase.rpc('leave_partner_connection'))}>
          {es ? 'Dejar de recibir tarjetas' : 'Stop receiving cards'}
        </button>
      </div>
    </SettingsPanel>
  );
}
export default function PartnerSharing({ es }: { es: boolean }) {
  return <AccountScope>{(userId) => <PartnerSharingInner userId={userId} es={es} />}</AccountScope>;
}
