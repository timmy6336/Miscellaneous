// Suggestions: what to eat to hit today's goals, and how progress is going.

import { formatRate, GOALS, Plan, Profile } from './body';
import { ingredientEntry, recipeServingMacros } from './log';
import { Macros, Recipe } from './types';

export type Tip = { id: string; tone: 'good' | 'info' | 'warn'; icon: string; title: string; body: string; recipeIds?: string[] };

/** Everyday high-protein foods, with nutrition worked out from the built-in table. */
const PROTEIN_FOODS = ['150 g chicken breast', '200 g greek yogurt', '3 eggs', '1 can tuna', '200 g cottage cheese', '150 g firm tofu', '1 scoop protein powder', '150 g salmon', '1 cup lentils, cooked'];

export function proteinFoods(): { line: string; protein: number; kcal: number }[] {
  return PROTEIN_FOODS.map((line) => {
    const e = ingredientEntry(line, 'snack', '2000-01-01');
    return e ? { line, protein: Math.round(e.macros.protein), kcal: Math.round(e.macros.kcal) } : null;
  }).filter((x): x is { line: string; protein: number; kcal: number } => !!x && x.protein >= 8);
}

/** Your recipes with the most protein per calorie (and some protein per serving). */
export function highProteinRecipes(recipes: Recipe[], limit = 3): { r: Recipe; m: Macros }[] {
  return recipes
    .map((r) => ({ r, m: recipeServingMacros(r) }))
    .filter(({ m }) => m.protein >= 15 && m.kcal > 0)
    .sort((a, b) => b.m.protein / b.m.kcal - a.m.protein / a.m.kcal)
    .slice(0, limit);
}

const r0 = Math.round;

/**
 * Tips for the day so far. `hour` is the local hour (0-23), used to decide
 * whether "you're short" is worth saying yet.
 */
export function dailyTips({ totals, goals, profile, recipes, hour }: { totals: Macros; goals: Macros; profile: Profile | null; recipes: Recipe[]; hour: number }): Tip[] {
  const tips: Tip[] = [];
  const goal = profile ? GOALS[profile.goal] : null;
  const dayFrac = Math.min(1, Math.max(0, (hour - 7) / 13)); // how much of the eating day has passed
  const proteinLeft = goals.protein - totals.protein;
  const kcalLeft = goals.kcal - totals.kcal;
  const proteinFocused = profile && ['cut', 'recomp', 'leanbulk', 'bulk'].includes(profile.goal);

  if (totals.kcal === 0) {
    tips.push({
      id: 'start',
      tone: 'info',
      icon: 'sunny-outline',
      title: `Today's target: ${goals.kcal} kcal`,
      body: `Aim for about ${goals.protein} g protein, ${goals.carbs} g carbs and ${goals.fat} g fat.${goal ? ` ${goalBlurb(profile!.goal)}` : ''}`,
    });
  }

  // Protein behind pace.
  if (totals.kcal > 0 && proteinLeft > 15 && totals.protein < goals.protein * dayFrac * 0.85) {
    const recs = highProteinRecipes(recipes);
    const foods = proteinFoods()
      .filter((f) => f.kcal <= Math.max(150, kcalLeft))
      .slice(0, 3)
      .map((f) => `${f.line} (${f.protein} g)`);
    tips.push({
      id: 'protein',
      tone: 'warn',
      icon: 'barbell-outline',
      title: `${r0(proteinLeft)} g protein still to go`,
      body:
        (proteinFocused ? `${goal!.label} works best with plenty of protein: it protects and builds muscle. ` : '') +
        (foods.length ? `Easy ways to get there: ${foods.join(', ')}.` : '') +
        (recs.length ? ` From your recipes: ${recs.map(({ r, m }) => `${r.name} (${r0(m.protein)} g per serving)`).join(', ')}.` : ''),
      recipeIds: recs.map((x) => x.r.id),
    });
  } else if (totals.protein >= goals.protein * 0.95) {
    tips.push({ id: 'protein-done', tone: 'good', icon: 'checkmark-circle-outline', title: 'Protein goal reached 💪', body: `${r0(totals.protein)} g of ${goals.protein} g.` });
  }

  // Calories.
  const bulking = profile && (profile.goal === 'bulk' || profile.goal === 'leanbulk');
  if (totals.kcal > goals.kcal * 1.05) {
    const over = r0(-kcalLeft);
    tips.push({
      id: 'over',
      tone: bulking ? 'info' : 'warn',
      icon: 'alert-circle-outline',
      title: `${over} kcal over today`,
      body: bulking
        ? 'A little over is fine on a bulk, but a big surplus mostly adds fat.'
        : 'No big deal for one day; your weight trend smooths it out. Lighter, high-protein choices for the rest of the day will help.',
    });
  } else if (bulking && hour >= 17 && kcalLeft > 500) {
    tips.push({
      id: 'bulk-short',
      tone: 'warn',
      icon: 'trending-up-outline',
      title: `${r0(kcalLeft)} kcal short of your surplus`,
      body: 'To gain, you need to actually eat the surplus. Calorie-dense extras help: nuts, peanut butter, olive oil, whole milk, granola, rice.',
    });
  } else if (hour >= 20 && kcalLeft > goals.kcal * 0.35 && totals.kcal > 0 && !bulking) {
    tips.push({
      id: 'under',
      tone: 'info',
      icon: 'restaurant-outline',
      title: `${r0(kcalLeft)} kcal left today`,
      body: 'Eating far below your target can backfire (hunger, lost muscle, low energy). If you’ve forgotten to log something, add it so your progress stays accurate.',
    });
  }

  // Fat crowding out the rest.
  if (totals.fat > goals.fat * 1.15 && totals.kcal < goals.kcal) {
    tips.push({ id: 'fat', tone: 'info', icon: 'water-outline', title: 'Fat is running high', body: `${r0(totals.fat)} g of ${goals.fat} g. Leaner protein and veg for the rest of the day keeps calories in check.` });
  }
  return tips;
}

