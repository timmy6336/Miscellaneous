import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatCalories, formatGrams, macroSplit, Nutrition, recipeNutrition, resolveNutrition, scaleNutrition } from '../nutrition';
import { Theme } from '../theme';
import { Ingredient, ProductRef } from '../types';
import { Chip } from './ui';

const midpoint = (n: Nutrition): Nutrition => {
  const m = (e: { min: number; max: number }) => ({ min: (e.min + e.max) / 2, max: (e.min + e.max) / 2 });
  return { kcal: m(n.kcal), protein: m(n.protein), carbs: m(n.carbs), fat: m(n.fat) };
};

const MACROS = [
  { key: 'protein', label: 'Protein', color: (t: Theme) => t.protein },
  { key: 'carbs', label: 'Carbs', color: (t: Theme) => t.carbs },
  { key: 'fat', label: 'Fat', color: (t: Theme) => t.fat },
] as const;

/**
 * Calories and macros for a recipe: per serving or for the whole recipe
 * (scaled to the servings currently shown), plus a per-ingredient table.
 */
export function NutritionCard({ t, ingredients, servings, shownServings, products, header }: { t: Theme; ingredients: Ingredient[]; servings: number; shownServings: number; products?: Record<string, ProductRef>; header?: React.ReactNode }) {
  const [mode, setMode] = useState<'serving' | 'total'>('serving');
  const [details, setDetails] = useState(false);
  const n = useMemo(() => recipeNutrition(ingredients, servings, products), [ingredients, servings, products]);
  const scale = shownServings / Math.max(1, servings);

  if (n.counted === 0) {
    return (
      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={{ color: t.muted }}>Add ingredients with amounts to see calories and macros.</Text>
      </View>
    );
  }

  const shown: Nutrition = mode === 'serving' ? n.perServing : scaleNutrition(n.total, scale);
  const split = macroSplit(shown);

  return (
    <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
      {header}
      <View style={styles.top}>
        <Text style={[styles.title, { color: t.text }]}>Nutrition</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Chip t={t} label="Per serving" on={mode === 'serving'} onPress={() => setMode('serving')} />
          <Chip t={t} label="Whole recipe" on={mode === 'total'} onPress={() => setMode('total')} />
        </View>
      </View>

      <View style={styles.kcalRow}>
        <Ionicons name="flame-outline" size={20} color={t.accent} />
        <Text style={[styles.kcal, { color: t.text }]}>≈ {formatCalories(shown.kcal)} kcal</Text>
        <Text style={{ color: t.muted, fontSize: 13 }}>
          {mode === 'serving' ? 'per serving' : `for ${shownServings} serving${shownServings === 1 ? '' : 's'}`}
        </Text>
      </View>

      {/* Calorie split bar */}
      <View style={[styles.bar, { backgroundColor: t.inputBg }]} accessibilityLabel={`Protein ${Math.round(split.protein * 100)}%, carbs ${Math.round(split.carbs * 100)}%, fat ${Math.round(split.fat * 100)}% of calories`}>
        {MACROS.map((m) => (
          <View key={m.key} style={{ flex: split[m.key] || 0.0001, backgroundColor: m.color(t) }} />
        ))}
      </View>

      <View style={styles.macros}>
        {MACROS.map((m) => (
          <View key={m.key} style={styles.macro}>
            <View style={styles.macroLabel}>
              <View style={[styles.dot, { backgroundColor: m.color(t) }]} />
              <Text style={{ color: t.muted, fontSize: 13 }}>{m.label}</Text>
            </View>
            <Text style={[styles.grams, { color: t.text }]}>{formatGrams(shown[m.key])} g</Text>
            <Text style={{ color: t.faint, fontSize: 12 }}>{Math.round(split[m.key] * 100)}% of kcal</Text>
          </View>
        ))}
      </View>

      {n.optional.kcal.max > 0 && (
        <Text style={[styles.foot, { color: t.muted }]}>
          Optional extras add {formatCalories(n.optional.kcal, mode === 'serving' ? 1 / Math.max(1, servings) : scale)} kcal
          {mode === 'serving' ? ' per serving' : ''} (not included).
        </Text>
      )}
      {n.manual > 0 && (
        <Text style={[styles.foot, { color: t.muted }]}>
          ✎ Includes your own values for {n.manual} ingredient{n.manual === 1 ? '' : 's'}.
        </Text>
      )}
      {n.unknown.length > 0 && (
        <Text style={[styles.foot, { color: t.faint }]}>Not counted (unknown): {n.unknown.join(', ')}. Edit an ingredient to enter its values.</Text>
      )}

      <Pressable onPress={() => setDetails((d) => !d)} style={styles.toggle} accessibilityRole="button" accessibilityState={{ expanded: details }}>
        <Text style={{ color: t.accent, fontWeight: '600' }}>{details ? 'Hide' : 'Show'} per ingredient</Text>
        <Ionicons name={details ? 'chevron-up' : 'chevron-down'} size={16} color={t.accent} />
      </Pressable>

      {details && (
        <View>
          <View style={[styles.tr, { borderColor: t.border }]}>
            <Text style={[styles.tdName, styles.th, { color: t.muted }]}>Ingredient{scale !== 1 ? ` (×${Math.round(scale * 100) / 100})` : ''}</Text>
            {['kcal', 'P', 'C', 'F'].map((h) => (
              <Text key={h} style={[styles.td, styles.th, { color: t.muted }]}>
                {h}
              </Text>
            ))}
          </View>
          {ingredients.map((ing) => {
            const r = resolveNutrition(ing, products?.[ing.id]);
            // Middle of each range keeps the table on one line per ingredient.
            const s = r && midpoint(scaleNutrition(r.n, scale));
            const m = ing.manual ?? {};
            // Values typed in by the user are highlighted.
            const color = (manual: boolean) => (manual ? t.accent : t.text);
            const kcalManual = r?.source !== 'product' && (m.kcal !== undefined || (r?.source !== 'auto' && m.kcal === undefined && ['protein', 'carbs', 'fat'].some((k) => k in m)));
            return (
              <View key={ing.id} style={[styles.tr, { borderColor: t.border }]}>
                <Text style={[styles.tdName, { color: ing.optional ? t.muted : t.text }]} numberOfLines={2}>
                  {r?.source === 'product' ? '📦 ' : r && r.source !== 'auto' ? '✎ ' : ''}
                  {ing.name}
                  {ing.optional ? ' (opt.)' : ''}
                </Text>
                {s ? (
                  <>
                    <Text style={[styles.td, { color: color(kcalManual) }]}>{formatCalories(s.kcal)}</Text>
                    <Text style={[styles.td, { color: color(m.protein !== undefined) }]}>{formatGrams(s.protein)}</Text>
                    <Text style={[styles.td, { color: color(m.carbs !== undefined) }]}>{formatGrams(s.carbs)}</Text>
                    <Text style={[styles.td, { color: color(m.fat !== undefined) }]}>{formatGrams(s.fat)}</Text>
                  </>
                ) : (
                  <Text style={[styles.td, { color: t.faint, flex: 4, textAlign: 'right' }]}>{ing.qty ? 'unknown' : 'no amount'}</Text>
                )}
              </View>
            );
          })}
          <Text style={[styles.foot, { color: t.faint }]}>
            Grams of protein (P), carbs (C) and fat (F); where an amount is a range, the middle is shown. Estimates from typical values; 📦 = from a
            scanned product's label; ✎ and highlighted numbers are ones you entered.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, marginTop: 14 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  title: { fontSize: 16, fontWeight: '700' },
  kcalRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  kcal: { fontSize: 20, fontWeight: '800' },
  bar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', marginTop: 12 },
  macros: { flexDirection: 'row', marginTop: 12 },
  macro: { flex: 1 },
  macroLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  grams: { fontSize: 17, fontWeight: '700', marginTop: 2, fontVariant: ['tabular-nums'] },
  foot: { fontSize: 12, marginTop: 8, lineHeight: 17 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 12 },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, gap: 6 },
  th: { fontSize: 12, fontWeight: '700' },
  tdName: { flex: 3, fontSize: 13 },
  td: { flex: 1, fontSize: 13, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
