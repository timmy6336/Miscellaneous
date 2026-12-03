// Offline nutrition estimates. Each food has calories and macros (protein,
// carbs, fat) per 100 g, a density (g per ml) for volume measures, and the
// weight of one item for counts ("4 garlic cloves", "2 eggs"). Values are
// typical figures (USDA-style) and meant as estimates, not exact nutrition data.

import { Ingredient, ProductRef, ManualNutrition, Qty } from './types';
import { UNITS } from './units';

type Food = { kcal: number; protein: number; carbs: number; fat: number; density?: number; each?: number };

// [names, kcal per 100 g, g per ml, g per item]
const TABLE: [string[], number, number?, number?][] = [
  // Sauces, pastes, condiments
  [['gochujang', 'gochujang paste', 'korean chili paste'], 220, 1.3],
  [['soy sauce', 'tamari', 'shoyu'], 53, 1.15],
  [['coconut aminos'], 100, 1.05],
  [['fish sauce'], 35, 1.2],
  [['oyster sauce'], 51, 1.2],
  [['hoisin', 'hoisin sauce'], 220, 1.2],
  [['worcestershire', 'worcestershire sauce'], 78, 1.1],
  [['sriracha'], 93, 1.1],
  [['hot sauce', 'tabasco', 'frank'], 12, 1.0],
  [['ketchup'], 101, 1.15],
  [['mustard', 'dijon', 'dijon mustard', 'yellow mustard'], 66, 1.05],
  [['mayonnaise', 'mayo'], 680, 0.94],
  [['bbq sauce', 'barbecue sauce'], 172, 1.15],
  [['miso', 'miso paste'], 199, 1.15],
  [['tahini'], 595, 1.0],
  [['peanut butter'], 588, 1.09],
  [['tomato paste'], 82, 1.1],
  [['tomato sauce', 'marinara', 'passata', 'crushed tomatoes', 'canned tomatoes', 'diced tomatoes'], 29, 1.03, 400],
  [['salsa'], 36, 1.0],
  [['pesto'], 418, 1.0],
  [['harissa'], 145, 1.0],
  [['curry paste', 'red curry paste', 'green curry paste'], 120, 1.1],
  // Vinegars and liquids
  [['rice vinegar', 'rice wine vinegar'], 18, 1.01],
  [['apple cider vinegar', 'cider vinegar'], 21, 1.01],
  [['balsamic', 'balsamic vinegar'], 88, 1.06],
  [['red wine vinegar', 'white wine vinegar', 'white vinegar', 'vinegar'], 19, 1.01],
  [['lemon juice'], 22, 1.03],
  [['lime juice'], 25, 1.03],
  [['orange juice'], 45, 1.04],
  [['mirin'], 241, 1.17],
  [['rice wine', 'shaoxing wine', 'sake'], 134, 1.0],
  [['white wine', 'red wine', 'wine'], 83, 0.99],
  [['beer'], 43, 1.0],
  [['water', 'ice'], 0, 1.0],
  [['chicken broth', 'chicken stock', 'vegetable broth', 'vegetable stock', 'beef broth', 'beef stock', 'broth', 'stock'], 6, 1.0],
  [['coconut milk'], 230, 0.97, 400],
  [['milk', 'whole milk'], 61, 1.03],
  [['skim milk'], 34, 1.03],
  [['almond milk', 'oat milk', 'soy milk'], 30, 1.03],
  [['heavy cream', 'whipping cream', 'double cream', 'cream'], 340, 0.99],
  [['half and half'], 131, 1.02],
  [['buttermilk'], 40, 1.03],
  // Sweeteners
  [['honey'], 304, 1.42],
  [['maple syrup'], 260, 1.32],
  [['agave', 'agave syrup', 'agave nectar'], 310, 1.38],
  [['molasses'], 290, 1.4],
  [['sugar', 'white sugar', 'granulated sugar', 'caster sugar'], 387, 0.85],
  [['brown sugar'], 380, 0.93],
  [['powdered sugar', 'icing sugar', "confectioners' sugar", 'confectioners sugar'], 389, 0.5],
  [['corn syrup'], 286, 1.38],
  // Oils and fats
  [['sesame oil', 'toasted sesame oil'], 884, 0.92],
  [['olive oil', 'extra virgin olive oil'], 884, 0.91],
  [['avocado oil', 'vegetable oil', 'canola oil', 'sunflower oil', 'peanut oil', 'coconut oil', 'oil', 'cooking spray'], 884, 0.92],
  [['butter', 'unsalted butter', 'salted butter'], 717, 0.96, 113],
  [['ghee'], 900, 0.91],
  [['lard', 'shortening'], 900, 0.9],
  // Aromatics and vegetables
  [['garlic', 'garlic clove'], 149, 0.6, 3],
  [['garlic powder'], 331, 0.62],
  [['ginger', 'fresh ginger', 'ginger root'], 80, 0.45, 15],
  [['ground ginger', 'ginger powder'], 335, 0.36],
  [['ginger paste', 'garlic paste'], 120, 1.1],
  [['onion', 'yellow onion', 'white onion', 'red onion', 'sweet onion'], 40, 0.68, 110],
  [['shallot', 'shallots'], 72, 0.68, 30],
  [['green onion', 'green onions', 'scallion', 'scallions', 'spring onion'], 32, 0.42, 15],
  [['onion powder'], 341, 0.5],
  [['leek'], 61, 0.38, 90],
  [['bell pepper', 'red pepper', 'green pepper', 'yellow pepper'], 26, 0.5, 120],
  [['jalapeno', 'jalapeño', 'chili pepper', 'chile', 'chili', 'serrano'], 29, 0.5, 14],
  [['tomato', 'tomatoes', 'roma tomato', 'cherry tomatoes'], 18, 0.75, 123],
  [['carrot', 'carrots'], 41, 0.55, 61],
  [['celery'], 16, 0.42, 40],
  [['potato', 'potatoes', 'russet potato', 'yukon gold'], 77, 0.65, 213],
  [['sweet potato', 'sweet potatoes'], 86, 0.6, 130],
  [['broccoli'], 34, 0.38, 300],
  [['cauliflower'], 25, 0.45, 575],
  [['spinach', 'baby spinach'], 23, 0.13],
  [['kale'], 49, 0.28],
  [['lettuce', 'romaine'], 15, 0.2, 600],
  [['cabbage'], 25, 0.38, 900],
  [['kimchi'], 15, 0.65],
  [['mushroom', 'mushrooms', 'cremini', 'shiitake'], 22, 0.3, 18],
  [['zucchini', 'courgette'], 17, 0.5, 196],
  [['eggplant', 'aubergine'], 25, 0.35, 450],
  [['cucumber'], 15, 0.55, 300],
  [['corn', 'corn kernels', 'sweet corn'], 86, 0.7, 100],
  [['peas', 'green peas', 'frozen peas'], 81, 0.6],
  [['green beans'], 31, 0.45],
  [['avocado', 'avocados'], 160, 0.6, 150],
  [['lemon'], 29, 0.6, 58],
  [['lime'], 30, 0.6, 67],
  [['orange'], 47, 0.6, 130],
  [['apple'], 52, 0.55, 182],
  [['banana'], 89, 0.6, 118],
  [['berries', 'blueberries', 'strawberries', 'raspberries'], 50, 0.6],
  [['raisins'], 299, 0.6],
  // Herbs and spices
  [['black pepper', 'pepper', 'ground pepper', 'white pepper'], 251, 0.47],
  [['salt', 'kosher salt', 'sea salt', 'table salt'], 0, 1.2],
  [['gochugaru', 'korean chili flakes', 'red pepper flakes', 'chili flakes', 'crushed red pepper'], 300, 0.36],
  [['cayenne', 'cayenne pepper'], 318, 0.36],
  [['paprika', 'smoked paprika', 'sweet paprika'], 282, 0.46],
  [['chili powder'], 282, 0.4],
  [['cumin', 'ground cumin', 'cumin seeds'], 375, 0.4],
  [['coriander', 'ground coriander'], 298, 0.36],
  [['turmeric'], 312, 0.6],
  [['cinnamon'], 247, 0.53],
  [['nutmeg'], 525, 0.47],
  [['curry powder'], 325, 0.4],
  [['garam masala', 'five spice', 'italian seasoning', 'herbes de provence', 'cajun seasoning'], 300, 0.4],
  [['oregano', 'dried oregano', 'thyme', 'dried thyme', 'rosemary', 'dried rosemary', 'basil', 'dried basil', 'dill', 'sage', 'bay leaf', 'bay leaves', 'parsley flakes'], 270, 0.3, 0.2],
  [['fresh basil', 'fresh parsley', 'parsley', 'fresh cilantro', 'cilantro', 'fresh dill', 'fresh thyme', 'fresh rosemary', 'mint', 'fresh mint', 'chives'], 30, 0.15, 1],
  [['vanilla', 'vanilla extract'], 288, 0.88],
  [['sesame seeds', 'toasted sesame seeds'], 570, 0.61],
  // Baking and pantry
  [['flour', 'all-purpose flour', 'all purpose flour', 'plain flour', 'bread flour', 'whole wheat flour'], 364, 0.53],
  [['cornstarch', 'corn starch', 'cornflour'], 381, 0.5],
  [['baking soda', 'baking powder', 'yeast'], 0, 0.9],
  [['cocoa', 'cocoa powder'], 228, 0.37],
  [['chocolate chips', 'chocolate'], 500, 0.72],
  [['oats', 'rolled oats', 'oatmeal'], 389, 0.34],
  [['breadcrumbs', 'panko', 'bread crumbs'], 395, 0.45],
  [['rice', 'white rice', 'jasmine rice', 'basmati rice', 'brown rice'], 360, 0.85],
  [['cooked rice'], 130, 0.8],
  [['pasta', 'spaghetti', 'penne', 'noodles', 'egg noodles', 'rice noodles'], 371, 0.45],
  [['quinoa'], 368, 0.72],
  [['lentils'], 352, 0.8],
  [['chickpeas', 'garbanzo beans'], 139, 0.65, 240],
  [['black beans', 'kidney beans', 'pinto beans', 'cannellini beans', 'white beans', 'beans'], 91, 0.7, 240],
  [['bread', 'sandwich bread'], 265, 0.25, 28],
  [['tortilla', 'tortillas', 'flour tortilla', 'flour tortillas'], 304, undefined, 45],
  [['corn tortillas', 'corn tortilla'], 218, undefined, 26],
  [['almonds'], 579, 0.6],
  [['walnuts', 'pecans'], 670, 0.5],
  [['cashews', 'peanuts'], 570, 0.6],
  // Dairy and eggs
  [['egg', 'eggs', 'large egg', 'large eggs'], 143, 1.03, 50],
  [['egg white', 'egg whites'], 52, 1.03, 33],
  [['egg yolk', 'egg yolks'], 322, 1.03, 17],
  [['cheddar', 'cheddar cheese', 'cheese', 'shredded cheese', 'monterey jack'], 403, 0.48],
  [['parmesan', 'parmigiano', 'parmesan cheese', 'pecorino'], 431, 0.42],
  [['mozzarella', 'mozzarella cheese'], 280, 0.48],
  [['feta', 'feta cheese', 'goat cheese'], 264, 0.6],
  [['cream cheese'], 342, 0.96, 226],
  [['ricotta'], 174, 1.0],
  [['sour cream'], 198, 1.0],
  [['greek yogurt', 'yogurt', 'plain yogurt'], 73, 1.04],
  // Meat, fish, tofu (raw weights)
  [['chicken breast', 'chicken breasts', 'boneless chicken breast'], 120, undefined, 225],
  [['chicken thigh', 'chicken thighs'], 177, undefined, 115],
  [['chicken', 'whole chicken'], 160, undefined],
  [['ground chicken', 'ground turkey'], 148, undefined],
  [['turkey breast', 'turkey'], 135, undefined],
  [['ground beef', 'beef mince', 'minced beef'], 254, undefined],
  [['steak', 'beef', 'sirloin', 'flank steak', 'ribeye', 'chuck roast'], 200, undefined],
  [['pork', 'pork loin', 'pork chop', 'pork chops', 'pork tenderloin', 'pork shoulder'], 180, undefined, 180],
  [['ground pork'], 263, undefined],
  [['bacon'], 417, undefined, 28],
  [['sausage', 'sausages', 'italian sausage'], 300, undefined, 75],
  [['ham'], 145, undefined, 28],
  [['salmon', 'salmon fillet', 'salmon fillets'], 208, undefined, 170],
  [['shrimp', 'prawns'], 85, undefined, 12],
  [['tuna', 'canned tuna'], 116, undefined, 142],
  [['cod', 'white fish', 'tilapia'], 90, undefined, 170],
  [['tofu', 'firm tofu', 'extra firm tofu'], 110, 1.0, 400],
  [['tempeh'], 192, undefined, 226],
];

