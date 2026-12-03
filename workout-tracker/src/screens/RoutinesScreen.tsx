// Routines: list, import from text, reorder.

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Field, IconButton, Sheet } from '../components/ui';
import { Segmented } from '../components/visual';
import { formatDuration, KIND_LABEL, totalSeconds } from '../stretching';
import { StretchSession } from './WorkoutScreen';
import { SAMPLE_PLAN } from '../data/samplePlan';
import { daysBetween } from '../dates';
import { MUSCLE_LABEL } from '../exercises';
import { parseRoutines, toRoutine } from '../routineText';
import { useStore } from '../store';
import { routineMuscles } from '../training';
import { routineColor, shadow } from '../theme';
import { newId, Routine } from '../types';

export function RoutinesScreen({
  onEdit,
  onStart,
  onEditStretch,
  onNewStretch,
  onStartStretch,
}: {
  onEdit: (r: Routine, isNew: boolean) => void;
  onStart: (r: Routine) => void;
  onEditStretch: (id: string) => void;
  onNewStretch: () => void;
  onStartStretch: (s: StretchSession) => void;
}) {
  const { t, routines, setRoutines, byId, workouts, today, active, stretches } = useStore();
  const [importing, setImporting] = useState(false);
  const [tab, setTab] = useState<'workouts' | 'stretching'>('workouts');
  if (tab === 'stretching')
    return (
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
          <View style={styles.header}>
            <Text style={[styles.h1, { color: t.text }]}>Routines</Text>
          </View>
          <Segmented t={t} value={tab} onChange={setTab} options={[{ value: 'workouts', label: 'Workouts' }, { value: 'stretching', label: 'Stretching' }]} />
          <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginTop: 12 }}>
            Saved warm-ups, cool-downs and mobility sessions. Link one to a workout routine (edit the routine) or let the app suggest one for whatever you're training.
          </Text>
          {stretches.length === 0 && (
            <View style={[styles.empty, { backgroundColor: t.card }, shadow(t)]}>
              <Text style={{ fontSize: 44 }}>🧘</Text>
              <Text style={{ color: t.text, fontSize: 18, fontWeight: '800', marginTop: 6 }}>No stretch routines yet</Text>
              <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 20, marginTop: 6 }}>Build one for a workout, tweak it, and save it to reuse.</Text>
              <Button t={t} icon="add" label="Build a stretch routine" onPress={onNewStretch} style={{ marginTop: 16, alignSelf: 'stretch' }} />
            </View>
          )}
          {stretches.map((s) => (
            <Pressable key={s.id} onPress={() => onEditStretch(s.id)} style={({ pressed }) => [styles.card, { backgroundColor: t.card, opacity: pressed ? 0.8 : 1 }, shadow(t)]}>
              <View style={[styles.stripe, { backgroundColor: s.kind === 'pre' ? t.energy : s.kind === 'post' ? t.accent : t.good }]} />
              <View style={{ flex: 1, padding: 14, paddingLeft: 16 }}>
                <Text style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>
                  {KIND_LABEL[s.kind].emoji} {s.name}
                </Text>
                <Text style={{ color: t.muted, fontSize: 13 }}>
                  {KIND_LABEL[s.kind].label} · {s.items.length} moves · {formatDuration(totalSeconds(s.items))}
                </Text>
                <Text style={{ color: t.text, fontSize: 13, marginTop: 6 }} numberOfLines={2}>
                  {s.items.map((i) => byId.get(i.exerciseId)?.name ?? '?').join(' · ')}
                </Text>
                <Button t={t} kind="secondary" icon="play" label="Start" onPress={() => onStartStretch({ items: s.items, name: s.name, kind: s.kind, workoutId: s.kind === 'pre' ? active?.id ?? null : null })} style={{ marginTop: 12, paddingVertical: 9 }} />
              </View>
            </Pressable>
          ))}
        </ScrollView>
        {stretches.length > 0 && (
          <Pressable onPress={onNewStretch} style={[styles.fab, { backgroundColor: t.accent }, shadow(t, 3)]} accessibilityLabel="New stretch routine">
            <Ionicons name="add" size={30} color="#fff" />
          </Pressable>
        )}
      </View>
    );

  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= routines.length) return;
    const list = [...routines];
    [list[i], list[j]] = [list[j], list[i]];
    setRoutines(list);
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
        <View style={styles.header}>
          <Text style={[styles.h1, { color: t.text }]}>Routines</Text>
          <IconButton t={t} icon="clipboard-outline" size={24} color={t.text} label="Import from text" onPress={() => setImporting(true)} />
        </View>
        <Segmented t={t} value={tab} onChange={setTab} options={[{ value: 'workouts', label: 'Workouts' }, { value: 'stretching', label: 'Stretching' }]} />
        <View style={{ height: 10 }} />
        {routines.length > 1 && <Text style={{ color: t.muted, fontSize: 13, marginBottom: 6 }}>The order here is your rotation: after one routine, the next is suggested.</Text>}

        {routines.length === 0 && (
          <View style={[styles.empty, { backgroundColor: t.card }, shadow(t)]}>
            <Text style={{ fontSize: 44 }}>📋</Text>
            <Text style={{ color: t.text, fontSize: 18, fontWeight: '800', marginTop: 6 }}>No routines yet</Text>
            <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 20, marginTop: 6 }}>
              Paste a plan as plain text (headings for each day, one exercise per line) and it's turned into routines with full exercise details, or build one exercise at a time.
            </Text>
            <Button t={t} icon="clipboard-outline" label="Paste a plan" onPress={() => setImporting(true)} style={{ marginTop: 16, alignSelf: 'stretch' }} />
            <Button t={t} kind="secondary" icon="add" label="Build a routine" onPress={() => onEdit(blank(), true)} style={{ marginTop: 8, alignSelf: 'stretch' }} />
          </View>
        )}

        {routines.map((r, i) => {
          const muscles = [...routineMuscles(r, byId).entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
          const last = workouts.filter((w) => w.endedAt && w.routineId === r.id).sort((a, b) => b.startedAt - a.startedAt)[0];
          return (
            <Pressable key={r.id} onPress={() => onEdit(r, false)} style={({ pressed }) => [styles.card, { backgroundColor: t.card, opacity: pressed ? 0.8 : 1 }, shadow(t)]}>
              <View style={[styles.stripe, { backgroundColor: routineColor(r.name) }]} />
              <View style={{ flex: 1, padding: 14, paddingLeft: 16 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ color: t.text, fontSize: 18, fontWeight: '800', flex: 1 }}>{r.name}</Text>
                  <IconButton t={t} icon="chevron-up" size={18} label="Move up" onPress={() => move(i, -1)} />
                  <IconButton t={t} icon="chevron-down" size={18} label="Move down" onPress={() => move(i, 1)} />
                </View>
                <Text style={{ color: t.muted, fontSize: 13 }}>
                  {r.exercises.length} exercises · {r.exercises.reduce((a, e) => a + e.sets, 0)} sets
                  {last ? ` · last done ${daysBetween(last.date, today) === 0 ? 'today' : `${daysBetween(last.date, today)}d ago`}` : ''}
                </Text>
                <Text style={{ color: t.text, fontSize: 13.5, marginTop: 8, lineHeight: 19 }} numberOfLines={3}>
                  {r.exercises.map((e) => e.name).join(' · ')}
                </Text>
                <View style={styles.tags}>
                  {muscles.map(([m]) => (
                    <View key={m} style={[styles.tag, { backgroundColor: t.accentSoft }]}>
                      <Text style={{ color: t.accent, fontSize: 12, fontWeight: '700' }}>{MUSCLE_LABEL[m]}</Text>
                    </View>
                  ))}
                </View>
                {!active && (
                  <Button t={t} kind="secondary" icon="play" label="Start" onPress={() => onStart(r)} style={{ marginTop: 12, paddingVertical: 9 }} />
                )}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      {routines.length > 0 && (
        <Pressable onPress={() => onEdit(blank(), true)} style={[styles.fab, { backgroundColor: t.accent }, shadow(t, 3)]} accessibilityLabel="New routine">
          <Ionicons name="add" size={30} color="#fff" />
        </Pressable>
      )}
      <ImportSheet visible={importing} onClose={() => setImporting(false)} />
    </View>
  );
}

const blank = (): Routine => ({ id: newId(), name: '', exercises: [], notes: '', createdAt: Date.now(), updatedAt: Date.now() });

function ImportSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t, library, routines, setRoutines, addExercises, byId } = useStore();
  const [text, setText] = useState('');
  const parsed = useMemo(() => (text.trim() ? parseRoutines(text, library) : null), [text, library]);
  const create = () => {
    if (!parsed?.routines.length) return;
    addExercises(parsed.newExercises);
    setRoutines([...routines, ...parsed.routines.map((r) => toRoutine(r))]);
    Alert.alert('Routines added', `${parsed.routines.length} routine${parsed.routines.length > 1 ? 's' : ''} with ${parsed.routines.reduce((a, r) => a + r.exercises.length, 0)} exercises.`);
    setText('');
    onClose();
  };
  return (
    <Sheet t={t} visible={visible} onClose={onClose} title="Import a plan">
      <Text style={{ color: t.muted, fontSize: 13, lineHeight: 19, marginBottom: 10 }}>
        Put each day's name on its own line (“Upper A”, “Push day:”), then one exercise per line. Notes after a dash are kept; “or …” gives alternatives; “A + B” is a superset; “3x10” or “4 sets of 8-12” sets the volume.
      </Text>
      {!text && <Button t={t} kind="ghost" icon="sparkles-outline" label="Use the sample 4-day dumbbell plan" onPress={() => setText(SAMPLE_PLAN)} />}
      <Field t={t} value={text} onChangeText={setText} multiline placeholder={'Upper A\nDumbbell Floor Press – 3x10\nOne-arm row – 3x12\n\nLower A\nGoblet squat\nRomanian deadlift'} style={{ minHeight: 150 }} />
      {parsed && (
        <View style={{ marginBottom: 12 }}>
          {parsed.routines.map((r, i) => (
            <View key={i} style={[styles.preview, { borderColor: t.border }]}>
              <Text style={{ color: t.text, fontWeight: '800', marginBottom: 4 }}>{r.name}</Text>
              {r.exercises.map((e) => (
                <View key={e.id} style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start', marginVertical: 2 }}>
                  <Ionicons name={e.matched ? 'checkmark-circle' : 'add-circle-outline'} size={16} color={e.matched ? t.good : t.warn} style={{ marginTop: 2 }} />
                  <Text style={{ color: t.text, flex: 1, fontSize: 13.5 }}>
                    {e.group ? `[${e.group}] ` : ''}
                    {e.name}
                    <Text style={{ color: t.muted }}>
                      {e.matched && e.matched.name.toLowerCase() !== e.name.toLowerCase() ? `  → ${e.matched.name}` : ''}
                      {!e.matched ? '  → new exercise' : ''} · {e.sets}×{e.repMin ? (e.repMin === e.repMax ? e.repMin : `${e.repMin}-${e.repMax}`) : 'goal reps'}
                      {e.alternatives.length ? ` · or ${e.alternatives.map((a) => byId.get(a)?.name ?? 'new').join(', ')}` : ''}
                    </Text>
                  </Text>
                </View>
              ))}
            </View>
          ))}
          {!parsed.routines.length && <Text style={{ color: t.muted }}>No exercises found yet.</Text>}
        </View>
      )}
      <Button t={t} icon="checkmark" label={parsed?.routines.length ? `Create ${parsed.routines.length} routine${parsed.routines.length > 1 ? 's' : ''}` : 'Create'} disabled={!parsed?.routines.length} onPress={create} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, marginBottom: 10 },
  h1: { fontSize: 30, fontWeight: '800' },
  empty: { borderRadius: 22, padding: 24, alignItems: 'center', marginTop: 8 },
  card: { flexDirection: 'row', borderRadius: 18, marginTop: 12, overflow: 'hidden' },
  stripe: { width: 6 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  tag: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  preview: { borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 8 },
  fab: { position: 'absolute', right: 20, bottom: 24, width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
});
