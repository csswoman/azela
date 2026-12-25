import type { LabMarker } from './metrics';

/** Lab markers grouped by the question they answer. The free androgen index is calculated, not logged. */
export type LabTopic = 'androgens' | 'ovulation' | 'thyroid' | 'glucose' | 'lipids' | 'vitamins';
export type LabKey = LabMarker | 'fai';

export const LAB_TOPICS: { id: LabTopic; markers: LabKey[] }[] = [
  { id: 'androgens', markers: ['testosterone', 'free_testosterone', 'shbg', 'fai', 'dheas', 'androstenedione'] },
  { id: 'ovulation', markers: ['lh', 'fsh', 'amh', 'estradiol', 'progesterone'] },
  { id: 'thyroid', markers: ['tsh', 'prolactin', 'ohp17'] },
  { id: 'glucose', markers: ['fasting_glucose', 'fasting_insulin', 'homa_ir', 'hba1c', 'glucose_2h'] },
  { id: 'lipids', markers: ['total_cholesterol', 'ldl', 'hdl', 'triglycerides'] },
  { id: 'vitamins', markers: ['vitamin_d', 'vitamin_b12', 'ferritin', 'alt', 'ast'] },
];

export const topicOf = (key: LabKey): LabTopic => LAB_TOPICS.find((t) => t.markers.includes(key))?.id ?? 'androgens';
