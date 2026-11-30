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
};

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
