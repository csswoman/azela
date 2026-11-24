/**
 * Recipe tags come from several sources (seed data, AI, the user) and repeat the same idea
 * with different casing, accents, plurals or gender ("Antiinflamatoria" / "Antiinflamatorio").
 * The tag filter groups them under one canonical key and one readable label.
 */

const strip = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');

// Variants that mean the same thing, keyed by their stripped form.
const CANONICAL: Record<string, string> = {
  antiinflamatoria: 'antiinflamatorio',
  antioxidantes: 'antioxidante',
  'antioxidante potente': 'antioxidante',
  digestiva: 'digestion',
  'enzimas digestivas': 'digestion',
  'diuretico natural': 'diuretico',
  'hidratacion tropical': 'hidratacion',
  'energia natural': 'energia',
  proteina: 'proteina',
  'vitaminas a y c': 'vitamina c',
  'vitaminas k y a': 'vitamina a',
  vegetariana: 'vegetariano',
};

const LABELS: Record<string, { es: string; en: string }> = {
  antiinflamatorio: { es: 'Antiinflamatorio', en: 'Anti-inflammatory' },
  antioxidante: { es: 'Antioxidante', en: 'Antioxidant' },
  digestion: { es: 'Digestión', en: 'Digestion' },
  diuretico: { es: 'Diurético', en: 'Diuretic' },
  hidratacion: { es: 'Hidratación', en: 'Hydration' },
  energia: { es: 'Energía', en: 'Energy' },
  proteina: { es: 'Proteína', en: 'Protein' },
  'alta proteina': { es: 'Alta proteína', en: 'High protein' },
  vegetariano: { es: 'Vegetariano', en: 'Vegetarian' },
  'bajo ig': { es: 'Bajo IG', en: 'Low GI' },
  'sin gluten': { es: 'Sin gluten', en: 'Gluten-free' },
  'sin lactosa': { es: 'Sin lactosa', en: 'Dairy-free' },
  'sin azucar': { es: 'Sin azúcar', en: 'Sugar-free' },
  'omega 3': { es: 'Omega 3', en: 'Omega 3' },
  'fase lutea': { es: 'Fase lútea', en: 'Luteal phase' },
  'fase ovulatoria': { es: 'Fase ovulatoria', en: 'Ovulatory phase' },
  'fase folicular': { es: 'Fase folicular', en: 'Follicular phase' },
  'fase menstrual': { es: 'Fase menstrual', en: 'Menstrual phase' },
  'seed cycling': { es: 'Seed cycling', en: 'Seed cycling' },
  'perder peso': { es: 'Perder peso', en: 'Weight loss' },
  mantener: { es: 'Mantener', en: 'Maintenance' },
  'ganar musculo': { es: 'Ganar músculo', en: 'Muscle gain' },
  desayuno: { es: 'Desayuno', en: 'Breakfast' },
  almuerzo: { es: 'Almuerzo', en: 'Lunch' },
  cena: { es: 'Cena', en: 'Dinner' },
  snack: { es: 'Snack', en: 'Snack' },
  postre: { es: 'Postre', en: 'Dessert' },
  'postre fit': { es: 'Postre fit', en: 'Healthy dessert' },
  bebida: { es: 'Bebida', en: 'Drink' },
  calcio: { es: 'Calcio', en: 'Calcium' },
  clorofila: { es: 'Clorofila', en: 'Chlorophyll' },
  'comida rapida fit': { es: 'Comida rápida fit', en: 'Healthy fast food' },
  fibra: { es: 'Fibra', en: 'Fiber' },
  frescura: { es: 'Frescura', en: 'Fresh' },
  hierro: { es: 'Hierro', en: 'Iron' },
  jugos: { es: 'Jugos', en: 'Juices' },
  keto: { es: 'Keto', en: 'Keto' },
  licopeno: { es: 'Licopeno', en: 'Lycopene' },
  pmos: { es: 'PMOS', en: 'PMOS' },
  'refuerzo inmunologico': { es: 'Refuerzo inmunológico', en: 'Immune support' },
  'salud cardiovascular': { es: 'Salud cardiovascular', en: 'Cardiovascular health' },
  'sistema inmunologico': { es: 'Sistema inmunológico', en: 'Immune system' },
  'vitamina a': { es: 'Vitamina A', en: 'Vitamin A' },
  'vitamina c': { es: 'Vitamina C', en: 'Vitamin C' },
};

export function tagKey(tag: string): string {
  const k = strip(tag);
  return CANONICAL[k] ?? k;
}

export function tagLabel(tag: string, lang: 'es' | 'en' = 'es'): string {
  const k = tagKey(tag);
  if (LABELS[k]) return LABELS[k][lang];
  // Fallback: sentence case of the original, which fixes "EnergíA" style casing.
  const t = tag.trim().toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
