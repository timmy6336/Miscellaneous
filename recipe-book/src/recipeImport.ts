// Finding recipes online and turning them into ours:
//  - TheMealDB (free, no account): search by name, or by the ingredients you
//    want to use ("chicken, soy sauce" finds meals with both).
//  - Any recipe web page: most recipe sites embed the recipe as schema.org
//    JSON-LD for search engines, which we read (ingredients, steps, times,
//    servings, photo).

import { parseIngredient, ParsedRecipe } from './parse';
import { Ingredient, newId, Step } from './types';

export type FoundRecipe = {
  title: string;
  image: string | null;
  /** Where it came from (shown on the recipe and in its notes). */
  source: string | null;
  video: string | null;
  categories: string[];
  parsed: ParsedRecipe;
};

// ---------------------------------------------------------------------------
// Text helpers

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', deg: '°', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…' };

export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+\d*);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

/** Plain text from a value that may hold HTML tags or entities. */
const plain = (v: unknown): string =>
  typeof v === 'string'
    ? decodeEntities(v.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))
        .replace(/[ \t]+/g, ' ')
        .trim()
    : typeof v === 'number'
      ? String(v)
      : '';

/** ISO 8601 durations ("PT1H15M", "P0DT0H30M") -> minutes. */
export function isoMinutes(v: unknown): number | null {
  if (typeof v !== 'string') return null;
  const m = /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(v.trim());
  if (!m) return null;
  const min = Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) + Number(m[4] ?? 0) / 60;
  return min > 0 ? Math.round(min) : null;
}

const firstUrl = (v: unknown): string | null => {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return firstUrl(v[0]);
  if (v && typeof v === 'object') return firstUrl((v as any).url ?? (v as any).contentUrl);
  return null;
};

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);

const ingredient = (line: string): Ingredient | null =>
  parseIngredient(line) ?? (line.trim() ? { id: newId(), qty: null, unit: null, name: line.trim(), note: null, optional: false, group: null } : null);

const steps = (texts: string[]): Step[] =>
  texts
    .map((s) => s.replace(/^\s*(?:step\s*\d+\s*[:.)-]?|\d+\s*[.)])\s*/i, '').trim())
    .filter((s) => s.length > 1)
    .map((text) => ({ id: newId(), text }));

// ---------------------------------------------------------------------------
// Web pages (schema.org Recipe in JSON-LD)

const isRecipe = (n: any) => n && typeof n === 'object' && list(n['@type']).some((t) => typeof t === 'string' && /(^|\/)Recipe$/i.test(t));

function findRecipeNode(node: any, depth = 0): any | null {
  if (!node || typeof node !== 'object' || depth > 6) return null;
  if (Array.isArray(node)) {
    for (const x of node) {
      const r = findRecipeNode(x, depth + 1);
      if (r) return r;
    }
    return null;
  }
  if (isRecipe(node)) return node;
  for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']) {
    const r = findRecipeNode(node[key], depth + 1);
    if (r) return r;
  }
  return null;
}

/** The schema.org Recipe object embedded in a page, if there is one. */
export function findJsonLdRecipe(html: string): any | null {
  const re = /<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const raw = m[1].trim().replace(/^<!\[CDATA\[|\]\]>$/g, '');
    for (const text of [raw, decodeEntities(raw)]) {
      try {
        const r = findRecipeNode(JSON.parse(text));
        if (r) return r;
        break;
      } catch {
        // try the decoded version
      }
    }
  }
  return null;
}

function instructionTexts(v: unknown): string[] {
  const out: string[] = [];
  const walk = (x: unknown) => {
    if (typeof x === 'string') {
      // One long string: split into lines or numbered steps.
      for (const line of plain(x).replace(/\s+(?=\d+[.)]\s)/g, '\n').split(/\n+/)) if (line.trim()) out.push(line.trim());
    } else if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === 'object') {
      const o = x as any;
      if (o.itemListElement) walk(o.itemListElement); // HowToSection
      else out.push(plain(o.text ?? o.name ?? ''));
    }
  };
  walk(v);
  return out.filter(Boolean);
}

