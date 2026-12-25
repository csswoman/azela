import { getFoodImageUrl } from '@/data/nutritionFoods';
import { foodImageFor } from '@/lib/planner/foodImage';

/** Catalog id -> photo id in /public/foods. Entries without a photo get an icon tile. */
export const PREFERENCE_PHOTO: Record<string, string> = {
  pollo: 'pechuga-pollo', res: 'ternera-magra', pescado: 'salmon-cocinado', mariscos: 'camaron-gamba', huevo: 'huevo-cocido',
  tofu: 'tofu-firme', lentejas: 'lentejas-cocidas', garbanzos: 'garbanzos-cocidos', frijoles: 'frijoles-negros',
  yogur: 'yogur-griego', queso: 'queso-cottage', espinaca: 'espinaca-cruda', brocoli: 'brocoli-cocido', coliflor: 'coliflor',
  zanahoria: 'zanahoria', tomate: 'tomate', cebolla: 'cebolla', calabacin: 'calabacin', berenjena: 'berenjena',
  champinones: 'champinones', aguacate: 'aguacate', remolacha: 'remolacha', banano: 'platano-banana', manzana: 'manzana',
  'frutos-rojos': 'frambuesa', mango: 'mango', citricos: 'naranja', 'papaya-pina': 'pina', avena: 'avena', arroz: 'arroz-blanco',
  quinoa: 'quinoa', 'papa-camote': 'camote-batata', pan: 'pan-integral', almendras: 'almendras', nueces: 'nueces',
  chia: 'semillas-chia', linaza: 'semillas-lino', 'semillas-calabaza': 'semillas-calabaza', mani: 'cacahuetes', cacao: 'chocolate-negro',
  arepa: 'arepa', cachapa: 'cachapa', empanada: 'empanada', tequenos: 'tequenos', patacon: 'patacon',
  pabellon: 'pabellon', taco: 'taco', pizza: 'pizza', hamburguesa: 'hamburguesa', panqueques: 'panqueques',
  cerdo: 'cerdo',
};

/** Photo for a food marked in My tastes, whether it comes from the catalog or was typed. */
export const preferenceImage = (entry: string): string | null => {
  const photo = PREFERENCE_PHOTO[entry];
  return photo ? getFoodImageUrl(photo) : foodImageFor(entry);
};
