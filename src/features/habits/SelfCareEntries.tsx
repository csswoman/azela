'use client';

import React, { useCallback, useEffect, useState, useId } from 'react';
import { AccountScope } from '@/components/AccountScope';
import { TREATMENTS_CHANGED_EVENT } from '@/lib/pmos/treatmentComparison';
import { supabase } from '@/lib/supabase';

type Kind = 'morning' | 'evening' | 'product';
interface Entry { id: string; kind: Kind; title: string; details: string; entry_date: string | null; end_date: string | null }
const inputClass = 'min-h-12 text-base w-full rounded-xl border border-border bg-background px-3 py-2 text-foreground';

function SelfCareInner({ userId, isEs }: { userId: string | null; isEs: boolean }) {
  const formId = useId();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [kind, setKind] = useState<Kind>('morning');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [date, setDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data, error: loadError } = await supabase.from('self_care_entries')
      .select('id,kind,title,details,entry_date,end_date').eq('user_id', userId).order('created_at', { ascending: false });
    if (loadError) { setError(true); return; }
    setEntries((data ?? []) as Entry[]);
  }, [userId]);
  useEffect(() => { void load(); }, [load]);

  const reset = () => { setEditing(null); setTitle(''); setDetails(''); setDate(''); setEndDate(''); };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!userId || !title.trim()) return;
    setSaving(true); setError(false);
    const row = { user_id: userId, kind, title: title.trim(), details: details.trim(), entry_date: date || null, end_date: endDate || null };
    const result = editing
      ? await supabase.from('self_care_entries').update(row).eq('id', editing).eq('user_id', userId)
      : await supabase.from('self_care_entries').insert(row);
    if (result.error) setError(true);
    else { reset(); await load(); window.dispatchEvent(new Event(TREATMENTS_CHANGED_EVENT)); }
    setSaving(false);
  };
  const remove = async (id: string) => {
    setError(false);
    const { error: deleteError } = await supabase.from('self_care_entries').delete().eq('id', id).eq('user_id', userId);
    if (deleteError) setError(true);
    else { if (editing === id) reset(); await load(); window.dispatchEvent(new Event(TREATMENTS_CHANGED_EVENT)); }
  };

  if (!userId) return <p className="text-sm text-muted-foreground">{isEs ? 'Inicia sesión para guardar tus rutinas y productos.' : 'Sign in to save routines and products.'}</p>;
  return <div className="space-y-4 border-t border-border pt-4">
    <h3 className="font-semibold">{isEs ? 'Mis rutinas y productos' : 'My routines and products'}</h3>
    <p className="text-sm text-muted-foreground">{isEs ? 'Escribe tus pasos en orden o registra cuándo comenzaste un producto y los cambios que observes.' : 'Write your steps in order or record when you started a product and any changes you notice.'}</p>
    {error && <p role="alert" className="text-sm text-destructive">{isEs ? 'No se pudo cargar o guardar. Comprueba tu conexión e inténtalo de nuevo.' : 'Could not load or save. Check your connection and try again.'}</p>}
    <form onSubmit={save} className="space-y-3">
      <label htmlFor={`${formId}-kind`} className="block text-sm">{isEs ? 'Tipo' : 'Type'}</label>
      <select id={`${formId}-kind`} className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
        <option value="morning">{isEs ? 'Rutina de mañana' : 'Morning routine'}</option><option value="evening">{isEs ? 'Rutina de noche' : 'Evening routine'}</option><option value="product">{isEs ? 'Producto' : 'Product'}</option>
      </select>
      <label htmlFor={`${formId}-name`} className="block text-sm">{isEs ? 'Nombre' : 'Name'}</label>
      <input id={`${formId}-name`} className={inputClass} required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
      <label htmlFor={`${formId}-notes`} className="block text-sm">{kind === 'product' ? (isEs ? 'Observaciones' : 'Notes') : (isEs ? 'Pasos en orden' : 'Steps in order')}</label>
      <textarea id={`${formId}-notes`} className={inputClass} rows={3} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} />
      <label htmlFor={`${formId}-start`} className="block text-sm">{isEs ? 'Fecha de inicio (para comparar)' : 'Start date (for comparison)'}</label>
      <input id={`${formId}-start`} className={inputClass} type="date" required={!!endDate} value={date} onChange={(e) => setDate(e.target.value)} />
      <label htmlFor={`${formId}-end`} className="block text-sm">{isEs ? 'Fecha de fin (opcional)' : 'End date (optional)'}</label>
      <input id={`${formId}-end`} className={inputClass} type="date" min={date || undefined} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
      <div className="flex gap-2"><button disabled={saving} type="submit" className="min-h-12 rounded-full bg-primary px-5 text-primary-foreground">{saving ? (isEs ? 'Guardando…' : 'Saving…') : (isEs ? 'Guardar' : 'Save')}</button>{editing && <button type="button" onClick={reset} className="min-h-12 px-4">{isEs ? 'Cancelar' : 'Cancel'}</button>}</div>
    </form>
    <ul className="space-y-3">{entries.map((entry) => <li key={entry.id} className="rounded-xl border border-border p-3">
      <p className="font-medium">{entry.title}</p><p className="text-xs text-muted-foreground">{entry.kind === 'product' ? (isEs ? 'Producto' : 'Product') : entry.kind === 'morning' ? (isEs ? 'Mañana' : 'Morning') : (isEs ? 'Noche' : 'Evening')}{entry.entry_date ? ` · ${entry.entry_date}` : ''}{entry.end_date ? ` → ${entry.end_date}` : ''}</p>
      {entry.details && <p className="whitespace-pre-wrap text-sm">{entry.details}</p>}
      <div className="flex gap-3"><button type="button" className="min-h-11 text-sm underline" onClick={() => { setEditing(entry.id); setKind(entry.kind); setTitle(entry.title); setDetails(entry.details); setDate(entry.entry_date ?? ''); setEndDate(entry.end_date ?? ''); }}>{isEs ? 'Editar' : 'Edit'}</button><button type="button" className="min-h-11 text-sm underline" onClick={() => void remove(entry.id)}>{isEs ? 'Eliminar' : 'Delete'}</button></div>
    </li>)}</ul>
  </div>;
}

export default function SelfCareEntries({ isEs }: { isEs: boolean }) {
  return <AccountScope>{(userId) => <SelfCareInner userId={userId} isEs={isEs} />}</AccountScope>;
}
