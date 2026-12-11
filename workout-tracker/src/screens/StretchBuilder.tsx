// Build a warm-up, cool-down or mobility session for a workout (or edit a saved stretch routine).

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Chip, Field, IconButton } from '../components/ui';
import { Segmented } from '../components/visual';
import { shortDate } from '../dates';
import { MUSCLE_LABEL } from '../exercises';
import { weeklySets } from '../generator';
import { useStore } from '../store';
import {
  defaultSeconds,
  formatDuration,
  KIND_LABEL,
  musclesOf,
  newStretchRoutine,
  planStretches,
  sidesOf,
  stretchAvailable,
  StretchItem,
  StretchKind,
  StretchRoutine,
  stretchType,
  totalSeconds,
  workoutMuscles,
} from '../stretching';
import { recommend } from '../training';
import { shadow } from '../theme';
import { Muscle } from '../types';

export type BuildParams = { kind?: StretchKind; routineId?: string | null; workoutId?: string | null; editId?: string | null };

const MINUTES = [5, 8, 12, 15, 20];

export function StretchBuilder({ params, onBack, onStart, onOpenExercise }: { params: BuildParams; onBack: () => void; onStart: (s: { items: StretchItem[]; name: string; kind: StretchKind; workoutId?: string | null }) => void; onOpenExercise: (id: string) => void }) {
  const store = useStore();
  const { t, routines, workouts, byId, library, location, today, stretches, active } = store;
  const insets = useSafeAreaInsets();
  const editing = params.editId ? stretches.find((s) => s.id === params.editId) ?? null : null;
  const finished = useMemo(() => workouts.filter((w) => w.endedAt).sort((a, b) => b.startedAt - a.startedAt), [workouts]);

  const [kind, setKind] = useState<StretchKind>(editing?.kind ?? params.kind ?? 'pre');
  // What it's for: a routine (warm-up), a finished workout (cool-down), or nothing (general).
  // Warming up for the workout in progress (built or from a routine) unless told otherwise.
  const [forActive, setForActive] = useState(!!active && (params.routineId === undefined || params.routineId === active.routineId));
  const defaultRoutine = params.routineId ?? recommend(routines, workouts, byId, today, Date.now(), undefined, store.activities).routine?.id ?? null;
  const [routineId, setRoutineId] = useState<string | null>(defaultRoutine);
  const [workoutId, setWorkoutId] = useState<string | null>(params.workoutId ?? finished[0]?.id ?? null);
  const [minutes, setMinutes] = useState(kind === 'mobility' ? 15 : kind === 'pre' ? 6 : 8);
  const [seed, setSeed] = useState(1);
  const [custom, setCustom] = useState<StretchItem[] | null>(editing?.items ?? null);
  const [name, setName] = useState(editing?.name ?? '');

  const target = useMemo(() => {
    if (kind === 'pre') {
      if (active && forActive) return { muscles: musclesOf(active.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.filter((s) => !s.warmup).length })), byId), label: active.name };
      const r = routines.find((x) => x.id === routineId);
      return r ? { muscles: musclesOf(r.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets })), byId), label: r.name } : { muscles: new Map<Muscle, number>(), label: 'General' };
    }
    if (kind === 'post') {
      const w = finished.find((x) => x.id === workoutId);
      return w ? { muscles: workoutMuscles(w, byId), label: w.name } : { muscles: new Map<Muscle, number>(), label: 'General' };
    }
    const week = weeklySets(workouts, byId, today);
    return { muscles: new Map(Object.entries(week) as [Muscle, number][]), label: 'This week' };
  }, [kind, routineId, workoutId, active, forActive, routines, finished, workouts, byId, today]);

  const plan = useMemo(() => planStretches({ kind, muscles: target.muscles, minutes, location, seed }, library), [kind, target, minutes, location, seed, library]);
  const items = custom ?? plan.items;
  const setItems = (l: StretchItem[]) => setCustom(l);
  const title = editing ? name : name.trim() || `${KIND_LABEL[kind].label}: ${target.label}`;

  // Quick-add suggestions: right type, works the target muscles, not already in.
  const suggestions = useMemo(() => {
    const want = kind === 'pre' ? 'dynamic' : 'static';
    const tm = [...target.muscles.entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m).slice(0, 6);
    return library
      .filter((e) => stretchType(e) === want && stretchAvailable(e, location) && !items.some((i) => i.exerciseId === e.id) && (!tm.length || e.primary.some((m) => tm.includes(m))))
      .slice(0, 8);
  }, [kind, target, library, location, items]);

  const save = () => {
    const nm = name.trim() || title;
    const r: StretchRoutine = editing ? { ...editing, name: nm, kind, items, updatedAt: Date.now() } : newStretchRoutine(nm, kind, items);
    store.upsertStretch(r);
    if (editing) onBack();
    else Alert.alert('Saved', `“${nm}” is in Routines → Stretching.`);
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <IconButton t={t} icon="arrow-back" label="Back" color={t.text} onPress={onBack} />
        <Text style={{ color: t.text, fontSize: 20, fontWeight: '800', flex: 1 }}>{editing ? 'Edit stretch routine' : 'Stretch'}</Text>
        {editing && (
          <IconButton
            t={t}
            icon="trash-outline"
            label="Delete"
            color={t.error}
            onPress={() => Alert.alert('Delete this stretch routine?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => (store.deleteStretch(editing.id), onBack()) }])}
          />
        )}
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 120 }}>
        <Segmented
          t={t}
          value={kind}
          onChange={(k) => {
            setKind(k);
            setCustom(editing ? custom : null);
            setMinutes(k === 'mobility' ? 15 : k === 'pre' ? 6 : 8);
          }}
          options={(['pre', 'post', 'mobility'] as StretchKind[]).map((k) => ({ value: k, label: `${KIND_LABEL[k].emoji} ${KIND_LABEL[k].label}` }))}
        />
        <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 6 }}>{KIND_LABEL[kind].detail}.</Text>

        {editing ? (
          <Field t={t} label="Name" value={name} onChangeText={setName} style={{ marginTop: 6 }} />
        ) : (
          <>
            {kind === 'pre' && (routines.length > 0 || !!active) && (
              <>
                <Text style={[styles.label, { color: t.muted }]}>WARMING UP FOR</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {active && <Chip t={t} label={`▶ ${active.name} (now)`} on={forActive} onPress={() => (setForActive(true), setCustom(null))} />}
                  {routines.map((r) => (
                    <Chip key={r.id} t={t} label={r.name} on={!forActive && routineId === r.id} onPress={() => (setForActive(false), setRoutineId(r.id), setCustom(null))} />
                  ))}
                  <Chip t={t} label="General" on={!forActive && routineId == null} onPress={() => (setForActive(false), setRoutineId(null), setCustom(null))} />
                </ScrollView>
              </>
            )}
            {kind === 'post' && finished.length > 0 && (
              <>
                <Text style={[styles.label, { color: t.muted }]}>COOLING DOWN FROM</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {finished.slice(0, 6).map((w) => (
                    <Chip key={w.id} t={t} label={`${w.name} · ${w.date === today ? 'today' : shortDate(w.date, today).replace(/^\w+, /, '')}`} on={workoutId === w.id} onPress={() => (setWorkoutId(w.id), setCustom(null))} />
                  ))}
                  <Chip t={t} label="General" on={workoutId == null} onPress={() => (setWorkoutId(null), setCustom(null))} />
                </ScrollView>
              </>
            )}
            <Text style={[styles.label, { color: t.muted }]}>HOW LONG</Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {MINUTES.map((m) => (
                <Chip key={m} t={t} label={`${m} min`} on={minutes === m && !custom} onPress={() => (setMinutes(m), setCustom(null))} />
              ))}
            </View>
          </>
        )}

        <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>{title}</Text>
              <Text style={{ color: t.muted, fontSize: 12.5 }}>
                {items.length} moves · {formatDuration(totalSeconds(items))}
                {!editing && plan.targets.length ? ` · for ${plan.targets.slice(0, 4).map((m) => MUSCLE_LABEL[m]).join(', ')}` : ''}
              </Text>
            </View>
            {!editing && (
              <Pressable onPress={() => (setSeed((s) => s + 1), setCustom(null))} style={[styles.shuffle, { backgroundColor: t.accentSoft }]} accessibilityLabel="Shuffle">
                <Ionicons name="shuffle" size={18} color={t.accent} />
                <Text style={{ color: t.accent, fontWeight: '700' }}>Shuffle</Text>
              </Pressable>
            )}
          </View>
          {items.map((it, k) => {
            const e = byId.get(it.exerciseId);
            return (
              <View key={it.exerciseId + k} style={[styles.row, { borderColor: t.border }]}>
                <Pressable style={{ flex: 1 }} onPress={() => onOpenExercise(it.exerciseId)}>
                  <Text style={{ color: t.text, fontWeight: '600' }}>{e?.name ?? it.exerciseId}</Text>
                  <Text style={{ color: t.muted, fontSize: 12.5 }}>
                    {it.seconds}s{it.sides === 2 ? ' each side' : ''} · {e?.primary.map((m) => MUSCLE_LABEL[m]).join(', ')}
                  </Text>
                </Pressable>
                <IconButton t={t} icon="remove-circle-outline" size={20} label="Shorter" onPress={() => setItems(items.map((x, j) => (j === k ? { ...x, seconds: Math.max(10, x.seconds - 10) } : x)))} />
                <IconButton t={t} icon="add-circle-outline" size={20} label="Longer" onPress={() => setItems(items.map((x, j) => (j === k ? { ...x, seconds: Math.min(180, x.seconds + 10) } : x)))} />
                <IconButton t={t} icon="close" size={18} label="Remove" onPress={() => setItems(items.filter((_, j) => j !== k))} />
              </View>
            );
          })}
        </View>

        {suggestions.length > 0 && (
          <>
            <Text style={[styles.label, { color: t.muted }]}>ADD MORE</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {suggestions.map((e) => (
                <Pressable key={e.id} onPress={() => setItems([...items, { exerciseId: e.id, seconds: defaultSeconds(e, kind), sides: sidesOf(e) }])} style={[styles.add, { borderColor: t.border }]}>
                  <Ionicons name="add" size={14} color={t.accent} />
                  <Text style={{ color: t.text, fontSize: 13 }}>{e.name}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
        {!editing && <Button t={t} kind="ghost" icon="bookmark-outline" label="Save as a stretch routine" disabled={!items.length} onPress={save} style={{ marginTop: 12 }} />}
      </ScrollView>

      <View style={[styles.bottom, { backgroundColor: t.bg, borderColor: t.border, paddingBottom: insets.bottom + 12 }]}>
        {editing ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button t={t} kind="secondary" icon="play" label="Start" disabled={!items.length} onPress={() => onStart({ items, name: name.trim() || editing.name, kind })} style={{ flex: 1 }} />
            <Button t={t} icon="checkmark" label="Save" disabled={!items.length} onPress={save} style={{ flex: 1 }} />
          </View>
        ) : (
          <Button t={t} icon="play" label={`Start · ${formatDuration(totalSeconds(items))}`} disabled={!items.length} onPress={() => onStart({ items, name: title, kind, workoutId: kind === 'post' ? workoutId : active?.id ?? null })} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, marginTop: 16, marginBottom: 8 },
  card: { borderRadius: 20, padding: 16, marginTop: 16 },
  shuffle: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth },
  add: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, borderTopWidth: StyleSheet.hairlineWidth },
});
