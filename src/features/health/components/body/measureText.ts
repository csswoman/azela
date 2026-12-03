// Labels and formatting shared by the body progress cards.
import { MEASURES, type MeasureInfo, type MeasureKey } from '@/lib/body/progress';

const MEASURES_EN: Record<MeasureKey, { label: string; how: string }> = {
  weight_kg: { label: 'Weight', how: 'In the morning, after using the bathroom and before breakfast, in light clothing.' },
  waist_cm: { label: 'Waist', how: 'At the narrowest point, between the last rib and hip bone, at the end of a normal exhale.' },
  abdomen_cm: { label: 'Abdomen', how: 'At belly button level, standing relaxed without holding your breath.' },
  hip_cm: { label: 'Hips', how: 'At the widest point of the glutes, with feet together.' },
  chest_cm: { label: 'Chest', how: 'At the fullest part of the bust, wearing an unpadded bra.' },
  arm_cm: { label: 'Arm', how: 'Midway between shoulder and elbow, with the arm relaxed.' },
  thigh_cm: { label: 'Thigh', how: 'At the widest part of the thigh, just below the glute.' },
};

export const measureInfo = (key: MeasureKey): MeasureInfo => MEASURES.find((m) => m.key === key)!;
export const measureLabel = (key: MeasureKey, isEn: boolean) => (isEn ? MEASURES_EN[key].label : measureInfo(key).label);
export const measureHow = (key: MeasureKey, isEn: boolean) => (isEn ? MEASURES_EN[key].how : measureInfo(key).how);

const toDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** "18 nov 2026" */
export const fmtDate = (iso: string, isEn: boolean) =>
  toDate(iso).toLocaleDateString(isEn ? 'en-US' : 'es', { day: 'numeric', month: 'short', year: 'numeric' });

/** "18 nov", for compact captions. */
export const fmtShortDate = (iso: string, isEn: boolean) =>
  toDate(iso).toLocaleDateString(isEn ? 'en-US' : 'es', { day: 'numeric', month: 'short' }).replace('.', '');

export const fmtNum = (n: number, isEn: boolean, decimals = 1) =>
  n.toLocaleString(isEn ? 'en-US' : 'es-ES', { minimumFractionDigits: 0, maximumFractionDigits: decimals });

export const signed = (n: number, isEn: boolean) => (n > 0 ? `+${fmtNum(n, isEn)}` : n < 0 ? `−${fmtNum(-n, isEn)}` : '0');
