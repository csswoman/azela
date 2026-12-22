import type { ScannedProduct } from './nutrition/barcodeFood';
import Dexie, { type EntityTable } from 'dexie';

export interface OfflineDailyLog {
  id?: number;
  remoteId?: string;
  userId: string;
  date: string;
  mood: string | null;
  energyLevel: number | null;
  sleepHours: number | null;
  sleepQuality: string | null;
  symptoms: string[];
  notes: string | null;
  /** Quick check-in fields; undefined on rows saved by older screens, so sync leaves the remote value alone. */
  cravings?: string[];
  cravingIntensity?: number | null;
  motivation?: number | null;
  stress?: number | null;
  dirtyFields?: string[];
  revision?: string;
  synced: boolean;
  updatedAt: string;
}

export interface OfflineHabitLog {
  revision?: string;
  id?: number;
  remoteId?: string;
  userId: string;
  habitId: string;
  date: string;
  value: number | null;
  completed: boolean;
  status?: 'pending' | 'partial' | 'done' | 'skipped' | 'rest' | 'unlogged' | null;
  stepDetails?: { id: string; label: string; done: boolean }[] | null;
  note?: string | null;
  source?: 'manual' | 'derived' | null;
  synced: boolean;
  updatedAt: string;
}

export interface OfflinePMOSEntry {
  id?: number;
  remoteId?: string;
  userId: string;
  date: string;
  acne: number;
  fatigue: number;
  hirsutism: number;
  hairLoss: number;
  moodSwings: number;
  bloating: number;
  revision?: string;
  synced: boolean;
  updatedAt: string;
  symptomScores?: Record<string, number> | null;
  skinAreas?: string[];
  skinNotes?: string;

}

export interface OfflineWorkoutLog {
  coreSynced?: boolean;
  id?: number;
  /** Client-generated UUID, also the primary key of the remote row. */
  remoteId: string;
  userId: string;
  date: string;
  exercise: string;
  sets: number | null;
  weightKg: number | null;
  durationMinutes: number | null;
  feeling: number;
  notes: string | null;
  phase: string | null;
  /** Origin of the row (see migration 20261126000000_workout_journal). Optional for rows saved before. */
  source?: WorkoutSource | null;
  refId?: string | null;
  refName?: string | null;
  sessionId?: string | null;
  setDetails?: SetDetail[] | null;
  synced: boolean;
  updatedAt: string;
}
export type WorkoutSource = 'free' | 'routine' | 'program' | 'video' | 'quick' | 'session';
export interface SetDetail { reps: number | null; weight: number | null }
export interface OfflineCycleSign {
  id?: number;
  revision?: string;
  userId: string;
  date: string;
  spotting: boolean;
  bbtCelsius: number | null;
  bbtDisturbed: boolean;
  cervicalMucus: string | null;
  sexCount: number;
  sexProtection: string | null;
  notes: string | null;
  lhTest: string | null;
  pregnancyTest?: string | null;
  flow: string | null;
  clots: boolean;
  pain: number | null;
  /** True when the day was cleared: sync deletes the remote row instead of upserting it. */
  deleted: boolean;
  synced: boolean;
  updatedAt: string;
}
export interface OfflineShoppingCheck {
  id?: number;
  userId: string;
  weekStart: string;
  itemKey: string;
  checked: boolean;
  revision: string;
  synced: boolean;
  updatedAt: string;
}

export interface OfflineShoppingItem {
  id?: number;
  remoteId: string;
  userId: string;
  weekStart: string;
  itemKey: string;
  label: string;
  source: 'manual' | 'recipe' | 'restock';
  quantity: number | null;
  unit: string | null;
  department: string | null;
  checked: boolean;
  isPrivate: boolean;
  extraPurchase: boolean;
  recipeRef?: string | null;
  deleted: boolean;
  revision: string;
  synced: boolean;
  updatedAt: string;
}

export interface OfflineInventoryOp {
  id?: number;
  operationId: string;
  userId: string;
  kind: 'purchase_confirm' | 'cook_recipe' | 'undo' | 'manual_adjust';
  weekStart: string | null;
  title: string | null;
  entries: {
    name: string;
    itemKey: string;
    deltaQty: number;
    unit: string | null;
    location: 'fridge' | 'freezer' | 'pantry' | null;
  }[];
  revertedMovementId?: string | null;
  status: 'pending' | 'synced' | 'error';
  error?: string | null;
  receipt?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

const db = new Dexie('CycleSyncOffline') as Dexie & {
  barcodeProducts: EntityTable<{ code: string; product: ScannedProduct; expiresAt: number }, 'code'>;
  dailyLogs: EntityTable<OfflineDailyLog, 'id'>;
  habitLogs: EntityTable<OfflineHabitLog, 'id'>;
  pcosEntries: EntityTable<OfflinePMOSEntry, 'id'>;
  workoutLogs: EntityTable<OfflineWorkoutLog, 'id'>;
  cycleSigns: EntityTable<OfflineCycleSign, 'id'>;
  shoppingChecks: EntityTable<OfflineShoppingCheck, 'id'>;
  shoppingItems: EntityTable<OfflineShoppingItem, 'id'>;
  inventoryOps: EntityTable<OfflineInventoryOp, 'id'>;
};

// The 'pcosEntries' store name is kept from before the PMOS rename; changing it would orphan unsynced local data.
db.version(1).stores({
  dailyLogs: '++id, [userId+date], synced, updatedAt',
  habitLogs: '++id, [userId+habitId+date], synced, updatedAt',
  pcosEntries: '++id, [userId+date], synced, updatedAt',
});

db.version(2).stores({
  workoutLogs: '++id, &remoteId, [userId+date], synced, updatedAt',
});
db.version(3).stores({
  cycleSigns: '++id, &[userId+date], synced, updatedAt',
});
db.version(4).stores({ barcodeProducts: 'code, expiresAt' });
db.version(5).stores({
  shoppingChecks: '++id, &[userId+weekStart+itemKey], synced, updatedAt',
  shoppingItems: '++id, &remoteId, [userId+weekStart], synced, updatedAt',
  inventoryOps: '++id, &operationId, userId, status, createdAt',
});
export { db };
