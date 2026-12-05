// Edit a routine: name, exercises with sets/reps/rest, order, alternatives, supersets.

import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ExercisePicker } from '../components/ExercisePicker';
import { Button, Chip, Field, IconButton, Sheet, Stepper } from '../components/ui';
import { MUSCLE_LABEL } from '../exercises';
import { useStore } from '../store';
import { GOALS, schemeFor } from '../training';
import { shadow, Theme } from '../theme';
import { newId, Routine, RoutineExercise } from '../types';

export function RoutineEditor({ initial, isNew, onClose, onOpenExercise }: { initial: Routine; isNew: boolean; onClose: () => void; onOpenExercise: (id: string) => void }) {
  const { t, byId, upsertRoutine, deleteRoutine, profile } = useStore();
  const [r, setR] = useState(initial);
  const [picker, setPicker] = useState<null | { mode: 'add' } | { mode: 'swap'; id: string } | { mode: 'alt'; id: string }>(null);
  const [editing, setEditing] = useState<RoutineExercise | null>(null);
  const dirty = JSON.stringify(r) !== JSON.stringify(initial);
  const set = (patch: Partial<Routine>) => setR((x) => ({ ...x, ...patch }));
  const setEx = (id: string, patch: Partial<RoutineExercise>) => setR((x) => ({ ...x, exercises: x.exercises.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));

  const save = () => {
    if (!r.name.trim()) return Alert.alert('Name it', 'Give the routine a name, e.g. “Upper A”.');
    upsertRoutine({ ...r, name: r.name.trim(), updatedAt: Date.now() });
    onClose();
  };
  const cancel = () => {
    if (!dirty) return onClose();
    Alert.alert('Discard changes?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: onClose },
    ]);
  };
  const cancelRef = useRef(cancel);
  cancelRef.current = cancel;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (cancelRef.current(), true));
    return () => sub.remove();
  }, []);

  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= r.exercises.length) return;
    const list = [...r.exercises];
    [list[i], list[j]] = [list[j], list[i]];
    set({ exercises: list });
  };
  // Pair with the next exercise as a superset (or unpair).
  const toggleSuperset = (i: number) => {
    const a = r.exercises[i];
    const b = r.exercises[i + 1];
    if (!b) return;
    const list = [...r.exercises];
    if (a.group && a.group === b.group) list[i + 1] = { ...b, group: null };
    else {
      const used = new Set(list.map((e) => e.group).filter(Boolean));
      const letter = a.group ?? 'ABCDEFGHIJ'.split('').find((l) => !used.has(l)) ?? 'Z';
      list[i] = { ...a, group: letter };
      list[i + 1] = { ...b, group: letter };
    }
    // A group of one isn't a superset.
    for (const e of list) if (e.group && list.filter((x) => x.group === e.group).length < 2) e.group = null;
    set({ exercises: list.map((e) => ({ ...e })) });
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <IconButton t={t} icon="close" label="Cancel" color={t.text} onPress={cancel} />
        <Text style={{ color: t.text, fontSize: 18, fontWeight: '800', flex: 1 }}>{isNew ? 'New routine' : 'Edit routine'}</Text>
        <Button t={t} label="Save" onPress={save} style={{ paddingVertical: 8 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Field t={t} label="Name" value={r.name} onChangeText={(name) => set({ name })} placeholder="e.g. Upper A" />
        <Text style={{ color: t.muted, fontSize: 12.5, marginBottom: 6 }}>
          Sets and reps left on “goal” follow your goal ({GOALS[profile.goal].label.toLowerCase()}). Tap an exercise to change them.
        </Text>
        {r.exercises.map((e, i) => {
          const ex = byId.get(e.exerciseId);
          const sch = schemeFor(e, ex, profile.goal);
          const linked = e.group && r.exercises[i + 1]?.group === e.group;
          return (
            <View key={e.id}>
              <Pressable onPress={() => setEditing(e)} style={[styles.item, { backgroundColor: t.card }, shadow(t)]}>
                {e.group && (
                  <View style={[styles.group, { backgroundColor: t.energySoft }]}>
                    <Text style={{ color: t.energy, fontWeight: '800', fontSize: 12 }}>{e.group}</Text>
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>{e.name}</Text>
                  <Text style={{ color: t.muted, fontSize: 12.5 }}>
                    {sch.sets} × {sch.repMin === sch.repMax ? sch.repMin : `${sch.repMin}–${sch.repMax}`}
                    {e.repMin == null ? ' (goal)' : ''} · {ex ? ex.primary.map((m) => MUSCLE_LABEL[m]).join(', ') : 'unknown exercise'}
                  </Text>
                  {e.alternatives.length > 0 && (
                    <Text style={{ color: t.accent, fontSize: 12.5 }} numberOfLines={1}>
                      or {e.alternatives.map((a) => byId.get(a)?.name ?? '?').join(', ')}
                    </Text>
                  )}
                </View>
                <IconButton t={t} icon="chevron-up" size={18} label="Move up" onPress={() => move(i, -1)} />
                <IconButton t={t} icon="chevron-down" size={18} label="Move down" onPress={() => move(i, 1)} />
              </Pressable>
              {i < r.exercises.length - 1 && (
                <Pressable onPress={() => toggleSuperset(i)} style={styles.link} hitSlop={4}>
                  <Ionicons name={linked ? 'link' : 'link-outline'} size={14} color={linked ? t.energy : t.faint} />
                  <Text style={{ color: linked ? t.energy : t.faint, fontSize: 12 }}>{linked ? 'superset (tap to unlink)' : 'superset with next'}</Text>
                </Pressable>
              )}
            </View>
          );
        })}
        <Button t={t} kind="secondary" icon="add-circle-outline" label="Add exercise" onPress={() => setPicker({ mode: 'add' })} style={{ marginTop: 12 }} />
        <StretchLink t={t} label="WARM-UP" kind="pre" value={r.warmupId} onChange={(warmupId) => set({ warmupId })} />
        <StretchLink t={t} label="COOL-DOWN" kind="post" value={r.cooldownId} onChange={(cooldownId) => set({ cooldownId })} />
        <Field t={t} label="Notes" value={r.notes} onChangeText={(notes) => set({ notes })} multiline placeholder="Warm-up, equipment, anything" style={{ marginTop: 16 }} />
        {!isNew && (
          <Button
            t={t}
            kind="danger"
            icon="trash-outline"
            label="Delete routine"
            onPress={() =>
              Alert.alert('Delete routine?', 'Past workouts stay in your history.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: () => (deleteRoutine(r.id), onClose()) },
              ])
            }
          />
        )}
      </ScrollView>

      <ExercisePicker
        visible={!!picker}
        title={picker?.mode === 'alt' ? 'Add an alternative' : picker?.mode === 'swap' ? 'Replace exercise' : 'Add exercise'}
        replacing={picker && picker.mode !== 'add' ? byId.get(r.exercises.find((x) => x.id === picker.id)?.exerciseId ?? '') ?? null : null}
        onClose={() => setPicker(null)}
        onPick={(ex) => {
          if (picker?.mode === 'swap') setEx(picker.id, { exerciseId: ex.id, name: ex.name });
          else if (picker?.mode === 'alt') {
            const cur = r.exercises.find((e) => e.id === picker.id);
            if (cur && !cur.alternatives.includes(ex.id)) setEx(picker.id, { alternatives: [...cur.alternatives, ex.id] });
          } else set({ exercises: [...r.exercises, { id: newId(), exerciseId: ex.id, name: ex.name, sets: GOALS[profile.goal].sets, repMin: null, repMax: null, restSec: null, note: '', alternatives: [], group: null }] });
          setPicker(null);
          setEditing(null);
        }}
      />

      <Sheet t={t} visible={!!editing} onClose={() => setEditing(null)} title={editing?.name}>
        {editing && <ExerciseSettings e={r.exercises.find((x) => x.id === editing.id) ?? editing} onChange={(p) => setEx(editing.id, p)} onOpen={() => (setEditing(null), onOpenExercise(editing.exerciseId))} onSwap={() => setPicker({ mode: 'swap', id: editing.id })} onAlt={() => setPicker({ mode: 'alt', id: editing.id })} onRemove={() => (set({ exercises: r.exercises.filter((x) => x.id !== editing.id) }), setEditing(null))} />}
      </Sheet>
    </View>
  );
}

/** Pick a saved stretch routine for this routine, let the app suggest one, or skip. */
function StretchLink({ t, label, kind, value, onChange }: { t: Theme; label: string; kind: 'pre' | 'post'; value: string | null | undefined; onChange: (v: string | null | undefined) => void }) {
  const { stretches } = useStore();
  const options = stretches.filter((s) => s.kind === kind || s.kind === 'mobility');
  return (
    <View style={{ marginTop: 16 }}>
      <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginBottom: 6 }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Chip t={t} label="✨ Suggest one" on={value == null} onPress={() => onChange(undefined)} />
        {options.map((s) => (
          <Chip key={s.id} t={t} label={s.name} on={value === s.id} onPress={() => onChange(s.id)} />
        ))}
        <Chip t={t} label="None" on={value === 'none'} onPress={() => onChange('none')} />
      </View>
    </View>
  );
}

function ExerciseSettings({ e, onChange, onOpen, onSwap, onAlt, onRemove }: { e: RoutineExercise; onChange: (p: Partial<RoutineExercise>) => void; onOpen: () => void; onSwap: () => void; onAlt: () => void; onRemove: () => void }) {
  const { t, byId, profile } = useStore();
  const ex = byId.get(e.exerciseId);
  const sch = schemeFor(e, ex, profile.goal);
  const custom = e.repMin != null;
  return (
    <View>
      <Pressable onPress={onOpen} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 }}>
        <Ionicons name="information-circle-outline" size={18} color={t.accent} />
        <Text style={{ color: t.accent, fontWeight: '600' }}>{ex?.name ?? 'Exercise'}: how to, muscles, history</Text>
      </Pressable>
      <Field t={t} label="Name in this routine" value={e.name} onChangeText={(name) => onChange({ name })} />
      <View style={styles.row}>
        <Text style={{ color: t.muted, fontWeight: '700', flex: 1 }}>SETS</Text>
        <Stepper t={t} value={e.sets} onChange={(sets) => onChange({ sets })} min={1} max={10} />
      </View>
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
        <Chip t={t} label="Reps from my goal" on={!custom} onPress={() => onChange({ repMin: null, repMax: null })} />
        <Chip t={t} label="Set my own" on={custom} onPress={() => onChange({ repMin: sch.repMin, repMax: sch.repMax })} />
      </View>
      {custom ? (
        <>
          <View style={styles.row}>
            <Text style={{ color: t.muted, fontWeight: '700', flex: 1 }}>MIN REPS</Text>
            <Stepper t={t} value={e.repMin!} onChange={(v) => onChange({ repMin: v, repMax: Math.max(v, e.repMax ?? v) })} min={1} max={50} />
          </View>
          <View style={styles.row}>
            <Text style={{ color: t.muted, fontWeight: '700', flex: 1 }}>MAX REPS</Text>
            <Stepper t={t} value={e.repMax!} onChange={(v) => onChange({ repMax: v, repMin: Math.min(v, e.repMin ?? v) })} min={1} max={50} />
          </View>
        </>
      ) : (
        <Text style={{ color: t.muted, marginBottom: 10 }}>
          {sch.repMin}–{sch.repMax} reps ({GOALS[profile.goal].label.toLowerCase()}, {ex?.mechanic === 'isolation' ? 'isolation' : 'compound'} exercise)
        </Text>
      )}
      <View style={styles.row}>
        <Text style={{ color: t.muted, fontWeight: '700', flex: 1 }}>REST (SEC)</Text>
        <Stepper t={t} value={sch.restSec} onChange={(v) => onChange({ restSec: v })} min={15} max={600} step={15} />
      </View>
      <Field t={t} label="Notes" value={e.note} onChangeText={(note) => onChange({ note })} multiline style={{ minHeight: 60 }} />
      {e.alternatives.length > 0 && (
        <View style={{ marginBottom: 10 }}>
          <Text style={{ color: t.muted, fontWeight: '700', fontSize: 12, marginBottom: 6 }}>ALTERNATIVES</Text>
          {e.alternatives.map((a) => (
            <View key={a} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ color: t.text, flex: 1 }}>{byId.get(a)?.name ?? a}</Text>
              <IconButton t={t} icon="close" size={16} label="Remove alternative" onPress={() => onChange({ alternatives: e.alternatives.filter((x) => x !== a) })} />
            </View>
          ))}
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button t={t} kind="secondary" icon="swap-horizontal" label="Replace" onPress={onSwap} style={{ flex: 1 }} />
        <Button t={t} kind="secondary" icon="git-branch-outline" label="Alternative" onPress={onAlt} style={{ flex: 1 }} />
      </View>
      <Button t={t} kind="danger" icon="trash-outline" label="Remove from routine" onPress={onRemove} style={{ marginTop: 8 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, padding: 12, marginTop: 8 },
  group: { width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'center', paddingTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
});
