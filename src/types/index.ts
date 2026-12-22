export enum View {
  DASHBOARD = 'DASHBOARD',
  SMART_ASSISTANT = 'SMART_ASSISTANT',
  SETTINGS = 'SETTINGS',
  LOG = 'LOG',
  TRENDS = 'TRENDS',
  ARCHETYPE_SELECTION = 'ARCHETYPE_SELECTION',
  CYCLE_SETUP = 'CYCLE_SETUP',
  PMOS = 'PMOS',
  ROUTINES = 'ROUTINES',
  NUTRITION = 'NUTRITION',
  PERIOD_HISTORY = 'PERIOD_HISTORY',
  HABITS = 'HABITS'
}

export enum Mood {
  ROUGH = 'Rough',
  DOWN = 'Down',
  OKAY = 'Okay',
  GOOD = 'Good',
  GREAT = 'Great'
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  isLoading?: boolean;
  createdAt?: string;
}

export enum AssistantTab {
  VERIFIED = 'VERIFIED',
  CHAT = 'CHAT',
  IMAGE = 'IMAGE',
  VIDEO = 'VIDEO'
}

// ── Cycle ──────────────────────────────────

export enum CyclePhase {
  MENSTRUAL = 'Menstrual',
  FOLLICULAR = 'Follicular',
  OVULATION = 'Ovulation',
  LUTEAL = 'Luteal',
}

export interface Period {
  id: string;
  user_id: string;
  start_date: string;
  end_date: string | null;
}

export interface CycleConfig {
  id: string;
  user_id: string;
  cycle_length: number;
  last_period_start: string | null;
  workout_prefs: string[];
  dietary_prefs: string[];
  archetype: string | null;
  height_cm?: number | null;
  created_at: string;
  updated_at: string;
}

export interface CycleInfo {
  phase: CyclePhase;
  cycleDay: number;
  daysUntilNextPeriod: number;
  cycleLength: number;
  /** Estimated bleeding days; with ovulationDay it lets a screen project the phase of any date. */
  periodLength?: number;
  ovulationDay?: number;
  fertileStartDay?: number;
  fertileEndDay?: number;
  irregular?: boolean;
  confidence?: 'low' | 'medium' | 'high';
  /** True once the cycle is longer than its typical length and no new period has been logged. */
  overdue?: boolean;
  /** Days past the latest expected start of the next period; 0 while still inside the expected range. */
  daysLate?: number;
  /** True during a pregnancy and until a period is logged after it: no predictions or phase advice. */
  paused?: boolean;
}

// ── Daily Log ──────────────────────────────

export type SleepQuality = 'Restless' | 'Light' | 'Solid' | 'Deep';

export interface DailyLog {
  /** True when the row exists solely to carry imported sleep. */
  health_sleep_only?: boolean;
  id: string;
  user_id: string;
  date: string;
  mood: string | null;
  energy_level: number | null;
  sleep_hours: number | null;
  sleep_quality: string | null;
  stress?: number | null;
  symptoms: string[];
  notes: string | null;
  /** Quick check-in: 'sweet' | 'salty' | 'carbs'. */
  cravings?: string[] | null;
  /** 1 mild, 2 moderate, 3 strong. */
  craving_intensity?: number | null;
  /** "Ganas de moverme": 1 none, 2 a little, 3 ready to go. */
  motivation?: number | null;
  created_at: string;
}

// ── PMOS ───────────────────────────────────

export interface PMOSSymptomEntry {
  id: string;
  user_id: string;
  date: string;
  acne: number;
  fatigue: number;
  hirsutism: number;
  hair_loss: number;
  mood_swings: number;
  bloating: number;
  symptom_scores?: Record<string, number> | null;
  skin_areas?: string[];
  skin_notes?: string;

}

// ── Habits ─────────────────────────────────

export type HabitTrackingMode = 'boolean' | 'quantity' | 'weekly' | 'scale' | 'avoid' | 'routine';
export type HabitTimeOfDay = 'morning' | 'afternoon' | 'evening' | 'anytime';
export type HabitLogStatus = 'pending' | 'partial' | 'done' | 'skipped' | 'rest' | 'unlogged';
export type HabitLinkedActivityType = 'workout' | 'sleep' | 'water' | 'mindfulness' | 'skincare' | 'meal';
export type HabitLinkedActivityRule = 'sum_duration' | 'count' | 'resolved_sleep' | 'routine_done';

export interface HabitGoalHistoryEntry {
  goal: number;
  weekly_target?: number | null;
  effective_from: string;
}

export interface HabitStepDetail {
  id: string;
  label: string;
  done: boolean;
}

export interface Habit {
  id: string;
  user_id: string;
  name: string;
  type: 'water' | 'sleep' | 'mindfulness' | 'custom';
  goal: number | null;
  unit: string | null;
  active: boolean;
  tracking_mode?: HabitTrackingMode | null;
  icon?: string | null;
  color?: string | null;
  days_of_week?: number[] | null;
  time_of_day?: HabitTimeOfDay | null;
  weekly_target?: number | null;
  scale_labels?: string[] | null;
  effective_from?: string | null;
  goal_history?: HabitGoalHistoryEntry[] | null;
  paused_until?: string | null;
  archived_at?: string | null;
  linked_activity_type?: HabitLinkedActivityType | null;
  linked_activity_id?: string | null;
  linked_activity_rule?: HabitLinkedActivityRule | null;
  updated_at?: string | null;
}

export interface HabitLog {
  id: string;
  user_id: string;
  habit_id: string;
  date: string;
  value: number | null;
  completed: boolean;
  status?: HabitLogStatus | null;
  step_details?: HabitStepDetail[] | null;
  note?: string | null;
  source?: 'manual' | 'derived' | null;
}
