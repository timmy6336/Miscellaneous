// Units and amounts: parsing "1–1½", "3/4", "½" and formatting them back.

export type UnitInfo = {
  /** Shown after the amount; [singular, plural]. */
  label: [string, string];
  /** Volume in millilitres or weight in grams per 1 unit (for calories). */
  ml?: number;
  g?: number;
  /** Matching words, lowercase unless case matters. */
  aliases: string[];
  /** Case-sensitive aliases ("T" = tablespoon, "t" = teaspoon). */
  exact?: string[];
};

export const UNITS: Record<string, UnitInfo> = {
  tsp: { label: ['tsp', 'tsp'], ml: 4.93, aliases: ['teaspoons', 'teaspoon', 'tsps', 'tsp', 'tspn', 'ts'], exact: ['t'] },
  tbsp: { label: ['Tbsp', 'Tbsp'], ml: 14.79, aliases: ['tablespoons', 'tablespoon', 'tbsps', 'tbsp', 'tbs', 'tbl', 'tblsp'], exact: ['T'] },
  cup: { label: ['cup', 'cups'], ml: 236.6, aliases: ['cups', 'cup'] },
  floz: { label: ['fl oz', 'fl oz'], ml: 29.57, aliases: ['fluid ounces', 'fluid ounce', 'fl. oz.', 'fl. oz', 'fl oz', 'floz'] },
  pint: { label: ['pint', 'pints'], ml: 473, aliases: ['pints', 'pint', 'pt'] },
  quart: { label: ['quart', 'quarts'], ml: 946, aliases: ['quarts', 'quart', 'qt'] },
  ml: { label: ['ml', 'ml'], ml: 1, aliases: ['milliliters', 'milliliter', 'millilitres', 'millilitre', 'ml'] },
  l: { label: ['l', 'l'], ml: 1000, aliases: ['liters', 'liter', 'litres', 'litre', 'l'] },
  pinch: { label: ['pinch', 'pinches'], ml: 0.31, aliases: ['pinches', 'pinch'] },
  dash: { label: ['dash', 'dashes'], ml: 0.62, aliases: ['dashes', 'dash'] },
  g: { label: ['g', 'g'], g: 1, aliases: ['grams', 'gram', 'gr', 'g'] },
  kg: { label: ['kg', 'kg'], g: 1000, aliases: ['kilograms', 'kilogram', 'kg'] },
  oz: { label: ['oz', 'oz'], g: 28.35, aliases: ['ounces', 'ounce', 'oz'] },
  lb: { label: ['lb', 'lb'], g: 453.6, aliases: ['pounds', 'pound', 'lbs', 'lb'] },
  clove: { label: ['clove', 'cloves'], aliases: ['cloves', 'clove'] },
  can: { label: ['can', 'cans'], aliases: ['cans', 'can', 'tins', 'tin'] },
  stick: { label: ['stick', 'sticks'], aliases: ['sticks', 'stick'] },
  slice: { label: ['slice', 'slices'], aliases: ['slices', 'slice'] },
  piece: { label: ['piece', 'pieces'], aliases: ['pieces', 'piece', 'pcs', 'pc'] },
  stalk: { label: ['stalk', 'stalks'], aliases: ['stalks', 'stalk', 'ribs', 'rib'] },
  sprig: { label: ['sprig', 'sprigs'], aliases: ['sprigs', 'sprig'] },
  bunch: { label: ['bunch', 'bunches'], aliases: ['bunches', 'bunch'] },
  handful: { label: ['handful', 'handfuls'], aliases: ['handfuls', 'handful'] },
  head: { label: ['head', 'heads'], aliases: ['heads', 'head'] },
  package: { label: ['package', 'packages'], aliases: ['packages', 'package', 'packets', 'packet', 'pkgs', 'pkg'] },
  jar: { label: ['jar', 'jars'], aliases: ['jars', 'jar'] },
  scoop: { label: ['scoop', 'scoops'], aliases: ['scoops', 'scoop'] },
  serving: { label: ['serving', 'servings'], aliases: ['servings', 'serving'] },
};

