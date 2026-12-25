import type { PrivatePhoto } from '@/hooks/useProgressPhotos';
import { PHOTO_AREAS, PHOTO_VIEWS, type PhotoArea, type PhotoView } from '@/lib/photos/progress';
import { dayOfUse, productLabel, productsOnDate, type ProductCategory, type SkinProduct } from '@/lib/skincare/skincare';
import { shortDate, type Lang } from './ui';

export const areaLabel = (a: PhotoArea, lang: Lang) => (a === 'face' ? { es: 'Cara', en: 'Face' } : PHOTO_AREAS[a])[lang];
export const viewLabel = (v: PhotoView | undefined, lang: Lang) => (v && v !== 'unspecified' ? PHOTO_VIEWS[v][lang] : '');
/** "Cara, frente" */
export const placeLabel = (p: Pick<PrivatePhoto, 'area' | 'view'>, lang: Lang) =>
  [areaLabel(p.area, lang), viewLabel(p.view, lang).toLowerCase()].filter(Boolean).join(', ');
export const photoTitle = (p: PrivatePhoto, lang: Lang) => `${shortDate(p.date, lang)}, ${placeLabel(p, lang).toLowerCase()}`;

const NOTABLE: ProductCategory[] = ['treatment', 'exfoliant', 'night'];
/** The note, or the products most likely to explain a change that day. */
export function photoCaption(p: PrivatePhoto, products: SkinProduct[], lang: Lang): string {
  if (p.note) return p.note;
  return productsOnDate(products, p.date)
    .filter((u) => u.concentration || NOTABLE.includes(u.category))
    .map((u) => `${productLabel(u)}, ${lang === 'es' ? 'día' : 'day'} ${dayOfUse(u, p.date)}`)
    .join('; ');
}
