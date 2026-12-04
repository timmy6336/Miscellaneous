import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findJsonLdRecipe, importFromUrl, isoMinutes, matchIngredientNames, mealToRecipe, rankByIngredients, recipeFromJsonLd, recipesWithAll, searchByIngredients } from '../src/recipeImport';

// A WordPress/Yoast-style page: the recipe sits in an @graph, with sections and entities.
const page = `<!doctype html><html><head>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Site"}</script>
<script type="application/ld+json" class="yoast-schema-graph">{"@context":"https://schema.org","@graph":[
 {"@type":"WebPage","name":"Honey Soy Chicken"},
 {"@type":["Recipe"],"name":"Honey Soy Chicken &amp; Rice","description":"<p>Sticky, quick &#8211; weeknight easy.</p>",
  "image":[{"@type":"ImageObject","url":"https://example.com/chicken.jpg"}],
  "recipeYield":["4","4 servings"],"prepTime":"PT10M","cookTime":"PT25M","totalTime":"PT35M",
  "recipeCategory":["Dinner"],"recipeCuisine":["Asian"],"author":{"@type":"Person","name":"Sam Cook"},
  "recipeIngredient":["1.5 lbs chicken thighs","1/4 cup soy sauce","2 Tbsp honey","3 cloves garlic, minced","Salt to taste"],
  "recipeInstructions":[{"@type":"HowToSection","name":"Sauce","itemListElement":[{"@type":"HowToStep","text":"Whisk soy sauce, honey and garlic."}]},
   {"@type":"HowToSection","name":"Chicken","itemListElement":[{"@type":"HowToStep","text":"Sear the chicken 5 minutes a side."},{"@type":"HowToStep","text":"Add the sauce and simmer until sticky."}]}]}
]}</script></head><body>...</body></html>`;

test('reads a recipe from a web page', () => {
  const node = findJsonLdRecipe(page);
  assert.ok(node);
  const r = recipeFromJsonLd(node, 'https://www.example.com/honey-soy-chicken/');
  assert.equal(r.title, 'Honey Soy Chicken & Rice');
  assert.equal(r.parsed.description, 'Sticky, quick – weeknight easy.');
  assert.equal(r.image, 'https://example.com/chicken.jpg');
  assert.equal(r.parsed.servings, 4);
  assert.equal(r.parsed.prepMinutes, 10);
  assert.equal(r.parsed.cookMinutes, 25);
  assert.equal(r.parsed.ingredients.length, 5);
  const soy = r.parsed.ingredients[1];
  assert.equal(soy.unit, 'cup');
  assert.match(soy.name, /soy sauce/i);
  assert.equal(r.parsed.steps.length, 3);
  assert.match(r.parsed.steps[2].text, /simmer/);
  assert.deepEqual(r.categories, ['Dinner', 'Asian']);
  assert.match(r.parsed.notes, /example\.com \(Sam Cook\)/);
});

test('other JSON-LD shapes', () => {
  // Top-level array, instructions as one string, yield as a number, total time only.
  const html = `<script type='application/ld+json'>[{"@type":"Recipe","name":"Soup","recipeYield":6,"totalTime":"PT1H15M","recipeIngredient":["2 carrots"],"recipeInstructions":"Chop.\\nSimmer for an hour.\\nServe."}]</script>`;
  const r = recipeFromJsonLd(findJsonLdRecipe(html), null);
  assert.equal(r.parsed.servings, 6);
  assert.equal(r.parsed.cookMinutes, 75);
  assert.equal(r.parsed.steps.length, 3);
  assert.equal(findJsonLdRecipe('<html><p>No recipe here</p></html>'), null);
  assert.equal(isoMinutes('P0DT0H45M'), 45);
  assert.equal(isoMinutes('PT1H'), 60);
  assert.equal(isoMinutes('nope'), null);
});

test('importing from a link', async () => {
  const ok = async () => ({ ok: true, status: 200, text: async () => page }) as unknown as Response;
  const r = await importFromUrl('https://www.example.com/x', ok as typeof fetch);
  assert.equal(r.parsed.ingredients.length, 5);
  await assert.rejects(importFromUrl('example.com', ok as typeof fetch), /https/);
  const none = async () => ({ ok: true, status: 200, text: async () => '<html></html>' }) as unknown as Response;
  await assert.rejects(importFromUrl('https://x.com', none as typeof fetch), /No recipe found/);
});