// Protein, carbs, fat in g per 100 g, keyed by the first name of each TABLE row.
const MACROS: Record<string, [number, number, number]> = {
  gochujang: [4, 46, 1.5], 'soy sauce': [8.1, 4.9, 0.6], 'coconut aminos': [0, 22, 0], 'fish sauce': [5, 3.6, 0],
  'oyster sauce': [1.4, 11, 0.3], hoisin: [3.3, 44, 3.4], worcestershire: [0, 19.5, 0], sriracha: [1.9, 19, 0.9],
  'hot sauce': [0.5, 1.8, 0.4], ketchup: [1, 27, 0.1], mustard: [4, 6, 3.3], mayonnaise: [1, 0.6, 75],
  'bbq sauce': [0.8, 41, 0.6], miso: [12, 26, 6], tahini: [17, 21, 54], 'peanut butter': [25, 20, 50],
  'tomato paste': [4.3, 19, 0.5], 'tomato sauce': [1.4, 6.5, 0.3], salsa: [1.5, 7, 0.2], pesto: [5, 6, 40],
  harissa: [3, 13, 9], 'curry paste': [2, 13, 7],
  'rice vinegar': [0, 0.9, 0], 'apple cider vinegar': [0, 0.9, 0], balsamic: [0.5, 17, 0], 'red wine vinegar': [0, 0.3, 0],
  'lemon juice': [0.4, 6.9, 0.2], 'lime juice': [0.4, 8.4, 0.1], 'orange juice': [0.7, 10.4, 0.2], mirin: [0.2, 43, 0],
  'rice wine': [0.5, 5, 0], 'white wine': [0.1, 2.6, 0], beer: [0.5, 3.6, 0], water: [0, 0, 0],
  'chicken broth': [1, 0.5, 0.2], 'coconut milk': [2.3, 5.5, 24], milk: [3.2, 4.8, 3.3], 'skim milk': [3.4, 5, 0.1],
  'almond milk': [1, 3, 1.2], 'heavy cream': [2.8, 2.7, 36], 'half and half': [3.1, 4.3, 11.5], buttermilk: [3.3, 4.8, 0.9],
  honey: [0.3, 82, 0], 'maple syrup': [0, 67, 0.1], agave: [0, 76, 0.5], molasses: [0, 75, 0.1],
  sugar: [0, 100, 0], 'brown sugar': [0.1, 98, 0], 'powdered sugar': [0, 100, 0], 'corn syrup': [0, 77, 0],
  'sesame oil': [0, 0, 100], 'olive oil': [0, 0, 100], 'avocado oil': [0, 0, 100], butter: [0.9, 0.1, 81],
  ghee: [0, 0, 100], lard: [0, 0, 100],
  garlic: [6.4, 33, 0.5], 'garlic powder': [17, 73, 0.7], ginger: [1.8, 18, 0.8], 'ground ginger': [9, 72, 4.2],
  'ginger paste': [2, 20, 3], onion: [1.1, 9.3, 0.1], shallot: [2.5, 17, 0.1], 'green onion': [1.8, 7.3, 0.2],
  'onion powder': [10, 79, 1], leek: [1.5, 14, 0.3], 'bell pepper': [1, 6, 0.3], jalapeno: [0.9, 6.5, 0.4],
  tomato: [0.9, 3.9, 0.2], carrot: [0.9, 9.6, 0.2], celery: [0.7, 3, 0.2], potato: [2, 17, 0.1],
  'sweet potato': [1.6, 20, 0.1], broccoli: [2.8, 6.6, 0.4], cauliflower: [1.9, 5, 0.3], spinach: [2.9, 3.6, 0.4],
  kale: [4.3, 8.8, 0.9], lettuce: [1.4, 2.9, 0.2], cabbage: [1.3, 5.8, 0.1], kimchi: [1.1, 2.4, 0.5],
  mushroom: [3.1, 3.3, 0.3], zucchini: [1.2, 3.1, 0.3], eggplant: [1, 6, 0.2], cucumber: [0.7, 3.6, 0.1],
  corn: [3.3, 19, 1.4], peas: [5.4, 14, 0.4], 'green beans': [1.8, 7, 0.2], avocado: [2, 8.5, 14.7],
  lemon: [1.1, 9.3, 0.3], lime: [0.7, 10.5, 0.2], orange: [0.9, 11.8, 0.1], apple: [0.3, 13.8, 0.2],
  banana: [1.1, 22.8, 0.3], berries: [0.8, 12, 0.4], raisins: [3.1, 79, 0.5],
  'black pepper': [10.4, 64, 3.3], salt: [0, 0, 0], gochugaru: [12, 55, 14], cayenne: [12, 57, 17],
  paprika: [14, 54, 13], 'chili powder': [13.5, 50, 14], cumin: [18, 44, 22], coriander: [12, 55, 18],
  turmeric: [9.7, 67, 3.3], cinnamon: [4, 81, 1.2], nutmeg: [5.8, 49, 36], 'curry powder': [14, 56, 14],
  'garam masala': [11, 55, 12], oregano: [9, 64, 4.3], 'fresh basil': [3, 5, 0.6], vanilla: [0.1, 12.7, 0.1],
  'sesame seeds': [17.7, 23, 49.7],
  flour: [10, 76, 1], cornstarch: [0.3, 91, 0.1], 'baking soda': [0, 0, 0], cocoa: [20, 58, 14],
  'chocolate chips': [4.2, 64, 30], oats: [16.9, 66, 6.9], breadcrumbs: [13, 72, 5.3], rice: [6.6, 79, 0.6],
  'cooked rice': [2.7, 28, 0.3], pasta: [13, 75, 1.5], quinoa: [14, 64, 6], lentils: [25, 63, 1.1],
  chickpeas: [7, 22.5, 2.6], 'black beans': [6, 16, 0.3], bread: [9, 49, 3.2], tortilla: [8, 50, 8],
  'corn tortillas': [5.7, 45, 2.9], almonds: [21, 22, 50], walnuts: [15, 14, 65], cashews: [22, 25, 46],
  egg: [12.6, 0.7, 9.5], 'egg white': [10.9, 0.7, 0.2], 'egg yolk': [15.9, 3.6, 26.5], cheddar: [23, 3.1, 33],
  parmesan: [38, 4.1, 29], mozzarella: [28, 3.1, 17], feta: [14, 4.1, 21], 'cream cheese': [6, 4.1, 34],
  ricotta: [11, 3, 13], 'sour cream': [2.4, 4.6, 19], 'greek yogurt': [10, 3.9, 1.9],
  'chicken breast': [22.5, 0, 2.6], 'chicken thigh': [18, 0, 11], chicken: [19, 0, 9], 'ground chicken': [17.5, 0, 8.3],
  'turkey breast': [24, 0, 4], 'ground beef': [17, 0, 20], steak: [26, 0, 10], pork: [21, 0, 10],
  'ground pork': [17, 0, 21], bacon: [13, 1.4, 40], sausage: [13, 2, 27], ham: [21, 1.5, 6],
  salmon: [20, 0, 13], shrimp: [20, 0.9, 0.5], tuna: [26, 0, 1], cod: [18, 0, 0.7],
  tofu: [12, 2.5, 6.5], tempeh: [20, 7.6, 11],
};

