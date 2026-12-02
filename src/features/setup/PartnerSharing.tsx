'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AccountScope } from '@/components/AccountScope';
import { supabase } from '@/lib/supabase';
import PartnerCalendar from './PartnerCalendar';
import { toISODate } from '@/lib/planner/week';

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
  if (!userId) return null;
  return <section className="rounded-2xl border border-border bg-card p-5 space-y-4" aria-labelledby="partner-title">
    <h2 id="partner-title" className="text-lg font-semibold">{es ? 'Compartir con mi pareja' : 'Share with my partner'}</h2>
    <p className="text-sm text-muted-foreground">{es ? 'Comparte un código de un solo uso. Cada tarjeta se comparte durante 24 horas.' : 'Share a single-use code. Each card is shared for 24 hours.'}</p>
    {error && <p role="alert" className="text-sm text-destructive">{es ? 'No se pudo completar la acción. Comprueba el código y la conexión.' : 'Could not complete the action. Check the code and connection.'}</p>}
    <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void run(async () => { const result = await supabase.rpc('invite_partner_by_email', { p_email: partnerEmail.trim() }); if (!result.error) setPartnerEmail(''); return result; }); }}>
      <label className="block text-sm">{es ? 'Correo de tu pareja' : 'Partner email'}<input type="email" autoComplete="email" maxLength={254} className="w-full rounded-xl border border-border bg-background px-3 py-2" value={partnerEmail} onChange={(event) => setPartnerEmail(event.target.value)} required /></label>
      <button type="submit" disabled={busy} className="min-h-11 rounded-full bg-primary px-4 text-primary-foreground">{es ? 'Invitar a mi pareja' : 'Invite partner'}</button>
    </form>
    {invitedEmail && <div className="space-y-2 text-sm"><p>{es ? `Invitación pendiente para ${invitedEmail}. Puede aceptarla en Ajustes con su cuenta verificada. Caduca en 7 días.` : `Invitation pending for ${invitedEmail}. They can accept it in Settings using their verified account. It expires in 7 days.`}</p><a className="inline-flex min-h-11 items-center underline" href={`mailto:${encodeURIComponent(invitedEmail)}?subject=${encodeURIComponent(es ? 'Te invito a Azela' : 'Join me on Azela')}&body=${encodeURIComponent(es ? `Te invité a conectar nuestras cuentas en Azela. Inicia sesión o regístrate con este correo, verifica tu cuenta y abre Ajustes para aceptar la invitación. ${typeof window !== 'undefined' ? window.location.origin : ''}` : `I invited you to connect on Azela. Sign in or register with this email, verify your account, and open Settings to accept. ${typeof window !== 'undefined' ? window.location.origin : ''}`)}`}>{es ? 'Abrir invitación en mi correo' : 'Open invitation in email'}</a><button type="button" disabled={busy} className="min-h-11 px-3 underline" onClick={() => void run(() => supabase.from('partner_email_invitations').delete().eq('user_id', userId))}>{es ? 'Cancelar invitación' : 'Cancel invitation'}</button></div>}
    {emailInvitations.map((item) => <div key={item.inviter_id} className="rounded-xl border border-border p-3"><p className="text-sm">{es ? `${item.inviter_email} quiere compartir contigo.` : `${item.inviter_email} wants to share with you.`}</p><button type="button" disabled={busy} className="min-h-11 underline" onClick={() => void run(async () => { const result = await supabase.rpc('accept_partner_email_invitation', { p_inviter: item.inviter_id }); return result.error || !result.data ? { error: result.error ?? 'invalid' } : result; })}>{es ? 'Aceptar invitación' : 'Accept invitation'}</button></div>)}
    <button type="button" disabled={busy} className="min-h-11 rounded-full border border-border px-4" onClick={() => void run(async () => { const result = await supabase.rpc('create_partner_invitation'); if (!result.error) setInvitation(result.data ?? ''); return result; })}>{es ? 'Crear invitación' : 'Create invitation'}</button>
    {invitation && <p className="break-all text-sm select-all">{invitation}</p>}
    <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void run(async () => { const result = await supabase.rpc('accept_partner_invitation', { token: code.trim() }); if (!result.error && result.data) { setCode(''); return result; } return { error: result.error ?? 'invalid' }; }); }}>
      <label className="block text-sm">{es ? 'Código recibido' : 'Received code'}<input className="w-full rounded-xl border border-border bg-background px-3 py-2" value={code} onChange={(event) => setCode(event.target.value)} required /></label>
      <button type="submit" disabled={busy} className="min-h-11 rounded-full border border-border px-4">{es ? 'Aceptar invitación' : 'Accept invitation'}</button>
    </form>
    {connected && <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void run(() => supabase.from('partner_connections').update({ message: message.trim() || null, message_expires_at: message.trim() ? new Date(Date.now() + 86400000).toISOString() : null }).eq('user_id', userId)); }}>
      <label className="block text-sm">{es ? 'Cómo me siento y qué necesito' : 'How I feel and what I need'}<textarea className="w-full rounded-xl border border-border bg-background px-3 py-2" maxLength={500} rows={3} value={message} onChange={(event) => setMessage(event.target.value)} /></label>
      <div className="flex flex-wrap gap-2" aria-label={es ? 'Ideas para tu tarjeta' : 'Ideas for your card'}>{(es ? ['Me gustaría compañía', 'Necesito descansar', 'Me ayudaría que te encargues de la cena'] : ['I would like company', 'I need to rest', 'It would help if you handled dinner']).map((idea) => <button key={idea} type="button" className="min-h-10 rounded-full border border-border px-3 text-sm" onClick={() => setMessage(idea)}>{idea}</button>)}</div>
      <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className="min-h-11 rounded-full bg-primary px-4 text-primary-foreground">{es ? 'Compartir tarjeta' : 'Share card'}</button><button type="button" disabled={busy} className="min-h-11 px-4 underline" onClick={() => void run(() => supabase.from('partner_connections').delete().eq('user_id', userId))}>{es ? 'Desvincular pareja' : 'Disconnect partner'}</button></div>
    </form>}
    {connected && <div className="space-y-3 border-t border-border pt-4">
      <h3 className="font-semibold">{es ? 'Permisos del calendario' : 'Calendar permissions'}</h3>
      <label className="block text-sm">{es ? 'Compartir periodos desde' : 'Share periods from'}<input type="date" required className="block w-full rounded-xl border border-border bg-background px-3 py-2" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} /></label>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" disabled={busy || !periodStart} checked={sharePeriods} onChange={(event) => { const checked = event.target.checked; void run(() => supabase.from('partner_connections').update({ share_periods: checked, share_periods_from: periodStart }).eq('user_id', userId)); }} />{es ? 'Compartir periodos registrados' : 'Share recorded periods'}</label>
      {sharePeriods && <button type="button" disabled={busy || !periodStart} className="min-h-11 text-sm underline" onClick={() => void run(() => supabase.from('partner_connections').update({ share_periods_from: periodStart }).eq('user_id', userId))}>{es ? 'Guardar fecha de inicio' : 'Save start date'}</button>}
      <p className="text-sm text-muted-foreground">{es ? 'Tu pareja verá solo los días de periodo desde la fecha elegida.' : 'Your partner will only see period days from the selected date.'}</p>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" disabled={busy} checked={shareIntimacy} onChange={(event) => void run(() => supabase.from('partner_connections').update({ share_intimacy: event.target.checked }).eq('user_id', userId))} />{es ? 'Compartir fechas íntimas seleccionadas' : 'Share selected intimate dates'}</label>
      {shareIntimacy && <fieldset className="space-y-1"><legend className="text-sm text-muted-foreground">{es ? 'Elige qué fechas compartir' : 'Choose dates to share'}</legend>{intimateDates.map((date) => <label key={date} className="flex min-h-10 items-center gap-2"><input type="checkbox" disabled={busy} checked={selectedDates.includes(date)} onChange={(event) => void run(() => event.target.checked ? supabase.from('partner_shared_dates').insert({ user_id: userId, date }) : supabase.from('partner_shared_dates').delete().eq('user_id', userId).eq('date', date))} />{date}</label>)}</fieldset>}
    </div>}
    {received.map((item, index) => <div key={index} className="rounded-xl bg-secondary p-3"><p className="whitespace-pre-wrap">{item}</p><p className="mt-2 text-sm text-muted-foreground">{es ? 'Puedes preguntarle cómo prefiere que la acompañes hoy.' : 'You can ask how they would like your support today.'}</p></div>)}
    {calendar.length > 0 && <PartnerCalendar entries={calendar} es={es} />}
    <button type="button" disabled={busy} className="min-h-11 text-sm underline" onClick={() => void run(() => supabase.rpc('leave_partner_connection'))}>{es ? 'Dejar de recibir tarjetas' : 'Stop receiving cards'}</button>
  </section>;
}
export default function PartnerSharing({ es }: { es: boolean }) {
  return <AccountScope>{(userId) => <PartnerSharingInner userId={userId} es={es} />}</AccountScope>;
}
