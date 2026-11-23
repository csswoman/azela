export const PROGRESS_PHOTO_BUCKET = 'progress-photos';
export const PHOTO_AREAS = {
  face: { es: 'Rostro', en: 'Face' }, chin: { es: 'Mentón', en: 'Chin' },
  neck: { es: 'Cuello', en: 'Neck' }, armpits: { es: 'Axilas', en: 'Armpits' },
  scalp: { es: 'Cuero cabelludo', en: 'Scalp' }, abdomen: { es: 'Abdomen', en: 'Abdomen' },
  waist: { es: 'Cintura', en: 'Waist' }, hips: { es: 'Caderas', en: 'Hips' },
  arms: { es: 'Brazos', en: 'Arms' }, thighs: { es: 'Muslos', en: 'Thighs' },
  chest: { es: 'Pecho', en: 'Chest' }, back: { es: 'Espalda', en: 'Back' },
  body: { es: 'Cuerpo (general)', en: 'Body (general)' }, other: { es: 'Otra zona', en: 'Other area' },
};
export const PHOTO_VIEWS = {
  unspecified: { es: 'Sin especificar', en: 'Unspecified' },
  front: { es: 'Frente', en: 'Front' }, side: { es: 'Perfil', en: 'Side' },
  back: { es: 'De espalda', en: 'Back' }, detail: { es: 'Detalle', en: 'Close-up' },
};
export type PhotoArea = keyof typeof PHOTO_AREAS;
export type PhotoView = keyof typeof PHOTO_VIEWS;
export interface ProgressPhoto {
  id: string; user_id: string; date: string; area: PhotoArea; path: string; note: string | null; view?: PhotoView; upload_status?: 'pending' | 'ready';
}
export function ownedPhotoPath(path: string, userId: string): boolean {
  const parts = path.split('/');
  return parts.length >= 3 && parts[0] === userId && parts.every((part) =>
    part.length > 0 && part !== '.' && part !== '..' && /^[a-zA-Z0-9_.-]+$/.test(part),
  );
}
export function photoFileName(photo: Pick<ProgressPhoto, 'date' | 'area' | 'view' | 'id'>): string {
  const safe = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, '');
  return `CycleSync_${safe(photo.area)}_${safe(photo.view ?? 'unspecified')}_${safe(photo.date)}_${safe(photo.id)}.jpg`;
}
