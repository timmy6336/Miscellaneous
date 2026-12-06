// Guided stretch session: a timer for each move (and each side), with photos and how-to.

import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExerciseVideo } from '../components/ExerciseVideo';
import { Button, IconButton, Sheet } from '../components/ui';
import { Ring } from '../components/visual';
import { imageUrls, MUSCLE_LABEL } from '../exercises';
import { useStore } from '../store';
import { formatDuration, KIND_LABEL, StretchItem, StretchKind, totalSeconds, TRANSITION } from '../stretching';
import { shadow } from '../theme';
import { newId } from '../types';
import { activeDays, consistency, effectivePlanDays } from '../habits';
import { sendToRecipeBook } from '../sendWorkout';

type Phase = 'ready' | 'go' | 'switch';
type Step = { item: number; side: 1 | 2; phase: Phase; seconds: number };

/** The session as a list of timed steps: get ready, (side 1), switch, (side 2). */
function stepsOf(items: StretchItem[]): Step[] {
  const out: Step[] = [];
  items.forEach((it, i) => {
    out.push({ item: i, side: 1, phase: 'ready', seconds: TRANSITION });
    out.push({ item: i, side: 1, phase: 'go', seconds: it.seconds });
    if (it.sides === 2) {
      out.push({ item: i, side: 2, phase: 'switch', seconds: 3 });
      out.push({ item: i, side: 2, phase: 'go', seconds: it.seconds });
    }
  });
  return out;
}

