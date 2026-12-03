// Today: calories and macros eaten against goals, the day's meals, and the last 7 days.

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatWeight } from '../body';
import { dailyTips } from '../coach';
import { LogSheet } from '../components/LogSheet';
import { WeightSheet } from '../components/WeightSheet';
import { TipCard } from './ProgressScreen';
import { IconButton } from '../components/ui';
import { Bar, Cover, Ring } from '../components/visual';
import { addDays, fromKey, relative, shortDate } from '../dates';
import { averageOfLogged, dayTotals, mealForTime, MEALS, recipeServingMacros, streak, weekSummary } from '../log';
import { useStore } from '../store';
import { shadow, Theme } from '../theme';
import { Meal } from '../types';

const r0 = (n: number) => Math.round(n);
const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function TodayScreen({ onOpenRecipe, onSettings, onProfile }: { onOpenRecipe: (id: string) => void; onSettings: () => void; onProfile: () => void }) {
  const { t, today, log, recipes, removeLog, goals, profile, weights, workouts, kcalGoalFor, settings, removeWorkout } = useStore();
  const [weighing, setWeighing] = useState(false);
  const [date, setDate] = useState(today);
  const [logging, setLogging] = useState<{ meal: Meal; recipeId?: string } | null>(null);
  const totals = useMemo(() => dayTotals(log, date), [log, date]);
  const week = useMemo(() => weekSummary(log, date), [log, date]);
  const avg = useMemo(() => averageOfLogged(week), [week]);
  const days = useMemo(() => streak(log, today), [log, today]);
  const entries = log.filter((e) => e.date === date);
  const planned = recipes.filter((r) => r.planned.includes(date) || r.made.includes(date)).filter((r) => !entries.some((e) => e.recipeId === r.id));
  const kcalGoal = kcalGoalFor(date);
  const dayWorkouts = workouts.filter((w) => w.date === date);
  const left = kcalGoal - totals.kcal;
  const maxBar = Math.max(goals.kcal * 1.15, ...week.map((d) => d.totals.kcal));
  const tips = date === today ? dailyTips({ totals, goals, profile, recipes, hour: new Date().getHours() }).slice(0, 2) : [];
  const weighIn = weights.find((w) => w.date === date);

  const remove = (id: string, name: string) =>
    Alert.alert('Remove from log?', name, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => removeLog(id) },
    ]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.h1, { color: t.text }]}>{date === today ? 'Today' : relative(date, today).replace(/^./, (c) => c.toUpperCase())}</Text>
            <Text style={{ color: t.muted }}>{fromKey(date).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
          </View>
          <IconButton t={t} icon="chevron-back" label="Previous day" color={t.text} onPress={() => setDate(addDays(date, -1))} />
          <IconButton t={t} icon="chevron-forward" label="Next day" color={date >= today ? t.faint : t.text} onPress={() => date < today && setDate(addDays(date, 1))} />
          <IconButton t={t} icon="settings-outline" label="Settings" color={t.text} onPress={onSettings} />
        </View>

        {/* Calories ring + macro bars */}
        <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
            <Ring t={t} size={128} stroke={12} value={totals.kcal} goal={kcalGoal} color={t.accent}>
              <Text style={{ color: t.text, fontSize: 26, fontWeight: '800' }}>{r0(totals.kcal)}</Text>
              <Text style={{ color: t.muted, fontSize: 12 }}>of {kcalGoal} kcal</Text>
            </Ring>
            <View style={{ flex: 1, gap: 10 }}>
              <Text style={{ color: left >= 0 ? t.made : t.error, fontWeight: '700', fontSize: 15 }}>
                {left >= 0 ? `${r0(left)} kcal left` : `${r0(-left)} kcal over`}
              </Text>
              <MacroBar t={t} label="Protein" value={totals.protein} goal={goals.protein} color={t.protein} />
              <MacroBar t={t} label="Carbs" value={totals.carbs} goal={goals.carbs} color={t.carbs} />
              <MacroBar t={t} label="Fat" value={totals.fat} goal={goals.fat} color={t.fat} />
            </View>
          </View>
        </View>

        {/* Workouts sent from Rep Log */}
        {dayWorkouts.map((w) => (
          <Pressable
            key={w.id}
            onLongPress={() => Alert.alert('Remove this workout?', w.name, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => removeWorkout(w.id) }])}
            style={[styles.weightRow, { backgroundColor: t.card }, shadow(t)]}
          >
            <Text style={{ fontSize: 20 }}>🏋️</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontWeight: '600' }}>
                {w.name}
                {w.minutes ? ` · ${w.minutes} min` : ''}
              </Text>
              <Text style={{ color: t.muted, fontSize: 12.5 }}>
                ~{w.kcal} kcal burned{settings.exerciseCredit ? ` · +${Math.round(w.kcal * settings.exerciseCredit)} added to your goal` : ' · already counted in your activity level'}
              </Text>
            </View>
          </Pressable>
        ))}

        {/* Weight + profile prompt */}
        {profile ? (
          <Pressable onPress={() => setWeighing(true)} style={[styles.weightRow, { backgroundColor: t.card }, shadow(t)]}>
            <Text style={{ fontSize: 20 }}>⚖️</Text>
            <Text style={{ color: t.text, fontWeight: '600', flex: 1 }}>{weighIn ? `Weighed ${formatWeight(weighIn.kg, profile.units)}` : date === today ? 'Log today’s weight' : 'Log weight for this day'}</Text>
            <Ionicons name={weighIn ? 'create-outline' : 'add-circle'} size={22} color={t.accent} />
          </Pressable>
        ) : (
          <Pressable onPress={onProfile} style={[styles.weightRow, { backgroundColor: t.accentSoft }]}>
            <Text style={{ fontSize: 20 }}>🎯</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontWeight: '700' }}>Get goals made for you</Text>
              <Text style={{ color: t.muted, fontSize: 12.5 }}>Set up your profile: lose, cut, maintain, recomp or bulk</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={t.accent} />
          </Pressable>
        )}

        {tips.map((tip) => (
          <TipCard key={tip.id} t={t} tip={tip} />
        ))}

        {/* Planned / made today, one tap to log */}
        {planned.length > 0 && (
          <View style={{ marginTop: 18 }}>
            <Text style={[styles.section, { color: t.muted }]}>{date === today ? 'On the menu today' : 'On the menu'}</Text>
            {planned.map((r) => {
              const m = recipeServingMacros(r);
              return (
                <Pressable key={r.id} onPress={() => setLogging({ meal: mealForTime(new Date()), recipeId: r.id })} style={[styles.suggest, { backgroundColor: t.plannedSoft }]}>
                  <Cover recipe={r} size={38} radius={10} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: t.text, fontWeight: '600' }} numberOfLines={1}>
                      {r.name}
                    </Text>
                    <Text style={{ color: t.muted, fontSize: 12.5 }}>{r0(m.kcal)} kcal per serving</Text>
                  </View>
                  <Text style={{ color: t.planned, fontWeight: '700' }}>Log</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {/* Meals */}
        {MEALS.map((meal) => {
          const items = entries.filter((e) => e.meal === meal.key);
          const kcal = items.reduce((a, e) => a + e.macros.kcal, 0);
          return (
            <View key={meal.key} style={[styles.card, { backgroundColor: t.card, marginTop: 14 }, shadow(t)]}>
              <View style={styles.mealHead}>
                <Text style={{ fontSize: 20 }}>{meal.emoji}</Text>
                <Text style={{ color: t.text, fontSize: 17, fontWeight: '700', flex: 1 }}>{meal.label}</Text>
                {kcal > 0 && <Text style={{ color: t.muted, fontWeight: '600' }}>{r0(kcal)} kcal</Text>}
                <Pressable onPress={() => setLogging({ meal: meal.key })} hitSlop={8} style={[styles.addBtn, { backgroundColor: t.accentSoft }]} accessibilityLabel={`Add to ${meal.label}`}>
                  <Ionicons name="add" size={20} color={t.accent} />
                </Pressable>
              </View>
              {items.map((e) => (
                <Pressable
                  key={e.id}
                  onPress={() => (e.recipeId && recipes.some((r) => r.id === e.recipeId) ? onOpenRecipe(e.recipeId) : undefined)}
                  onLongPress={() => remove(e.id, e.name)}
                  style={[styles.entry, { borderColor: t.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: t.text, fontWeight: '500' }} numberOfLines={1}>
                      {e.name}
                    </Text>
                    <Text style={{ color: t.muted, fontSize: 12.5 }}>
                      {e.servings ? `${e.servings} serving${e.servings === 1 ? '' : 's'} · ` : e.detail && e.detail.toLowerCase() !== e.name.toLowerCase() ? `${e.detail} · ` : ''}P {r0(e.macros.protein)} · C {r0(e.macros.carbs)} · F {r0(e.macros.fat)}
                    </Text>
                  </View>
                  <Text style={{ color: t.text, fontWeight: '600' }}>{r0(e.macros.kcal)}</Text>
                  <IconButton t={t} icon="close" size={16} label={`Remove ${e.name}`} onPress={() => remove(e.id, e.name)} />
                </Pressable>
              ))}
            </View>
          );
        })}

        {/* Week */}
        <View style={[styles.card, { backgroundColor: t.card, marginTop: 14 }, shadow(t)]}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text style={{ color: t.text, fontSize: 17, fontWeight: '700' }}>Last 7 days</Text>
            {days > 0 && (
              <Text style={{ color: t.accent, fontWeight: '700' }}>
                🔥 {days}-day streak
              </Text>
            )}
          </View>
          <View style={styles.chart}>
            <View style={[styles.goalLine, { bottom: 18 + (goals.kcal / maxBar) * 110, borderColor: t.faint }]} />
            {week.map((d) => {
              const h = (d.totals.kcal / maxBar) * 110;
              const sel = d.date === date;
              const over = d.totals.kcal > goals.kcal * 1.05;
              return (
                <Pressable key={d.date} onPress={() => setDate(d.date)} style={styles.barCol} accessibilityLabel={`${shortDate(d.date, today)}: ${r0(d.totals.kcal)} kcal`}>
                  <View style={{ height: 110, justifyContent: 'flex-end' }}>
                    <View style={{ height: Math.max(d.entries ? 4 : 0, h), width: 22, borderRadius: 7, backgroundColor: over ? t.error : sel ? t.accent : t.accentSoft }} />
                  </View>
                  <Text style={{ color: sel ? t.accent : t.muted, fontSize: 12, fontWeight: sel ? '800' : '500', marginTop: 4 }}>{DOW[fromKey(d.date).getDay()]}</Text>
                </Pressable>
              );
            })}
          </View>
          {avg ? (
            <Text style={{ color: t.muted, fontSize: 13 }}>
              Average on days logged: <Text style={{ color: t.text, fontWeight: '700' }}>{r0(avg.kcal)} kcal</Text> · P {r0(avg.protein)} · C {r0(avg.carbs)} · F {r0(avg.fat)} g
            </Text>
          ) : (
            <Text style={{ color: t.muted, fontSize: 13 }}>Log what you eat to see your week. The dashed line is your daily goal.</Text>
          )}
        </View>
      </ScrollView>

      <Pressable onPress={() => setLogging({ meal: mealForTime(new Date()) })} style={[styles.fab, { backgroundColor: t.accent }, shadow(t, 3)]} accessibilityRole="button" accessibilityLabel="Log food">
        <Ionicons name="add" size={26} color="#fff" />
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>Log food</Text>
      </Pressable>

      <WeightSheet visible={weighing} onClose={() => setWeighing(false)} date={date} />
      <LogSheet
        visible={!!logging}
        onClose={() => setLogging(null)}
        date={date}
        meal={logging?.meal ?? 'snack'}
        recipe={logging?.recipeId ? recipes.find((r) => r.id === logging.recipeId) : null}
      />
    </View>
  );
}

function MacroBar({ t, label, value, goal, color }: { t: Theme; label: string; value: number; goal: number; color: string }) {
  return (
    <View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 }}>
        <Text style={{ color: t.text, fontSize: 13, fontWeight: '600' }}>{label}</Text>
        <Text style={{ color: t.muted, fontSize: 12.5 }}>
          {r0(value)} / {goal} g
        </Text>
      </View>
      <Bar t={t} value={value} goal={goal} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 8, paddingBottom: 14 },
  h1: { fontSize: 30, fontWeight: '800' },
  card: { borderRadius: 20, padding: 16 },
  weightRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, marginTop: 12 },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 8 },
  suggest: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, padding: 10, marginBottom: 8 },
  mealHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  addBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth, marginTop: 8 },
  chart: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, marginBottom: 10, height: 132, position: 'relative' },
  goalLine: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed' },
  barCol: { alignItems: 'center', flex: 1 },
  fab: { position: 'absolute', right: 18, bottom: 22, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, height: 54, borderRadius: 27 },
});
