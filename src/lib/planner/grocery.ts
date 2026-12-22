export interface GroceryItem {
  key: string;
  label: string;
  /** How many planned meals use it. */
  count: number;
  quantities?: Record<string, number>;
}

export const normalizeItem = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Items that should never appear on a supermarket shopping list (tap water, ice, basic salt & pepper). */
const SKIP_ITEMS = new Set([
  'agua',
  'agua tibia',
  'agua fria',
  'agua caliente',
  'agua templada',
  'agua del grifo',
  'agua fresca',
  'hielo',
  'cubos de hielo',
  'cubitos de hielo',
  'abundante hielo',
  'sal',
  'sal marina',
  'sal fina',
  'sal gruesa',
  'sal al gusto',
  'pimienta',
  'pimienta negra',
  'pimienta al gusto',
  'sal y pimienta',
  'sal y pimienta al gusto',
  'water',
  'warm water',
  'cold water',
  'hot water',
  'ice',
  'salt',
  'pepper',
]);

export function isSkippedIngredient(raw: string): boolean {
  const norm = normalizeItem(raw);
  if (!norm) return true;
  if (SKIP_ITEMS.has(norm)) return true;
  // If starts with "agua" but not "agua de coco", "agua mineral" or false friends like "aguacate", "aguaymanto"
  if (/^agua\b/.test(norm) && !norm.includes('coco') && !norm.includes('mineral') && !norm.includes('gas')) {
    return true;
  }
  if (/^hielo\b/.test(norm)) return true;
  if (/^sal\b/.test(norm) && (norm.includes('pimienta') || norm.includes('marina') || norm.includes('gusto'))) {
    return true;
  }
  return false;
}

/** Known Spanish plurals mapped directly to their true singular forms. */
export const KNOWN_SINGULARS: Record<string, string> = {
  tomates: 'tomate',
  aguacates: 'aguacate',
  chocolates: 'chocolate',
  cacahuetes: 'cacahuete',
  dientes: 'diente',
  aceites: 'aceite',
  brotes: 'brote',
  guisantes: 'guisante',
  huevos: 'huevo',
  claras: 'clara',
  yemas: 'yema',
  cebollas: 'cebolla',
  zanahorias: 'zanahoria',
  limones: 'limon',
  papas: 'papa',
  patatas: 'patata',
  platanos: 'platano',
  bananas: 'banana',
  bananos: 'banano',
  manzanas: 'manzana',
  naranjas: 'naranja',
  fresas: 'fresa',
  arandanos: 'arandano',
  almendras: 'almendra',
  avellanas: 'avellana',
  nueces: 'nuez',
  pasas: 'pasa',
  champinones: 'champinon',
  hongos: 'hongo',
  frijoles: 'frijol',
  garbanzos: 'garbanzo',
  lentejas: 'lenteja',
  aceitunas: 'aceituna',
  espinacas: 'espinaca',
  camarones: 'camaron',
  gambas: 'gamba',
  fideos: 'fideo',
  arvejas: 'arveja',
  semillas: 'semilla',
  pepinos: 'pepino',
  pimientos: 'pimiento',
  quesos: 'queso',
  filetes: 'filete',
  rodajas: 'rodaja',
  trozos: 'trozo',
};

/** Accurate Spanish singularization */
export function toSingularWord(word: string): string {
  const norm = normalizeItem(word);
  if (norm.length <= 3) return norm;
  if (KNOWN_SINGULARS[norm]) return KNOWN_SINGULARS[norm];
  if (norm.endsWith('ces') && norm.length > 4) {
    return norm.slice(0, -3) + 'z';
  }
  if (norm.endsWith('es')) {
    const stem = norm.slice(0, -2);
    if (stem.endsWith('tomat') || stem.endsWith('aguacat') || stem.endsWith('chocolat')) {
      return stem + 'e';
    }
    return stem;
  }
  if (norm.endsWith('s') && /[aeiou]s$/i.test(norm)) {
    return norm.slice(0, -1);
  }
  return norm;
}