export function StretchPlayer({ items, name, kind, workoutId, onClose }: { items: StretchItem[]; name: string; kind: StretchKind; workoutId?: string | null; onClose: () => void }) {
  useKeepAwake();
  const { t, byId, today, addStretchLog, workouts, stretchLogs, settings, upsertWorkout, activities } = useStore();
  const insets = useSafeAreaInsets();
  const steps = useMemo(() => stepsOf(items), [items]);
  const [i, setI] = useState(0);
  const [endsAt, setEndsAt] = useState(() => Date.now() + steps[0].seconds * 1000);
  const [pausedLeft, setPausedLeft] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState(false);
  const [frame, setFrame] = useState(0);
  const [watching, setWatching] = useState(false);
  const skipped = useRef(new Set<number>());
  const started = useRef(Date.now());
  const saved = useRef(false);
  const completedRef = useRef(0);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 200);
    const f = setInterval(() => setFrame((x) => x + 1), 1500);
    return () => {
      clearInterval(id);
      clearInterval(f);
    };
  }, []);

  const goTo = (n: number) => {
    if (n >= steps.length) return finish(true);
    setI(n);
    setPausedLeft(null);
    setEndsAt(Date.now() + steps[n].seconds * 1000);
  };

  /** Ends the session; only stretches you actually got through count. */
  const finish = (allDone = false) => {
    setDone(true);
    if (saved.current) return;
    saved.current = true;
    Vibration.vibrate([0, 300, 150, 300]);
    const reached = allDone ? items.length : steps[i].phase === 'go' && steps[i].side === items[steps[i].item].sides ? steps[i].item + 1 : steps[i].item;
    const completed = items.filter((_, k) => k < reached && !skipped.current.has(k)).length;
    completedRef.current = completed;
    if (completed > 0) addStretchLog({ id: newId(), date: today, kind, name, startedAt: started.current, endedAt: Date.now(), items, completed, workoutId: workoutId ?? null });
  };

  // Advance when a step's time is up.
  useEffect(() => {
    if (done || pausedLeft != null || now < endsAt) return;
    const next = steps[i + 1];
    if (next?.phase === 'go') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    else Vibration.vibrate(250);
    goTo(i + 1);
  }, [now]);

  const step = steps[Math.min(i, steps.length - 1)];
  const item = items[step.item];
  const ex = byId.get(item.exerciseId);
  const left = pausedLeft ?? Math.max(0, (endsAt - now) / 1000);
  const imgs = ex ? imageUrls(ex) : [];
  const elapsedBefore = steps.slice(0, i).reduce((a, s) => a + s.seconds, 0) + (step.seconds - left);
  const total = totalSeconds(items);
  const nextItem = items[step.item + 1] ? byId.get(items[step.item + 1].exerciseId) : null;

  if (done) {
    const completed = completedRef.current;
    const cons = settings.coach && kind !== 'pre' && completed > 0 ? consistency(activeDays(workouts, stretchLogs), effectivePlanDays(settings, today).length, today) : null;
    return (
      <View style={[styles.center, { backgroundColor: t.bg, paddingBottom: insets.bottom }]}>
        <Text style={{ fontSize: 64 }}>{KIND_LABEL[kind].emoji}</Text>
        <Text style={{ color: t.text, fontSize: 26, fontWeight: '800', marginTop: 10 }}>{kind === 'pre' ? 'Warmed up!' : 'Nicely done'}</Text>
        <Text style={{ color: t.muted, fontSize: 15, marginTop: 6, textAlign: 'center' }}>
          {completed} of {items.length} stretches · {formatDuration(Math.round((Date.now() - started.current) / 1000))}
          {kind === 'pre' ? '\nTime to lift.' : ''}
        </Text>
        {cons && (
          <Text style={{ color: t.good, fontWeight: '700', marginTop: 14, textAlign: 'center' }}>
            {cons.today ? `🎉 ${cons.today}` : `🔥 Day ${cons.days} of showing up`}
            {cons.streak > 0 ? ` · ${cons.streak}-week streak` : ''}
          </Text>
        )}
        {(() => {
          const w = kind === 'post' && settings.recipeBook ? workouts.find((x) => x.id === workoutId && x.endedAt && x.kcal) : null;
          if (!w) return null;
          return (
            <Button
              t={t}
              kind="secondary"
              icon="restaurant-outline"
              label={w.sentToRecipeBook ? 'Sent to Recipe Book ✓' : `Add ~${w.kcal} kcal to Recipe Book`}
              disabled={w.sentToRecipeBook}
              onPress={() => sendToRecipeBook(w, upsertWorkout)}
              style={{ marginTop: 20, alignSelf: 'stretch', marginHorizontal: 32 }}
            />
          );
        })()}
        <Button t={t} icon="checkmark" label={kind === 'pre' ? 'Start lifting' : 'Done'} onPress={onClose} style={{ marginTop: 24, alignSelf: 'stretch', marginHorizontal: 32 }} />
      </View>
    );
  }

  const phaseLabel = step.phase === 'ready' ? 'Get into position' : step.phase === 'switch' ? 'Switch sides' : item.sides === 2 ? `Side ${step.side} of 2` : kind === 'pre' ? 'Keep moving' : 'Hold and breathe';
  const ringColor = step.phase === 'go' ? t.accent : t.energy;

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={styles.header}>
        <IconButton t={t} icon="close" label="End session" color={t.text} onPress={() => finish()} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontWeight: '800' }} numberOfLines={1}>
            {name}
          </Text>
          <Text style={{ color: t.muted, fontSize: 12.5 }}>
            {step.item + 1} of {items.length} · {formatDuration(Math.max(0, Math.round(total - elapsedBefore)))} left
          </Text>
        </View>
      </View>
      <View style={[styles.progress, { backgroundColor: t.border }]}>
        <View style={{ width: `${Math.min(100, (elapsedBefore / total) * 100)}%`, height: '100%', backgroundColor: t.accent }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 18, alignItems: 'center', paddingBottom: 40 }}>
        {imgs.length > 0 ? (
          <View style={[styles.photo, { backgroundColor: '#fff' }, shadow(t)]}>
            <Image source={{ uri: imgs[frame % imgs.length] }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
          </View>
        ) : (
          <View style={[styles.photo, styles.noPhoto, { backgroundColor: t.accentSoft }]}>
            <Text style={{ fontSize: 64 }}>{KIND_LABEL[kind].emoji}</Text>
          </View>
        )}
        <Text style={{ color: t.text, fontSize: 22, fontWeight: '800', marginTop: 16, textAlign: 'center' }}>{ex?.name ?? 'Stretch'}</Text>
        <Text style={{ color: t.muted, marginTop: 2 }}>{ex ? [...ex.primary].map((m) => MUSCLE_LABEL[m]).join(', ') : ''}</Text>
        {ex && (
          <Pressable
            onPress={() => {
              // Pause while you watch.
              if (pausedLeft == null) setPausedLeft(left);
              setWatching(true);
            }}
            style={styles.watch}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Watch how to do ${ex.name}`}
          >
            <Ionicons name="logo-youtube" size={16} color={t.accent} />
            <Text style={{ color: t.accent, fontWeight: '700' }}>Watch how</Text>
          </Pressable>
        )}

        <View style={{ marginTop: 18 }}>
          <Ring t={t} size={170} stroke={12} value={step.seconds - left} goal={step.seconds} color={ringColor}>
            <Text style={{ color: t.text, fontSize: 46, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{Math.ceil(left)}</Text>
            <Text style={{ color: ringColor, fontWeight: '700', fontSize: 13 }}>{phaseLabel}</Text>
          </Ring>
        </View>

        {ex && ex.instructions.length > 0 && (
          <View style={[styles.howto, { backgroundColor: t.card }]}>
            {ex.instructions
              .filter((s) => !s.startsWith('Benefits:'))
              .slice(0, 4)
              .map((s, k) => (
                <Text key={k} style={{ color: t.text, fontSize: 14, lineHeight: 20, marginBottom: 4 }}>
                  {k + 1}. {s}
                </Text>
              ))}
          </View>
        )}
        {nextItem && <Text style={{ color: t.muted, marginTop: 12 }}>Next: {nextItem.name}</Text>}
      </ScrollView>
      {ex && (
        <Sheet t={t} visible={watching} onClose={() => setWatching(false)} title={ex.name}>
          {watching && <ExerciseVideo exercise={ex} flat />}
          <Text style={{ color: t.muted, fontSize: 12.5, marginTop: 10 }}>The timer is paused. Close this and tap play when you’re ready.</Text>
        </Sheet>
      )}

      <View style={[styles.controls, { paddingBottom: insets.bottom + 14, borderColor: t.border }]}>
        <Pressable onPress={() => goTo(Math.max(0, steps.findIndex((s) => s.item === Math.max(0, step.item - 1))))} style={[styles.ctrl, { backgroundColor: t.inputBg }]} accessibilityRole="button" accessibilityLabel="Previous stretch">
          <Ionicons name="play-skip-back" size={22} color={t.text} />
        </Pressable>
        <Pressable
          onPress={() => (pausedLeft != null ? (setEndsAt(Date.now() + pausedLeft * 1000), setPausedLeft(null)) : setPausedLeft(left))}
          style={[styles.ctrl, styles.play, { backgroundColor: t.accent }]}
          accessibilityRole="button"
          accessibilityLabel={pausedLeft != null ? "Resume" : "Pause"}
        >
          <Ionicons name={pausedLeft != null ? 'play' : 'pause'} size={30} color="#fff" />
        </Pressable>
        <Pressable
          onPress={() => {
            if (steps[i].phase === 'ready' || (steps[i].phase === 'go' && steps[i].side === 1 && left > steps[i].seconds * 0.5)) skipped.current.add(step.item);
            const nextItemStep = steps.findIndex((s, k) => k > i && s.item > step.item);
            goTo(nextItemStep < 0 ? steps.length : nextItemStep);
          }}
          style={[styles.ctrl, { backgroundColor: t.inputBg }]}
          accessibilityRole="button"
          accessibilityLabel="Skip stretch"
        >
          <Ionicons name="play-skip-forward" size={22} color={t.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  progress: { height: 4 },
  photo: { width: '100%', height: 200, borderRadius: 20, overflow: 'hidden' },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  watch: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
  howto: { borderRadius: 16, padding: 14, marginTop: 18, alignSelf: 'stretch' },
  controls: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 28, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth },
  ctrl: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  play: { width: 76, height: 76, borderRadius: 38 },
});