const meal = {
  idMeal: '52772', strMeal: 'Teriyaki Chicken Casserole', strCategory: 'Chicken', strArea: 'Japanese', strTags: 'Meat,Casserole',
  strInstructions: 'STEP 1\r\nPreheat oven to 350° F.\r\n\r\nSTEP 2\r\nCombine soy sauce, ½ cup water, brown sugar, ginger and garlic.',
  strMealThumb: 'https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg', strYoutube: 'https://www.youtube.com/watch?v=4aZr5hZXP_s', strSource: null,
  strIngredient1: 'soy sauce', strMeasure1: '3/4 cup', strIngredient2: 'water', strMeasure2: '1/2 cup', strIngredient3: 'garlic', strMeasure3: '1/2 tsp',
  strIngredient4: 'salt', strMeasure4: 'To taste', strIngredient5: '', strMeasure5: '', strIngredient6: null, strMeasure6: null,
};

test('TheMealDB meals become recipes', () => {
  const r = mealToRecipe(meal);
  assert.equal(r.title, 'Teriyaki Chicken Casserole');
  assert.equal(r.parsed.ingredients.length, 4);
  assert.equal(r.parsed.ingredients[0].unit, 'cup');
  assert.equal(r.parsed.ingredients[3].name, 'salt');
  assert.equal(r.parsed.ingredients[3].note, 'to taste');
  assert.equal(r.parsed.steps.length, 2);
  assert.match(r.parsed.steps[0].text, /Preheat/);
  assert.equal(r.video, 'https://www.youtube.com/watch?v=4aZr5hZXP_s');
  assert.deepEqual(r.categories.slice(0, 2), ['Chicken', 'Japanese']);
});

test('searching by ingredients ranks meals with all of them first', async () => {
  const all = ['Chicken', 'Chicken Breast', 'Chicken Thighs', 'Soy Sauce', 'Dark Soy Sauce', 'Salmon'];
  assert.deepEqual(matchIngredientNames('chicken', all).slice(0, 3), ['Chicken', 'Chicken Breast', 'Chicken Thighs']);
  assert.deepEqual(matchIngredientNames('soy sauce', all), ['Soy Sauce', 'Dark Soy Sauce']);
  assert.deepEqual(matchIngredientNames('tofu', all), ['tofu']);
  const ranked = rankByIngredients([
    { term: 'chicken', meals: [{ idMeal: '1', strMeal: 'Teriyaki Chicken' }, { idMeal: '2', strMeal: 'Roast Chicken' }] },
    { term: 'soy sauce', meals: [{ idMeal: '1', strMeal: 'Teriyaki Chicken' }, { idMeal: '3', strMeal: 'Fried Rice' }] },
  ]);
  assert.deepEqual(ranked.map((h) => [h.title, h.matched.length]), [['Teriyaki Chicken', 2], ['Fried Rice', 1], ['Roast Chicken', 1]]);
  // Through the (mocked) API: underscores for spaces, nulls for no results.
  const calls: string[] = [];
  const fake = (async (url: string) => {
    calls.push(url);
    const body = url.includes('list.php') ? { meals: all.map((n) => ({ strIngredient: n })) } : url.includes('Soy_Sauce') ? { meals: [{ idMeal: '1', strMeal: 'Teriyaki Chicken' }] } : url.includes('i=Chicken') ? { meals: [{ idMeal: '1', strMeal: 'Teriyaki Chicken' }, { idMeal: '2', strMeal: 'Roast Chicken' }] } : { meals: null };
    return { ok: true, status: 200, json: async () => body } as unknown as Response;
  }) as typeof fetch;
  const hits = await searchByIngredients(['Chicken', ' soy sauce ', ''], fake);
  assert.equal(hits[0].title, 'Teriyaki Chicken');
  assert.deepEqual(hits[0].matched, ['chicken', 'soy sauce']);
  assert.ok(calls.some((c) => c.endsWith('filter.php?i=Soy_Sauce')));
});

test('your recipes with all the ingredients', () => {
  const rs = [{ name: 'A', ingredients: [{ name: 'chicken thighs' }, { name: 'soy sauce' }] }, { name: 'B', ingredients: [{ name: 'chicken breast' }] }];
  assert.deepEqual(recipesWithAll(rs, ['chicken', 'soy sauce']).map((r) => r.name), ['A']);
  assert.deepEqual(recipesWithAll(rs, ['chickens']).map((r) => r.name), ['A', 'B']);
});

