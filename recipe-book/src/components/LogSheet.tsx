// "Log food" sheet: servings of a recipe, a food line ("1 banana"), or quick calories.

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { checkProduct, cleanBarcode, consistent, LookupError, lookupBarcode, macrosFor, Product } from '../foodfacts';
import { parseNutritionLabel, productFromLabel } from '../nutritionLabel';
import { ocrAvailable, photoText } from '../ocr';
import { frequentRecipes, ingredientEntry, MEALS, quickEntry, recipeEntry, recipeServingMacros } from '../log';
import { currentBatch } from '../recipes';
import { useStore } from '../store';
import { LogEntry, Meal, newId, Recipe } from '../types';
import { BarcodeScanner } from './BarcodeScanner';
import { Button, Chip, Field, IconButton, Sheet } from './ui';
import { Cover, Segmented } from './visual';

type Mode = 'recipe' | 'food' | 'scan' | 'quick';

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
  const { t, recipes, log, today, addLog, foods, rememberFood } = useStore();
  const [scanning, setScanning] = useState(false);
  const [code, setCode] = useState('');
  const [lookup, setLookup] = useState<{ state: 'idle' | 'loading' } | { state: 'error'; message: string } | { state: 'missing'; code: string }>({ state: 'idle' });
  const [product, setProduct] = useState<Product | null>(null);
  const [amountMode, setAmountMode] = useState<'serving' | 'grams'>('serving');
  const [amount, setAmount] = useState('1');
  const [fixing, setFixing] = useState<null | { kcal: string; protein: string; carbs: string; fat: string; size: string }>(null);

  const find = async (raw: string) => {
    const c = cleanBarcode(raw);
    setScanning(false);
    const cached = foods.find((f) => f.barcode === c);
    if (cached) return choose(cached);
    setLookup({ state: 'loading' });
    try {
      const p = await lookupBarcode(c);
      if (!p) return setLookup({ state: 'missing', code: c });
      rememberFood(p);
      choose(p);
    } catch (e) {
      setLookup({ state: 'error', message: e instanceof LookupError ? e.message : 'Something went wrong looking that up.' });
    }
  };
  /** Saves corrected values for this barcode so future scans use them. */
  const correct = (p: Product) => {
    const fixed = { ...p, edited: true };
    rememberFood(fixed);
    setProduct(fixed);
  };
  const choose = (p: Product) => {
    setFixing(null);
    setLookup({ state: 'idle' });
    setProduct(p);
    setAmountMode(p.servingG ? 'serving' : 'grams');
    setAmount(p.servingG ? '1' : '100');
  };
  // Nutrition label photo → editable values → a saved food.
  type Draft = { barcode: string | null; brand: string | null; name: string; basis: 'serving' | '100'; size: string; servingLabel: string | null; unit: 'g' | 'ml'; kcal: string; protein: string; carbs: string; fat: string; found: number };
  const [label, setLabel] = useState<Draft | null>(null);
  const [reading, setReading] = useState(false);
  const readLabel = (from?: { barcode: string | null; name?: string; brand?: string | null }) => {
    const go = async (source: 'camera' | 'library') => {
      try {
        setReading(true);
        const text = await photoText(source);
        if (text == null) return;
        const r = parseNutritionLabel(text);
        const s = (v: number | null) => (v == null ? '' : String(Math.round(v * 10) / 10));
        setFixing(null);
        setLookup({ state: 'idle' });
        setLabel({
          barcode: from?.barcode ?? null,
          brand: from?.brand ?? null,
          name: from?.name ?? '',
          basis: r.basis,
          size: s(r.servingG),
          servingLabel: r.servingLabel,
          unit: r.unit,
          kcal: s(r.kcal),
          protein: s(r.protein),
          carbs: s(r.carbs),
          fat: s(r.fat),
          found: r.found,
        });
      } catch (e) {
        Alert.alert('Couldn’t read the photo', String((e as Error)?.message ?? e));
      } finally {
        setReading(false);
      }
    };
    Alert.alert('Photo of the nutrition label', 'Get the whole table in, flat and in good light. You can crop to it after.', [
      { text: 'Take a photo', onPress: () => go('camera') },
      { text: 'Choose from gallery', onPress: () => go('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };
  const [meal, setMeal] = useState<Meal>(initialMeal);
  const [mode, setMode] = useState<Mode>('recipe');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Recipe | null>(fixedRecipe);
  const [servings, setServings] = useState(1);
  const [useBatch, setUseBatch] = useState(true);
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

  if (label) {
    const val = (x: string) => {
      const v = parseFloat(x.replace(',', '.'));
      return Number.isFinite(v) && v >= 0 ? v : null;
    };
    const size = val(label.size);
    const v = { kcal: val(label.kcal), protein: val(label.protein), carbs: val(label.carbs), fat: val(label.fat) };
    const macros = { kcal: v.kcal ?? (v.protein ?? 0) * 4 + (v.carbs ?? 0) * 4 + (v.fat ?? 0) * 9, protein: v.protein ?? 0, carbs: v.carbs ?? 0, fat: v.fat ?? 0 };
    const needsSize = label.basis === 'serving';
    const ok = macros.kcal > 0 && (!needsSize || (size != null && size > 0));
    const offBy = v.kcal != null && (v.protein ?? 0) + (v.carbs ?? 0) + (v.fat ?? 0) > 0 && !consistent(macros);
    const u = label.unit;
    return (
      <View>
        <View style={styles.pickedRow}>
          <View style={[styles.scanIcon, { backgroundColor: t.accentSoft }]}>
            <Ionicons name="document-text-outline" size={26} color={t.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontSize: 17, fontWeight: '700' }}>Check the numbers</Text>
            <Text style={{ color: t.muted, fontSize: 13 }}>
              {label.found === 0
                ? 'Couldn’t find nutrition numbers in that photo. Type them in, or retake it closer, flat and well lit.'
                : label.found < 4
                  ? `Read ${label.found} of 4 values from your photo. Fill in the rest and fix anything that looks off.`
                  : 'Read from your photo. Fix anything that looks off.'}
            </Text>
          </View>
          <IconButton t={t} icon="close" label="Cancel" onPress={() => setLabel(null)} />
        </View>
        <Field t={t} label="Name" value={label.name} onChangeText={(x) => setLabel({ ...label, name: x })} placeholder="e.g. Oat granola bar" />
        <Text style={{ color: t.muted, fontSize: 12.5, fontWeight: '600', marginBottom: 6 }}>The label's numbers are</Text>
        <View style={[styles.meals, { marginBottom: 10 }]}>
          <Chip t={t} label="Per serving" on={label.basis === 'serving'} onPress={() => setLabel({ ...label, basis: 'serving' })} />
          <Chip t={t} label={`Per 100 ${u}`} on={label.basis === '100'} onPress={() => setLabel({ ...label, basis: '100' })} />
          <Chip t={t} label="g" on={u === 'g'} onPress={() => setLabel({ ...label, unit: 'g' })} />
          <Chip t={t} label="ml" on={u === 'ml'} onPress={() => setLabel({ ...label, unit: 'ml' })} />
        </View>
        <Field
          t={t}
          label={`Serving size (${u})${needsSize ? '' : ' · optional'}`}
          value={label.size}
          onChangeText={(x) => setLabel({ ...label, size: x })}
          keyboardType="decimal-pad"
          placeholder={needsSize ? 'From “Serving size … (55g)”' : 'e.g. 30'}
        />
        {label.servingLabel ? <Text style={{ color: t.muted, fontSize: 12.5, marginTop: -6, marginBottom: 10 }}>Label says: {label.servingLabel}</Text> : null}
        <View style={styles.quickRow}>
          {(['kcal', 'protein', 'carbs', 'fat'] as const).map((k) => (
            <View key={k} style={{ flex: 1 }}>
              <Field
                t={t}
                label={k === 'kcal' ? 'kcal' : `${k[0].toUpperCase()}${k.slice(1)} g`}
                value={label[k]}
                onChangeText={(x) => setLabel({ ...label, [k]: x })}
                keyboardType="decimal-pad"
                placeholder={k === 'kcal' && !label.kcal && macros.kcal ? String(r1(macros.kcal)) : '?'}
              />
            </View>
          ))}
        </View>
        {offBy && (
          <View style={[styles.warnBox, { backgroundColor: t.accentSoft }]}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Ionicons name="warning-outline" size={18} color={t.accent} />
              <Text style={{ color: t.text, flex: 1, fontSize: 13, lineHeight: 18 }}>
                These don’t quite add up: the macros come to about {r1(macros.protein * 4 + macros.carbs * 4 + macros.fat * 9)} kcal, not {r1(macros.kcal)}. Worth a second look (a “g” can read as a 9).
              </Text>
            </View>
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
          <Button t={t} kind="ghost" icon="camera-outline" label="Retake" onPress={() => readLabel({ barcode: label.barcode, name: label.name, brand: label.brand })} style={{ flex: 1 }} />
          <Button
            t={t}
            icon="checkmark"
            label="Save & continue"
            disabled={!ok}
            style={{ flex: 2 }}
            onPress={() => {
              const p = productFromLabel({ id: newId(), name: label.name, brand: label.brand, barcode: label.barcode, basis: label.basis, servingG: size && size > 0 ? size : null, servingLabel: label.servingLabel, unit: u, values: macros });
              rememberFood(p);
              setLabel(null);
              choose(p);
            }}
          />
        </View>
        <Text style={{ color: t.faint, fontSize: 12, marginTop: 10 }}>Saved to your foods so you can log it again without a photo.</Text>
      </View>
    );
  }

  if (product) {
    const n = parseFloat(amount.replace(',', '.'));
    const grams = Number.isFinite(n) && n > 0 ? (amountMode === 'serving' ? n * (product.servingG ?? 100) : n) : 0;
    const m = macrosFor(product, grams);
    const u = product.unit;
    return (
      <View>
        <View style={styles.pickedRow}>
          <View style={[styles.scanIcon, { backgroundColor: t.accentSoft }]}>
            <Ionicons name={product.barcode.startsWith('label-') ? 'document-text-outline' : 'barcode-outline'} size={26} color={t.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontSize: 17, fontWeight: '700' }} numberOfLines={2}>
              {product.name}
            </Text>
            <Text style={{ color: t.muted, fontSize: 13 }}>
              {[product.brand, `${r1(product.per100.kcal)} kcal per 100 ${u}`, product.servingLabel && `serving ${product.servingLabel}`].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <IconButton t={t} icon="close" label="Choose another" onPress={() => setProduct(null)} />
        </View>
        {(() => {
          const issue = product.edited ? null : checkProduct(product);
          const per = product.servingG ?? 100;
          const label = product.servingG ? `per serving (${r1(per)} ${u})` : `per 100 ${u}`;
          const show = (v: number) => String(Math.round(((v * per) / 100) * 10) / 10);
          if (fixing) {
            const val = (x: string) => {
              const v = parseFloat(x.replace(',', '.'));
              return Number.isFinite(v) && v >= 0 ? v : null;
            };
            const size = val(fixing.size);
            const vals = { kcal: val(fixing.kcal), protein: val(fixing.protein), carbs: val(fixing.carbs), fat: val(fixing.fat) };
            const ok = Object.values(vals).every((v) => v != null) && (!product.servingG || (size != null && size > 0));
            return (
              <View style={[styles.fixBox, { borderColor: t.border }]}>
                <Text style={{ color: t.text, fontWeight: '700', marginBottom: 8 }}>Values from the label, {product.servingG ? 'per serving' : `per 100 ${u}`}</Text>
                {product.servingG ? <Field t={t} label={`Serving size (${u})`} value={fixing.size} onChangeText={(v) => setFixing({ ...fixing, size: v })} keyboardType="decimal-pad" /> : null}
                <View style={styles.quickRow}>
                  {(['kcal', 'protein', 'carbs', 'fat'] as const).map((k) => (
                    <View key={k} style={{ flex: 1 }}>
                      <Field t={t} label={k === 'kcal' ? 'kcal' : `${k[0].toUpperCase()}${k.slice(1)} g`} value={fixing[k]} onChangeText={(v) => setFixing({ ...fixing, [k]: v })} keyboardType="decimal-pad" />
                    </View>
                  ))}
                </View>
                {ocrAvailable && (
                  <Pressable onPress={() => readLabel({ barcode: product.barcode, name: product.name, brand: product.brand })} style={styles.editLink}>
                    <Ionicons name="camera-outline" size={15} color={t.accent} />
                    <Text style={{ color: t.accent, fontWeight: '600', fontSize: 13 }}>Or read them from a photo of the label</Text>
                  </Pressable>
                )}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button t={t} kind="ghost" label="Cancel" onPress={() => setFixing(null)} style={{ flex: 1 }} />
                  <Button
                    t={t}
                    icon="checkmark"
                    label="Save for this product"
                    disabled={!ok}
                    style={{ flex: 2 }}
                    onPress={() => {
                      const base = product.servingG ? size! : 100;
                      const f = 100 / base;
                      correct({ ...product, servingG: product.servingG ? size! : null, per100: { kcal: vals.kcal! * f, protein: vals.protein! * f, carbs: vals.carbs! * f, fat: vals.fat! * f } });
                      setFixing(null);
                    }}
                  />
                </View>
              </View>
            );
          }
          return (
            <>
              {issue && (
                <View style={[styles.warnBox, { backgroundColor: t.accentSoft }]}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Ionicons name="warning-outline" size={18} color={t.accent} />
                    <Text style={{ color: t.text, flex: 1, fontSize: 13, lineHeight: 18 }}>{issue.message}</Text>
                  </View>
                  {issue.fix && (
                    <Button
                      t={t}
                      kind="secondary"
                      icon="construct-outline"
                      label={`Use ~${show(issue.fix.per100)} g ${issue.fix.field} ${product.servingG ? 'per serving' : `per 100 ${u}`} (from the calories)`}
                      onPress={() => correct({ ...product, per100: { ...product.per100, [issue.fix!.field]: issue.fix!.per100 } })}
                      style={{ marginTop: 8 }}
                    />
                  )}
                </View>
              )}
              <Pressable
                onPress={() =>
                  setFixing({
                    size: String(r1(per)),
                    kcal: String(Math.round((product.per100.kcal * per) / 100)),
                    protein: show(product.per100.protein),
                    carbs: show(product.per100.carbs),
                    fat: show(product.per100.fat),
                  })
                }
                style={styles.editLink}
              >
                <Ionicons name="create-outline" size={15} color={t.accent} />
                <Text style={{ color: t.accent, fontWeight: '600', fontSize: 13 }}>
                  {product.barcode.startsWith('label-') ? `From your label photo, ${label} · edit` : product.edited ? `Your corrected values ${label} · edit` : `Numbers wrong? Enter them from the label`}
                </Text>
              </Pressable>
            </>
          );
        })()}
        {mealPicker}
        <View style={[styles.servingsBox, { backgroundColor: t.inputBg }]}>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            selectTextOnFocus
            style={{ color: t.text, fontSize: 22, fontWeight: '800', minWidth: 70, paddingVertical: 6 }}
            accessibilityLabel="Amount"
          />
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {product.servingG ? <Chip t={t} label={amount === '1' ? 'serving' : 'servings'} on={amountMode === 'serving'} onPress={() => (setAmountMode('serving'), setAmount('1'))} /> : null}
            <Chip t={t} label={u} on={amountMode === 'grams'} onPress={() => (setAmountMode('grams'), setAmount(String(product.servingG ?? 100)))} />
          </View>
        </View>
        {amountMode === 'serving' && product.servingG ? <Text style={{ color: t.muted, fontSize: 12.5, marginBottom: 8 }}>= {r1(grams)} {u}</Text> : null}
        <MacroLine t={t} m={m} />
        <Button
          t={t}
          icon="add-circle"
          label={`Add to ${MEALS.find((x) => x.key === meal)!.label.toLowerCase()}`}
          disabled={!grams}
          onPress={() => save({ ...quickEntry(product.brand ? `${product.name} (${product.brand})` : product.name, m, meal, date), detail: `${r1(grams)} ${u}` })}
          style={{ marginTop: 14 }}
        />
      </View>
    );
  }

  if (picked) {
    const batch = useBatch ? currentBatch(picked, date) : null;
    const anyBatch = currentBatch(picked, date);
    const per = recipeServingMacros(picked, batch);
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
        {anyBatch && (
          <Pressable onPress={() => setUseBatch(!useBatch)} style={[styles.batchRow, { backgroundColor: t.inputBg }]}>
            <Ionicons name={useBatch ? 'checkbox' : 'square-outline'} size={20} color={t.accent} />
            <Text style={{ color: t.text, flex: 1, fontSize: 13 }}>
              Use {anyBatch.date === date ? 'today’s' : `your ${anyBatch.date.slice(5).replace('-', '/')}`} batch ({Math.round(anyBatch.perServing.kcal)} kcal/serving, {Object.keys(anyBatch.products).length} scanned){useBatch ? '' : ` instead of the estimate`}
            </Text>
          </Pressable>
        )}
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
        <Button t={t} icon="add-circle" label={`Add to ${MEALS.find((m) => m.key === meal)!.label.toLowerCase()}`} onPress={() => save(recipeEntry(picked, servings, meal, date, Date.now(), batch))} style={{ marginTop: 14 }} />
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
          { value: 'scan', label: 'Scan', icon: 'barcode-outline' },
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
      {mode === 'scan' && (
        <View>
          <Button t={t} icon="scan-outline" label="Scan a barcode" onPress={() => setScanning(true)} />
          {ocrAvailable && (
            <Button t={t} kind="secondary" icon="camera-outline" label={reading ? 'Reading the label…' : 'Photo of the nutrition label'} disabled={reading} onPress={() => readLabel()} style={{ marginTop: 8 }} />
          )}
          <View style={[styles.search, { backgroundColor: t.inputBg, marginTop: 10 }]}>
            <Ionicons name="keypad-outline" size={18} color={t.faint} />
            <TextInput
              value={code}
              onChangeText={setCode}
              placeholder="…or type the barcode number"
              placeholderTextColor={t.faint}
              keyboardType="number-pad"
              onSubmitEditing={() => code.trim() && find(code)}
              style={{ flex: 1, color: t.text, fontSize: 16, paddingVertical: 10 }}
            />
            {cleanBarcode(code).length >= 6 && <Button t={t} label="Look up" onPress={() => find(code)} style={{ paddingVertical: 6 }} />}
          </View>
          {lookup.state === 'loading' && (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 12 }}>
              <ActivityIndicator color={t.accent} />
              <Text style={{ color: t.muted }}>Looking it up…</Text>
            </View>
          )}
          {lookup.state === 'error' && <Text style={{ color: t.error, marginTop: 12 }}>{lookup.message}</Text>}
          {lookup.state === 'missing' && (
            <View style={{ marginTop: 12 }}>
              <Text style={{ color: t.text }}>Barcode {lookup.code} isn't in the Open Food Facts database yet.</Text>
              {ocrAvailable && <Button t={t} kind="secondary" icon="camera-outline" label="Take a photo of its nutrition label" onPress={() => readLabel({ barcode: lookup.code })} style={{ marginTop: 8 }} />}
              {ocrAvailable && <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 4 }}>It’s saved with this barcode, so next time the scan just works.</Text>}
              <Button t={t} kind="ghost" icon="flash-outline" label="Enter it from the label instead" onPress={() => (setLookup({ state: 'idle' }), setMode('quick'))} />
            </View>
          )}
          {foods.length > 0 && (
            <View style={{ marginTop: 14 }}>
              <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 }}>YOUR FOODS</Text>
              {foods.slice(0, 8).map((f) => (
                <Pressable key={f.barcode} onPress={() => choose(f)} style={({ pressed }) => [styles.recipeRow, { opacity: pressed ? 0.6 : 1, borderColor: t.border }]}>
                  <Ionicons name={f.barcode.startsWith('label-') ? 'document-text-outline' : 'barcode-outline'} size={22} color={t.muted} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: t.text, fontWeight: '600' }} numberOfLines={1}>
                      {f.name}
                    </Text>
                    <Text style={{ color: t.muted, fontSize: 12.5 }} numberOfLines={1}>
                      {[f.brand, f.servingG ? `${r1(macrosFor(f, f.servingG).kcal)} kcal per serving` : `${r1(f.per100.kcal)} kcal per 100 ${f.unit}`].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={t.faint} />
                </Pressable>
              ))}
            </View>
          )}
          <Text style={{ color: t.faint, fontSize: 12, marginTop: 12 }}>Barcodes are looked up in Open Food Facts, a free database anyone can add to (needs internet). Label photos are read on your phone.</Text>
          <BarcodeScanner visible={scanning} onClose={() => setScanning(false)} onScanned={find} />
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
  warnBox: { borderRadius: 12, padding: 12, marginBottom: 10 },
  fixBox: { borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1 },
  editLink: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 12 },
  batchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, padding: 10, marginBottom: 12 },
  scanIcon: { width: 52, height: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