export function goalBlurb(goal: Profile['goal']): string {
  switch (goal) {
    case 'lose':
      return 'A moderate deficit with decent protein: steady loss you can keep up.';
    case 'cut':
      return 'Deficit plus high protein so the weight lost is fat, not muscle. Keep lifting.';
    case 'maintain':
      return 'Eat around maintenance; your weight trend should stay flat.';
    case 'recomp':
      return 'Near maintenance with high protein and strength training: slowly trade fat for muscle. The scale moves little; watch measurements and strength.';
    case 'leanbulk':
      return 'A small surplus with high protein and progressive training, to add muscle with minimal fat.';
    case 'bulk':
      return 'A bigger surplus to gain faster. Expect some fat along with the muscle.';
  }
}

/** Tips about the weight trend versus the plan. */
export function progressTips(plan: Plan, profile: Profile, rate: number | null, weighIns: number): Tip[] {
  const tips: Tip[] = [];
  const u = profile.units;
  if (weighIns < 3) {
    tips.push({
      id: 'weigh',
      tone: 'info',
      icon: 'scale-outline',
      title: 'Weigh in most mornings',
      body: 'Same time, after the bathroom, before eating. Daily weight jumps around by 1–2 kg with water and food. The app follows the trend line, so single days don’t matter.',
    });
    return tips;
  }
  if (rate == null) {
    tips.push({ id: 'more-data', tone: 'info', icon: 'time-outline', title: 'Building your trend', body: 'After about a week of weigh-ins you’ll see how fast you’re actually changing.' });
    return tips;
  }
  const planned = plan.plannedRate;
  const diff = rate - planned;
  const tol = Math.max(0.15, Math.abs(planned) * 0.35);
  const goal = profile.goal;
  if (Math.abs(diff) <= tol) {
    tips.push({ id: 'on-track', tone: 'good', icon: 'checkmark-circle-outline', title: 'On track', body: `Your trend is moving ${formatRate(rate, u)}; the plan is ${formatRate(planned, u)}.` });
  } else if (diff < 0) {
    // Losing faster / gaining slower than planned.
    const losingGoal = planned < 0;
    tips.push({
      id: 'faster-down',
      tone: 'warn',
      icon: 'trending-down-outline',
      title: losingGoal ? 'Losing faster than planned' : 'Not gaining as planned',
      body: losingGoal
        ? `Trend ${formatRate(rate, u)} vs plan ${formatRate(planned, u)}. Losing too fast costs muscle and is hard to sustain; eating a bit more is fine.`
        : `Trend ${formatRate(rate, u)} vs plan ${formatRate(planned, u)}. Add about 150–200 kcal a day, or check you're logging everything.`,
    });
  } else {
    const losingGoal = planned < 0;
    tips.push({
      id: 'slower-down',
      tone: 'warn',
      icon: 'trending-up-outline',
      title: losingGoal ? 'Losing slower than planned' : planned > 0 ? 'Gaining faster than planned' : 'Weight creeping up',
      body: losingGoal
        ? `Trend ${formatRate(rate, u)} vs plan ${formatRate(planned, u)}. Make sure everything is logged (oils, drinks, snacks). As your own data builds up, your targets adjust automatically.`
        : `Trend ${formatRate(rate, u)} vs plan ${formatRate(planned, u)}. Faster gain is mostly fat; trim 150–200 kcal a day.`,
    });
  }
  if (goal === 'recomp' && Math.abs(rate) < 0.15) {
    tips.push({ id: 'recomp', tone: 'info', icon: 'body-outline', title: 'Recomp: scale stays flat', body: 'That’s expected. Track strength in the gym and your waist measurement to see progress.' });
  }
  if (plan.measured) {
    tips.push({
      id: 'measured',
      tone: 'info',
      icon: 'analytics-outline',
      title: `Your measured maintenance: ~${Math.round(plan.measured.kcal / 10) * 10} kcal`,
      body: `From ${plan.measured.loggedDays} logged days and your weight trend over ${plan.measured.days} days. The formula estimate was ${Math.round(plan.formula / 10) * 10} kcal; your targets now lean on your real data.`,
    });
  }
  return tips;
}