/** Metric & kitchen measure words to strip */
const MEASURE_WORDS = new Set([
  'g', 'gr', 'grs', 'gramo', 'gramos', 'kg', 'kilo', 'kilos', 'kilogram', 'kilograms', 'gram', 'grams', 'cup', 'cups', 'tbsp', 'tsp', 'unit', 'units', 'ml', 'l', 'lt', 'litro', 'litros',
  'taza', 'tazas', 'cucharada', 'cucharadas', 'cda', 'cdas', 'cucharadita', 'cucharaditas', 'cdta', 'cdtas',
  'pizca', 'pizcas', 'diente', 'dientes', 'lata', 'latas', 'rebanada', 'rebanadas', 'lonja', 'lonjas',
  'loncha', 'lonchas', 'punado', 'punados', 'puñado', 'puñados', 'unidad', 'unidades', 'unid', 'ud', 'uds', 'u',
  'pieza', 'piezas', 'rama', 'ramas', 'ramita', 'ramitas', 'hoja', 'hojas', 'rodaja', 'rodajas', 'trozo', 'trozos',
  'gajo', 'gajos', 'mitad', 'mitades', 'porcion', 'porciones', 'paquete', 'paquetes', 'pote', 'potes', 'bote', 'botes',
  'manojo', 'manojos', 'atado', 'atados', 'cabeza', 'cabezas', 'pulpa', 'chorro', 'chorrito', 'gota', 'gotas',
  'vaso', 'vasos', 'copa', 'copas', 'filete', 'filetes', 'cubito', 'cubitos', 'bloque', 'bloques', 'sobre', 'sobres',
  'tira', 'tiras', 'jugo', 'zumo', 'ralladura', 'cascara', 'cascaras',
  'cup', 'cups', 'tbsp', 'tsp', 'oz', 'lb', 'lbs', 'clove', 'cloves', 'slice', 'slices', 'pinch', 'can', 'cans',
]);

/** Cooking, cutting, state adjectives that do not change what you buy */
const PREP_WORDS = new Set([
  'picado', 'picada', 'picados', 'picadas', 'rallado', 'rallada', 'ralladas', 'rallados',
  'cortado', 'cortada', 'cortados', 'cortadas', 'troceado', 'troceada', 'troceados', 'troceadas',
  'triturado', 'triturada', 'trituradas', 'triturados', 'licuado', 'licuada',
  'cocido', 'cocida', 'cocidos', 'cocidas', 'crudo', 'cruda', 'crudos', 'crudas',
  'fresco', 'fresca', 'frescos', 'frescas', 'finamente', 'fino', 'fina', 'finos', 'finas',
  'grueso', 'gruesa', 'pequeno', 'pequena', 'pequenos', 'pequenas', 'pequeno/a',
  'mediano', 'mediana', 'medianos', 'medianas', 'grande', 'grandes',
  'maduro', 'madura', 'maduros', 'maduras', 'entero', 'entera', 'enteros', 'enteras',
  'pelado', 'pelada', 'peladas', 'pelados', 'lavado', 'lavada', 'lavados', 'lavadas',
  'batido', 'batida', 'salteado', 'salteada', 'pochado', 'pochada', 'machacado', 'machacada',
  'molido', 'molida', 'molidos', 'molidas', 'desmenuzado', 'desmenuzada', 'desmenuzados', 'desmenuzadas',
  'rebanado', 'rebanada', 'laminado', 'laminada', 'laminados', 'laminadas',
  'hervido', 'hervida', 'asado', 'asada', 'asados', 'asadas', 'tostado', 'tostada', 'tostados', 'tostadas',
  'congelado', 'congelada', 'descongelado', 'descongelada', 'escurrido', 'escurrida',
  'fileteado', 'fileteada', 'suavemente', 'ligeramente', 'deshilachado', 'deshilachada', 'desmechado', 'desmechada',
  'magro', 'magra', 'descremado', 'descremada', 'semidescremado', 'bajo', 'baja',
  'limpio', 'limpios', 'limpia', 'limpias', 'suave', 'suaves',
  'chopped', 'diced', 'sliced', 'grated', 'minced', 'fresh', 'ripe', 'large', 'small', 'medium', 'cooked', 'raw', 'whole', 'peeled',
]);

