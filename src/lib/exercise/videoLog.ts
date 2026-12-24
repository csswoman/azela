import type { WorkoutVideo } from '@/types/exercises';
import type { WorkoutLog, WorkoutLogInput } from '@/hooks/useWorkoutLogs';

const VIDEO_NOTE = 'Video guiado';

/** Name a finished video gets in the workout log; also how it is recognised later. */
export const videoLogName = (v: Pick<WorkoutVideo, 'category' | 'title'>) =>
  `${v.category === 'gym' ? 'Fuerza: ' : ''}${v.title}`.slice(0, 80);

export const isVideoLogged = (logs: WorkoutLog[], video: WorkoutVideo, date: string) =>
  logs.some((l) => l.date === date && l.notes === VIDEO_NOTE && l.exercise === videoLogName(video));

/** Log entry for a finished video, so it counts for the streak and the weekly goal. */
export const videoLogInput = (video: WorkoutVideo, phase: string | null): WorkoutLogInput => ({
  exercise: videoLogName(video),
  sets: null,
  weightKg: null,
  durationMinutes: video.durationMinutes > 0 ? Math.round(video.durationMinutes) : null,
  feeling: 3,
  notes: VIDEO_NOTE,
  phase,
  source: 'video',
  refId: video.id,
  refName: video.title.slice(0, 120),
});
