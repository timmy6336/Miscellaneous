import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Button, Chip, Field, IconButton, SectionTitle, Sheet, Stepper } from '../components/ui';
import { estimateNutrition, formatCalories, formatGrams, parseManual, productNutrition, resolveNutrition } from '../nutrition';
import { parseIngredient, parseIngredientList, parseRecipe, parseSteps } from '../parse';
import { CategoryPicker } from '../components/Categories';
import { Cover } from '../components/visual';
import { ProductPicker } from '../components/ProductPicker';
import { toRef } from '../foodfacts';
import { choosePhoto, deletePhoto } from '../photos';
import { applyParsed, suggestCategories } from '../recipes';
import { Theme } from '../theme';
import { Ingredient, ManualNutrition, ProductRef, Recipe, Step, newId } from '../types';
import { COMMON_UNITS, formatQty, matchQty, unitLabel } from '../units';

type PasteMode = 'recipe' | 'ingredients' | 'steps';

export function RecipeEditor({
  t,
  initial,
  isNew,
  categories,
  onCreateCategory,
  onCancel,
  onSave,
}: {
  t: Theme;
  initial: Recipe;
  isNew: boolean;
  categories: string[];
  onCreateCategory: (name: string) => string | null;
  onCancel: () => void;
  onSave: (r: Recipe) => void;
}) {
  const [r, setR] = useState<Recipe>(initial);
  const [editingIng, setEditingIng] = useState<Ingredient | null>(null);
  const [editingStep, setEditingStep] = useState<Step | null>(null);
  const [paste, setPaste] = useState<PasteMode | null>(null);
  const [newStep, setNewStep] = useState('');
  const dirty = JSON.stringify(r) !== JSON.stringify(initial);
  const set = (patch: Partial<Recipe>) => setR((x) => ({ ...x, ...patch }));

  const move = <T,>(list: T[], i: number, d: number): T[] => {
    const j = i + d;
    if (j < 0 || j >= list.length) return list;
    const copy = [...list];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    return copy;
  };

  const save = () => {
    if (!r.name.trim()) {
      Alert.alert('Add a name', 'Give the recipe a name before saving.');
      return;
    }
    if (initial.photo && initial.photo !== r.photo) deletePhoto(initial.photo);
    onSave({ ...r, name: r.name.trim(), updatedAt: Date.now() });
  };

  const discard = () => {
    if (r.photo && r.photo !== initial.photo) deletePhoto(r.photo);
    onCancel();
  };

  const cancel = () => {
    if (!dirty) return onCancel();
    Alert.alert('Discard changes?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: discard },
    ]);
  };

  const setPhoto = (uri: string | null) => {
    // A photo picked in this edit session and then replaced isn't needed.
    if (r.photo && r.photo !== initial.photo) deletePhoto(r.photo);
    set({ photo: uri });
  };

  const minutes = (v: string) => {
    const n = parseInt(v.replace(/\D/g, ''), 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  const onPasted = (mode: PasteMode, text: string) => {
    if (mode === 'ingredients') set({ ingredients: [...r.ingredients, ...parseIngredientList(text)] });
    else if (mode === 'steps') set({ steps: [...r.steps, ...parseSteps(text)] });
    else {
      const parsed = parseRecipe(text);
      // Pre-select categories the name suggests ("…Marinade" -> Marinade) if none are set yet.
      const apply = () =>
        setR((x) => {
          const next = applyParsed(x, parsed);
          return x.categories.length ? next : { ...next, categories: suggestCategories(next.name, categories) };
        });
      if (r.ingredients.length || r.steps.length) {
        Alert.alert('Replace this recipe?', 'The pasted recipe will replace the current name, ingredients and steps.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Replace', style: 'destructive', onPress: apply },
        ]);
      } else apply();
    }
    setPaste(null);
  };

  // Android back button behaves like the close button.
  const cancelRef = useRef(cancel);
  cancelRef.current = cancel;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      cancelRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const addStep = () => {
    const steps = parseSteps(newStep);
    if (steps.length) set({ steps: [...r.steps, ...steps] });
    setNewStep('');
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <IconButton t={t} icon="close" label="Cancel" onPress={cancel} color={t.text} />
        <Text style={[styles.headerTitle, { color: t.text }]}>{isNew ? 'New recipe' : 'Edit recipe'}</Text>
        <Button t={t} label="Save" onPress={save} style={{ paddingVertical: 8 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Button t={t} kind="secondary" icon="clipboard-outline" label="Paste a whole recipe" onPress={() => setPaste('recipe')} />
        <Text style={[styles.hint, { color: t.muted }]}>Name, description, ingredients, instructions and notes are split out for you.</Text>

        <Pressable onPress={() => choosePhoto(setPhoto, r.photo ? () => setPhoto(null) : undefined)} style={styles.photo} accessibilityRole="button" accessibilityLabel={r.photo ? 'Change photo' : 'Add a photo'}>
          <Cover recipe={r} height={150} radius={16} emojiSize={56} />
          <View style={styles.photoBadge}>
            <Ionicons name="camera" size={16} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{r.photo ? 'Change photo' : 'Add a photo'}</Text>
          </View>
        </Pressable>

        <Field t={t} label="Name" value={r.name} onChangeText={(name) => set({ name })} placeholder="e.g. Gochujang marinade" />
        <Field t={t} label="Description" value={r.description} onChangeText={(description) => set({ description })} multiline placeholder="What's it like?" />
        <Field t={t} label="Makes / for (optional)" value={r.yieldNote} onChangeText={(yieldNote) => set({ yieldNote })} placeholder="e.g. For 2.5–3 lbs chicken" />
        <View style={styles.row}>
          <Text style={[styles.label, { color: t.muted }]}>SERVINGS</Text>
          <Stepper t={t} value={r.servings} onChange={(servings) => set({ servings })} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field t={t} label="Prep (min)" value={r.prepMinutes ? String(r.prepMinutes) : ''} onChangeText={(v) => set({ prepMinutes: minutes(v) })} keyboardType="number-pad" placeholder="—" />
          </View>
          <View style={{ flex: 1 }}>
            <Field t={t} label="Cook (min)" value={r.cookMinutes ? String(r.cookMinutes) : ''} onChangeText={(v) => set({ cookMinutes: minutes(v) })} keyboardType="number-pad" placeholder="—" />
          </View>
        </View>

        <Text style={[styles.label, { color: t.muted, marginTop: 8 }]}>CATEGORIES</Text>
        <CategoryPicker t={t} categories={categories} selected={r.categories} onChange={(c) => set({ categories: c })} onCreate={onCreateCategory} />

        <SectionTitle t={t}>Ingredients ({r.ingredients.length})</SectionTitle>
        {r.ingredients.map((ing, i) => (
          <View key={ing.id} style={[styles.item, { backgroundColor: t.card, borderColor: t.border }]}>
            <Pressable style={{ flex: 1 }} onPress={() => setEditingIng(ing)} accessibilityRole="button" accessibilityLabel={`Edit ${ing.name}`}>
              {ing.group && (i === 0 || r.ingredients[i - 1].group !== ing.group) && <Text style={{ color: t.accent, fontSize: 12, fontWeight: '700' }}>{ing.group}</Text>}
              <Text style={{ color: t.text, fontSize: 15 }}>
                <Text style={{ fontWeight: '700' }}>{[formatQty(ing.qty), unitLabel(ing.unit, ing.qty?.max)].filter(Boolean).join(' ')} </Text>
                {ing.name}
                {ing.optional && <Text style={{ color: t.accent, fontSize: 12 }}>  optional</Text>}
              </Text>
              {!!ing.note && <Text style={{ color: t.muted, fontSize: 13 }}>{ing.note}</Text>}
              {!!ing.manual && <Text style={{ color: t.accent, fontSize: 12 }}>✎ your nutrition values</Text>}
              {!!ing.product && <Text style={{ color: t.accent, fontSize: 12 }} numberOfLines={1}>📦 {ing.product.name}</Text>}
            </Pressable>
            <IconButton t={t} icon="chevron-up" label="Move up" size={18} onPress={() => set({ ingredients: move(r.ingredients, i, -1) })} />
            <IconButton t={t} icon="chevron-down" label="Move down" size={18} onPress={() => set({ ingredients: move(r.ingredients, i, 1) })} />
            <IconButton t={t} icon="trash-outline" label={`Remove ${ing.name}`} size={18} color={t.error} onPress={() => set({ ingredients: r.ingredients.filter((x) => x.id !== ing.id) })} />
          </View>
        ))}
        <View style={styles.buttons}>
          <Button t={t} kind="secondary" icon="add" label="Add ingredient" onPress={() => setEditingIng(blankIngredient())} style={{ flex: 1 }} />
          <Button t={t} kind="ghost" icon="list-outline" label="Paste a list" onPress={() => setPaste('ingredients')} />
        </View>

        <SectionTitle t={t}>Instructions ({r.steps.length})</SectionTitle>
        {r.steps.map((s, i) => (
          <View key={s.id} style={[styles.item, { backgroundColor: t.card, borderColor: t.border }]}>
            <Text style={[styles.num, { color: t.accent }]}>{i + 1}</Text>
            <Pressable style={{ flex: 1 }} onPress={() => setEditingStep(s)} accessibilityRole="button" accessibilityLabel={`Edit step ${i + 1}`}>
              <Text style={{ color: t.text, fontSize: 15, lineHeight: 21 }}>{s.text}</Text>
            </Pressable>
            <IconButton t={t} icon="chevron-up" label="Move up" size={18} onPress={() => set({ steps: move(r.steps, i, -1) })} />
            <IconButton t={t} icon="chevron-down" label="Move down" size={18} onPress={() => set({ steps: move(r.steps, i, 1) })} />
            <IconButton t={t} icon="trash-outline" label={`Remove step ${i + 1}`} size={18} color={t.error} onPress={() => set({ steps: r.steps.filter((x) => x.id !== s.id) })} />
          </View>
        ))}
        <View style={[styles.addStep, { backgroundColor: t.inputBg }]}>
          <TextInput
            value={newStep}
            onChangeText={setNewStep}
            placeholder={`Step ${r.steps.length + 1}…`}
            placeholderTextColor={t.faint}
            style={{ flex: 1, color: t.text, fontSize: 16, paddingVertical: 10 }}
            multiline
            accessibilityLabel="New step"
          />
          <IconButton t={t} icon="add-circle" label="Add step" color={t.accent} size={30} onPress={addStep} />
        </View>
        <Button t={t} kind="ghost" icon="list-outline" label="Paste steps" onPress={() => setPaste('steps')} style={{ alignSelf: 'flex-start' }} />

        <SectionTitle t={t}>Additional notes</SectionTitle>
        <Field t={t} value={r.notes} onChangeText={(notes) => set({ notes })} multiline placeholder="Tips, substitutions, what to serve it with…" />
      </ScrollView>

      <IngredientSheet
        t={t}
        ingredient={editingIng}
        onClose={() => setEditingIng(null)}
        onSave={(ing) => {
          const exists = r.ingredients.some((x) => x.id === ing.id);
          set({ ingredients: exists ? r.ingredients.map((x) => (x.id === ing.id ? ing : x)) : [...r.ingredients, ing] });
          setEditingIng(null);
        }}
      />
      <StepSheet
        t={t}
        step={editingStep}
        onClose={() => setEditingStep(null)}
        onSave={(s) => {
          set({ steps: r.steps.map((x) => (x.id === s.id ? s : x)) });
          setEditingStep(null);
        }}
      />
      <PasteSheet t={t} mode={paste} onClose={() => setPaste(null)} onSubmit={onPasted} />
    </View>
  );
}

const blankIngredient = (): Ingredient => ({ id: newId(), qty: null, unit: null, name: '', note: null, optional: false, group: null });

/** Add/edit one ingredient with separate amount, unit, name and note. */
function IngredientSheet({ t, ingredient, onClose, onSave }: { t: Theme; ingredient: Ingredient | null; onClose: () => void; onSave: (i: Ingredient) => void }) {
  return (
    <Sheet t={t} visible={!!ingredient} onClose={onClose} title={ingredient?.name ? 'Edit ingredient' : 'Add ingredient'}>
      {ingredient && <IngredientForm key={ingredient.id} t={t} initial={ingredient} onSave={onSave} />}
    </Sheet>
  );
}

function IngredientForm({ t, initial, onSave }: { t: Theme; initial: Ingredient; onSave: (i: Ingredient) => void }) {
  const [quick, setQuick] = useState('');
  const [amount, setAmount] = useState(formatQty(initial.qty));
  const [unit, setUnit] = useState<string | null>(initial.unit);
  const [name, setName] = useState(initial.name);
  const [note, setNote] = useState(initial.note ?? '');
  const [optional, setOptional] = useState(initial.optional);
  const m0 = initial.manual ?? {};
  const [manualOn, setManualOn] = useState(MANUAL_FIELDS.some((f) => m0[f.key] !== undefined));
  const [manual, setManual] = useState<Record<keyof ManualNutrition, string>>({
    kcal: m0.kcal?.toString() ?? '',
    protein: m0.protein?.toString() ?? '',
    carbs: m0.carbs?.toString() ?? '',
    fat: m0.fat?.toString() ?? '',
  });

  const [product, setProduct] = useState<ProductRef | null>(initial.product ?? null);
  const [picking, setPicking] = useState(false);
  const qty = amount.trim() ? matchQty(amount.trim())?.qty ?? null : null;
  const manualValues: ManualNutrition | null = manualOn ? parseManual(manual) : null;
  const draft: Ingredient = { ...initial, qty, unit, name: name.trim(), note: note.trim() || null, optional, manual: manualValues, product };
  const fromProduct = product ? productNutrition(draft, product) : null;
  const nut = fromProduct ?? estimateNutrition(draft);
  const used = resolveNutrition(draft);
  const units = unit && !COMMON_UNITS.includes(unit) ? [...COMMON_UNITS, unit] : COMMON_UNITS;

  // Typing a whole line ("2 Tbsp honey, warmed") fills in the fields.
  const onQuick = (text: string) => {
    setQuick(text);
    const p = parseIngredient(text);
    if (!p) return;
    setAmount(formatQty(p.qty));
    setUnit(p.unit);
    setName(p.name);
    setNote(p.note ?? '');
    setOptional(p.optional);
  };

  return (
    <View>
      <Field t={t} label="Type it in one line (optional)" value={quick} onChangeText={onQuick} placeholder="e.g. 2 Tbsp honey (adjust to taste)" autoFocus={!initial.name} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ width: 110 }}>
          <Field t={t} label="Amount" value={amount} onChangeText={setAmount} placeholder="1–1½" keyboardType="default" />
        </View>
        <View style={{ flex: 1 }}>
          <Field t={t} label="Ingredient" value={name} onChangeText={setName} placeholder="e.g. honey" />
        </View>
      </View>
      <Text style={[styles.label, { color: t.muted }]}>UNIT</Text>
      <View style={styles.chips}>
        <Chip t={t} label="none" on={unit === null} onPress={() => setUnit(null)} />
        {units.map((u) => (
          <Chip key={u} t={t} label={unitLabel(u, 2)} on={unit === u} onPress={() => setUnit(u)} />
        ))}
      </View>
      <Field t={t} label="Note" value={note} onChangeText={setNote} placeholder="e.g. minced, to taste" />
      <View style={styles.row}>
        <Text style={{ color: t.text, flex: 1 }}>Optional ingredient</Text>
        <Switch value={optional} onValueChange={setOptional} trackColor={{ true: t.accent }} />
      </View>
      <Text style={[styles.label, { color: t.muted, marginTop: 6 }]}>NUTRITION</Text>
      {product ? (
        <View style={[styles.product, { backgroundColor: t.accentSoft }]}>
          <Text style={{ fontSize: 18 }}>📦</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '700' }} numberOfLines={2}>
              {product.name}
              {product.brand ? <Text style={{ color: t.muted, fontWeight: '400' }}> · {product.brand}</Text> : null}
            </Text>
            <Text style={{ color: fromProduct ? t.text : t.error, fontSize: 12.5 }}>
              {fromProduct
                ? `From the label: ${formatCalories(fromProduct.kcal)} kcal · P ${formatGrams(fromProduct.protein)} · C ${formatGrams(fromProduct.carbs)} · F ${formatGrams(fromProduct.fat)} g`
                : !qty
                  ? 'Add an amount to count it.'
                  : `Can't tell how much one ${unit ? unitLabel(unit, 1) : 'item'} of this weighs. Use g, oz, ml or cups, or can/package/serving.`}
            </Text>
            <Text style={{ color: t.muted, fontSize: 11.5 }}>Your usual product, used for estimates. You can scan the exact one each time you cook.</Text>
          </View>
          <View style={{ gap: 4 }}>
            <IconButton t={t} icon="swap-horizontal" size={18} label="Change product" onPress={() => setPicking(true)} />
            <IconButton t={t} icon="close" size={18} label="Remove product" onPress={() => setProduct(null)} />
          </View>
        </View>
      ) : (
        !picking && <Button t={t} kind="secondary" icon="barcode-outline" label="Scan the product you use" onPress={() => setPicking(true)} style={{ marginBottom: 10 }} />
      )}
      {picking && (
        <ProductPicker
          hint="Scan the package of the brand you usually buy. Its label will be used for this ingredient."
          onCancel={() => setPicking(false)}
          onPick={(p) => {
            setProduct(toRef(p));
            setPicking(false);
          }}
        />
      )}
      <View style={[styles.row, { marginBottom: 4 }]}>
        <Ionicons name="flash-outline" size={16} color={t.muted} />
        <Text style={{ color: t.muted, flex: 1 }}>
          {fromProduct
            ? 'Using the scanned label (your own values below override it)'
            : nut
            ? `Auto: ≈ ${formatCalories(nut.kcal)} kcal · P ${formatGrams(nut.protein)} · C ${formatGrams(nut.carbs)} · F ${formatGrams(nut.fat)} g`
            : !name
              ? 'Calories and macros are estimated automatically'
              : !qty
                ? 'Auto: needs an amount'
                : 'Auto: not recognised; enter values below to count it'}
        </Text>
      </View>
      <View style={styles.row}>
        <Text style={{ color: t.text, flex: 1 }}>Enter my own values</Text>
        <Switch value={manualOn} onValueChange={setManualOn} trackColor={{ true: t.accent }} />
      </View>
      {manualOn && (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {MANUAL_FIELDS.map((f) => (
              <View key={f.key} style={{ flex: 1 }}>
                <Field
                  t={t}
                  label={f.label}
                  value={manual[f.key]}
                  onChangeText={(v) => setManual((m) => ({ ...m, [f.key]: v }))}
                  placeholder={nut ? (f.key === 'kcal' ? formatCalories(nut.kcal) : formatGrams(nut[f.key])) : '–'}
                  keyboardType="decimal-pad"
                  accessibilityLabel={`${f.label} (manual)`}
                />
              </View>
            ))}
          </View>
          <Text style={{ color: t.muted, fontSize: 12, marginTop: -4, marginBottom: 8 }}>
            For the amount above. Leave a box empty to keep the automatic value{nut ? '' : ' (0 if unknown)'}; empty calories are worked out from the macros.
          </Text>
        </>
      )}
      {manualOn && used && (
        <View style={[styles.row, { marginBottom: 12 }]}>
          <Ionicons name="create-outline" size={16} color={t.accent} />
          <Text style={{ color: t.text, flex: 1 }}>
            Using: {formatCalories(used.n.kcal)} kcal · P {formatGrams(used.n.protein)} · C {formatGrams(used.n.carbs)} · F {formatGrams(used.n.fat)} g
          </Text>
        </View>
      )}
      <View style={{ height: 8 }} />
      <Button t={t} label="Save ingredient" disabled={!name.trim()} onPress={() => onSave(draft)} />
    </View>
  );
}

