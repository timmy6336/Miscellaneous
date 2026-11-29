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
};

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
