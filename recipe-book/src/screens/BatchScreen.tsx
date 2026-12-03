// Log a batch: scan the exact products you're using this time, set how many
// servings it made, and save its nutrition alongside the recipe.

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProductPicker } from '../components/ProductPicker';
import { Button, DatePickerSheet, IconButton, Stepper } from '../components/ui';
import { relative, shortDate } from '../dates';
import { toRef } from '../foodfacts';
import { formatCalories, recipeNutrition, resolveNutrition } from '../nutrition';
import { addBatch, makeBatch } from '../recipes';
import { useStore } from '../store';
import { shadow } from '../theme';
import { ProductRef, Recipe } from '../types';
import { formatQty, unitLabel } from '../units';

const r0 = Math.round;

export function BatchScreen({ recipe: r, onBack }: { recipe: Recipe; onBack: () => void }) {
  const { t, today, upsertRecipe } = useStore();
  const insets = useSafeAreaInsets();
  const last = r.batches?.[0] ?? null;
  const [date, setDate] = useState(today);
  const [servings, setServings] = useState(last?.servings ?? r.servings);
  const [products, setProducts] = useState<Record<string, ProductRef>>({});
  const [scanning, setScanning] = useState<string | null>(null);
  const [pickDate, setPickDate] = useState(false);
  const [makeDefault, setMakeDefault] = useState(false);
  const n = useMemo(() => recipeNutrition(r.ingredients, servings, products), [r.ingredients, servings, products]);
  const mid = (e: { min: number; max: number }) => (e.min + e.max) / 2;
  const scannedCount = Object.keys(products).length;

  const save = () => {
    let next = addBatch(r, makeBatch(r, { date, servings, products }));
    if (makeDefault && scannedCount) next = { ...next, ingredients: next.ingredients.map((i) => (products[i.id] ? { ...i, product: products[i.id] } : i)) };
    upsertRecipe({ ...next, updatedAt: Date.now() });
    onBack();
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <IconButton t={t} icon="arrow-back" label="Back" color={t.text} onPress={onBack} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontSize: 19, fontWeight: '800' }}>Log a batch</Text>
          <Text style={{ color: t.muted, fontSize: 13 }} numberOfLines={1}>
            {r.name}
          </Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 120 }} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
          <Pressable onPress={() => setPickDate(true)} style={styles.row}>
            <Ionicons name="calendar-outline" size={20} color={t.accent} />
            <Text style={{ color: t.text, flex: 1, fontWeight: '600' }}>Made {date === today ? 'today' : `${shortDate(date, today)} (${relative(date, today)})`}</Text>
            <Text style={{ color: t.accent, fontWeight: '600' }}>Change</Text>
          </Pressable>
          <View style={[styles.row, { marginTop: 10 }]}>
            <Ionicons name="people-outline" size={20} color={t.accent} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontWeight: '600' }}>Servings this batch made</Text>
              <Text style={{ color: t.muted, fontSize: 12 }}>Recipe says {r.servings}; change it if you portioned it differently.</Text>
            </View>
            <Stepper t={t} value={servings} onChange={setServings} min={1} max={60} />
          </View>
        </View>

        <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginTop: 16, marginBottom: 6 }}>
          Scan the products you're using this time. Anything you don't scan uses the recipe's usual product (📦) or the standard estimate.
        </Text>

        {r.ingredients.map((ing) => {
          const used = products[ing.id];
          const res = resolveNutrition(ing, used);
          const prevProduct = last?.products[ing.id];
          const amount = [formatQty(ing.qty), unitLabel(ing.unit, ing.qty?.max ?? 1)].filter(Boolean).join(' ');
          const source = used
            ? `Scanned: ${used.name}${used.brand ? ` (${used.brand})` : ''}`
            : res?.source === 'product'
              ? `📦 Usual: ${ing.product!.name}`
              : res?.source === 'manual' || res?.source === 'mixed'
                ? '✎ Your values'
                : res
                  ? 'Standard estimate'
                  : ing.qty
                    ? 'Not counted (unknown)'
                    : 'No amount';
          return (
            <View key={ing.id} style={[styles.ing, { backgroundColor: t.card, borderColor: used ? t.made : 'transparent' }, shadow(t)]}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontWeight: '600' }}>
                    {amount ? <Text style={{ fontWeight: '800' }}>{amount} </Text> : null}
                    {ing.name}
                    {ing.optional ? <Text style={{ color: t.accent, fontSize: 12 }}> optional</Text> : null}
                  </Text>
                  <Text style={{ color: used ? t.made : t.muted, fontSize: 12.5 }} numberOfLines={2}>
                    {source}
                    {res ? ` · ${formatCalories(res.n.kcal)} kcal · P ${r0(mid(res.n.protein))} g` : ''}
                  </Text>
                  {used && !res && <Text style={{ color: t.error, fontSize: 12 }}>Can't convert “{amount}” for this product; it won't be counted.</Text>}
                </View>
                {used ? (
                  <IconButton
                    t={t}
                    icon="close-circle"
                    label="Remove scanned product"
                    color={t.muted}
                    onPress={() => {
                      const { [ing.id]: _, ...rest } = products;
                      setProducts(rest);
                    }}
                  />
                ) : (
                  <Pressable onPress={() => setScanning(scanning === ing.id ? null : ing.id)} style={[styles.scanBtn, { backgroundColor: t.accentSoft }]} accessibilityRole="button" accessibilityLabel={`Scan ${ing.name}`}>
                    <Ionicons name="barcode-outline" size={16} color={t.accent} />
                    <Text style={{ color: t.accent, fontWeight: '700', fontSize: 13 }}>Scan</Text>
                  </Pressable>
                )}
              </View>
              {!used && prevProduct && scanning !== ing.id && (
                <Pressable onPress={() => setProducts({ ...products, [ing.id]: prevProduct })} style={styles.reuse}>
                  <Ionicons name="refresh" size={14} color={t.accent} />
                  <Text style={{ color: t.accent, fontSize: 12.5 }} numberOfLines={1}>
                    Same as last batch: {prevProduct.name}
                  </Text>
                </Pressable>
              )}
              {scanning === ing.id && (
                <View style={{ marginTop: 10 }}>
                  <ProductPicker
                    onCancel={() => setScanning(null)}
                    onPick={(p) => {
                      setProducts({ ...products, [ing.id]: toRef(p) });
                      setScanning(null);
                    }}
                  />
                </View>
              )}
            </View>
          );
        })}

        {scannedCount > 0 && (
          <View style={[styles.row, { marginTop: 12 }]}>
            <Text style={{ color: t.text, flex: 1 }}>Make the scanned products this recipe's usual ones</Text>
            <Switch value={makeDefault} onValueChange={setMakeDefault} trackColor={{ true: t.accent }} />
          </View>
        )}
      </ScrollView>

      <View style={[styles.bottom, { backgroundColor: t.bg, borderColor: t.border, paddingBottom: insets.bottom + 10 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginBottom: 8 }}>
          <Text style={{ color: t.text, fontSize: 20, fontWeight: '800' }}>{formatCalories(n.perServing.kcal)} kcal</Text>
          <Text style={{ color: t.muted }}>per serving</Text>
          <Text style={{ color: t.protein, fontWeight: '700' }}>P {r0(mid(n.perServing.protein))}</Text>
          <Text style={{ color: t.carbs, fontWeight: '700' }}>C {r0(mid(n.perServing.carbs))}</Text>
          <Text style={{ color: t.fat, fontWeight: '700' }}>F {r0(mid(n.perServing.fat))}</Text>
        </View>
        {n.unknown.length > 0 && <Text style={{ color: t.muted, fontSize: 12, marginBottom: 6 }}>Not counted: {n.unknown.join(', ')}</Text>}
        <Button t={t} icon="checkmark-circle" label={`Save batch${scannedCount ? ` · ${scannedCount} scanned` : ''}`} onPress={save} />
      </View>

      <DatePickerSheet
        t={t}
        visible={pickDate}
        title="When did you make it?"
        confirmLabel="Use this day"
        today={today}
        initial={date}
        onClose={() => setPickDate(false)}
        onPick={(d) => {
          setDate(d);
          setPickDate(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  card: { borderRadius: 18, padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ing: { borderRadius: 14, padding: 12, marginTop: 8, borderWidth: 1.5 },
  scanBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 },
  reuse: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
});
