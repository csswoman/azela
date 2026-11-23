/** Usage: npm run recipes:batch -- docs/batches/lote-01.json [--write]. Without --write it only validates. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { applyBatch, type Batch } from '../src/data/recipeBatch';
import { CATALOG_RECIPES } from '../src/data/seedRecipes';
import { COUNTRY_SLUGS } from '../src/lib/nutrition/countryNames';

const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.error(`No existe el archivo del lote: ${file ?? '(sin indicar)'}. Ejemplo: npm run recipes:batch -- docs/batches/ejemplo.json`);
  process.exit(1);
}
const catalogPath = new URL('../src/data/catalogRecipes.json', import.meta.url);
const batch = JSON.parse(readFileSync(file, 'utf8')) as Batch;
const { errors, merged } = applyBatch(JSON.parse(readFileSync(catalogPath, 'utf8')), CATALOG_RECIPES.map((r) => r.id), batch, COUNTRY_SLUGS);
for (const r of batch.recipes ?? []) {
  if (r.imageUrl && !existsSync(new URL(`../public${r.imageUrl}`, import.meta.url))) errors.push(`receta "${r.title}": no existe la foto public${r.imageUrl}`);
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`OK: ${batch.recipes?.length ?? 0} recetas nuevas, ${batch.patches?.length ?? 0} parches.`);
if (process.argv.includes('--write')) {
  writeFileSync(catalogPath, JSON.stringify(merged, null, 2).replace(/\n/g, '\r\n'));
  console.log('catalogRecipes.json actualizado. Siguiente: recipes:images:optimize, recipes:thumbs, recipes:preview.');
}
