// "Build me a workout": pick focus and length; it's made from what's rested and what's here.

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExercisePicker } from '../components/ExercisePicker';
import { Button, Chip, Field, IconButton, Sheet, Stepper } from '../components/ui';
import { substitutes } from '../equipment';
import { MUSCLE_LABEL } from '../exercises';
import { FOCUS, generateWorkout, Generated, liftMinutes, toRoutine } from '../generator';
import { useStore } from '../store';
import { formatDuration, warmupFor } from '../stretching';
import { GOALS, schemeFor } from '../training';
import { shadow } from '../theme';
import { Exercise, Routine } from '../types';

export function BuildScreen({ onBack, onStart, onEquipment, onOpenExercise }: { onBack: () => void; onStart: (r: Routine, warmup: boolean) => void; onEquipment: () => void; onOpenExercise: (id: string) => void }) {
  const store = useStore();
  const { t, settings, updateSettings, location, profile, library, byId, workouts, routines, today, activities } = store;
  const insets = useSafeAreaInsets();
  const [seed, setSeed] = useState(1);
  const [edits, setEdits] = useState<{ base: string; list: Generated['exercises'] } | null>(null);
  const [picker, setPicker] = useState<null | { index: number | null }>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const count = settings.genCount;
  const focus = settings.genFocus;

  const gen = useMemo(
    () => generateWorkout({ count, focus, location, goal: profile.goal, experience: profile.experience, seed, mixUpDays: settings.mixUpDays, supersets: settings.supersets !== false }, { library, byId, workouts, routines, today, now: Date.now(), activities }),
    [count, focus, location, profile.goal, profile.experience, seed, settings.mixUpDays, settings.supersets, library, byId, workouts, routines, today, activities],
  );
  // Manual swaps/removals apply on top of the generated list until the options change.
  const key = `${count}|${focus}|${location?.id}|${seed}|${settings.supersets}`;
  const list = edits?.base === key ? edits.list : gen.exercises;
  // A superset with only one exercise left isn't a superset.
  const setList = (l: Generated['exercises']) => setEdits({ base: key, list: l.map((x) => (x.group && l.filter((y) => y.group === x.group).length < 2 ? { ...x, group: null } : x)) });
  const g = GOALS[profile.goal];
  const routine = (): Routine => toRoutine({ ...gen, exercises: list }, name.trim() || gen.title);
  // Warm-up for exactly this list (updates as you shuffle, swap or remove).
  const [warmup, setWarmup] = useState(true);
  const warm = useMemo(() => warmupFor(list.map((x) => ({ exerciseId: x.exercise.id, sets: x.sets })), byId, library, location), [list, byId, library, location]);

  const swap = (i: number) => {
    const cur = list[i].exercise;
    const used = new Set(list.map((x) => x.exercise.id));
    const next = substitutes(cur, library, location, 8).find((x) => !used.has(x.id));
    if (!next) return Alert.alert('No other options', `Nothing else here works ${cur.primary.map((m) => MUSCLE_LABEL[m]).join(' & ')} like that.`);
    setList(list.map((x, j) => (j === i ? { exercise: next, sets: x.sets, why: x.why, group: x.group } : x)));
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <IconButton t={t} icon="arrow-back" label="Back" color={t.text} onPress={onBack} />
        <Text style={{ color: t.text, fontSize: 20, fontWeight: '800', flex: 1 }}>Build a workout</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        <Pressable onPress={onEquipment} style={[styles.loc, { backgroundColor: t.card }, shadow(t)]}>
          <Ionicons name="location" size={20} color={t.accent} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '700' }}>{location ? location.name : 'Anywhere'}</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }} numberOfLines={1}>
              {location ? (location.equipment.length ? `Using: ${location.equipment.join(', ').replace(/_/g, ' ')}` : 'Bodyweight only') : 'No equipment limits'}
            </Text>
          </View>
          <Text style={{ color: t.accent, fontWeight: '700' }}>Change</Text>
        </Pressable>

        <Text style={[styles.label, { color: t.muted }]}>FOCUS</Text>
        <View style={styles.chips}>
          {FOCUS.map((f) => (
            <Chip key={f.key} t={t} label={f.label} on={focus === f.key} onPress={() => updateSettings({ genFocus: f.key })} />
          ))}
        </View>
        <View style={styles.countRow}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '700' }}>Exercises</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>
              {list[0]?.sets ?? g.sets} sets each · about {Math.round(5 + liftMinutes(list, gen.restSec ?? g.rest))} min{list.some((x) => x.group) ? ' with supersets' : ''}
            </Text>
          </View>
          <Stepper t={t} value={count} onChange={(genCount) => updateSettings({ genCount })} min={2} max={10} />
        </View>

        {gen.resting.length > 0 && (
          <View style={[styles.note, { backgroundColor: t.warnSoft }]}>
            <Ionicons name="bed-outline" size={18} color={t.warn} />
            <Text style={{ color: t.text, flex: 1, fontSize: 13 }}>Still recovering, so avoided: {gen.resting.map((m) => MUSCLE_LABEL[m]).join(', ')}.</Text>
          </View>
        )}
        {!!gen.note && (
          <View style={[styles.note, { backgroundColor: t.inputBg }]}>
            <Ionicons name="information-circle-outline" size={18} color={t.muted} />
            <Text style={{ color: t.text, flex: 1, fontSize: 13 }}>{gen.note}</Text>
          </View>
        )}

        <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontSize: 18, fontWeight: '800' }}>{gen.title}</Text>
              <Text style={{ color: t.muted, fontSize: 12.5 }}>Targets: {gen.targets.slice(0, 6).map((m) => MUSCLE_LABEL[m]).join(', ') || '—'}</Text>
            </View>
            <Pressable onPress={() => setSeed((s) => s + 1)} style={[styles.shuffle, { backgroundColor: t.accentSoft }]} accessibilityLabel="Shuffle all">
              <Ionicons name="shuffle" size={18} color={t.accent} />
              <Text style={{ color: t.accent, fontWeight: '700' }}>Shuffle</Text>
            </Pressable>
          </View>
          {list.map((x, i) => {
            const sch = schemeFor(null, x.exercise, profile.goal);
            const paired = !!x.group && list[i - 1]?.group === x.group;
            return (
              <View key={x.exercise.id + i} style={[styles.ex, { borderColor: t.border }, paired && { borderTopWidth: 0, paddingTop: 2 }]}>
                {x.group ? (
                  <View style={[styles.badge, { backgroundColor: t.energySoft }]}>
                    <Text style={{ color: t.energy, fontWeight: '800', fontSize: 12 }}>{x.group}</Text>
                  </View>
                ) : (
                  <Text style={{ color: t.faint, fontWeight: '800', width: 18 }}>{i + 1}</Text>
                )}
                <Pressable style={{ flex: 1 }} onPress={() => onOpenExercise(x.exercise.id)}>
                  <Text style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>{x.exercise.name}</Text>
                  <Text style={{ color: t.muted, fontSize: 12.5 }}>
                    {x.sets} × {sch.repMin}–{sch.repMax} · {x.exercise.primary.map((m) => MUSCLE_LABEL[m]).join(', ')}
                  </Text>
                  <Text style={{ color: t.accent, fontSize: 12 }}>{x.why}</Text>
                  {x.group && !paired && <Text style={{ color: t.energy, fontSize: 12, fontWeight: '600' }}>Superset {x.group}: do one set of each, then rest</Text>}
                </Pressable>
                <IconButton t={t} icon="swap-horizontal" size={20} label={`Swap ${x.exercise.name}`} color={t.accent} onPress={() => swap(i)} />
                <IconButton t={t} icon="close" size={18} label={`Remove ${x.exercise.name}`} onPress={() => setList(list.filter((_, j) => j !== i))} />
              </View>
            );
          })}
          <Pressable onPress={() => setPicker({ index: null })} style={styles.add}>
            <Ionicons name="add" size={18} color={t.accent} />
            <Text style={{ color: t.accent, fontWeight: '700' }}>Add an exercise</Text>
          </Pressable>
        </View>
        <Pressable onPress={() => setWarmup(!warmup)} style={[styles.warm, { backgroundColor: warmup ? t.energySoft : t.inputBg }]} accessibilityRole="checkbox" accessibilityState={{ checked: warmup }}>
          <Ionicons name={warmup ? 'checkbox' : 'square-outline'} size={22} color={warmup ? t.energy : t.muted} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '700' }}>🔥 Warm up first · {formatDuration(warm.seconds)}</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }} numberOfLines={2}>
              {warm.items.map((i) => byId.get(i.exerciseId)?.name).join(', ')}
            </Text>
          </View>
        </Pressable>
        <Text style={{ color: t.faint, fontSize: 12, marginTop: 6 }}>A cool-down for whatever you actually do is offered when you finish.</Text>
        <Button t={t} kind="ghost" icon="bookmark-outline" label="Save as a routine" disabled={!list.length} onPress={() => (setName(gen.title), setNaming(true))} style={{ marginTop: 8 }} />
      </ScrollView>

      <View style={[styles.bottom, { backgroundColor: t.bg, borderColor: t.border, paddingBottom: insets.bottom + 12 }]}>
        <Button t={t} icon="play" label={`Start · ${list.length} exercises`} disabled={!list.length} onPress={() => onStart({ ...routine(), id: '' }, warmup)} />
      </View>

      <ExercisePicker
        visible={!!picker}
        onClose={() => setPicker(null)}
        onPick={(e: Exercise) => {
          setList([...list, { exercise: e, sets: g.sets, why: 'Added by you' }]);
          setPicker(null);
        }}
      />
      <Sheet t={t} visible={naming} onClose={() => setNaming(false)} title="Save as a routine">
        <Field t={t} label="Name" value={name} onChangeText={setName} autoFocus />
        <Button
          t={t}
          icon="checkmark"
          label="Save"
          onPress={() => {
            store.upsertRoutine(routine());
            setNaming(false);
            Alert.alert('Saved', `“${name.trim() || gen.title}” is in your routines.`);
          }}
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  loc: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 14 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, marginTop: 18, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  countRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  note: { flexDirection: 'row', gap: 8, borderRadius: 12, padding: 10, marginTop: 12 },
  card: { borderRadius: 20, padding: 16, marginTop: 14 },
  shuffle: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7 },
  badge: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  ex: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingTop: 12 },
  warm: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 12, marginTop: 14 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, borderTopWidth: StyleSheet.hairlineWidth },
});
