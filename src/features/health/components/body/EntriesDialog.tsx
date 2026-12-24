'use client';

import React, { useState } from 'react';
import type { PMOSMetricEntry } from '@/lib/pmos/metrics';
import { MEASURES } from '@/lib/body/progress';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { fmtDate, fmtNum, measureLabel } from './measureText';

interface Props {
  isEn: boolean;
  /** Entries that hold at least one body measure, oldest first. */
  entries: PMOSMetricEntry[];
  error: string | null;
  onEdit: (entry: PMOSMetricEntry) => void;
  onRemove: (id: string) => Promise<void> | void;
  onClose: () => void;
}

const action = 'grid size-11 shrink-0 place-items-center rounded-full transition-colors cursor-pointer';

/** Every reading of the body, to correct or delete it. */
export const EntriesDialog: React.FC<Props> = ({ isEn, entries, error, onEdit, onRemove, onClose }) => {
  const [asking, setAsking] = useState<string | null>(null);
  return (
    <Dialog title={isEn ? 'Your entries' : 'Tus registros'} onClose={onClose}>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <ul className="flex flex-col gap-2">
        {[...entries].reverse().map((e) => {
          const linked = e.glucose_mg_dl != null || e.insulin_uiu_ml != null || e.systolic != null;
          const when = fmtDate(e.date, isEn);
          return (
            <li key={e.id} className="flex flex-wrap items-center gap-1 rounded-2xl bg-secondary py-2.5 pl-4 pr-2 text-sm text-muted-foreground">
              <span className="min-w-0 flex-1 text-pretty tabular-nums">
                <strong className="block text-[15px] font-semibold text-foreground">{when}</strong>
                {MEASURES.filter((m) => e[m.key] != null)
                  .map((m) => `${measureLabel(m.key, isEn).toLowerCase()} ${fmtNum(Number(e[m.key]), isEn)} ${m.unit}`)
                  .join(', ')}
                {/* The same row holds glucose or blood pressure: it is deleted from the PMOS kit, not here. */}
                {linked && <span className="block text-[13px]">{isEn ? 'Includes glucose or blood pressure: delete it in the PMOS section' : 'Incluye glucosa o presión: se elimina desde la sección SOMP'}</span>}
              </span>
              <button type="button" onClick={() => onEdit(e)} aria-label={isEn ? `Edit entry from ${when}` : `Editar registro del ${when}`} className={`${action} text-foreground hover:bg-card`}>
                <Icon name="edit" size={20} />
              </button>
              {!linked && (
                <button type="button" onClick={() => setAsking(e.id)} aria-expanded={asking === e.id} aria-label={isEn ? `Delete entry from ${when}` : `Eliminar registro del ${when}`} className={`${action} text-destructive hover:bg-card`}>
                  <Icon name="delete" size={20} />
                </button>
              )}
              {asking === e.id && (
                <span role="group" aria-label={isEn ? 'Confirm' : 'Confirmar'} className="mt-1 flex w-full flex-wrap items-center gap-2 text-foreground">
                  <span className="mr-auto">{isEn ? 'Delete it?' : '¿Eliminarlo?'}</span>
                  <button type="button" onClick={() => setAsking(null)} className="min-h-11 rounded-full px-4 font-semibold hover:bg-card transition-colors cursor-pointer">{isEn ? 'Cancel' : 'Cancelar'}</button>
                  <button type="button" autoFocus onClick={() => { setAsking(null); void onRemove(e.id); }} className="min-h-11 rounded-full bg-card px-4 font-semibold text-destructive cursor-pointer">{isEn ? 'Delete' : 'Eliminar'}</button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
};