export function recipeFromJsonLd(node: any, url: string | null = null): FoundRecipe {
  const yields = list(node.recipeYield).map(plain).filter(Boolean);
  const servingsText = yields.find((y) => /^\d+(\s*(servings?|people|portions?))?$/i.test(y)) ?? yields.find((y) => /\d/.test(y)) ?? '';
  const servings = Number(/\d+/.exec(servingsText)?.[0]) || null;
  const yieldNote = yields.find((y) => !/^\d+(\s*(servings?|people|portions?|serves))?$/i.test(y)) ?? '';
  const prep = isoMinutes(node.prepTime);
  const cook = isoMinutes(node.cookTime) ?? (prep == null ? isoMinutes(node.totalTime) : null);
  const host = url ? hostOf(url) : null;
  const author = plain(list(node.author).map((a: any) => (typeof a === 'string' ? a : a?.name))[0] ?? '');
  return {
    title: plain(node.name) || 'Imported recipe',
    image: firstUrl(node.image),
    source: url,
    video: firstUrl(node.video),
    categories: [...list(node.recipeCategory), ...list(node.recipeCuisine)].map(plain).filter(Boolean),
    parsed: {
      name: plain(node.name),
      description: plain(node.description).slice(0, 400),
      yieldNote: yieldNote.slice(0, 80),
      servings: servings && servings < 100 ? servings : null,
      ingredients: list(node.recipeIngredient ?? node.ingredients)
        .map(plain)
        .map(ingredient)
        .filter((x): x is Ingredient => !!x),
      steps: steps(instructionTexts(node.recipeInstructions)),
      notes: [url ? `From ${host}${author ? ` (${author})` : ''}: ${url}` : ''].filter(Boolean).join('\n'),
      prepMinutes: prep,
      cookMinutes: cook,
    },
  };
}