const CUT_AT = / (?:en|para|al|a|con|sin|o|y|u|segun|según|aprox\.?|aproximadamente)(?= |$)/i;

/**
 * Shopping-list name of an ingredient:
 * "1 tomate", "2 tomates picados", "500g de tomates", "tomates en rodajas" all become "Tomate".
 * "30g de queso fresco", "1/2 taza de queso rallado", "queso" become "Queso".
 * "aceite de oliva extra virgen", "aceite vegetal" become "Aceite".
 * Returns empty string for skipped non-shopping items (e.g. agua tibia, hielo).
 */
export function groceryLabel(raw: string): string {
  if (isSkippedIngredient(raw)) return '';

  let s = raw.replace(/\(.*?\)/g, ' ').trim();
  // Separate glued numbers: "500g" -> "500 g", "250ml" -> "250 ml", "30g" -> "30 g"
  s = s.replace(/(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)/g, '$1 $2');
  // Strip numbers and fractions
  s = s.replace(/(^|\s)[\d.,/½¼¾⅓⅔-]+(?=\s|$)/g, ' ');
  // Split at semicolons, commas, or colons
  s = s.split(/[,;:]/)[0];

  // Protect multi-word staples from being chopped by CUT_AT
  if (/polvo\s+(?:para|de)\s+hornear/i.test(s)) {
    return 'Polvo de hornear';
  }
  if (/leche\s+(?:en\s+polvo|de\s+\w+)/i.test(s)) {
    const m = s.match(/leche\s+(?:en\s+polvo|de\s+[a-zA-Z]+)/i);
    if (m) return m[0].charAt(0).toUpperCase() + m[0].slice(1).toLowerCase();
  }

  const cut = s.search(CUT_AT);
  if (cut > 0) s = s.slice(0, cut);

  let words = s.trim().split(/\s+/).filter(Boolean);

  // Strip leading measure words and prepositions/articles
  while (words.length > 0) {
    const first = normalizeItem(words[0]);
    if (MEASURE_WORDS.has(first) || UNIT_ALIAS_WORDS.has(first)) {
      words.shift();
      if (words.length > 0 && ['de', 'del', 'of'].includes(words[0].toLowerCase())) {
        words.shift();
      }
    } else if (['de', 'del', 'un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las'].includes(first)) {
      words.shift();
    } else {
      break;
    }
  }

  // Strip trailing prep/size words
  while (words.length > 1) {
    const last = normalizeItem(words[words.length - 1]);
    if (PREP_WORDS.has(last)) {
      words.pop();
    } else {
      break;
    }
  }

  let text = words.join(' ').trim();
  if (!text) return isSkippedIngredient(raw) ? '' : raw.trim();

  // Canonical consolidation for common staples
  const norm = normalizeItem(text);
  if (/^aceite\b/.test(norm)) {
    text = 'aceite';
  } else if (/^tomate\b|^tomates\b/.test(norm)) {
    text = norm.includes('cherry') ? 'tomate cherry' : 'tomate';
  } else if (/^queso\b/.test(norm)) {
    if (norm.includes('feta')) text = 'queso feta';
    else if (norm.includes('cottage') || norm.includes('requeson')) text = 'queso cottage';
    else if (norm.includes('mozzarella')) text = 'queso mozzarella';
    else if (norm.includes('cheddar')) text = 'queso cheddar';
    else if (norm.includes('parmesano')) text = 'queso parmesano';
    else if (norm.includes('ricotta')) text = 'queso ricotta';
    else text = 'queso';
  } else if (/^cebolla\b/.test(norm)) {
    text = norm.includes('roja') || norm.includes('morada') ? 'cebolla roja' : 'cebolla';
  } else if (/^pimiento\b/.test(norm)) {
    text = norm.includes('verde') ? 'pimiento verde' : 'pimiento rojo';
  } else if (/^pechuga\b/.test(norm)) {
    text = 'pechuga de pollo';
  } else if (/^zanahoria\b|^zanahorias\b/.test(norm)) {
    text = 'zanahoria';
  }

  if (isSkippedIngredient(text)) return '';

  let formatted = text.charAt(0).toUpperCase() + text.slice(1);
  if (formatted === 'Limon') formatted = 'Limón';
  else if (formatted === 'Platano') formatted = 'Plátano';
  else if (formatted === 'Arandano') formatted = 'Arándano';
  else if (formatted === 'Azucar') formatted = 'Azúcar';
  return formatted;
}

