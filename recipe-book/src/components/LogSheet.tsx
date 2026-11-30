// "Log food" sheet: servings of a recipe, a food line ("1 banana"), or quick calories.

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { frequentRecipes, ingredientEntry, MEALS, quickEntry, recipeEntry, recipeServingMacros } from '../log';
import { useStore } from '../store';
import { LogEntry, Meal, Recipe } from '../types';
import { Button, Chip, Field, IconButton, Sheet } from './ui';
import { Cover, Segmented } from './visual';

type Mode = 'recipe' | 'food' | 'quick';

export function LogSheet({
  visible,
  onClose,
  date,
  meal: initialMeal,
  recipe: fixedRecipe,
}: {
  visible: boolean;
  onClose: () => void;
  date: string;
  meal: Meal;
  /** Log this recipe (from its page) instead of choosing. */
  recipe?: Recipe | null;
}) {
  const { t } = useStore();
  return (
    <Sheet t={t} visible={visible} onClose={onClose} title={fixedRecipe ? 'Log a serving' : 'Log food'}>
      {visible && <Body date={date} initialMeal={initialMeal} fixedRecipe={fixedRecipe ?? null} onDone={onClose} />}
    </Sheet>
  );
}

const r1 = (n: number) => Math.round(n);

function Body({ date, initialMeal, fixedRecipe, onDone }: { date: string; initialMeal: Meal; fixedRecipe: Recipe | null; onDone: () => void }) {
  const { t, recipes, log, today, addLog } = useStore();
  const [meal, setMeal] = useState<Meal>(initialMeal);
  const [mode, setMode] = useState<Mode>('recipe');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Recipe | null>(fixedRecipe);
  const [servings, setServings] = useState(1);
  const [food, setFood] = useState('');
  const [quick, setQuick] = useState({ name: '', kcal: '', protein: '', carbs: '', fat: '' });

  const frequent = useMemo(() => frequentRecipes(log, recipes, today), [log, recipes, today]);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? recipes.filter((r) => r.name.toLowerCase().includes(q)) : [...frequent, ...recipes.filter((r) => !frequent.includes(r))];
    return list.slice(0, 8);
  }, [query, recipes, frequent]);

  const foodEntry = food.trim() ? ingredientEntry(food, meal, date) : null;
  const num = (s: string) => {
    const n = parseFloat(s.replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  const quickMacros = { kcal: num(quick.kcal), protein: num(quick.protein), carbs: num(quick.carbs), fat: num(quick.fat) };
  if (!quick.kcal.trim() && (quickMacros.protein || quickMacros.carbs || quickMacros.fat)) {
    quickMacros.kcal = quickMacros.protein * 4 + quickMacros.carbs * 4 + quickMacros.fat * 9;
  }

  const save = (e: LogEntry | null) => {
    if (!e) return;
    addLog(e);
    onDone();
  };

  const mealPicker = (
    <View style={styles.meals}>
      {MEALS.map((m) => (
        <Chip key={m.key} t={t} label={`${m.emoji} ${m.label}`} on={meal === m.key} onPress={() => setMeal(m.key)} />
      ))}
    </View>
  );

  if (picked) {
    const per = recipeServingMacros(picked);
    return (
      <View>
        <View style={styles.pickedRow}>
          <Cover recipe={picked} size={52} radius={12} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontSize: 17, fontWeight: '700' }} numberOfLines={2}>
              {picked.name}
            </Text>
            <Text style={{ color: t.muted, fontSize: 13 }}>
              {r1(per.kcal)} kcal per serving · recipe makes {picked.servings}
            </Text>
          </View>
          {!fixedRecipe && <IconButton t={t} icon="close" label="Choose another" onPress={() => setPicked(null)} />}
        </View>
        {mealPicker}
        <View style={[styles.servingsBox, { backgroundColor: t.inputBg }]}>
          <Text style={{ color: t.muted, fontWeight: '600' }}>Servings eaten</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <IconButton t={t} icon="remove-circle-outline" size={30} color={t.accent} label="Less" onPress={() => setServings((s) => Math.max(0.25, s - 0.25))} />
            <Text style={{ color: t.text, fontSize: 22, fontWeight: '800', minWidth: 56, textAlign: 'center' }}>{servings % 1 ? servings.toFixed(2).replace(/0$/, '') : servings}</Text>
            <IconButton t={t} icon="add-circle-outline" size={30} color={t.accent} label="More" onPress={() => setServings((s) => s + 0.25)} />
          </View>
        </View>
        <MacroLine t={t} m={{ kcal: per.kcal * servings, protein: per.protein * servings, carbs: per.carbs * servings, fat: per.fat * servings }} />
        <Button t={t} icon="add-circle" label={`Add to ${MEALS.find((m) => m.key === meal)!.label.toLowerCase()}`} onPress={() => save(recipeEntry(picked, servings, meal, date))} style={{ marginTop: 14 }} />
      </View>
    );
  }

  return (
    <View>
      {mealPicker}
      <Segmented
        t={t}
        value={mode}
        onChange={setMode}
        options={[
          { value: 'recipe', label: 'Recipe', icon: 'book-outline' },
          { value: 'food', label: 'Food', icon: 'nutrition-outline' },
          { value: 'quick', label: 'Quick', icon: 'flash-outline' },
        ]}
      />
      <View style={{ height: 14 }} />
      {mode === 'recipe' && (
        <View>
          <View style={[styles.search, { backgroundColor: t.inputBg }]}>
            <Ionicons name="search" size={18} color={t.faint} />
            <TextInput value={query} onChangeText={setQuery} placeholder="Find a recipe" placeholderTextColor={t.faint} style={{ flex: 1, color: t.text, fontSize: 16, paddingVertical: 10 }} />
          </View>
          {!recipes.length && <Text style={{ color: t.muted, marginTop: 12 }}>No recipes yet. Use Food or Quick instead.</Text>}
          {matches.map((r) => {
            const m = recipeServingMacros(r);
            return (
              <Pressable key={r.id} onPress={() => setPicked(r)} style={({ pressed }) => [styles.recipeRow, { opacity: pressed ? 0.6 : 1, borderColor: t.border }]}>
                <Cover recipe={r} size={40} radius={10} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontWeight: '600' }} numberOfLines={1}>
                    {r.name}
                  </Text>
                  <Text style={{ color: t.muted, fontSize: 12.5 }}>
                    {frequent.includes(r) && !query ? '★ Often logged · ' : ''}
                    {r1(m.kcal)} kcal · P {r1(m.protein)} · C {r1(m.carbs)} · F {r1(m.fat)} per serving
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={t.faint} />
              </Pressable>
            );
          })}
        </View>
      )}
      {mode === 'food' && (
        <View>
          <Field t={t} label="What did you eat?" value={food} onChangeText={setFood} placeholder="e.g. 1 banana, 200g greek yogurt, 2 eggs" autoFocus />
          {foodEntry ? (
            <MacroLine t={t} m={foodEntry.macros} title={foodEntry.name} />
          ) : (
            !!food.trim() && <Text style={{ color: t.muted }}>Not sure what that is. Try an amount and a common food, or use Quick to type the numbers.</Text>
          )}
          <Button t={t} icon="add-circle" label="Add" disabled={!foodEntry} onPress={() => save(foodEntry)} style={{ marginTop: 14 }} />
        </View>
      )}
      {mode === 'quick' && (
        <View>
          <Field t={t} label="Name" value={quick.name} onChangeText={(v) => setQuick({ ...quick, name: v })} placeholder="e.g. Coffee with milk" />
          <View style={styles.quickRow}>
            {(['kcal', 'protein', 'carbs', 'fat'] as const).map((k) => (
              <View key={k} style={{ flex: 1 }}>
                <Field
                  t={t}
                  label={k === 'kcal' ? 'kcal' : `${k[0].toUpperCase()}${k.slice(1)} g`}
                  value={quick[k]}
                  onChangeText={(v) => setQuick({ ...quick, [k]: v })}
                  keyboardType="decimal-pad"
                  placeholder={k === 'kcal' && !quick.kcal && quickMacros.kcal ? String(r1(quickMacros.kcal)) : '0'}
                />
              </View>
            ))}
          </View>
          <Text style={{ color: t.muted, fontSize: 12.5 }}>Leave kcal empty to work it out from the macros.</Text>
          <Button t={t} icon="add-circle" label="Add" disabled={!quickMacros.kcal} onPress={() => save(quickEntry(quick.name, quickMacros, meal, date))} style={{ marginTop: 14 }} />
        </View>
      )}
    </View>
  );
}

function MacroLine({ t, m, title }: { t: ReturnType<typeof useStore>['t']; m: { kcal: number; protein: number; carbs: number; fat: number }; title?: string }) {
  return (
    <View style={[styles.macroLine, { backgroundColor: t.accentSoft }]}>
      {title && <Text style={{ color: t.text, fontWeight: '700', marginRight: 'auto' }}>{title}</Text>}
      <Text style={{ color: t.accent, fontWeight: '800', fontSize: 16 }}>{r1(m.kcal)} kcal</Text>
      <Text style={{ color: t.protein, fontWeight: '600' }}>P {r1(m.protein)}g</Text>
      <Text style={{ color: t.carbs, fontWeight: '600' }}>C {r1(m.carbs)}g</Text>
      <Text style={{ color: t.fat, fontWeight: '600' }}>F {r1(m.fat)}g</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  meals: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 14 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 12, marginBottom: 6 },
  recipeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  pickedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  servingsBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8, marginBottom: 12 },
  macroLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  quickRow: { flexDirection: 'row', gap: 8 },
});
