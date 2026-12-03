import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LogSheet } from '../components/LogSheet';
import { NutritionCard } from '../components/NutritionCard';
import { Button, DatePickerSheet, IconButton, SectionTitle, Sheet, Stepper } from '../components/ui';
import { Cover, Pill, Segmented, Stars } from '../components/visual';
import { convertAmount, findTimers } from '../cooking';
import { relative, shortDate } from '../dates';
import { mealForTime } from '../log';
import { formatCalories, resolveNutrition } from '../nutrition';
import { choosePhoto, deletePhoto } from '../photos';
import { currentBatch, duplicateRecipe, formatMinutes, lastMade, markMade, nextPlanned, plan, recipeToText, removeBatch, unmarkMade, unplan } from '../recipes';
import { addIngredients } from '../shopping';
import { useStore } from '../store';
import { shadow, Theme } from '../theme';
import { Ingredient, Recipe } from '../types';
import { formatQty, unitLabel } from '../units';
import { CookMode } from './CookMode';

export function RecipeDetail({ recipe: r, onBack, onEdit, onOpen, onBatch }: { recipe: Recipe; onBack: () => void; onEdit: () => void; onOpen: (id: string) => void; onBatch: () => void }) {
  const { t, today, settings, updateSettings, upsertRecipe: onChange, deleteRecipe, shopping, setShopping } = useStore();
  const insets = useSafeAreaInsets();
  const [servings, setServings] = useState(r.servings);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [picker, setPicker] = useState<null | 'made' | 'plan'>(null);
  const [cooking, setCooking] = useState(false);
  const [logging, setLogging] = useState(false);
  const [menu, setMenu] = useState(false);
  const batch = currentBatch(r, today);
  const [nutSource, setNutSource] = useState<'batch' | 'estimate'>('batch');
  const showBatch = !!batch && nutSource === 'batch';
  const scale = servings / Math.max(1, r.servings);
  const last = lastMade(r);
  const next = nextPlanned(r, today);
  const upcoming = r.planned.filter((d) => d >= today);
  const set = (patch: Partial<Recipe>) => onChange({ ...r, ...patch, updatedAt: Date.now() });

  const toggle = (id: string) =>
    setTicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const groups: { name: string | null; items: Ingredient[] }[] = [];
  for (const ing of r.ingredients) {
    const g = groups[groups.length - 1];
    if (g && g.name === ing.group) g.items.push(ing);
    else groups.push({ name: ing.group, items: [ing] });
  }

  const addToShopping = () => {
    const before = shopping.filter((i) => !i.checked).length;
    const next = addIngredients(shopping, r.ingredients, { scale, source: r.name });
    setShopping(next);
    const added = next.filter((i) => !i.checked).length - before;
    const skipped = r.ingredients.filter((i) => i.optional).length;
    Alert.alert(
      'Added to shopping list',
      `${r.ingredients.length - skipped} ingredients for ${servings} serving${servings === 1 ? '' : 's'}${added < r.ingredients.length - skipped ? ' (some combined with items already on the list)' : ''}.${skipped ? ` ${skipped} optional left off.` : ''}`,
    );
  };

  const confirmDelete = () =>
    Alert.alert('Delete recipe?', `“${r.name}” and its history will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deletePhoto(r.photo);
          deleteRecipe(r.id);
          onBack();
        },
      },
    ]);

  const pillBg = t.inputBg;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}>
        {/* Hero */}
        <View>
          <Cover recipe={r} height={240} radius={0} emojiSize={96} />
          <View style={[styles.heroBar, { top: 8 }]}>
            <HeroButton icon="arrow-back" label="Back" onPress={onBack} />
            <View style={{ flex: 1 }} />
            <HeroButton icon={r.favorite ? 'heart' : 'heart-outline'} label={r.favorite ? 'Remove from favourites' : 'Add to favourites'} onPress={() => set({ favorite: !r.favorite })} color={r.favorite ? '#FF5A5F' : '#fff'} />
            <HeroButton icon="create-outline" label="Edit recipe" onPress={onEdit} />
            <HeroButton icon="ellipsis-horizontal" label="More" onPress={() => setMenu(true)} />
          </View>
        </View>

        <View style={[styles.body, { backgroundColor: t.bg }]}>
          <Text style={[styles.title, { color: t.text }]}>{r.name || 'Untitled recipe'}</Text>
          <View style={styles.rateRow}>
            <Stars t={t} value={r.rating} onChange={(v) => set({ rating: v })} size={22} />
            {!r.rating && <Text style={{ color: t.faint, fontSize: 13 }}>Tap to rate</Text>}
          </View>
          <View style={styles.pills}>
            {r.categories.map((c) => (
              <Pill key={c} text={c} color={t.accent} bg={t.accentSoft} />
            ))}
            {!!r.prepMinutes && <Pill icon="hourglass-outline" text={`Prep ${formatMinutes(r.prepMinutes)}`} color={t.text} bg={pillBg} />}
            {!!r.cookMinutes && <Pill icon="flame-outline" text={`Cook ${formatMinutes(r.cookMinutes)}`} color={t.text} bg={pillBg} />}
            {!!r.yieldNote && <Pill icon="restaurant-outline" text={r.yieldNote} color={t.text} bg={pillBg} />}
          </View>
          {!!r.description && <Text style={[styles.desc, { color: t.muted }]}>{r.description}</Text>}

          {/* Quick actions */}
          <View style={styles.quick}>
            <Quick t={t} icon="play" label="Cook" onPress={() => setCooking(true)} primary />
            {settings.tracking !== false && <Quick t={t} icon="restaurant-outline" label="Log meal" onPress={() => setLogging(true)} />}
            <Quick t={t} icon="barcode-outline" label="Log batch" onPress={onBatch} />
            <Quick t={t} icon="cart-outline" label="Shopping list" onPress={addToShopping} />
            <Quick t={t} icon="share-social-outline" label="Share" onPress={() => Share.share({ message: recipeToText(r), title: r.name })} />
          </View>

          {/* Made / planned at a glance */}
          <View style={[styles.stats, { backgroundColor: t.card }, shadow(t)]}>
            <Stat t={t} label="Last made" value={last ? relative(last, today) : 'Never'} sub={last ? shortDate(last, today) : undefined} color={last ? t.made : t.faint} />
            <View style={[styles.vr, { backgroundColor: t.border }]} />
            <Stat t={t} label="Times made" value={String(r.made.length)} color={t.text} />
            <View style={[styles.vr, { backgroundColor: t.border }]} />
            <Stat t={t} label="Next planned" value={next ? relative(next, today) : '—'} sub={next ? shortDate(next, today) : undefined} color={t.planned} />
          </View>

          <NutritionCard
            t={t}
            ingredients={r.ingredients}
            servings={showBatch ? batch!.servings : r.servings}
            shownServings={showBatch ? batch!.servings : servings}
            products={showBatch ? batch!.products : undefined}
            header={
              batch ? (
                <View style={{ marginBottom: 10 }}>
                  <Segmented
                    t={t}
                    value={nutSource}
                    onChange={setNutSource}
                    options={[
                      { value: 'batch', label: `Batch · ${shortDate(batch.date, today).replace(/^\w+, /, '')}` },
                      { value: 'estimate', label: 'Recipe estimate' },
                    ]}
                  />
                  {showBatch && (
                    <Text style={{ color: t.muted, fontSize: 12, marginTop: 6 }}>
                      Made {relative(batch.date, today)} · {batch.servings} servings · {Object.keys(batch.products).length} ingredient{Object.keys(batch.products).length === 1 ? '' : 's'} scanned. Logging a serving uses this batch.
                    </Text>
                  )}
                </View>
              ) : undefined
            }
          />

          <SectionTitle
            t={t}
            right={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ color: t.muted, fontSize: 13 }}>Servings</Text>
                <Stepper t={t} value={servings} onChange={setServings} />
              </View>
            }
          >
            Ingredients
          </SectionTitle>
          {r.ingredients.some((i) => i.unit && ['cup', 'floz', 'pint', 'quart', 'oz', 'lb', 'ml', 'l', 'g', 'kg'].includes(i.unit)) && (
            <View style={{ marginBottom: 8 }}>
              <Segmented
                t={t}
                value={settings.units}
                onChange={(v) => updateSettings({ units: v })}
                options={[
                  { value: 'original', label: 'As written' },
                  { value: 'us', label: 'US' },
                  { value: 'metric', label: 'Metric' },
                ]}
              />
            </View>
          )}
          {scale !== 1 && (
            <Pressable onPress={() => setServings(r.servings)}>
              <Text style={{ color: t.accent, fontSize: 13, marginBottom: 6 }}>Amounts scaled from {r.servings} servings · tap to reset</Text>
            </Pressable>
          )}
          {r.ingredients.length === 0 && <Text style={{ color: t.faint }}>No ingredients yet.</Text>}
          {groups.map((g, gi) => (
            <View key={gi}>
              {g.name && <Text style={[styles.group, { color: t.text }]}>{g.name}</Text>}
              {g.items.map((ing) => {
                const done = ticked.has(ing.id);
                const nut = resolveNutrition(ing);
                const scaled = ing.qty ? { min: ing.qty.min * scale, max: ing.qty.max * scale } : null;
                const shown = convertAmount(scaled, ing.unit, settings.units);
                const amount = [formatQty(shown.qty), unitLabel(shown.unit, shown.qty?.max ?? 1)].filter(Boolean).join(' ');
                return (
                  <Pressable key={ing.id} onPress={() => toggle(ing.id)} style={styles.ingRow} accessibilityRole="checkbox" accessibilityState={{ checked: done }}>
                    <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={done ? t.made : t.faint} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.ingText, { color: done ? t.faint : t.text, textDecorationLine: done ? 'line-through' : 'none' }]}>
                        {!!amount && <Text style={{ fontWeight: '700' }}>{amount} </Text>}
                        {ing.name}
                        {ing.optional && <Text style={{ color: t.accent, fontSize: 12 }}>  optional</Text>}
                      </Text>
                      {!!ing.note && <Text style={{ color: t.muted, fontSize: 13 }}>{ing.note}</Text>}
                    </View>
                    {nut && (
                      <Text style={{ color: nut.source === 'auto' ? t.faint : t.accent, fontSize: 12 }}>
                        {nut.source === 'auto' ? '' : '✎ '}
                        {formatCalories(nut.n.kcal, scale)} kcal
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}

          <SectionTitle t={t} right={r.steps.length > 0 ? <Button t={t} kind="ghost" icon="play-circle-outline" label="Cook mode" onPress={() => setCooking(true)} /> : undefined}>
            Instructions
          </SectionTitle>
          {r.steps.length === 0 && <Text style={{ color: t.faint }}>No steps yet.</Text>}
          {r.steps.map((s, i) => {
            const done = ticked.has(s.id);
            const timers = findTimers(s.text);
            return (
              <Pressable key={s.id} onPress={() => toggle(s.id)} style={styles.stepRow} accessibilityRole="checkbox" accessibilityState={{ checked: done }}>
                <View style={[styles.stepNum, { backgroundColor: done ? t.made : t.accentSoft }]}>
                  {done ? <Ionicons name="checkmark" size={16} color="#fff" /> : <Text style={{ color: t.accent, fontWeight: '700' }}>{i + 1}</Text>}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.stepText, { color: done ? t.faint : t.text }]}>{s.text}</Text>
                  {timers.length > 0 && !done && (
                    <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 3 }}>
                      <Ionicons name="timer-outline" size={12} color={t.muted} /> {timers.map((x) => x.label).join(', ')} · timer in cook mode
                    </Text>
                  )}
                </View>
              </Pressable>
            );
          })}

          {!!r.notes && (
            <>
              <SectionTitle t={t}>Notes</SectionTitle>
              <Text style={[styles.notes, { color: t.text, backgroundColor: t.card }]}>{r.notes}</Text>
            </>
          )}

          <SectionTitle t={t} right={<Button t={t} kind="ghost" icon="add" label="Log a day" onPress={() => setPicker('made')} />}>
            History
          </SectionTitle>
          {upcoming.map((d) => (
            <DateRow key={'p' + d} t={t} icon="calendar" color={t.planned} text={`Planned · ${shortDate(d, today)} (${relative(d, today)})`} onRemove={() => onChange(unplan(r, d))} />
          ))}
          {r.made.length === 0 && upcoming.length === 0 && <Text style={{ color: t.faint }}>Not made yet.</Text>}
          {r.made.map((d) => {
            const bs = (r.batches ?? []).filter((b) => b.date === d);
            return (
              <View key={'m' + d}>
                <DateRow t={t} icon="checkmark-circle" color={t.made} text={`Made · ${shortDate(d, today)} (${relative(d, today)})`} onRemove={() => onChange(bs.reduce((x, b) => removeBatch(x, b.id), unmarkMade(r, d)))} />
                {bs.map((b) => (
                  <Text key={b.id} style={{ color: t.muted, fontSize: 12.5, marginLeft: 28, marginTop: -2, marginBottom: 4 }}>
                    📦 Batch: {b.servings} servings · {Math.round(b.perServing.kcal)} kcal · P {Math.round(b.perServing.protein)} g per serving
                    {Object.keys(b.products).length ? ` · ${Object.keys(b.products).length} scanned` : ''}
                  </Text>
                ))}
              </View>
            );
          })}
        </View>
      </ScrollView>

      <View style={[styles.actions, { paddingBottom: insets.bottom + 10, backgroundColor: t.bg, borderColor: t.border }]}>
        <Button t={t} kind="secondary" icon="calendar-outline" label="Plan" onPress={() => setPicker('plan')} style={{ flex: 1 }} />
        <Button
          t={t}
          icon="checkmark-circle-outline"
          label={r.made[0] === today ? 'Made today ✓' : 'I made this today'}
          disabled={r.made[0] === today}
          onPress={() => onChange(markMade(r, today))}
          style={{ flex: 2 }}
        />
      </View>

      <DatePickerSheet
        t={t}
        visible={picker !== null}
        title={picker === 'plan' ? 'Plan to make it on…' : 'When did you make it?'}
        confirmLabel={picker === 'plan' ? 'Plan it' : 'Log it'}
        today={today}
        initial={today}
        onClose={() => setPicker(null)}
        onPick={(day) => {
          onChange(picker === 'plan' ? plan(r, day) : markMade(r, day));
          setPicker(null);
        }}
      />

      <CookMode
        recipe={r}
        scale={scale}
        visible={cooking}
        onClose={() => setCooking(false)}
        onFinished={() => {
          setCooking(false);
          Alert.alert('Nice! 🎉', 'Scan the exact products you used so this batch’s nutrition is right?', [
            {
              text: settings.tracking !== false ? 'Just log it' : 'Mark as made',
              onPress: () => {
                onChange(markMade(r, today));
                if (settings.tracking !== false) setLogging(true);
              },
            },
            { text: 'Scan ingredients', onPress: onBatch },
          ]);
        }}
      />

      <LogSheet visible={logging} onClose={() => setLogging(false)} date={today} meal={mealForTime(new Date())} recipe={r} />

      <Sheet t={t} visible={menu} onClose={() => setMenu(false)}>
        <MenuItem
          t={t}
          icon="camera-outline"
          label={r.photo ? 'Change photo' : 'Add a photo'}
          onPress={() => {
            setMenu(false);
            choosePhoto(
              (uri) => {
                deletePhoto(r.photo);
                set({ photo: uri });
              },
              r.photo
                ? () => {
                    deletePhoto(r.photo);
                    set({ photo: null });
                  }
                : undefined,
            );
          }}
        />
        <MenuItem
          t={t}
          icon="copy-outline"
          label="Duplicate"
          onPress={() => {
            setMenu(false);
            const copy = { ...duplicateRecipe(r), photo: null };
            onChange(copy);
            onOpen(copy.id);
          }}
        />
        <MenuItem t={t} icon="share-outline" label="Share as text" onPress={() => (setMenu(false), Share.share({ message: recipeToText(r), title: r.name }))} />
        <MenuItem t={t} icon="trash-outline" label="Delete recipe" color={t.error} onPress={() => (setMenu(false), confirmDelete())} />
      </Sheet>
    </View>
  );
}

function HeroButton({ icon, label, onPress, color = '#fff' }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} accessibilityRole="button" hitSlop={6} style={({ pressed }) => [styles.heroBtn, { opacity: pressed ? 0.6 : 1 }]}>
      <Ionicons name={icon} size={21} color={color} />
    </Pressable>
  );
}

function Quick({ t, icon, label, onPress, primary }: { t: Theme; icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.quickItem, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={[styles.quickIcon, { backgroundColor: primary ? t.accent : t.accentSoft }]}>
        <Ionicons name={icon} size={22} color={primary ? '#fff' : t.accent} />
      </View>
      <Text style={{ color: t.text, fontSize: 12, fontWeight: '600', textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

function MenuItem({ t, icon, label, onPress, color }: { t: Theme; icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.menuItem, { opacity: pressed ? 0.6 : 1 }]} accessibilityRole="button">
      <Ionicons name={icon} size={22} color={color ?? t.text} />
      <Text style={{ color: color ?? t.text, fontSize: 16, fontWeight: '500' }}>{label}</Text>
    </Pressable>
  );
}

function Stat({ t, label, value, sub, color }: { t: Theme; label: string; value: string; sub?: string; color: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ color: t.muted, fontSize: 12 }}>{label}</Text>
      <Text style={{ color, fontSize: 16, fontWeight: '700', marginTop: 2, textAlign: 'center' }}>{value}</Text>
      {sub && <Text style={{ color: t.faint, fontSize: 11 }}>{sub}</Text>}
    </View>
  );
}

function DateRow({ t, icon, color, text, onRemove }: { t: Theme; icon: 'calendar' | 'checkmark-circle'; color: string; text: string; onRemove: () => void }) {
  return (
    <View style={styles.dateRow}>
      <Ionicons name={icon} size={18} color={color} />
      <Text style={{ color: t.text, flex: 1 }}>{text}</Text>
      <IconButton t={t} icon="close" label="Remove" size={18} onPress={onRemove} />
    </View>
  );
}

const styles = StyleSheet.create({
  heroBar: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', gap: 8 },
  heroBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.32)', alignItems: 'center', justifyContent: 'center' },
  body: { marginTop: -22, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 20 },
  title: { fontSize: 26, fontWeight: '800', lineHeight: 32 },
  rateRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  desc: { fontSize: 15, lineHeight: 21, marginTop: 10 },
  quick: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 18 },
  quickItem: { alignItems: 'center', gap: 6, flex: 1 },
  quickIcon: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', alignItems: 'center', borderRadius: 18, paddingVertical: 14, marginTop: 18 },
  vr: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  group: { fontSize: 15, fontWeight: '700', marginTop: 10, marginBottom: 4 },
  ingRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 7 },
  ingText: { fontSize: 16, lineHeight: 22 },
  stepRow: { flexDirection: 'row', gap: 12, paddingVertical: 8, alignItems: 'flex-start' },
  stepNum: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  stepText: { fontSize: 16, lineHeight: 23 },
  notes: { fontSize: 15, lineHeight: 22, borderRadius: 14, padding: 14 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  actions: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
});