const FOODS = new Map<string, Food>();
for (const [names, kcal, density, each] of TABLE) {
  const [protein, carbs, fat] = MACROS[names[0]] ?? [0, 0, 0];
  for (const n of names) FOODS.set(n, { kcal, protein, carbs, fat, density, each });
}

/** Foods in TABLE with no MACROS entry (should be none; checked by a test). */
export const missingMacros = () => TABLE.map(([names]) => names[0]).filter((n) => !MACROS[n]);

// Longest names first, so "ground ginger" wins over "ginger" and
// "sesame oil" over "oil".
const NAMES = [...FOODS.keys()].sort((a, b) => b.length - a.length);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MATCHERS = NAMES.map((n) => ({ name: n, re: new RegExp(String.raw`(^|[^a-z])${escape(n)}(e?s)?([^a-z]|$)`) }));

/** Finds the food an ingredient name refers to (the first option of "x or y"). */
export function findFood(name: string): { name: string; food: Food } | null {
  const first = name.toLowerCase().split(/\s+or\s+|\s*\/\s*/)[0].replace(/[^a-z' -]/g, ' ');
  for (const { name: n, re } of MATCHERS) if (re.test(first)) return { name: n, food: FOODS.get(n)! };
  return null;
}

/** Grams for one unit of this ingredient, or null if it can't be worked out. */
function gramsPerUnit(unit: string | null, food: Food): number | null {
  if (!unit || ['piece', 'clove', 'head', 'stalk', 'slice', 'stick', 'can', 'jar', 'package', 'scoop', 'serving'].includes(unit)) {
    if (unit === 'stick' && food.each === undefined) return 113;
    return food.each ?? null;
  }
  const u = UNITS[unit];
  if (!u) return null;
  if (u.g) return u.g;
  if (u.ml) return u.ml * (food.density ?? 1);
  return null;
}

export type Estimate = { min: number; max: number };

/** Calories and macros (grams), each a range because amounts can be ranges. */
export type Nutrition = { kcal: Estimate; protein: Estimate; carbs: Estimate; fat: Estimate };

export const NUTRIENTS = ['kcal', 'protein', 'carbs', 'fat'] as const;

const zero = (): Nutrition => ({ kcal: { min: 0, max: 0 }, protein: { min: 0, max: 0 }, carbs: { min: 0, max: 0 }, fat: { min: 0, max: 0 } });

function addInto(into: Nutrition, n: Nutrition) {
  for (const k of NUTRIENTS) {
    into[k].min += n[k].min;
    into[k].max += n[k].max;
  }
}

export function scaleNutrition(n: Nutrition, f: number): Nutrition {
  const out = zero();
  for (const k of NUTRIENTS) out[k] = { min: n[k].min * f, max: n[k].max * f };
  return out;
}

/** Estimated calories and macros for an ingredient as written, or null if unknown. */
export function estimateNutrition(ing: Pick<Ingredient, 'qty' | 'unit' | 'name'>): Nutrition | null {
  if (!ing.qty) return null;
  const match = findFood(ing.name);
  if (!match) return null;
  const grams = gramsPerUnit(ing.unit, match.food);
  if (grams === null) return null;
  const f = match.food;
  const range = (per100: number) => ({ min: (ing.qty!.min * grams * per100) / 100, max: (ing.qty!.max * grams * per100) / 100 });
  return { kcal: range(f.kcal), protein: range(f.protein), carbs: range(f.carbs), fat: range(f.fat) };
}

const MACRO_KEYS = ['protein', 'carbs', 'fat'] as const;
const exact = (v: number): Estimate => ({ min: v, max: v });
const has = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

export type Resolved = { n: Nutrition; source: 'auto' | 'manual' | 'mixed' | 'product' };

/**
 * Grams (or ml) in one of this ingredient's units when using a scanned
 * product: weights and volumes convert directly (volume -> grams by the
 * food's density unless the product itself is measured in ml); "1 can",
 * "1 jar", "1 package" use the package size; "1 serving", "1 scoop" and
 * plain counts ("2 bars") use the label's serving size.
 */
export function productGramsPerUnit(ing: Pick<Ingredient, 'unit' | 'name'>, p: ProductRef): number | null {
  const unit = ing.unit;
  const u = unit ? UNITS[unit] : null;
  if (u?.g) return u.g;
  if (u?.ml) return u.ml * (p.unit === 'ml' ? 1 : findFood(ing.name)?.food.density ?? 1);
  if (unit === 'can' || unit === 'jar' || unit === 'package') return p.packageG ?? p.servingG;
  if (unit === 'serving' || unit === 'scoop') return p.servingG;
  if (!unit) return p.servingG ?? p.packageG;
  // Cloves, slices, sticks…: use the table's weight for one if we know the food, else a serving.
  const food = findFood(ing.name)?.food;
  return (food && gramsPerUnit(unit, food)) ?? p.servingG;
}

/** Nutrition of an ingredient from a scanned product, or null if the amount can't be converted. */
export function productNutrition(ing: Pick<Ingredient, 'qty' | 'unit' | 'name'>, p: ProductRef): Nutrition | null {
  if (!ing.qty) return null;
  const grams = productGramsPerUnit(ing, p);
  if (!grams) return null;
  const range = (per100: number) => ({ min: (ing.qty!.min * grams * per100) / 100, max: (ing.qty!.max * grams * per100) / 100 });
  return { kcal: range(p.per100.kcal), protein: range(p.per100.protein), carbs: range(p.per100.carbs), fat: range(p.per100.fat) };
}

/**
 * Nutrition for an ingredient: the user's manual values where given, the
 * automatic estimate for the rest. Calories left blank are worked out from
 * the macros (4/4/9 kcal per g) when any macro was entered by hand.
 */
export function resolveNutrition(ing: Pick<Ingredient, 'qty' | 'unit' | 'name' | 'manual' | 'product'>, batchProduct?: ProductRef | null): Resolved | null {
  // The exact product used in a batch beats everything; then your typed values; then the recipe's product; then the table.
  if (batchProduct) {
    const n = productNutrition(ing, batchProduct);
    if (n) return { n, source: 'product' };
  }
  const fromProduct = ing.product ? productNutrition(ing, ing.product) : null;
  if (fromProduct && !ing.manual) return { n: fromProduct, source: 'product' };
  const auto = fromProduct ?? estimateNutrition(ing);
  const m = ing.manual ?? {};
  const manualMacro = MACRO_KEYS.some((k) => has(m[k]));
  if (!has(m.kcal) && !manualMacro) return auto && { n: auto, source: 'auto' };

  const n = zero();
  for (const k of MACRO_KEYS) n[k] = has(m[k]) ? exact(m[k]!) : auto ? auto[k] : exact(0);
  if (has(m.kcal)) n.kcal = exact(m.kcal);
  else if (auto && !manualMacro) n.kcal = auto.kcal;
  else n.kcal = { min: 4 * n.protein.min + 4 * n.carbs.min + 9 * n.fat.min, max: 4 * n.protein.max + 4 * n.carbs.max + 9 * n.fat.max };

  const allManual = has(m.kcal) && MACRO_KEYS.every((k) => has(m[k]));
  return { n, source: allManual || !auto ? 'manual' : 'mixed' };
}

/** Estimated calories for an ingredient as written, or null if unknown. */
export const estimateCalories = (ing: Pick<Ingredient, 'qty' | 'unit' | 'name'>): Estimate | null => estimateNutrition(ing)?.kcal ?? null;

export type RecipeNutrition = {
  total: Nutrition;
  perServing: Nutrition;
  /** Optional ingredients, not included in the total. */
  optional: Nutrition;
  /** Non-optional ingredients that couldn't be estimated. */
  unknown: string[];
  counted: number;
  /** Ingredients using values typed in by the user. */
  manual: number;
  /** Ingredients whose nutrition came from a scanned product. */
  scanned: number;
};

export function recipeNutrition(ingredients: Ingredient[], servings: number, batchProducts?: Record<string, ProductRef>): RecipeNutrition {
  const total = zero();
  const optional = zero();
  const unknown: string[] = [];
  let counted = 0;
  let manual = 0;
  let scanned = 0;
  for (const ing of ingredients) {
    const r = resolveNutrition(ing, batchProducts?.[ing.id]);
    if (!r) {
      // "salt, to taste" has no amount, so there's nothing to count.
      if (!ing.optional && ing.qty) unknown.push(ing.name);
      continue;
    }
    addInto(ing.optional ? optional : total, r.n);
    if (!ing.optional) counted++;
    if (r.source === 'manual' || r.source === 'mixed') manual++;
    if (r.source === 'product') scanned++;
  }
  return { total, perServing: scaleNutrition(total, 1 / Math.max(1, servings)), optional, unknown, counted, manual, scanned };
}

/** Calories only (kept for the list screen and older callers). */
export function recipeCalories(ingredients: Ingredient[], servings: number) {
  const n = recipeNutrition(ingredients, servings);
  return { total: n.total.kcal, perServing: n.perServing.kcal, optional: n.optional.kcal, unknown: n.unknown, counted: n.counted };
}

/** Share of calories from protein / carbs / fat (4/4/9 kcal per g), using midpoints. */
export function macroSplit(n: Nutrition): { protein: number; carbs: number; fat: number } {
  const mid = (e: Estimate) => (e.min + e.max) / 2;
  const p = mid(n.protein) * 4;
  const c = mid(n.carbs) * 4;
  const f = mid(n.fat) * 9;
  const sum = p + c + f;
  if (!sum) return { protein: 0, carbs: 0, fat: 0 };
  return { protein: p / sum, carbs: c / sum, fat: f / sum };
}

/** Grams: "12", "3.5", "0.4", "8–11". */
export function formatGrams(e: Estimate, scale = 1): string {
  const r = (n: number) => {
    const v = n * scale;
    return v >= 10 ? String(Math.round(v)) : v >= 1 ? String(Math.round(v * 10) / 10) : v > 0 ? String(Math.round(v * 10) / 10 || 0.1) : '0';
  };
  const a = r(e.min);
  const b = r(e.max);
  return a === b ? a : `${a}–${b}`;
}

export function formatCalories(e: Estimate, scale = 1): string {
  const r = (n: number) => (n * scale >= 100 ? Math.round((n * scale) / 5) * 5 : Math.round(n * scale));
  const a = r(e.min);
  const b = r(e.max);
  return a === b ? `${a}` : `${a}–${b}`;
}

/** Scales a quantity's display when the servings are changed. */
export const scaleQty = (q: Qty | null, f: number): Qty | null => (q ? { min: q.min * f, max: q.max * f } : null);

/** Numbers from the manual boxes; blank or invalid boxes are left out. Null if all are blank. */
export function parseManual(fields: Partial<Record<keyof ManualNutrition, string>>): ManualNutrition | null {
  const out: ManualNutrition = {};
  for (const key of ['kcal', 'protein', 'carbs', 'fat'] as const) {
    const raw = (fields[key] ?? '').trim();
    const v = parseFloat(raw.replace(',', '.'));
    if (raw && Number.isFinite(v) && v >= 0) out[key] = v;
  }
  return Object.keys(out).length ? out : null;
}
