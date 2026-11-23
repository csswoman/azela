/** Validates and merges an editorial batch (new recipes + patches to existing ones) into the catalog JSON. */
type Json = Record<string, any>;
export interface Batch { recipes?: Json[]; patches?: ({ title: string } & Json)[] }
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const NEW_KEYS = ['id', 'title', 'description', 'category', 'calories', 'protein', 'carbs', 'fat', 'ingredients', 'instructions', 'prepTime', 'servings', 'tags', 'imageUrl', 'country', 'region', 'ingredientsEn', 'instructionsEn', 'titleEn', 'descriptionEn'];
// Patches only add origin and English content; they never rewrite Spanish content or ids.
const PATCH_KEYS = ['country', 'region', 'ingredientsEn', 'instructionsEn', 'titleEn', 'descriptionEn'];
const strList = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every((s) => typeof s === 'string' && s.trim());

function checkFields(r: Json, base: { ingredients: string[]; instructions: string[] }, label: string, errors: string[], countries: string[]) {
  for (const k of ['country', 'region']) if (r[k] !== undefined && !SLUG.test(r[k])) errors.push(`${label}: ${k} "${r[k]}" no es un slug en minúscula`);
  if (r.country !== undefined && countries.length && !countries.includes(r.country)) errors.push(`${label}: país "${r.country}" no está en countryNames.ts`);
  if ((r.ingredientsEn === undefined) !== (r.instructionsEn === undefined)) errors.push(`${label}: ingredientsEn e instructionsEn deben venir juntos`);
  if (r.ingredientsEn !== undefined) {
    if (!strList(r.ingredientsEn) || r.ingredientsEn.length !== base.ingredients.length) errors.push(`${label}: ingredientsEn debe tener ${base.ingredients.length} elementos`);
    if (!strList(r.instructionsEn) || r.instructionsEn.length !== base.instructions.length) errors.push(`${label}: instructionsEn debe tener ${base.instructions.length} elementos`);
  }
}

export function applyBatch(catalog: Json[], existingIds: string[], batch: Batch, countries: string[] = []) {
  const errors: string[] = [];
  const merged = catalog.map((r) => ({ ...r }));
  const titles = new Set(merged.map((r) => r.title.toLowerCase()));
  const ids = new Set(existingIds);
  for (const p of batch.patches ?? []) {
    const target = merged.find((r) => r.title === p.title);
    if (!target) { errors.push(`parche: no existe la receta "${p.title}"`); continue; }
    for (const k of Object.keys(p)) if (k !== 'title' && !PATCH_KEYS.includes(k)) errors.push(`parche "${p.title}": campo no permitido "${k}"`);
    const next = { ...target, ...p };
    checkFields(next, target as any, `parche "${p.title}"`, errors, countries);
    Object.assign(target, p);
  }
  for (const r of batch.recipes ?? []) {
    const label = `receta "${r.title}"`;
    for (const k of Object.keys(r)) if (!NEW_KEYS.includes(k)) errors.push(`${label}: campo desconocido "${k}"`);
    if (typeof r.title !== 'string' || !r.title.trim()) { errors.push('receta sin título'); continue; }
    if (titles.has(r.title.toLowerCase())) errors.push(`${label}: título duplicado`);
    if (!/^catalog-[a-z0-9-]+$/.test(r.id ?? '')) errors.push(`${label}: falta id "catalog-..."`);
    else if (ids.has(r.id)) errors.push(`${label}: id repetido ${r.id}`);
    if (!r.category) errors.push(`${label}: falta category`);
    if (!strList(r.ingredients) || !strList(r.instructions)) errors.push(`${label}: ingredients e instructions no pueden estar vacíos`);
    checkFields(r, { ingredients: r.ingredients ?? [], instructions: r.instructions ?? [] }, label, errors, countries);
    titles.add(String(r.title).toLowerCase());
    ids.add(r.id);
    merged.push(r); // New recipes go last: published ids depend on position.
  }
  return { errors, merged };
}
