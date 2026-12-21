'use client';
import React, { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useAppStore } from '@/stores/appStore';
import { toISODate } from '@/lib/cycle/cycleEngine';
import {
  changeHormonalMethod,
  deleteHormonalRecord,
  HORMONAL_METHOD_LABELS,
  HORMONAL_METHODS,
  readHormonalHistory,
  saveHormonalRecord,
  shouldSuppressPhaseEstimates,
  type HormonalMethod,
  type HormonalRecord,
} from '@/lib/medications/hormonal';

const STORAGE_PREFIX = 'azela_hormonal_history_v1:';
const newId = () => `hc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

/**
 * Hormonal contraception history card (Fase 5).
 * Tracks method, start/end dates, mid-history method changes, reminders, spotting, side effects, and wellbeing.
 */
export const HormonalContraceptionCard: React.FC<{ lang: 'es' | 'en' }> = ({ lang }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const today = toISODate(new Date());
  const [records, setRecords] = useState<HormonalRecord[]>([]);
  const [openAdd, setOpenAdd] = useState(false);
  const [changingId, setChangingId] = useState<string | null>(null);
  const [method, setMethod] = useState<HormonalMethod>('combined_pill');
  const [brandOrName, setBrandOrName] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState('');
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState('09:00');
  const [wellbeingNote, setWellbeingNote] = useState('');
  const [sideEffectsText, setSideEffectsText] = useState('');
  const [changeMethod, setChangeMethod] = useState<HormonalMethod>('ring');
  const [changeDate, setChangeDate] = useState(today);
  const [changeNote, setChangeNote] = useState('');

  useEffect(() => {
    setRecords(readHormonalHistory(userId));
  }, [userId]);

  const persistAll = (next: HormonalRecord[]) => {
    setRecords(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(`${STORAGE_PREFIX}${userId || 'guest'}`, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    }
  };

  const suppression = shouldSuppressPhaseEstimates(records, today);

  const handleAdd = () => {
    if (!startDate) return;
    const record: HormonalRecord = {
      id: newId(),
      method,
      brandOrName: brandOrName.trim() || undefined,
      startDate,
      endDate: endDate && endDate >= startDate ? endDate : null,
      reminderEnabled,
      reminderTime: reminderEnabled ? reminderTime : null,
      spottingDates: [],
      sideEffects: sideEffectsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      wellbeingNote: wellbeingNote.trim() || undefined,
      changes: [],
      createdAt: new Date().toISOString(),
    };
    const next = saveHormonalRecord(userId, record);
    setRecords(next);
    setBrandOrName('');
    setEndDate('');
    setWellbeingNote('');
    setSideEffectsText('');
    setOpenAdd(false);
  };

  const handleMethodChange = (activeId: string) => {
    const next = changeHormonalMethod(records, activeId, changeMethod, changeDate, {
      note: changeNote.trim() || undefined,
      newId: newId(),
    });
    persistAll(next);
    setChangingId(null);
    setChangeNote('');
  };

  const handleLogSpottingToday = (rec: HormonalRecord) => {
    if (rec.spottingDates.includes(today)) return;
    const next = saveHormonalRecord(userId, {
      ...rec,
      spottingDates: [...rec.spottingDates, today].sort(),
    });
    setRecords(next);
  };

  const handleDelete = (id: string) => {
    setRecords(deleteHormonalRecord(userId, id));
  };

  return (
    <section className="bg-card rounded-card p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="text-foreground text-base sm:text-lg font-semibold tracking-tight flex items-center gap-2">
            <Icon name="medication_liquid" size={20} className="text-lila" />
            {es ? 'Anticoncepción hormonal' : 'Hormonal contraception'}
          </h3>
          <p className="text-xs text-muted-foreground">
            {suppression.suppressed
              ? (es
                  ? 'Método activo: las estimaciones de fase natural se suspenden mientras dure. Tu historial se conserva para consulta.'
                  : 'Active method: natural phase estimates are paused while active. Your history is kept for visits.')
              : (es
                  ? 'Registra método, fechas, cambios, manchados y efectos para conservar tu historial.'
                  : 'Log method, dates, changes, spotting, and side effects to keep your history.')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenAdd((v) => !v)}
          className="min-h-10 px-4 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
        >
          {openAdd ? (es ? 'Cerrar' : 'Close') : (es ? 'Añadir método' : 'Add method')}
        </button>
      </div>

      {openAdd && (
        <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {HORMONAL_METHODS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                className={`min-h-10 px-3 rounded-full text-xs border transition-colors cursor-pointer ${
                  method === m
                    ? 'bg-rosa-soft border-rosa text-vino font-semibold'
                    : 'bg-card border-transparent text-foreground font-medium'
                }`}
              >
                {HORMONAL_METHOD_LABELS[m][lang]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              {es ? 'Nombre o marca (opcional)' : 'Name or brand (optional)'}
              <input
                type="text"
                value={brandOrName}
                onChange={(e) => setBrandOrName(e.target.value)}
                className="min-h-10 rounded-2xl bg-card border border-border px-3 text-sm text-foreground"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              {es ? 'Fecha de inicio' : 'Start date'}
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="min-h-10 rounded-2xl bg-card border border-border px-3 text-sm text-foreground"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              {es ? 'Fecha de fin (vacío si sigue activo)' : 'End date (blank if ongoing)'}
              <input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="min-h-10 rounded-2xl bg-card border border-border px-3 text-sm text-foreground"
              />
            </label>
            <div className="flex flex-col gap-1.5 justify-end">
              <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                  className="w-4 h-4 accent-rosa"
                />
                {es ? 'Recordatorio en la app' : 'In-app reminder'}
              </label>
              {reminderEnabled && (
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="min-h-10 rounded-2xl bg-card border border-border px-3 text-sm text-foreground"
                />
              )}
            </div>
          </div>

          <input
            type="text"
            value={sideEffectsText}
            onChange={(e) => setSideEffectsText(e.target.value)}
            placeholder={es ? 'Efectos separados por coma (opcional)...' : 'Side effects separated by comma (optional)...'}
            className="min-h-10 rounded-2xl bg-card border border-border px-3.5 text-sm text-foreground"
          />
          <input
            type="text"
            value={wellbeingNote}
            onChange={(e) => setWellbeingNote(e.target.value)}
            placeholder={es ? 'Nota de bienestar (opcional)...' : 'Wellbeing note (optional)...'}
            className="min-h-10 rounded-2xl bg-card border border-border px-3.5 text-sm text-foreground"
          />

          <button
            type="button"
            onClick={handleAdd}
            className="self-start min-h-10 px-5 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold cursor-pointer"
          >
            {es ? 'Guardar método' : 'Save method'}
          </button>
        </div>
      )}

      {records.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {es ? 'No hay métodos hormonales registrados.' : 'No hormonal methods logged.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {records.map((rec) => {
            const isActive = !rec.endDate || rec.endDate >= today;
            return (
              <li key={rec.id} className="rounded-2xl bg-secondary p-4 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {HORMONAL_METHOD_LABELS[rec.method][lang]}
                      {rec.brandOrName ? ` · ${rec.brandOrName}` : ''}
                      <span
                        className={`ml-2 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          isActive ? 'bg-lila-soft text-lila-ink' : 'bg-card text-muted-foreground'
                        }`}
                      >
                        {isActive ? (es ? 'Activo' : 'Active') : (es ? 'Histórico' : 'Past')}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {rec.startDate} → {rec.endDate ?? (es ? 'actualidad' : 'present')}
                      {rec.reminderEnabled && rec.reminderTime ? ` · ${es ? 'Recordatorio' : 'Reminder'} ${rec.reminderTime}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(rec.id)}
                    aria-label={es ? 'Eliminar registro' : 'Delete record'}
                    className="min-h-8 min-w-8 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-card cursor-pointer"
                  >
                    <Icon name="close" size={16} />
                  </button>
                </div>

                {rec.spottingDates.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    <strong className="text-foreground">{es ? 'Manchados:' : 'Spotting:'}</strong> {rec.spottingDates.join(', ')}
                  </p>
                )}
                {rec.sideEffects.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    <strong className="text-foreground">{es ? 'Efectos:' : 'Side effects:'}</strong> {rec.sideEffects.join(', ')}
                  </p>
                )}
                {rec.wellbeingNote && <p className="text-xs text-muted-foreground">{rec.wellbeingNote}</p>}
                {rec.changes.length > 0 && (
                  <p className="text-xs text-lila-ink">
                    {es ? 'Cambio desde' : 'Changed from'} {HORMONAL_METHOD_LABELS[rec.changes[0].fromMethod][lang]} ({rec.changes[0].date})
                    {rec.changes[0].note ? ` · ${rec.changes[0].note}` : ''}
                  </p>
                )}

                {isActive && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleLogSpottingToday(rec)}
                      className="min-h-9 px-3 rounded-full bg-card border border-border text-xs font-medium text-foreground cursor-pointer"
                    >
                      {es ? 'Anotar manchado hoy' : 'Log spotting today'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setChangingId(changingId === rec.id ? null : rec.id)}
                      className="min-h-9 px-3 rounded-full bg-card border border-border text-xs font-medium text-foreground cursor-pointer"
                    >
                      {es ? 'Cambiar de método' : 'Switch method'}
                    </button>
                  </div>
                )}

                {changingId === rec.id && (
                  <div className="rounded-2xl bg-card border border-border p-3 flex flex-col gap-2.5 mt-1">
                    <div className="flex flex-wrap gap-1.5">
                      {HORMONAL_METHODS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setChangeMethod(m)}
                          className={`min-h-8 px-2.5 rounded-full text-xs border cursor-pointer ${
                            changeMethod === m
                              ? 'bg-rosa-soft border-rosa text-vino font-semibold'
                              : 'bg-secondary border-transparent text-foreground'
                          }`}
                        >
                          {HORMONAL_METHOD_LABELS[m][lang]}
                        </button>
                      ))}
                    </div>
                    <input
                      type="date"
                      value={changeDate}
                      onChange={(e) => setChangeDate(e.target.value)}
                      className="min-h-9 rounded-2xl bg-secondary px-3 text-xs text-foreground"
                    />
                    <input
                      type="text"
                      value={changeNote}
                      onChange={(e) => setChangeNote(e.target.value)}
                      placeholder={es ? 'Motivo o nota del cambio (opcional)...' : 'Reason or note (optional)...'}
                      className="min-h-9 rounded-2xl bg-secondary px-3 text-xs text-foreground"
                    />
                    <button
                      type="button"
                      onClick={() => handleMethodChange(rec.id)}
                      className="self-start min-h-9 px-4 rounded-full bg-primary text-primary-foreground text-xs font-semibold cursor-pointer"
                    >
                      {es ? 'Confirmar cambio' : 'Confirm switch'}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
