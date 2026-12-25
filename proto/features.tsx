/** The features of the landing, one tile each. */
export const FEATURES = [
  { id: 'registro', label: 'Registro diario', icon: 'mood' },
  { id: 'sintomas', label: 'Síntomas', icon: 'pmos' },
  { id: 'ciclo', label: 'Ciclo', icon: 'calendar_month' },
  { id: 'comidas', label: 'Comidas', icon: 'restaurant' },
  { id: 'movimiento', label: 'Movimiento', icon: 'fitness_center' },
  { id: 'piel', label: 'Piel', icon: 'skincare' },
  { id: 'consulta', label: 'Consulta', icon: 'description' },
] as const;
export type FeatureId = (typeof FEATURES)[number]['id'];