const MANUAL_FIELDS = [
  { key: 'kcal', label: 'kcal' },
  { key: 'protein', label: 'Protein g' },
  { key: 'carbs', label: 'Carbs g' },
  { key: 'fat', label: 'Fat g' },
] as const;

function StepSheet({ t, step, onClose, onSave }: { t: Theme; step: Step | null; onClose: () => void; onSave: (s: Step) => void }) {
  return (
    <Sheet t={t} visible={!!step} onClose={onClose} title="Edit step">
      {step && <StepForm key={step.id} t={t} step={step} onSave={onSave} />}
    </Sheet>
  );
}

function StepForm({ t, step, onSave }: { t: Theme; step: Step; onSave: (s: Step) => void }) {
  const [text, setText] = useState(step.text);
  return (
    <View>
      <Field t={t} value={text} onChangeText={setText} multiline autoFocus />
      <Button t={t} label="Save step" disabled={!text.trim()} onPress={() => onSave({ ...step, text: text.trim() })} />
    </View>
  );
}

const PASTE_COPY: Record<PasteMode, { title: string; hint: string; placeholder: string }> = {
  recipe: {
    title: 'Paste a recipe',
    hint: 'Put the name first. Headings like “Ingredients”, “Instructions” and “Notes” split it up. Or skip this and fill it in by hand.',
    placeholder: 'Gochujang Marinade\nA bold, savory-spicy marinade…\nIngredients\n3–4 Tbsp gochujang paste\n…\nInstructions\nWhisk everything together…',
  },
  ingredients: { title: 'Paste ingredients', hint: 'One ingredient per line.', placeholder: '3–4 Tbsp gochujang paste\n2 Tbsp honey or maple syrup\n4 garlic cloves, minced' },
  steps: { title: 'Paste instructions', hint: 'One step per line; numbers and bullets are removed.', placeholder: '1. Whisk everything together.\n2. Add the chicken and coat.' },
};