/** Merge key: accent-free, lower case, singular words merged so "tomates" meets "tomate". */
export const groceryKey = (label: string): string =>
  normalizeItem(label)
    .split(' ')
    .map((w) => toSingularWord(w))
    .join(' ');

/**
 * Verified regional / bilingual ingredient equivalences ONLY.
 * Image lookup aliases must never be added here.
 */
const VERIFIED_EQUIVALENCE_GROUPS: readonly (readonly string[])[] = [
  ['aguacate', 'palta', 'avocado'],
  ['tomate', 'tomato'],
  ['lechuga', 'lettuce'],
  ['huevo', 'egg'],
  ['pollo', 'chicken'],
  ['leche', 'milk'],
  ['arroz', 'rice'],
  ['papa', 'patata', 'potato'],
  ['camote', 'boniato', 'batata', 'sweet potato'],
  ['banana', 'banano'],
  ['mani', 'cacahuete', 'cacahuate', 'peanut'],
  ['calabacin', 'zucchini'],
  ['arandano', 'blueberry'],
  ['fresa', 'frutilla', 'strawberry'],
  ['arveja', 'guisante', 'pea'],
  ['quinoa', 'quinua'],
  ['soya', 'soja', 'soy'],
  ['frijol', 'poroto', 'bean'],
  ['choclo', 'elote'],
  ['espinaca', 'spinach'],
  ['cebolla', 'onion'],
  ['ajo', 'garlic'],
  ['limon', 'lemon'],
  ['zanahoria', 'carrot'],
  ['pepino', 'cucumber'],
  ['brocoli', 'broccoli'],
  ['avena', 'oat'],
  ['yogur', 'yogurt'],
  ['queso', 'cheese'],
  ['lenteja', 'lentil'],
  ['garbanzo', 'chickpea'],
  ['almendra', 'almond'],
  ['nuez', 'walnut'],
  ['aceite', 'oil'],
  ['sal', 'salt'],
  ['pimienta', 'pepper'],
  ['agua', 'water'],
];

const EQUIVALENCE_MAP = new Map<string, string>();
for (const group of VERIFIED_EQUIVALENCE_GROUPS) {
  const canonical = group[0];
  for (const alias of group) {
    EQUIVALENCE_MAP.set(groceryKey(alias), canonical);
  }
}

/**
 * Canonical exact key for matching an ingredient against pantry items.
 * Reuses `groceryLabel` and `groceryKey` (accent-free, singularized) plus verified
 * equivalences. Never uses substring matching.
 */
export function canonicalIngredientKey(raw: string): string {
  const cleaned = raw.replace(/\(.*?\)/g, ' ').trim();
  if (!cleaned) return '';
  const label = groceryLabel(cleaned) || cleaned;
  const key = groceryKey(label);
  if (!key) return '';
  return EQUIVALENCE_MAP.get(key) ?? key;
}