/** Units offered in the "add ingredient" form. */
export const COMMON_UNITS = ['tsp', 'tbsp', 'cup', 'g', 'oz', 'lb', 'ml', 'clove', 'can', 'pinch', 'piece'];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Longest aliases first so "fl oz" wins over "oz".
const ALIAS_LIST = Object.entries(UNITS)
  .flatMap(([key, u]) => u.aliases.map((a) => ({ key, alias: a, exact: false })).concat((u.exact ?? []).map((a) => ({ key, alias: a, exact: true }))))
  .sort((a, b) => b.alias.length - a.alias.length);

/** Matches a unit at the start of `s`; returns the unit key and how much text it used. */
export function matchUnit(s: string): { unit: string; length: number } | null {
  for (const { key, alias, exact } of ALIAS_LIST) {
    const re = new RegExp(`^${escape(alias)}(?![a-z])\\.?`, exact ? '' : 'i');
    const m = re.exec(s);
    if (m) return { unit: key, length: m[0].length };
  }
  return null;
}

export function unitLabel(unit: string | null, amount = 1): string {
  if (!unit) return '';
  const u = UNITS[unit];
  if (!u) return unit;
  return amount > 1 ? u.label[1] : u.label[0];
}

const FRACTIONS: Record<string, number> = {
  '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8,
  '⅕': 1 / 5, '⅖': 2 / 5, '⅗': 3 / 5, '⅘': 4 / 5, '⅙': 1 / 6, '⅚': 5 / 6,
};
const FR = `[${Object.keys(FRACTIONS).join('')}]`;
/** One number: "1½", "1 ½", "1 1/2", "3/4", "½", "1.5", ".5". */
export const NUMBER = String.raw`(?:\d+\s*${FR}|\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|${FR}|\d+(?:[.,]\d+)?|\.\d+)`;

export function parseNumber(s: string): number {
  const t = s.trim();
  let m = new RegExp(`^(\\d+)\\s*(${FR})$`).exec(t);
  if (m) return +m[1] + FRACTIONS[m[2]];
  if (FRACTIONS[t]) return FRACTIONS[t];
  m = /^(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(t);
  if (m) return +m[1] + +m[2] / +m[3];
  m = /^(\d+)\s*\/\s*(\d+)$/.exec(t);
  if (m) return +m[1] / +m[2];
  return parseFloat(t.replace(',', '.'));
}

const WORD_NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, half: 0.5, 'a half': 0.5, 'a few': 3, 'a couple': 2, 'a couple of': 2,
};

/** Reads an amount (or range) at the start of `s`. */
export function matchQty(s: string): { qty: { min: number; max: number }; length: number } | null {
  const range = new RegExp(String.raw`^(${NUMBER})(?:\s*(?:–|—|-|to)\s*(${NUMBER}))?`).exec(s);
  if (range) {
    const min = parseNumber(range[1]);
    const max = range[2] ? parseNumber(range[2]) : min;
    if (Number.isFinite(min) && Number.isFinite(max) && min > 0) return { qty: { min, max: Math.max(min, max) }, length: range[0].length };
  }
  const word = /^(a couple of|a couple|a few|a half|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half)\b/i.exec(s);
  if (word) return { qty: { min: WORD_NUMBERS[word[1].toLowerCase()], max: WORD_NUMBERS[word[1].toLowerCase()] }, length: word[0].length };
  return null;
}

const NICE: [number, string][] = [
  [0, ''], [1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [3 / 8, '⅜'], [1 / 2, '½'], [5 / 8, '⅝'], [2 / 3, '⅔'], [3 / 4, '¾'], [7 / 8, '⅞'], [1, ''],
];

/** 1.5 -> "1½", 0.333 -> "⅓", 2.4 -> "2.4". */
export function formatNumber(n: number): string {
  if (n >= 10) return String(Math.round(n * 10) / 10).replace(/\.0$/, '');
  const whole = Math.floor(n);
  const frac = n - whole;
  for (const [v, sym] of NICE) {
    if (Math.abs(frac - v) < 0.02) {
      if (v === 1) return String(whole + 1);
      return whole === 0 && sym ? sym : `${whole}${sym}`;
    }
  }
  return String(Math.round(n * 100) / 100);
}

export function formatQty(qty: { min: number; max: number } | null, scale = 1): string {
  if (!qty) return '';
  const min = formatNumber(qty.min * scale);
  const max = formatNumber(qty.max * scale);
  return min === max ? min : `${min}–${max}`;
}