// Shaped like a real complexSearch result (addRecipeInformation + fillIngredients).
const spoon = {
  id: 663392, title: 'Three-Cup Chicken', image: 'https://img.spoonacular.com/recipes/663392-312x231.jpg', servings: 6, readyInMinutes: 45, preparationMinutes: null, cookingMinutes: null,
  sourceUrl: 'https://www.foodista.com/recipe/436T6V4Y/3-cups-chicken', creditsText: 'Foodista.com', license: 'CC BY 3.0', dishTypes: ['lunch', 'main course', 'main dish', 'dinner'], cuisines: [],
  extendedIngredients: [
    { original: '2-3 leaves of basil, julienned', amount: 2, unit: 'leaves', name: 'basil' },
    { original: '1 cup soy sauce', amount: 1, unit: 'cup', name: 'soy sauce' },
    { original: '1/3 cup honey ()', amount: 0.33, unit: 'cup', name: 'honey' },
    { original: '2 lbs chicken thighs', amount: 2, unit: 'lbs', name: 'chicken thighs' },
  ],
  analyzedInstructions: [{ name: '', steps: [{ number: 1, step: 'Marinate the chicken.' }, { number: 2, step: 'Heat the oil in a wok.' }] }, { name: 'Sauce', steps: [{ number: 1, step: 'Add the sauce and simmer.' }] }],
};

test('Spoonacular recipes become recipes', async () => {
  const { spoonToRecipe, matchedTerms } = await import('../src/recipeImport');
  const r = spoonToRecipe(spoon);
  assert.equal(r.title, 'Three-Cup Chicken');
  assert.equal(r.parsed.servings, 6);
  assert.equal(r.parsed.cookMinutes, 45);
  assert.equal(r.image, 'https://img.spoonacular.com/recipes/663392-636x393.jpg');
  assert.equal(r.parsed.ingredients.length, 4);
  assert.equal(r.parsed.ingredients[1].unit, 'cup');
  assert.equal(r.parsed.ingredients[2].name, 'honey');
  assert.deepEqual(r.parsed.steps.map((s) => s.text), ['Marinate the chicken.', 'Heat the oil in a wok.', 'Add the sauce and simmer.']);
  assert.deepEqual(r.categories, ['Lunch', 'Dinner']);
  assert.match(r.parsed.notes, /Foodista\.com: https:\/\/www\.foodista\.com/);
  assert.deepEqual(matchedTerms(r, ['chicken', 'soy sauce', 'tofu']), ['chicken', 'soy sauce']);
});

test('Spoonacular search and errors', async () => {
  const { searchSpoonacular } = await import('../src/recipeImport');
  let sent: { url: string; key: string | null } | null = null;
  const ok = (async (url: string, init?: RequestInit) => {
    sent = { url, key: (init?.headers as Record<string, string>)?.['x-api-key'] ?? null };
    return { ok: true, status: 200, headers: new Headers({ 'X-API-Quota-Left': '47.5' }), json: async () => ({ results: [spoon] }) } as unknown as Response;
  }) as typeof fetch;
  const res = await searchSpoonacular({ ingredients: ['chicken', 'soy sauce'] }, ' my-key ', ok);
  assert.equal(res.quotaLeft, 47.5);
  assert.equal(res.hits[0].found.title, 'Three-Cup Chicken');
  assert.deepEqual(res.hits[0].matched, ['chicken', 'soy sauce']);
  assert.match(sent!.url, /includeIngredients=chicken%2Csoy\+sauce/);
  assert.equal(sent!.key, 'my-key');
  const status = (n: number) => (async () => ({ ok: false, status: n, headers: new Headers(), json: async () => ({}) }) as unknown as Response) as typeof fetch;
  await assert.rejects(searchSpoonacular({ name: 'x' }, 'k', status(402)), /used today/);
  await assert.rejects(searchSpoonacular({ name: 'x' }, 'k', status(401)), /didn’t accept/);
});

test('the API key never goes into backups', async () => {
  const { makeBackup, readBackup, DEFAULT_SETTINGS } = await import('../src/storage');
  const data = { recipes: [], categories: [], settings: { ...DEFAULT_SETTINGS, spoonacularKey: 'secret-123' }, log: [], shopping: [], profile: null, weights: [], foods: [], workouts: [] };
  const text = makeBackup(data);
  assert.ok(!text.includes('secret-123'));
  assert.equal(readBackup(text).settings.spoonacularKey, '');
});