export interface GroceryPantryInput {
  name: string;
  expiresAt?: string | null;
  stockStatus?: 'in_stock' | 'low' | 'out' | null;
  numericQty?: number | null;
  unit?: string | null;
  quantity?: string | null;
}

function normalizeGroceryPantryUnit(raw: string | null | undefined): string | null {
  const u = normalizeItem(raw ?? '').replace(/\.$/, '');
  if (!u) return null;
  if (['kg', 'kilo', 'kilos', 'kilogram', 'kilograms'].includes(u)) return 'kg';
  if (['g', 'gr', 'grs', 'gramo', 'gramos', 'gram', 'grams'].includes(u)) return 'g';
  if (['l', 'lt', 'litro', 'litros', 'liter', 'liters'].includes(u)) return 'l';
  if (['ml', 'mililitro', 'mililitros'].includes(u)) return 'ml';
  if (['u', 'ud', 'uds', 'unidad', 'unidades', 'unit', 'units', 'pieza', 'piezas'].includes(u)) return 'unit';
  if (['taza', 'tazas', 'cup', 'cups'].includes(u)) return 'cup';
  if (['cda', 'cdas', 'cucharada', 'cucharadas', 'tbsp'].includes(u)) return 'tbsp';
  if (['cdta', 'cdtas', 'cucharadita', 'cucharaditas', 'tsp'].includes(u)) return 'tsp';
  return u;
}

function toBaseUnitQty(unit: string, amount: number): [string, number] {
  if (unit === 'kg') return ['g', Math.round(amount * 1000 * 1000) / 1000];
  if (unit === 'l') return ['ml', Math.round(amount * 1000 * 1000) / 1000];
  return [unit, Math.round(amount * 1000) / 1000];
}

function pantryItemQty(entry: GroceryPantryInput): [string, number] | null {
  if (typeof entry.numericQty === 'number' && Number.isFinite(entry.numericQty) && entry.numericQty >= 0) {
    const u = normalizeGroceryPantryUnit(entry.unit ?? 'u') ?? 'unit';
    return toBaseUnitQty(u, entry.numericQty);
  }
  const text = (entry.quantity ?? '').trim();
  if (!text) return null;
  return parseGroceryQuantity(text);
}

/**
 * Builds the shopping list from the ingredients of the planned meals.
 * Items repeated across meals are merged; items already in the pantry are left out.
 */
export function buildGroceryList(mealIngredients: string[][], pantry: (string | GroceryPantryInput)[]): GroceryItem[] {
  return buildGroceryListScaled(
    mealIngredients.map((ingredients) => ({ ingredients, servings: 1 })),
    pantry,
  );
}

/**
 * Same as buildGroceryList, but scales each meal's numeric quantities by its `servings`,
 * skips meals marked as reusing leftovers (`isLeftovers: true`), and matches pantry items
 * using exact canonical keys (never substring matching). When pantry items carry compatible
 * numeric quantities, deducts only what is actually on hand.
 */
