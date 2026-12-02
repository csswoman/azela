import { isStrengthLog, type ActivityLog } from './weeklyActivity';

export type ActivityCategory = 'strength' | 'cardio' | 'yoga';

/** One rule for the workouts calendar filters, shared by quick logs, routines and programs. */
export function activityCategory(logs: ActivityLog[], title: string): ActivityCategory {
  if (logs.some(isStrengthLog)) return 'strength';
  return /yoga|pilates/i.test(title) ? 'yoga' : 'cardio';
}