export const hostOf = (url: string) => /^https?:\/\/(?:www\.)?([^/?#]+)/i.exec(url)?.[1] ?? url;

/** Fetches a recipe page and reads the recipe from it. Throws a readable error. */
export async function importFromUrl(url: string, fetcher: typeof fetch = fetch): Promise<FoundRecipe> {
  const u = url.trim();
  if (!/^https?:\/\//i.test(u)) throw new Error('That doesn’t look like a web link. It should start with https://');
  let html: string;
  try {
    const res = await fetcher(u, { headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) RecipeBook' } });
    if (!res.ok) throw new Error(`The site answered ${res.status}.`);
    html = await res.text();
  } catch (e) {
    throw new Error(`Couldn’t open that page. ${(e as Error).message ?? ''}`.trim());
  }
  const node = findJsonLdRecipe(html);
  if (!node) throw new Error('No recipe found on that page. Some sites don’t publish their recipes in a form apps can read; you can still copy the text and paste it into a new recipe.');
  return recipeFromJsonLd(node, u);
}

// ---------------------------------------------------------------------------
// TheMealDB

export const MEALDB = 'https://www.themealdb.com/api/json/v1/1';

export type MealHit = { id: string; title: string; image: string | null; matched: string[] };

/** A full TheMealDB meal -> our recipe. */
export function mealToRecipe(m: any): FoundRecipe {
  const ingredients: Ingredient[] = [];
  for (let i = 1; i <= 20; i++) {
    const name = plain(m[`strIngredient${i}`] ?? '');
    if (!name) continue;
    const measure = plain(m[`strMeasure${i}`] ?? '');
    // "2 tbs" + "Soy Sauce" reads as an amount; "To taste" / "Dash" becomes a note.
    const parsed = /^[\d½⅓¼¾⅛]/.test(measure) ? parseIngredient(`${measure} ${name}`) : null;
    ingredients.push(parsed ?? { id: newId(), qty: null, unit: null, name, note: measure ? measure.toLowerCase() : null, optional: false, group: null });
  }
  const instr = plain(m.strInstructions ?? '')
    .split(/\r?\n+/)
    .map((s) => s.trim())
    // Drop "STEP 1" style headings on their own line.
    .filter((s) => s && !/^step\s*\d+$/i.test(s) && !/^\d+\.?$/.test(s));
  const tags = plain(m.strTags ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const source = plain(m.strSource ?? '') || null;
  return {
    title: plain(m.strMeal),
    image: plain(m.strMealThumb ?? '') || null,
    source,
    video: plain(m.strYoutube ?? '') || null,
    categories: [plain(m.strCategory ?? ''), plain(m.strArea ?? ''), ...tags].filter(Boolean),
    parsed: {
      name: plain(m.strMeal),
      description: [plain(m.strArea ?? ''), plain(m.strCategory ?? '').toLowerCase()].filter(Boolean).join(' ') + (m.strArea || m.strCategory ? ' dish' : ''),
      yieldNote: '',
      servings: null,
      ingredients,
      steps: steps(instr),
      notes: [`From TheMealDB: https://www.themealdb.com/meal/${m.idMeal}`, source ? `Original: ${source}` : null, m.strYoutube ? `Video: ${m.strYoutube}` : null].filter(Boolean).join('\n'),
      prepMinutes: null,
      cookMinutes: null,
    },
  };
}

/** TheMealDB ingredient names that fit what you typed ("chicken" -> Chicken, Chicken Breast, Chicken Thighs…). */
export function matchIngredientNames(term: string, all: string[], limit = 8): string[] {
  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const exact = all.filter((n) => n.toLowerCase() === term.toLowerCase().trim());
  const contains = all
    .filter((n) => words.every((w) => n.toLowerCase().includes(w.replace(/s$/, ''))))
    .sort((a, b) => a.length - b.length);
  const out = [...new Set([...exact, ...contains])].slice(0, limit);
  return out.length ? out : [term.trim()];
}

/**
 * Meals that use the most of your ingredients: every meal containing at
 * least one, ranked by how many of them it has (all of them first).
 */
export function rankByIngredients(perTerm: { term: string; meals: { idMeal: string; strMeal: string; strMealThumb?: string | null }[] }[]): MealHit[] {
  const byId = new Map<string, MealHit>();
  for (const { term, meals } of perTerm)
    for (const m of meals) {
      const hit = byId.get(m.idMeal) ?? { id: m.idMeal, title: plain(m.strMeal), image: m.strMealThumb ?? null, matched: [] };
      if (!hit.matched.includes(term)) hit.matched.push(term);
      byId.set(m.idMeal, hit);
    }
  return [...byId.values()].sort((a, b) => b.matched.length - a.matched.length || a.title.localeCompare(b.title));
}

let ingredientCache: string[] | null = null;

async function getJson(url: string, fetcher: typeof fetch): Promise<any> {
  const res = await fetcher(url);
  if (!res.ok) throw new Error(`TheMealDB answered ${res.status}`);
  return res.json();
}

/** "chicken, soy sauce" -> meals with both first, then ones with either. */
export async function searchByIngredients(terms: string[], fetcher: typeof fetch = fetch): Promise<MealHit[]> {
  const clean = [...new Set(terms.map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 6);
  if (!clean.length) return [];
  if (!ingredientCache) {
    const j = await getJson(`${MEALDB}/list.php?i=list`, fetcher).catch(() => null);
    ingredientCache = (j?.meals ?? []).map((x: any) => plain(x.strIngredient)).filter(Boolean);
  }
  const perTerm = await Promise.all(
    clean.map(async (term) => {
      const names = matchIngredientNames(term, ingredientCache ?? []);
      const lists = await Promise.all(names.map((n) => getJson(`${MEALDB}/filter.php?i=${encodeURIComponent(n.replace(/\s+/g, '_'))}`, fetcher).then((j) => (Array.isArray(j?.meals) ? j.meals : []), () => [])));
      return { term, meals: lists.flat() };
    }),
  );
  return rankByIngredients(perTerm);
}

export async function searchByName(q: string, fetcher: typeof fetch = fetch): Promise<MealHit[]> {
  const j = await getJson(`${MEALDB}/search.php?s=${encodeURIComponent(q.trim())}`, fetcher);
  return (Array.isArray(j?.meals) ? j.meals : []).map((m: any) => ({ id: m.idMeal, title: plain(m.strMeal), image: m.strMealThumb ?? null, matched: [] }));
}

export async function lookupMeal(id: string, fetcher: typeof fetch = fetch): Promise<FoundRecipe> {
  const j = await getJson(`${MEALDB}/lookup.php?i=${encodeURIComponent(id)}`, fetcher);
  const m = Array.isArray(j?.meals) ? j.meals[0] : null;
  if (!m) throw new Error('That recipe isn’t available any more.');
  return mealToRecipe(m);
}

// ---------------------------------------------------------------------------
// Your own recipes

/** Your recipes that use every one of these ingredients. */
export function recipesWithAll<T extends { ingredients: { name: string }[] }>(recipes: T[], terms: string[]): T[] {
  const ts = terms.map((t) => t.trim().toLowerCase()).filter(Boolean);
  if (!ts.length) return [];
  return recipes.filter((r) => ts.every((t) => r.ingredients.some((i) => i.name.toLowerCase().includes(t.replace(/s$/, '')))));
}

/** A web search for recipes with these ingredients (to find a page to import). */
export const webSearchUrl = (terms: string[]) => `https://www.google.com/search?q=${encodeURIComponent(`${terms.join(' ')} recipe`)}`;

// ---------------------------------------------------------------------------
// Spoonacular (optional; needs your own free API key, kept on this phone only)

export const SPOONACULAR = 'https://api.spoonacular.com';

export type SpoonResult = { hits: (MealHit & { found: FoundRecipe })[]; quotaLeft: number | null };

const DISH_TYPES: Record<string, string> = { 'main course': 'Dinner', 'main dish': 'Dinner', 'side dish': 'Side', beverage: 'Drink', drink: 'Drink', 'fingerfood': 'Snack', appetizer: 'Snack', antipasti: 'Snack', bread: 'Baking' };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const dedupe = (xs: string[]) => [...new Map(xs.filter(Boolean).map((x) => [x.toLowerCase(), cap(x)])).values()];

/** A Spoonacular recipe (with recipe information) -> ours. */
export function spoonToRecipe(r: any): FoundRecipe {
  const lines: string[] = list(r.extendedIngredients).map((i: any) =>
    // "1/3 cup honey ()" -> "1/3 cup honey"
    plain(i?.original ?? [i?.amount, i?.unit, i?.name].filter(Boolean).join(' '))
      .replace(/\(\s*\)/g, '')
      .replace(/\s+,/g, ',')
      .trim(),
  );
  const stepTexts: string[] = list(r.analyzedInstructions).flatMap((sec: any) => list(sec?.steps).map((s: any) => plain(s?.step ?? '')));
  const prep = typeof r.preparationMinutes === 'number' && r.preparationMinutes > 0 ? r.preparationMinutes : null;
  const cookRaw = typeof r.cookingMinutes === 'number' && r.cookingMinutes > 0 ? r.cookingMinutes : null;
  const cook = cookRaw ?? (prep == null && r.readyInMinutes > 0 ? r.readyInMinutes : null);
  const image = typeof r.image === 'string' ? r.image.replace(/-\d+x\d+\.(jpe?g|png)$/i, '-636x393.$1') : null;
  const source = typeof r.sourceUrl === 'string' && r.sourceUrl ? r.sourceUrl : null;
  const credit = plain(r.creditsText ?? r.sourceName ?? '');
  return {
    title: plain(r.title),
    image,
    source,
    video: null,
    categories: dedupe([...list(r.dishTypes).map((d) => DISH_TYPES[String(d).toLowerCase()] ?? String(d)), ...list(r.cuisines).map(String)]),
    parsed: {
      name: plain(r.title),
      description: '',
      yieldNote: '',
      servings: typeof r.servings === 'number' && r.servings > 0 && r.servings < 100 ? r.servings : null,
      ingredients: lines.map(ingredient).filter((x): x is Ingredient => !!x),
      steps: steps(stepTexts.length ? stepTexts : instructionTexts(r.instructions ?? '')),
      notes: [source ? `From ${credit || hostOf(source)}: ${source}` : credit ? `From ${credit}` : '', r.license ? `License: ${plain(r.license)}` : ''].filter(Boolean).join('\n'),
      prepMinutes: prep,
      cookMinutes: cook,
    },
  };
}

/** Which of your terms a recipe's ingredients include. */
export function matchedTerms(f: FoundRecipe, terms: string[]): string[] {
  const names = f.parsed.ingredients.map((i) => `${i.name} ${i.note ?? ''}`.toLowerCase());
  return terms.filter((t) => {
    const words = t.toLowerCase().replace(/s\b/g, '').split(/\s+/).filter(Boolean);
    return names.some((n) => words.every((w) => n.includes(w)));
  });
}

async function spoonGet(path: string, key: string, fetcher: typeof fetch): Promise<{ json: any; quotaLeft: number | null }> {
  const res = await fetcher(`${SPOONACULAR}${path}`, { headers: { 'x-api-key': key.trim() } });
  if (res.status === 401) throw new Error('Spoonacular didn’t accept the API key. Check it in Settings.');
  if (res.status === 402) throw new Error('You’ve used today’s free Spoonacular searches (they reset at midnight UTC).');
  if (!res.ok) throw new Error(`Spoonacular answered ${res.status}.`);
  const left = Number(res.headers?.get?.('X-API-Quota-Left'));
  return { json: await res.json(), quotaLeft: Number.isFinite(left) ? left : null };
}

/** Search by ingredients ("chicken, soy sauce") or by name; each result already has the full recipe. */
export async function searchSpoonacular(q: { ingredients?: string[]; name?: string }, key: string, fetcher: typeof fetch = fetch, number = 20): Promise<SpoonResult> {
  const params = new URLSearchParams({ addRecipeInformation: 'true', fillIngredients: 'true', instructionsRequired: 'true', number: String(number) });
  if (q.ingredients?.length) {
    params.set('includeIngredients', q.ingredients.join(','));
    params.set('sort', 'max-used-ingredients');
  }
  if (q.name) params.set('query', q.name);
  const { json, quotaLeft } = await spoonGet(`/recipes/complexSearch?${params.toString()}`, key, fetcher);
  const terms = q.ingredients ?? [];
  const hits = list(json?.results).map((r: any) => {
    const found = spoonToRecipe(r);
    return { id: `spoon:${r.id}`, title: found.title, image: typeof r.image === 'string' ? r.image : null, matched: matchedTerms(found, terms), found };
  });
  // Recipes using all of your ingredients first.
  hits.sort((a, b) => b.matched.length - a.matched.length);
  return { hits, quotaLeft };
}

/** Spoonacular's reader for recipe pages that don't publish recipe data themselves. */
export async function extractWithSpoonacular(url: string, key: string, fetcher: typeof fetch = fetch): Promise<FoundRecipe> {
  const { json } = await spoonGet(`/recipes/extract?url=${encodeURIComponent(url)}&analyze=true`, key, fetcher);
  if (!json?.title || !list(json.extendedIngredients).length) throw new Error('No recipe found on that page.');
  return spoonToRecipe({ ...json, sourceUrl: json.sourceUrl || url });
}

/** Checks a key and returns the points left today. */
export async function checkSpoonacularKey(key: string, fetcher: typeof fetch = fetch): Promise<number | null> {
  const { quotaLeft } = await spoonGet('/recipes/random?number=1', key, fetcher);
  return quotaLeft;
}