export function buildGroceryListScaled(
  meals: { ingredients: string[]; servings?: number; isLeftovers?: boolean }[],
  pantry: (string | GroceryPantryInput)[],
  today?: string,
): GroceryItem[] {
  // 1. Consolidate all planned needs first
  const items = new Map<string, GroceryItem>();

  for (const meal of meals) {
    if (meal.isLeftovers) continue;
    const factor = Math.max(1, Number.isFinite(meal.servings) ? (meal.servings as number) : 1);
    const seenInMeal = new Set<string>();
    for (const raw of meal.ingredients) {
      const label = groceryLabel(raw);
      if (!label) continue;
      const key = canonicalIngredientKey(raw);
      if (!key) continue;

      const quantity = parseGroceryQuantity(raw);
      const existing = items.get(key);
      if (existing) {
        if (!seenInMeal.has(key)) existing.count += 1;
        // Prefer shorter/canonical label (e.g. "Tomate" over "Tomates", "Limón" over "Limones")
        if (label.length < existing.label.length && label.length >= 3) {
          existing.label = label;
        }
      } else {
        items.set(key, { key, label, count: 1 });
      }
      const item = items.get(key)!;
      if (quantity) {
        const [unit, amount] = quantity;
        item.quantities ??= {};
        item.quantities[unit] = Math.round(((item.quantities[unit] ?? 0) + amount * factor) * 1000) / 1000;
      }
      seenInMeal.add(key);
    }
  }

  // 2. Index active pantry items by exact canonical key
  const pantryByKey = new Map<string, { unquantified: boolean; quantities: Record<string, number> }>();
  for (const rawEntry of pantry) {
    const entry: GroceryPantryInput = typeof rawEntry === 'string' ? { name: rawEntry } : rawEntry;
    if (entry.stockStatus === 'out') continue;
    if (today && entry.expiresAt) {
      const d = entry.expiresAt.slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d < today) continue;
    }
    const key = canonicalIngredientKey(entry.name);
    if (!key) continue;
    const bucket = pantryByKey.get(key) ?? { unquantified: false, quantities: {} };
    const qty = pantryItemQty(entry);
    if (qty) {
      const [unit, amount] = qty;
      bucket.quantities[unit] = Math.round(((bucket.quantities[unit] ?? 0) + amount) * 1000) / 1000;
    } else {
      bucket.unquantified = true;
    }
    pantryByKey.set(key, bucket);
  }

  // 3. Deduct pantry stock once per canonical key
  const result: GroceryItem[] = [];
  for (const item of items.values()) {
    const stock = pantryByKey.get(item.key);
    if (!stock) {
      result.push(item);
      continue;
    }
    const reqUnits = Object.entries(item.quantities ?? {});
    if (reqUnits.length === 0) {
      // Unquantified need covered by active pantry entry
      continue;
    }
    // If pantry has no quantities at all for this item (e.g. string[] input), skip as covered
    if (Object.keys(stock.quantities).length === 0 && stock.unquantified) {
      continue;
    }
    const remaining: Record<string, number> = {};
    for (const [unit, needed] of reqUnits) {
      const have = stock.quantities[unit] ?? 0;
      const diff = Math.round((needed - have) * 1000) / 1000;
      if (diff > 0) remaining[unit] = diff;
    }
    if (Object.keys(remaining).length > 0) {
      result.push({ ...item, quantities: remaining });
    }
  }

  return result.sort((a, b) => a.label.localeCompare(b.label));
}

const unitAliases = {
  kg: ['kg', 'kilo', 'kilos', 'kilogram', 'kilograms'],
  g: ['g', 'gr', 'grs', 'gramo', 'gramos', 'gram', 'grams'],
  oz: ['oz', 'ounce', 'ounces', 'onza', 'onzas'],
  lb: ['lb', 'lbs', 'pound', 'pounds', 'libra', 'libras'],
  ml: ['ml', 'mililitro', 'mililitros'],
  l: ['l', 'lt', 'litro', 'litros', 'liter', 'liters'],
  cup: ['taza', 'tazas', 'cup', 'cups'],
  tbsp: ['cda', 'cdas', 'cucharada', 'cucharadas', 'tbsp'],
  tsp: ['cdta', 'cdtas', 'cucharadita', 'cucharaditas', 'tsp'],
  unit: ['unidad', 'unidades', 'unit', 'units'],
};
const UNIT_ALIAS_WORDS = new Set(Object.values(unitAliases).flat());

