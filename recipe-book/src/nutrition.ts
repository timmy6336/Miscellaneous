// Offline calorie estimates. Each food has calories per 100 g, a density (g per
// ml) for volume measures, and the weight of one item for counts ("4 garlic
// cloves", "2 eggs"). Values are typical figures (USDA-style) and meant as
// estimates, not exact nutrition data.

import { Ingredient, Qty } from './types';
import { UNITS } from './units';

type Food = { kcal: number; density?: number; each?: number };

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

const FOODS = new Map<string, Food>();
for (const [names, kcal, density, each] of TABLE) for (const n of names) FOODS.set(n, { kcal, density, each });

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
  if (!unit || ['piece', 'clove', 'head', 'stalk', 'slice', 'stick', 'can', 'jar', 'package'].includes(unit)) {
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

/** Estimated calories for an ingredient as written, or null if unknown. */
export function estimateCalories(ing: Pick<Ingredient, 'qty' | 'unit' | 'name'>): Estimate | null {
  if (!ing.qty) return null;
  const match = findFood(ing.name);
  if (!match) return null;
  const grams = gramsPerUnit(ing.unit, match.food);
  if (grams === null) return null;
  const per = (grams * match.food.kcal) / 100;
  return { min: ing.qty.min * per, max: ing.qty.max * per };
}

export type RecipeCalories = {
  total: Estimate;
  perServing: Estimate;
  /** Non-optional ingredients that couldn't be estimated. */
  unknown: string[];
  /** Optional ingredients, not included in the total. */
  optional: Estimate;
  counted: number;
};

export function recipeCalories(ingredients: Ingredient[], servings: number): RecipeCalories {
  const total: Estimate = { min: 0, max: 0 };
  const optional: Estimate = { min: 0, max: 0 };
  const unknown: string[] = [];
  let counted = 0;
  for (const ing of ingredients) {
    const e = estimateCalories(ing);
    if (!e) {
      // "salt, to taste" has no amount, so there's nothing to count.
      if (!ing.optional && ing.qty) unknown.push(ing.name);
      continue;
    }
    const into = ing.optional ? optional : total;
    into.min += e.min;
    into.max += e.max;
    if (!ing.optional) counted++;
  }
  const s = Math.max(1, servings);
  return { total, perServing: { min: total.min / s, max: total.max / s }, unknown, optional, counted };
}

export function formatCalories(e: Estimate, scale = 1): string {
  const r = (n: number) => (n * scale >= 100 ? Math.round((n * scale) / 5) * 5 : Math.round(n * scale));
  const a = r(e.min);
  const b = r(e.max);
  return a === b ? `${a}` : `${a}–${b}`;
}

/** Scales a quantity's display when the servings are changed. */
export const scaleQty = (q: Qty | null, f: number): Qty | null => (q ? { min: q.min * f, max: q.max * f } : null);
