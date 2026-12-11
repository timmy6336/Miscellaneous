// A workout in progress: log sets, rest timer, swap or add exercises, finish with a summary.

import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExercisePicker } from '../components/ExercisePicker';
import { Button, Field, IconButton, Sheet } from '../components/ui';
import { equipmentLabel, isAvailable, missingFor, substitutes } from '../equipment';
import { isBodyweight } from '../exercises';
import { cooldownFor, formatDuration, StretchItem, StretchKind, totalSeconds, warmupFor } from '../stretching';
import { saveWorkoutToHealth, workoutHeartRate } from '../health';
import { sendToRecipeBook } from '../sendWorkout';
import { exerciseLog, swapExercise } from '../session';
import { useStore } from '../store';
import { activeMinutes, newRecords, volumeOf, workoutCalories } from '../training';
import { shadow, Theme } from '../theme';
import { activeDays, consistency, effectivePlanDays, sessionPlan, variations } from '../habits';
import { Exercise, ExerciseLog, Feel, newId, SetLog, Workout } from '../types';
import { formatVolume, formatWeight, fromShown, unitLabel } from '../units';

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export type StretchSession = { items: StretchItem[]; name: string; kind: StretchKind; workoutId?: string | null };

export function WorkoutScreen({ workout: w, onClose, onOpenExercise, onStretch, onBuildStretch }: { workout: Workout; onClose: () => void; onOpenExercise: (id: string) => void; onStretch: (s: StretchSession, replace?: boolean) => void; onBuildStretch: () => void }) {
  useKeepAwake();
  const store = useStore();
  const { t, profile, byId, routines, workouts, today, settings, location, library } = store;
  const u = profile.units;
  const insets = useSafeAreaInsets();
  const [now, setNow] = useState(Date.now());
  const [rest, setRest] = useState<{ endsAt: number; total: number; label: string } | null>(null);
  const [picker, setPicker] = useState<null | { mode: 'add' } | { mode: 'swap'; logId: string }>(null);
  const [menu, setMenu] = useState<ExerciseLog | null>(null);
  const [vary, setVary] = useState<{ log: ExerciseLog; dir: 'easier' | 'harder' } | null>(null);
  const [finishing, setFinishing] = useState(false);
  const rang = useRef(false);
  const ctx = { workouts, goal: profile.goal, units: u, today, location, byId, warmups: settings.warmupSets !== false };
  const routine = routines.find((r) => r.id === w.routineId);
  // Worked out once per set of exercises, not on every timer tick.
  const exerciseKey = w.exercises.map((e) => `${e.exerciseId}:${e.sets.length}`).join(',');
  const autoWarmup = useMemo(
    () => warmupFor(w.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.length })), byId, library, location, w.plannedMin ? sessionPlan(w.plannedMin, profile.goal).warmMin : 6),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [exerciseKey, byId, library, location],
  );

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  // Rest timer finished.
  useEffect(() => {
    if (!rest || now < rest.endsAt || rang.current) return;
    rang.current = true;
    Vibration.vibrate([0, 400, 200, 400]);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [now, rest]);

  const save = (next: Workout) => store.upsertWorkout(next);
  const updateLog = (logId: string, fn: (e: ExerciseLog) => ExerciseLog) => save({ ...w, exercises: w.exercises.map((e) => (e.id === logId ? fn(e) : e)) });
  const updateSet = (logId: string, setId: string, patch: Partial<SetLog>) => updateLog(logId, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) }));

  const toggleDone = (e: ExerciseLog, s: SetLog) => {
    const done = !s.done;
    updateSet(e.id, s.id, { done, reps: s.reps ?? s.target?.reps ?? e.repMin });
    if (done) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      // In a superset, rest only after the last exercise of the group.
      const groupMates = e.group ? w.exercises.filter((x) => x.group === e.group) : [];
      const isLastInGroup = !e.group || groupMates[groupMates.length - 1]?.id === e.id;
      if (settings.restTimer && s.warmup) {
        // Warm-ups only need a breather.
        const sec = Math.min(60, Math.round(e.restSec / 2));
        rang.current = false;
        setRest({ endsAt: Date.now() + sec * 1000, total: sec, label: `${e.name} warm-up` });
      } else if (settings.restTimer && isLastInGroup) {
        rang.current = false;
        setRest({ endsAt: Date.now() + e.restSec * 1000, total: e.restSec, label: e.name });
      }
    }
  };

  const elapsed = (now - w.startedAt) / 1000;
  // Working sets only; warm-ups don't count.
  const doneSets = w.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done && !s.warmup).length, 0);
  const totalSets = w.exercises.reduce((a, e) => a + e.sets.filter((s) => !s.warmup).length, 0);
  const restLeft = rest ? Math.max(0, (rest.endsAt - now) / 1000) : 0;

  const discard = () =>
    Alert.alert('Discard this workout?', 'Nothing from this session will be saved.', [
      { text: 'Keep going', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          store.deleteWorkout(w.id);
          onClose();
        },
      },
    ]);

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.header, { borderColor: t.border }]}>
        <IconButton t={t} icon="chevron-down" label="Minimise" color={t.text} onPress={onClose} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontSize: 17, fontWeight: '800' }} numberOfLines={1}>
            {w.name}
          </Text>
          <Text style={{ color: t.muted, fontSize: 13, fontVariant: ['tabular-nums'] }}>
            {clock(elapsed)} · {doneSets}/{totalSets} sets
          </Text>
        </View>
        <Button t={t} label="Finish" icon="flag" onPress={() => setFinishing(true)} style={{ paddingVertical: 8 }} />
      </View>
      <View style={[styles.progress, { backgroundColor: t.border }]}>
        <View style={{ width: `${totalSets ? (doneSets / totalSets) * 100 : 0}%`, height: '100%', backgroundColor: t.good }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 140 + insets.bottom }} keyboardShouldPersistTaps="handled">
        {doneSets === 0 && routine?.warmupId !== 'none' && !store.stretchLogs.some((l) => l.workoutId === w.id && l.kind === 'pre') && (() => {
          const saved = routine?.warmupId ? store.stretches.find((s) => s.id === routine.warmupId) : null;
          const session: StretchSession = saved ? { items: saved.items, name: saved.name, kind: 'pre', workoutId: w.id } : { ...autoWarmup, workoutId: w.id };
          return (
            <View style={[styles.warm, { backgroundColor: t.energySoft }]}>
              <Text style={{ fontSize: 24 }}>🔥</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontWeight: '800' }}>Warm up first?</Text>
                <Text style={{ color: t.muted, fontSize: 12.5 }}>
                  {saved ? saved.name : `${session.items.length} moving stretches for what you're training`} · {formatDuration(totalSeconds(session.items))}
                </Text>
                <Pressable onPress={onBuildStretch} hitSlop={6}>
                  <Text style={{ color: t.energy, fontSize: 12.5, fontWeight: '700', marginTop: 2 }}>Change</Text>
                </Pressable>
              </View>
              <Pressable onPress={() => onStretch(session)} style={[styles.warmBtn, { backgroundColor: t.energy }]} accessibilityRole="button" accessibilityLabel="Start warm-up">
                <Ionicons name="play" size={16} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '800' }}>Start</Text>
              </Pressable>
            </View>
          );
        })()}
        {w.exercises.map((e, i) => {
          const ex = byId.get(e.exerciseId);
          const bw = isBodyweight(ex) && e.sets.every((s) => s.weight == null);
          const prevGroup = i > 0 && e.group && w.exercises[i - 1].group === e.group;
          const alternatives = (routine?.exercises.find((r) => r.exerciseId === e.exerciseId || r.alternatives.includes(e.exerciseId))?.alternatives ?? [])
            .concat(routine?.exercises.find((r) => r.alternatives.includes(e.exerciseId))?.exerciseId ?? [])
            .filter((id) => id !== e.exerciseId)
            .map((id) => byId.get(id))
            .filter((x): x is Exercise => !!x);
          return (
            <View key={e.id} style={[styles.card, { backgroundColor: t.card, marginTop: prevGroup ? 4 : 12 }, shadow(t)]}>
              <View style={styles.exHead}>
                {e.group && (
                  <View style={[styles.group, { backgroundColor: t.energySoft }]}>
                    <Text style={{ color: t.energy, fontWeight: '800', fontSize: 12 }}>{e.group}</Text>
                  </View>
                )}
                <Pressable style={{ flex: 1 }} onPress={() => onOpenExercise(e.exerciseId)}>
                  <Text style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>{e.name}</Text>
                  <Text style={{ color: t.muted, fontSize: 12.5 }}>
                    {e.repMin === e.repMax ? e.repMin : `${e.repMin}–${e.repMax}`} reps · rest {clock(e.restSec)}
                    {ex?.equipment === 'dumbbell' ? ' · weight per dumbbell' : ''}
                    {'  '}
                    <Text style={{ color: t.accent }}>How to ›</Text>
                  </Text>
                </Pressable>
                <IconButton t={t} icon="ellipsis-horizontal" label="Exercise options" onPress={() => setMenu(e)} />
              </View>
              {!!e.advice && (
                <View style={[styles.advice, { backgroundColor: t.accentSoft }]}>
                  <Ionicons name="bulb-outline" size={16} color={t.accent} />
                  <Text style={{ color: t.text, fontSize: 13, lineHeight: 18, flex: 1 }}>{e.advice}</Text>
                </View>
              )}
              {!!e.note && <Text style={{ color: t.muted, fontSize: 13, fontStyle: 'italic', marginBottom: 6 }}>{e.note}</Text>}
              {location && ex && !isAvailable(ex, location) && e.sets.every((s) => !s.done) && (
                <View style={[styles.unavailable, { backgroundColor: t.warnSoft }]}>
                  <Text style={{ color: t.text, fontSize: 13, fontWeight: '600' }}>
                    Needs {(missingFor(ex, location)?.map(equipmentLabel).join(', ') ?? 'equipment you haven’t listed').toLowerCase()}, not at {location.name}. Try:
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                    {substitutes(ex, library, location, 3).map((a) => (
                      <Pressable key={a.id} onPress={() => save(swapExercise(w, e.id, a, ctx))} style={[styles.altChip, { borderColor: t.warn, backgroundColor: t.card }]}>
                        <Ionicons name="swap-horizontal" size={14} color={t.warn} />
                        <Text style={{ color: t.text, fontSize: 13 }}>{a.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
              {alternatives.length > 0 && e.sets.every((s) => !s.done) && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
                  <Text style={{ color: t.muted, fontSize: 12.5, alignSelf: 'center' }}>Swap for:</Text>
                  {alternatives.map((a) => (
                    <Pressable key={a.id} onPress={() => save(swapExercise(w, e.id, a, ctx))} style={[styles.altChip, { borderColor: t.border }]}>
                      <Ionicons name="swap-horizontal" size={14} color={t.accent} />
                      <Text style={{ color: t.text, fontSize: 13 }}>{a.name}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}

              <View style={styles.setHead}>
                <Text style={[styles.colSet, styles.headText, { color: t.faint }]}>SET</Text>
                <Text style={[styles.colTarget, styles.headText, { color: t.faint }]}>TARGET</Text>
                {!bw && <Text style={[styles.colIn, styles.headText, { color: t.faint }]}>{unitLabel(u).toUpperCase()}</Text>}
                <Text style={[styles.colIn, styles.headText, { color: t.faint }]}>REPS</Text>
                <View style={styles.colCheck} />
              </View>
              {e.sets.map((s, n) => (
                <SetRow
                  key={s.id}
                  t={t}
                  n={s.warmup ? n + 1 : e.sets.slice(0, n + 1).filter((x) => !x.warmup).length}
                  s={s}
                  bw={bw}
                  units={u}
                  onChange={(patch) => updateSet(e.id, s.id, patch)}
                  onToggle={() => toggleDone(e, s)}
                  onRemove={() => updateLog(e.id, (x) => ({ ...x, sets: x.sets.filter((y) => y.id !== s.id) }))}
                />
              ))}
              <Pressable
                onPress={() =>
                  updateLog(e.id, (x) => {
                    const last = [...x.sets].reverse().find((y) => !y.warmup) ?? x.sets[x.sets.length - 1];
                    return { ...x, sets: [...x.sets, { id: newId(), weight: last?.weight ?? null, reps: last?.reps ?? x.repMin, done: false }] };
                  })
                }
                style={styles.addSet}
              >
                <Ionicons name="add" size={18} color={t.accent} />
                <Text style={{ color: t.accent, fontWeight: '700' }}>Add set</Text>
              </Pressable>
              {settings.coach && e.sets.some((s) => !s.warmup) && e.sets.filter((s) => !s.warmup).every((s) => s.done) && (
                <View style={[styles.feelBox, { backgroundColor: t.inputBg }]}>
                  <Text style={{ color: t.muted, fontSize: 12.5, fontWeight: '700' }}>How did that feel? Next time adjusts to it.</Text>
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                    {FEELS.map((f) => {
                      const on = e.feel === f.key;
                      return (
                        <Pressable
                          key={f.key}
                          onPress={() => updateLog(e.id, (x) => ({ ...x, feel: on ? null : f.key }))}
                          style={[styles.feel, { backgroundColor: on ? t.accent : t.card }]}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: on }}
                          accessibilityLabel={f.label}
                        >
                          <Text style={{ fontSize: 16 }}>{f.emoji}</Text>
                          <Text style={{ color: on ? '#fff' : t.text, fontWeight: '700', fontSize: 12.5 }}>{f.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {e.feel && e.feel !== 'right' && (
                    <Pressable onPress={() => setVary({ log: e, dir: e.feel === 'easy' ? 'harder' : 'easier' })} hitSlop={6}>
                      <Text style={{ color: t.accent, fontSize: 12.5, fontWeight: '700', marginTop: 6 }}>{e.feel === 'easy' ? 'See harder versions ›' : 'See easier versions ›'}</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          );
        })}

        <Button t={t} kind="secondary" icon="add-circle-outline" label="Add exercise" onPress={() => setPicker({ mode: 'add' })} style={{ marginTop: 16 }} />
        <Button t={t} kind="danger" icon="trash-outline" label="Discard workout" onPress={discard} style={{ marginTop: 8 }} />
      </ScrollView>

      {rest && (
        <View style={[styles.restBar, { backgroundColor: restLeft > 0 ? t.text : t.good, bottom: insets.bottom + 12 }, shadow(t, 3)]}>
          <View style={[styles.restFill, { width: `${rest.total ? (1 - restLeft / rest.total) * 100 : 100}%`, backgroundColor: restLeft > 0 ? t.accent : t.good }]} />
          <Ionicons name={restLeft > 0 ? 'timer-outline' : 'checkmark-circle'} size={22} color={t.bg} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.bg, fontWeight: '800', fontSize: 18, fontVariant: ['tabular-nums'] }}>{restLeft > 0 ? clock(restLeft) : 'Rest over. Go!'}</Text>
            <Text style={{ color: t.bg, opacity: 0.75, fontSize: 12 }} numberOfLines={1}>
              Rest · {rest.label}
            </Text>
          </View>
          {restLeft > 0 && (
            <>
              <Pressable onPress={() => setRest({ ...rest, endsAt: rest.endsAt - 15000 })} style={styles.restBtn}>
                <Text style={{ color: t.bg, fontWeight: '800' }}>−15</Text>
              </Pressable>
              <Pressable onPress={() => setRest({ ...rest, endsAt: rest.endsAt + 30000, total: rest.total + 30 })} style={styles.restBtn}>
                <Text style={{ color: t.bg, fontWeight: '800' }}>+30</Text>
              </Pressable>
            </>
          )}
          <Pressable onPress={() => setRest(null)} hitSlop={8} accessibilityLabel="Dismiss rest timer">
            <Ionicons name="close" size={22} color={t.bg} />
          </Pressable>
        </View>
      )}

      <ExercisePicker
        visible={!!picker}
        title={picker?.mode === 'swap' ? 'Swap exercise' : 'Add exercise'}
        replacing={picker?.mode === 'swap' ? byId.get(w.exercises.find((x) => x.id === picker.logId)?.exerciseId ?? '') ?? null : null}
        onClose={() => setPicker(null)}
        onPick={(ex) => {
          if (picker?.mode === 'swap') save(swapExercise(w, picker.logId, ex, ctx));
          else save({ ...w, exercises: [...w.exercises, exerciseLog(null, ex, ctx)] });
          setPicker(null);
        }}
      />

      <Sheet t={t} visible={!!menu} onClose={() => setMenu(null)} title={menu?.name}>
        {menu && (
          <View>
            <MenuItem t={t} icon="information-circle-outline" label="How to do it" onPress={() => (setMenu(null), onOpenExercise(menu.exerciseId))} />
            <MenuItem t={t} icon="swap-horizontal" label="Swap for another exercise" onPress={() => (setMenu(null), setPicker({ mode: 'swap', logId: menu.id }))} />
            <MenuItem t={t} icon="trending-down" label="Easier version" onPress={() => (setMenu(null), setVary({ log: menu, dir: 'easier' }))} />
            <MenuItem t={t} icon="trending-up" label="Harder version" onPress={() => (setMenu(null), setVary({ log: menu, dir: 'harder' }))} />
            <MenuItem
              t={t}
              icon="arrow-up"
              label="Move up"
              onPress={() => {
                const i = w.exercises.findIndex((x) => x.id === menu.id);
                if (i > 0) {
                  const list = [...w.exercises];
                  [list[i - 1], list[i]] = [list[i], list[i - 1]];
                  save({ ...w, exercises: list });
                }
                setMenu(null);
              }}
            />
            <MenuItem t={t} icon="trash-outline" label="Remove from this workout" color={t.error} onPress={() => (save({ ...w, exercises: w.exercises.filter((x) => x.id !== menu.id) }), setMenu(null))} />
          </View>
        )}
      </Sheet>

      <Sheet t={t} visible={!!vary} onClose={() => setVary(null)} title={vary ? `${vary.dir === 'easier' ? 'Easier' : 'Harder'} than ${vary.log.name}` : ''}>
        {vary &&
          (() => {
            const cur = byId.get(vary.log.exerciseId);
            const list = cur ? variations(cur, vary.dir, library, location, 5) : [];
            const started = vary.log.sets.some((s) => s.done);
            if (!list.length) return <Text style={{ color: t.muted, paddingVertical: 12 }}>No {vary.dir} version found{location ? ` with the equipment at ${location.name}` : ''}. {vary.dir === 'easier' ? 'Go lighter or do fewer reps.' : 'Slow the lowering to 3 seconds or pause at the bottom.'}</Text>;
            return (
              <View>
                {started && <Text style={{ color: t.muted, fontSize: 12.5, marginBottom: 6 }}>Picking one adds it as a new exercise; what you’ve done is kept.</Text>}
                {list.map((x) => (
                  <MenuItem
                    key={x.id}
                    t={t}
                    icon={vary.dir === 'easier' ? 'trending-down' : 'trending-up'}
                    label={`${x.name}${x.level !== cur?.level ? ` · ${x.level}` : ''}`}
                    onPress={() => {
                      if (started) save({ ...w, exercises: [...w.exercises, exerciseLog(null, x, ctx)] });
                      else save(swapExercise(w, vary.log.id, x, ctx));
                      setVary(null);
                    }}
                  />
                ))}
              </View>
            );
          })()}
      </Sheet>

      <FinishSheet
        visible={finishing}
        workout={w}
        cooldownDefault={routine?.cooldownId !== 'none'}
        onClose={() => setFinishing(false)}
        onSaved={(saved, cooldown) => {
          if (!cooldown) {
            onClose();
            if (settings.recipeBook && saved.kcal)
              Alert.alert('Add to Recipe Book?', `Count ~${saved.kcal} kcal from this workout with today’s food.`, [
                { text: 'Not now', style: 'cancel' },
                { text: 'Send', onPress: () => sendToRecipeBook(saved, store.upsertWorkout) },
              ]);
            return;
          }
          const s = routine?.cooldownId ? store.stretches.find((x) => x.id === routine.cooldownId) : null;
          if (s) return onStretch({ items: s.items, name: s.name, kind: 'post', workoutId: saved.id }, true);
          onStretch(cooldownFor(saved, byId, library, location), true);
        }}
      />
    </View>
  );
}

function SetRow({ t, n, s, bw, units, onChange, onToggle, onRemove }: { t: Theme; n: number; s: SetLog; bw: boolean; units: 'imperial' | 'metric'; onChange: (p: Partial<SetLog>) => void; onToggle: () => void; onRemove: () => void }) {
  const [wText, setWText] = useState(s.weight != null ? formatWeight(s.weight, units) : '');
  const [rText, setRText] = useState(s.reps != null ? String(s.reps) : '');
  const target = s.target ? (s.target.weight != null ? `${formatWeight(s.target.weight, units)} × ${s.target.reps}` : `${bw ? '' : '? × '}${s.target.reps}`) : '—';
  const bg = s.done ? t.goodSoft : s.warmup ? t.inputBg : 'transparent';
  return (
    <Pressable onLongPress={onRemove} style={[styles.setRow, { backgroundColor: bg }]}>
      <Text style={[styles.colSet, { color: s.warmup ? t.energy : t.muted, fontWeight: '700' }]}>{s.warmup ? 'W' : n}</Text>
      <Text style={[styles.colTarget, { color: t.muted, fontSize: 13 }]}>{target}</Text>
      {!bw && (
        <TextInput
          value={wText}
          onChangeText={(v) => {
            setWText(v);
            const x = parseFloat(v.replace(',', '.'));
            onChange({ weight: Number.isFinite(x) && x >= 0 ? fromShown(x, units) : null });
          }}
          keyboardType="decimal-pad"
          placeholder="—"
          placeholderTextColor={t.faint}
          selectTextOnFocus
          style={[styles.input, styles.colIn, { backgroundColor: s.done ? 'transparent' : t.inputBg, color: t.text }]}
          accessibilityLabel={`Set ${n} weight`}
        />
      )}
      <TextInput
        value={rText}
        onChangeText={(v) => {
          setRText(v);
          const x = parseInt(v, 10);
          onChange({ reps: Number.isFinite(x) && x >= 0 ? x : null });
        }}
        keyboardType="number-pad"
        placeholder="—"
        placeholderTextColor={t.faint}
        selectTextOnFocus
        style={[styles.input, styles.colIn, { backgroundColor: s.done ? 'transparent' : t.inputBg, color: t.text }]}
        accessibilityLabel={`Set ${n} reps`}
      />
      <Pressable onPress={onToggle} style={[styles.colCheck, styles.check, { backgroundColor: s.done ? t.good : t.inputBg }]} accessibilityRole="checkbox" accessibilityState={{ checked: s.done }} accessibilityLabel={s.warmup ? 'Warm-up set done' : `Set ${n} done`}>
        <Ionicons name="checkmark" size={20} color={s.done ? '#fff' : t.faint} />
      </Pressable>
    </Pressable>
  );
}

function FinishSheet({ visible, workout: w, onClose, onSaved, cooldownDefault }: { visible: boolean; workout: Workout; onClose: () => void; onSaved: (w: Workout, cooldown: boolean) => void; cooldownDefault: boolean }) {
  const store = useStore();
  const { t, profile, workouts, today, byId } = store;
  const [hr, setHr] = useState('');
  const [cooldown, setCooldown] = useState(cooldownDefault);
  const [effort, setEffort] = useState<number | null>(null);
  if (!visible) return null;
  const u = profile.units;
  const now = Date.now();
  const kept = w.exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length);
  const avgHr = parseInt(hr, 10);
  const draft: Workout = { ...w, exercises: kept, endedAt: now, avgHr: Number.isFinite(avgHr) && avgHr > 40 && avgHr < 220 ? avgHr : null, effort };
  const cals = workoutCalories(draft, profile, today, now);
  const prs = newRecords(draft, workouts.filter((x) => x.id !== w.id));
  const vol = kept.reduce((a, e) => a + volumeOf(e.sets), 0);
  const sets = kept.reduce((a, e) => a + e.sets.length, 0);
  const skipped = w.exercises.length - kept.length;
  // Streak including this session.
  const cons = consistency(activeDays([...workouts.filter((x) => x.id !== w.id), draft], store.stretchLogs), effectivePlanDays(store.settings, today).length, today);

  const finish = () => {
    if (!kept.length) {
      Alert.alert('No sets logged', 'Tick off at least one set, or discard the workout.');
      return;
    }
    const saved = { ...draft, kcal: cals?.kcal ?? null };
    store.upsertWorkout(saved);
    // Health Connect: use the watch's heart rate for calories, then save the session there.
    if (store.settings.health)
      (async () => {
        let w = saved;
        if (!w.avgHr) {
          const hr = await workoutHeartRate(w.startedAt, w.endedAt!);
          if (hr) {
            const c = workoutCalories({ ...w, avgHr: hr }, profile, today, w.endedAt!);
            w = { ...w, avgHr: hr, kcal: c?.kcal ?? w.kcal };
            const latest = store.workouts.find((x) => x.id === w.id);
            store.upsertWorkout({ ...(latest ?? saved), avgHr: w.avgHr, kcal: w.kcal });
          }
        }
        await saveWorkoutToHealth(w);
      })();
    onClose();
    onSaved(saved, cooldown);
  };

  return (
    <Sheet t={t} visible onClose={onClose} title="Finish workout">
      <View style={styles.summary}>
        <Stat t={t} label="Time" value={`${Math.round(activeMinutes(draft, now))} min`} />
        <Stat t={t} label="Sets" value={String(sets)} />
        <Stat t={t} label="Volume" value={`${formatVolume(vol, u)} ${unitLabel(u)}`} />
        <Stat t={t} label="Calories" value={cals ? `~${cals.kcal}` : '—'} />
      </View>
      {cals && <Text style={{ color: t.faint, fontSize: 12, marginBottom: 10 }}>Calories estimated from {cals.method}.</Text>}
      {prs.length > 0 && (
        <View style={[styles.prBox, { backgroundColor: t.energySoft }]}>
          <Text style={{ color: t.energy, fontWeight: '800', marginBottom: 4 }}>🏆 New personal records</Text>
          {prs.map((p) => (
            <Text key={p.exerciseId} style={{ color: t.text }}>
              {byId.get(p.exerciseId)?.name}: {p.set.weight != null ? `${formatWeight(p.set.weight, u)} ${unitLabel(u)} × ${p.set.reps}` : `${p.set.reps} reps`}
            </Text>
          ))}
        </View>
      )}
      {store.settings.coach && (
        <View style={[styles.streak, { backgroundColor: t.goodSoft }]}>
          <Text style={{ fontSize: 22 }}>{cons.today ? '🎉' : '🔥'}</Text>
          <Text style={{ color: t.text, flex: 1, fontWeight: '600' }}>
            {cons.today ?? `Day ${cons.days} of showing up.`} {cons.streak > 0 ? `${cons.streak}-week streak.` : `${cons.thisWeek} of ${cons.target} this week.`}
          </Text>
        </View>
      )}
      {skipped > 0 && <Text style={{ color: t.muted, marginBottom: 8 }}>{skipped} exercise{skipped > 1 ? 's' : ''} with no sets ticked won’t be saved.</Text>}
      <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginBottom: 6 }}>HOW HARD WAS IT?</Text>
      <View style={{ flexDirection: 'row', gap: 4, marginBottom: 12 }}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
          <Pressable key={n} onPress={() => setEffort(effort === n ? null : n)} style={[styles.effort, { backgroundColor: effort === n ? t.accent : t.inputBg }]}>
            <Text style={{ color: effort === n ? '#fff' : t.text, fontWeight: '700' }}>{n}</Text>
          </Pressable>
        ))}
      </View>
      <Field t={t} label="Average heart rate (optional, from a watch)" value={hr} onChangeText={setHr} keyboardType="number-pad" placeholder="e.g. 125 bpm — makes the calorie estimate more accurate" />
      <Pressable onPress={() => setCooldown(!cooldown)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }} accessibilityRole="checkbox" accessibilityState={{ checked: cooldown }}>
        <Ionicons name={cooldown ? 'checkbox' : 'square-outline'} size={22} color={t.accent} />
        <Text style={{ color: t.text, flex: 1 }}>🧘 Cool down afterwards: a short stretch for the muscles you just worked</Text>
      </Pressable>
      <Button t={t} icon="checkmark-done" label={cooldown ? 'Save and cool down' : 'Save workout'} onPress={finish} />
    </Sheet>
  );
}

const FEELS: { key: Feel; emoji: string; label: string }[] = [
  { key: 'easy', emoji: '😌', label: 'Too easy' },
  { key: 'right', emoji: '👍', label: 'Just right' },
  { key: 'hard', emoji: '😮‍💨', label: 'Too hard' },
];

function Stat({ t, label, value }: { t: Theme; label: string; value: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ color: t.text, fontWeight: '800', fontSize: 17 }}>{value}</Text>
      <Text style={{ color: t.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

function MenuItem({ t, icon, label, onPress, color }: { t: Theme; icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13, opacity: pressed ? 0.6 : 1 }]}>
      <Ionicons name={icon} size={22} color={color ?? t.text} />
      <Text style={{ color: color ?? t.text, fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  progress: { height: 4 },
  card: { borderRadius: 18, padding: 14 },
  exHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 8 },
  group: { width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  advice: { flexDirection: 'row', gap: 8, borderRadius: 12, padding: 10, marginBottom: 8 },
  warm: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 12 },
  warmBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  unavailable: { borderRadius: 12, padding: 10, marginBottom: 8 },
  altChip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  setHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, marginBottom: 2 },
  headText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingVertical: 4, borderRadius: 10 },
  colSet: { width: 28, textAlign: 'center' },
  colTarget: { flex: 1 },
  colIn: { width: 66, textAlign: 'center' },
  colCheck: { width: 42 },
  input: { borderRadius: 10, paddingVertical: 8, fontSize: 17, fontWeight: '700' },
  check: { height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  addSet: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 10, marginTop: 4 },
  restBar: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12, overflow: 'hidden' },
  restFill: { position: 'absolute', left: 0, top: 0, bottom: 0, opacity: 0.35 },
  restBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.15)' },
  summary: { flexDirection: 'row', marginBottom: 10 },
  prBox: { borderRadius: 14, padding: 12, marginBottom: 12 },
  effort: { flex: 1, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  feelBox: { borderRadius: 12, padding: 10, marginTop: 6 },
  feel: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 10, paddingVertical: 8 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 12, marginBottom: 12 },
});