export function parseGroceryQuantity(raw: string): [string, number] | null {
  const text = normalizeItem(raw.replace(/^(?:jugo|zumo) de\s+/i, '')).replace(/[½¼¾⅓⅔]/g, (symbol) => ' ' + ({ '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3' }[symbol])).trim();
  const match = text.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)(?![\d.,/])\s*(?![-–])/);
  if (!match || /^\s*(?:[-–]|a\s+\d)/.test(text.slice(match[0].length))) return null;
  const amount = match[1].split(/\s+/).reduce((sum, part) => {
    const [n, d = '1'] = part.replace(',', '.').split('/');
    return sum + Number(n) / Number(d);
  }, 0);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const word = text.slice(match[0].length).match(/^[a-z]+/)?.[0] ?? '';
  const unit = Object.entries(unitAliases).find(([, aliases]) => aliases.includes(word))?.[0];
  if (!unit && MEASURE_WORDS.has(word)) return null;
  if (unit === 'kg') return ['g', amount * 1000];
  if (unit === 'l') return ['ml', amount * 1000];
  return [unit ?? 'unit', amount];
}

export const groceryDepartments = ['protein', 'produce', 'grains', 'dairy', 'pantry', 'other'] as const;

export function groceryDepartment(key: string): typeof groceryDepartments[number] {
  if (/\b(?:leche|yogur|yogurt|queso|cheese|mantequilla(?! de)|butter(?! )|crema|cream|kefir|ricotta|mozzarella|parmesan|feta|cheddar|cottage)\b/.test(key)) return 'dairy';
  if (/\b(?:pollo|chicken|res|beef|cerdo|pork|pavo|turkey|huevo|egg|clara|atun|tuna|salmon|pescado|fish|tofu|tempeh|carne|meat|camaron|shrimp|sardina|sardine|tilapia|merluza|cod|seitan)\b/.test(key)) return 'protein';
  if (/\b(?:arroz|rice|pasta|avena|oat|harina|flour|quinoa|quinua|lenteja|lentil|garbanzo|chickpea|frijol|bean|pan|bread|tortilla|fideo|noodle|cuscus|couscous|cebada|barley|trigo|wheat|granola|cereal|maiz|corn)\b/.test(key)) return 'grains';
  if (/\b(?:aceite|oil|azucar|sugar|semilla|seed|chia|linaza|flax|nuez|walnut|nut|almendra|almond|cacao|cocoa|mantequilla de|nut butter|peanut butter|miel|honey|vinagre|vinegar|canela|cinnamon|oregano|comino|cumin|curcuma|turmeric|paprika|pimenton|jengibre|ginger|vainilla|vanilla|salsa|sauce|soya|soy|caldo|broth|stock|mostaza|mustard|tahini|levadura|baking)\b/.test(key)) return 'pantry';
  if (/\b(?:tomate|tomato|cebolla|onion|ajo|garlic|zanahoria|carrot|limon|lemon|lime|palta|aguacate|avocado|platano|banana|banano|manzana|apple|espinaca|spinach|lechuga|lettuce|papa|patata|potato|camote|sweet potato|pepino|cucumber|brocoli|broccoli|pimiento|pepper|apio|celery|fresa|strawberry|arandano|blueberr|frambuesa|raspberr|mora|blackberr|naranja|orange|repollo|cabbage|mango|fruto|berr|calabacin|zucchini|berenjena|eggplant|coliflor|cauliflower|champinon|mushroom|pera|pear|uva|grape|pina|pineapple|sandia|watermelon|melon|cilantro|perejil|parsley|albahaca|basil|kale|arugula|rucula|rabano|radish|remolacha|beet|esparrago|asparagus)\b/.test(key)) return 'produce';
  return 'other';
}

export function formatGroceryQuantity(item: GroceryItem, isEs: boolean): string {
  const format = new Intl.NumberFormat(isEs ? 'es-PE' : 'en-US', { maximumFractionDigits: 2 });
  const units: Record<string, string> = isEs ? { cup: 'taza(s)', tbsp: 'cda', tsp: 'cdta', unit: 'ud.' } : { unit: 'pc' };
  return Object.entries(item.quantities ?? {}).map(([unit, amount]) =>
    format.format(amount) + ' ' + (units[unit] ?? unit)
  ).join(' + ');
}
