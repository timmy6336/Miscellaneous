/** An amount, possibly a range like "3–4". */
export type Qty = { min: number; max: number };

export type Ingredient = {
  id: string;
  qty: Qty | null;
  /** Canonical unit key from units.ts ("tbsp", "cup", "clove"…), or null. */
  unit: string | null;
  /** What it is: "gochujang paste", "honey or maple syrup". */
  name: string;
  /** Prep and extra info: "minced", "adjust to taste". */
  note: string | null;
  optional: boolean;
  /** Sub-heading it sits under, e.g. "For the sauce". */
  group: string | null;
  /**
   * Nutrition typed in by the user for this ingredient as written. Any field
   * set here replaces the automatic estimate; blank fields stay automatic.
   */
  manual?: ManualNutrition | null;
  /** A scanned product used for this ingredient's nutrition (the one you usually buy). */
  product?: ProductRef | null;
};

/** The parts of a scanned product needed to work out nutrition. */
export type ProductRef = {
  barcode: string;
  name: string;
  brand: string | null;
  /** Per 100 g (or 100 ml for drinks). */
  per100: Macros;
  unit: 'g' | 'ml';
  /** Grams/ml in one serving and in the whole package, if known. */
  servingG: number | null;
  packageG: number | null;
};

/** One time you made the recipe, with the exact products used. */
export type Batch = {
  id: string;
  /** "YYYY-MM-DD" */
  date: string;
  /** How many servings this batch made. */
  servings: number;
  /** Ingredient id -> product used this time (others used the recipe's defaults). */
  products: Record<string, ProductRef>;
  /** Nutrition worked out when it was saved. */
  total: Macros;
  perServing: Macros;
  /** Ingredients that couldn't be counted. */
  unknown: string[];
  createdAt: number;
};

export type ManualNutrition = { kcal?: number; protein?: number; carbs?: number; fat?: number };

export type Step = { id: string; text: string };

export type Recipe = {
  id: string;
  name: string;
  description: string;
  /** Free-text yield, e.g. "For 2.5–3 lbs chicken". */
  yieldNote: string;
  /** How many servings the amounts are for. */
  servings: number;
  ingredients: Ingredient[];
  steps: Step[];
  notes: string;
  /** Category names, e.g. ["Dinner", "Marinade"]. */
  categories: string[];
  /** Days it was made, "YYYY-MM-DD", newest first. */
  made: string[];
  /** Days it's planned for, "YYYY-MM-DD", soonest first. */
  planned: string[];
  createdAt: number;
  updatedAt: number;
  favorite?: boolean;
  /** 1–5 stars, or null/undefined when not rated. */
  rating?: number | null;
  prepMinutes?: number | null;
  cookMinutes?: number | null;
  /** Local file URI of a photo of the dish. */
  photo?: string | null;
  /** Batches you logged with scanned ingredients, newest first. */
  batches?: Batch[];
};

/** Calories and macros as plain numbers (grams for macros). */
export type Macros = { kcal: number; protein: number; carbs: number; fat: number };

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';

/** Something eaten, with its nutrition fixed at the time it was logged. */
export type LogEntry = {
  id: string;
  /** "YYYY-MM-DD" */
  date: string;
  meal: Meal;
  name: string;
  /** Set when it's servings of a saved recipe. */
  recipeId?: string | null;
  servings?: number | null;
  /** e.g. "1 banana" for an ingredient-style entry. */
  detail?: string | null;
  macros: Macros;
  createdAt: number;
};

export type Aisle = 'Produce' | 'Meat & fish' | 'Dairy & eggs' | 'Bakery' | 'Pantry' | 'Spices & sauces' | 'Frozen' | 'Drinks' | 'Other';

export type ShoppingItem = {
  id: string;
  name: string;
  qty: Qty | null;
  unit: string | null;
  note?: string | null;
  checked: boolean;
  aisle: Aisle;
  /** Recipes it came from. */
  sources: string[];
  createdAt: number;
};

export type Settings = {
  themeMode: 'system' | 'light' | 'dark';
  goals: Macros;
  /** Units to show amounts in on the recipe screen. */
  units: 'original' | 'metric' | 'us';
  /** Share of workout calories (from Rep Log) added to the day's goal: 0, 0.5 or 1. */
  exerciseCredit: 0 | 0.5 | 1;
  /**
   * "Track what I eat": the food log, goals, weight progress and the Today tab.
   * Off = a plain recipe book. Null = not asked yet (everything shows).
   */
  tracking: boolean | null;
  /** Your own Spoonacular API key (optional; stays on this phone, never in backups). */
  spoonacularKey: string;
};

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
