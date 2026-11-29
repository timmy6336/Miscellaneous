import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, DatePickerSheet, IconButton, SectionTitle, Stepper } from '../components/ui';
import { relative, shortDate } from '../dates';
import { estimateCalories, formatCalories, recipeCalories } from '../nutrition';
import { lastMade, markMade, nextPlanned, plan, unmarkMade, unplan } from '../recipes';
import { Theme } from '../theme';
import { Ingredient, Recipe } from '../types';
import { formatQty, unitLabel } from '../units';

export function RecipeDetail({
  t,
  recipe: r,
  today,
  onBack,
  onEdit,
  onDelete,
  onChange,
}: {
  t: Theme;
  recipe: Recipe;
  today: string;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onChange: (r: Recipe) => void;
}) {
  const insets = useSafeAreaInsets();
  const [servings, setServings] = useState(r.servings);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [picker, setPicker] = useState<null | 'made' | 'plan'>(null);
  const scale = servings / Math.max(1, r.servings);
  const cal = useMemo(() => recipeCalories(r.ingredients, r.servings), [r.ingredients, r.servings]);
  const last = lastMade(r);
  const next = nextPlanned(r, today);
  const upcoming = r.planned.filter((d) => d >= today);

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

  const confirmDelete = () =>
    Alert.alert('Delete recipe?', `“${r.name}” and its history will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: onDelete },
    ]);

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <IconButton t={t} icon="arrow-back" label="Back" onPress={onBack} color={t.text} />
        <View style={{ flex: 1 }} />
        <IconButton t={t} icon="create-outline" label="Edit recipe" onPress={onEdit} color={t.text} />
        <IconButton t={t} icon="trash-outline" label="Delete recipe" onPress={confirmDelete} color={t.error} />
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 110 }}>
        <Text style={[styles.title, { color: t.text }]}>{r.name || 'Untitled recipe'}</Text>
        {!!r.description && <Text style={[styles.desc, { color: t.muted }]}>{r.description}</Text>}
        {!!r.yieldNote && (
          <View style={[styles.pill, { backgroundColor: t.accentSoft }]}>
            <Ionicons name="restaurant-outline" size={14} color={t.accent} />
            <Text style={{ color: t.accent, fontWeight: '600', flexShrink: 1 }}>{r.yieldNote}</Text>
          </View>
        )}

        {/* Made / planned at a glance */}
        <View style={[styles.stats, { borderColor: t.border }]}>
          <Stat t={t} label="Last made" value={last ? relative(last, today) : 'Never'} sub={last ? shortDate(last, today) : undefined} color={t.made} />
          <Stat t={t} label="Times made" value={String(r.made.length)} color={t.text} />
          <Stat t={t} label="Next planned" value={next ? relative(next, today) : '—'} sub={next ? shortDate(next, today) : undefined} color={t.planned} />
        </View>

        {/* Calories */}
        <View style={[styles.calCard, { backgroundColor: t.card, borderColor: t.border }]}>
          <Ionicons name="flame-outline" size={22} color={t.accent} />
          <View style={{ flex: 1 }}>
            {cal.counted > 0 ? (
              <>
                <Text style={[styles.calMain, { color: t.text }]}>
                  ≈ {formatCalories(cal.perServing)} kcal per serving
                </Text>
                <Text style={{ color: t.muted, fontSize: 13 }}>
                  {formatCalories(cal.total)} kcal total for {r.servings} serving{r.servings === 1 ? '' : 's'}
                  {cal.optional.max > 0 ? ` · optional extras add ${formatCalories(cal.optional)}` : ''}
                </Text>
                {cal.unknown.length > 0 && (
                  <Text style={{ color: t.faint, fontSize: 12, marginTop: 2 }}>Not counted (unknown): {cal.unknown.join(', ')}</Text>
                )}
              </>
            ) : (
              <Text style={{ color: t.muted }}>Add ingredients with amounts to see a calorie estimate.</Text>
            )}
          </View>
        </View>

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
        {scale !== 1 && (
          <Pressable onPress={() => setServings(r.servings)}>
            <Text style={{ color: t.accent, fontSize: 13, marginBottom: 6 }}>
              Amounts scaled from {r.servings} servings · tap to reset
            </Text>
          </Pressable>
        )}
        {r.ingredients.length === 0 && <Text style={{ color: t.faint }}>No ingredients yet.</Text>}
        {groups.map((g, gi) => (
          <View key={gi}>
            {g.name && <Text style={[styles.group, { color: t.text }]}>{g.name}</Text>}
            {g.items.map((ing) => {
              const done = ticked.has(ing.id);
              const kcal = estimateCalories(ing);
              const amount = [formatQty(ing.qty, scale), unitLabel(ing.unit, (ing.qty?.max ?? 1) * scale)].filter(Boolean).join(' ');
              return (
                <Pressable key={ing.id} onPress={() => toggle(ing.id)} style={styles.ingRow} accessibilityRole="checkbox" accessibilityState={{ checked: done }}>
                  <Ionicons name={done ? 'checkbox' : 'square-outline'} size={22} color={done ? t.made : t.faint} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.ingText, { color: done ? t.faint : t.text, textDecorationLine: done ? 'line-through' : 'none' }]}>
                      {!!amount && <Text style={{ fontWeight: '700' }}>{amount} </Text>}
                      {ing.name}
                      {ing.optional && <Text style={{ color: t.accent, fontSize: 12 }}>  optional</Text>}
                    </Text>
                    {!!ing.note && <Text style={{ color: t.muted, fontSize: 13 }}>{ing.note}</Text>}
                  </View>
                  {kcal && <Text style={{ color: t.faint, fontSize: 12 }}>{formatCalories(kcal, scale)} kcal</Text>}
                </Pressable>
              );
            })}
          </View>
        ))}

        <SectionTitle t={t}>Instructions</SectionTitle>
        {r.steps.length === 0 && <Text style={{ color: t.faint }}>No steps yet.</Text>}
        {r.steps.map((s, i) => {
          const done = ticked.has(s.id);
          return (
            <Pressable key={s.id} onPress={() => toggle(s.id)} style={styles.stepRow} accessibilityRole="checkbox" accessibilityState={{ checked: done }}>
              <View style={[styles.stepNum, { backgroundColor: done ? t.made : t.accentSoft }]}>
                {done ? <Ionicons name="checkmark" size={16} color="#fff" /> : <Text style={{ color: t.accent, fontWeight: '700' }}>{i + 1}</Text>}
              </View>
              <Text style={[styles.stepText, { color: done ? t.faint : t.text }]}>{s.text}</Text>
            </Pressable>
          );
        })}

        {!!r.notes && (
          <>
            <SectionTitle t={t}>Notes</SectionTitle>
            <Text style={[styles.notes, { color: t.text, backgroundColor: t.card, borderColor: t.border }]}>{r.notes}</Text>
          </>
        )}

        <SectionTitle t={t} right={<Button t={t} kind="ghost" icon="add" label="Log a day" onPress={() => setPicker('made')} />}>
          History
        </SectionTitle>
        {upcoming.map((d) => (
          <DateRow key={'p' + d} t={t} icon="calendar" color={t.planned} text={`Planned · ${shortDate(d, today)} (${relative(d, today)})`} onRemove={() => onChange(unplan(r, d))} />
        ))}
        {r.made.length === 0 && upcoming.length === 0 && <Text style={{ color: t.faint }}>Not made yet.</Text>}
        {r.made.map((d) => (
          <DateRow key={'m' + d} t={t} icon="checkmark-circle" color={t.made} text={`Made · ${shortDate(d, today)} (${relative(d, today)})`} onRemove={() => onChange(unmarkMade(r, d))} />
        ))}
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
    </View>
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
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 6 },
  title: { fontSize: 26, fontWeight: '800', lineHeight: 32 },
  desc: { fontSize: 15, lineHeight: 21, marginTop: 6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6, marginTop: 10 },
  stats: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 12, marginTop: 16 },
  calCard: { flexDirection: 'row', gap: 12, alignItems: 'center', borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, marginTop: 14 },
  calMain: { fontSize: 16, fontWeight: '700' },
  group: { fontSize: 15, fontWeight: '700', marginTop: 10, marginBottom: 4 },
  ingRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 7 },
  ingText: { fontSize: 16, lineHeight: 22 },
  stepRow: { flexDirection: 'row', gap: 12, paddingVertical: 8, alignItems: 'flex-start' },
  stepNum: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  stepText: { flex: 1, fontSize: 16, lineHeight: 23 },
  notes: { fontSize: 15, lineHeight: 22, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  actions: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
});