function PasteSheet({ t, mode, onClose, onSubmit }: { t: Theme; mode: PasteMode | null; onClose: () => void; onSubmit: (m: PasteMode, text: string) => void }) {
  return (
    <Sheet t={t} visible={!!mode} onClose={onClose} title={mode ? PASTE_COPY[mode].title : ''}>
      {mode && <PasteForm key={mode} t={t} mode={mode} onSubmit={onSubmit} />}
    </Sheet>
  );
}

function PasteForm({ t, mode, onSubmit }: { t: Theme; mode: PasteMode; onSubmit: (m: PasteMode, text: string) => void }) {
  const [text, setText] = useState('');
  const preview =
    mode === 'ingredients' ? `${parseIngredientList(text).length} ingredients` : mode === 'steps' ? `${parseSteps(text).length} steps` : (() => {
      const p = parseRecipe(text);
      return p.name ? `“${p.name}” · ${p.ingredients.length} ingredients · ${p.steps.length} steps` : '';
    })();
  return (
    <View>
      <Text style={[styles.hint, { color: t.muted, marginTop: 0 }]}>{PASTE_COPY[mode].hint}</Text>
      <Field t={t} value={text} onChangeText={setText} multiline placeholder={PASTE_COPY[mode].placeholder} style={{ minHeight: 200 }} autoFocus />
      {!!text.trim() && <Text style={{ color: t.muted, marginBottom: 10 }}>Found: {preview}</Text>}
      <Button t={t} label="Add" disabled={!text.trim()} onPress={() => onSubmit(mode, text)} />
    </View>
  );
}

const styles = StyleSheet.create({
  product: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 12, padding: 10, marginBottom: 10 },
  photo: { marginBottom: 16, marginTop: 14 },
  photoBadge: { position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 6 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '700' },
  hint: { fontSize: 13, marginTop: 8, marginBottom: 16, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingLeft: 12, paddingRight: 4, paddingVertical: 8, marginBottom: 6 },
  num: { fontWeight: '800', width: 20 },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 4 },
  addStep: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, paddingLeft: 12, paddingRight: 4, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 14 },
});
