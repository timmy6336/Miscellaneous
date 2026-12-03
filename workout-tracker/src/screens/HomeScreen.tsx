// Home: what to train today, muscle recovery, this week.

import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Bar } from '../components/visual';
import { addDays, daysBetween, fromKey } from '../dates';
import { isAvailable } from '../equipment';
import { BuildParams } from './StretchBuilder';
import { MUSCLE_LABEL } from '../exercises';
import { useStore } from '../store';
import { GOALS, muscleRecovery, recommend, recoveryList, routineMuscles, volumeOf } from '../training';
import { recoveryColor, recoverySoft, routineColor, shadow, Theme } from '../theme';
import { Routine } from '../types';
import { formatVolume, unitLabel } from '../units';

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export function HomeScreen({ onStart, onResume, onRoutines, onProfile, onBuild, onEquipment, onStretch }: { onStart: (r: Routine | null) => void; onResume: () => void; onRoutines: () => void; onProfile: () => void; onBuild: () => void; onEquipment: () => void; onStretch: (p: BuildParams) => void }) {
  const { t, routines, workouts, byId, today, profile, active, location, stretchLogs } = useStore();
  const now = Date.now();
  const rec = useMemo(() => recommend(routines, workouts, byId, today, now, profile.daysPerWeek), [routines, workouts, byId, today, profile.daysPerWeek]);
  const recovery = useMemo(() => recoveryList(muscleRecovery(workouts.filter((w) => w.endedAt), byId, now)), [workouts, byId]);
  const finished = workouts.filter((w) => w.endedAt);
  // Week = Monday..Sunday.
  const dow = (fromKey(today).getDay() + 6) % 7;
  const weekStart = addDays(today, -dow);
  const week = finished.filter((w) => w.date >= weekStart && w.date <= today);
  const weekVol = week.reduce((a, w) => a + w.exercises.reduce((b, e) => b + volumeOf(e.sets), 0), 0);
  const weekKcal = week.reduce((a, w) => a + (w.kcal ?? 0), 0);
  const u = profile.units;
  const best = rec.ranked[0];
  const profileIncomplete = !profile.weightKg || !profile.heightCm || !profile.birthYear;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.muted, fontWeight: '600' }}>
            {greeting()}
            {profile.name ? `, ${profile.name}` : ''}
          </Text>
          <Text style={[styles.h1, { color: t.text }]}>Let’s train</Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <Pressable onPress={onProfile} style={[styles.goalPill, { backgroundColor: t.accentSoft }]}>
            <Text>{GOALS[profile.goal].emoji}</Text>
            <Text style={{ color: t.accent, fontWeight: '700' }}>{GOALS[profile.goal].label}</Text>
          </Pressable>
          <Pressable onPress={onEquipment} style={[styles.goalPill, { backgroundColor: t.card }]} accessibilityLabel="Where you're training">
            <Ionicons name="location" size={14} color={t.muted} />
            <Text style={{ color: t.text, fontWeight: '600' }}>{location?.name ?? 'Anywhere'}</Text>
            <Ionicons name="chevron-down" size={14} color={t.muted} />
          </Pressable>
        </View>
      </View>

      {active ? (
        <Pressable onPress={onResume} style={[styles.hero, { backgroundColor: t.energy }, shadow(t, 2)]}>
          <Text style={styles.heroKicker}>IN PROGRESS</Text>
          <Text style={styles.heroTitle}>{active.name}</Text>
          <Text style={styles.heroSub}>
            Started {Math.round((now - active.startedAt) / 60000)} min ago · {active.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0)} sets done
          </Text>
          <View style={styles.heroBtn}>
            <Text style={{ color: t.energy, fontWeight: '800', fontSize: 16 }}>Resume</Text>
            <Ionicons name="play" size={18} color={t.energy} />
          </View>
        </Pressable>
      ) : routines.length === 0 ? (
        <View style={[styles.hero, { backgroundColor: t.accent }, shadow(t, 2)]}>
          <Text style={styles.heroKicker}>GET STARTED</Text>
          <Text style={styles.heroTitle}>Add your routines</Text>
          <Text style={styles.heroSub}>Paste your plan as text (or load the sample 4-day dumbbell plan) and every exercise comes with instructions, muscles and photos.</Text>
          <Pressable onPress={onRoutines} style={styles.heroBtn}>
            <Text style={{ color: t.accent, fontWeight: '800', fontSize: 16 }}>Set up routines</Text>
            <Ionicons name="arrow-forward" size={18} color={t.accent} />
          </Pressable>
        </View>
      ) : (
        <View style={[styles.hero, { backgroundColor: rec.rest ? t.good : t.accent }, shadow(t, 2)]}>
          <Text style={styles.heroKicker}>{rec.rest ? 'SUGGESTED: REST DAY' : 'SUGGESTED FOR TODAY'}</Text>
          <Text style={styles.heroTitle}>{rec.rest ? 'Recover 🌿' : rec.routine!.name}</Text>
          <Text style={styles.heroSub}>{rec.headline}</Text>
          {!rec.rest && rec.routine && (
            <Text style={[styles.heroSub, { marginTop: 4 }]} numberOfLines={2}>
              {rec.routine.exercises.map((e) => e.name).join(' · ')}
            </Text>
          )}
          <Pressable onPress={() => onStart(rec.rest ? best?.routine ?? null : rec.routine)} style={styles.heroBtn}>
            <Text style={{ color: rec.rest ? t.good : t.accent, fontWeight: '800', fontSize: 16 }}>{rec.rest ? `Train anyway: ${best?.routine.name ?? 'workout'}` : 'Start workout'}</Text>
            <Ionicons name="play" size={18} color={rec.rest ? t.good : t.accent} />
          </Pressable>
        </View>
      )}

      {(() => {
        const last = workouts.filter((w) => w.endedAt && w.date === today).sort((a, b) => b.startedAt - a.startedAt)[0];
        if (!last || stretchLogs.some((l) => l.workoutId === last.id && l.kind === 'post')) return null;
        return (
          <Pressable onPress={() => onStretch({ kind: 'post', workoutId: last.id })} style={({ pressed }) => [styles.build, { backgroundColor: t.accentSoft, opacity: pressed ? 0.8 : 1 }]}>
            <View style={[styles.buildIcon, { backgroundColor: t.card }]}>
              <Text style={{ fontSize: 22 }}>🧘</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontWeight: '800', fontSize: 16 }}>Cool down from {last.name}</Text>
              <Text style={{ color: t.muted, fontSize: 12.5 }}>A few minutes of stretching for the muscles you worked</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={t.faint} />
          </Pressable>
        );
      })()}

      {!active && (
        <Pressable onPress={onBuild} style={({ pressed }) => [styles.build, { backgroundColor: t.card, opacity: pressed ? 0.8 : 1 }, shadow(t)]}>
          <View style={[styles.buildIcon, { backgroundColor: t.energySoft }]}>
            <Ionicons name="sparkles" size={22} color={t.energy} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '800', fontSize: 16 }}>Build me a workout</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>From what's rested{location ? ` and the equipment at ${location.name}` : ''}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={t.faint} />
        </Pressable>
      )}

      <Pressable onPress={() => onStretch({ kind: active ? 'pre' : 'mobility' })} style={({ pressed }) => [styles.build, { backgroundColor: t.card, opacity: pressed ? 0.8 : 1 }, shadow(t)]}>
        <View style={[styles.buildIcon, { backgroundColor: t.goodSoft }]}>
          <Text style={{ fontSize: 22 }}>🤸</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontWeight: '800', fontSize: 16 }}>Stretch</Text>
          <Text style={{ color: t.muted, fontSize: 12.5 }}>Warm-up, cool-down or a mobility session</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={t.faint} />
      </Pressable>

      {routines.length > 1 && !active && (
        <View style={{ marginTop: 18 }}>
          <Text style={[styles.section, { color: t.muted }]}>Or pick one</Text>
          {rec.ranked.map((r) => (
            <Pressable key={r.routine.id} onPress={() => onStart(r.routine)} style={({ pressed }) => [styles.routine, { backgroundColor: t.card, opacity: pressed ? 0.7 : 1 }, shadow(t)]}>
              <View style={[styles.dot, { backgroundColor: routineColor(r.routine.name) }]} />
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>{r.routine.name}</Text>
                  <Text style={{ color: recoveryColor(t, r.readiness), fontWeight: '700', fontSize: 13 }}>{Math.round(r.readiness * 100)}% ready</Text>
                </View>
                <Bar t={t} value={r.readiness} goal={1} color={recoveryColor(t, r.readiness)} height={6} />
                <Text style={{ color: t.muted, fontSize: 12 }} numberOfLines={1}>
                  {[...routineMuscles(r.routine, byId).entries()]
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 4)
                    .map(([m]) => MUSCLE_LABEL[m])
                    .join(', ')}{' '}
                  · {r.lastDone ? `last ${daysBetween(r.lastDone, today) === 0 ? 'today' : `${daysBetween(r.lastDone, today)}d ago`}` : 'not done yet'}
                </Text>
                {location && (() => {
                  const n = r.routine.exercises.filter((e) => byId.get(e.exerciseId) && !isAvailable(byId.get(e.exerciseId)!, location)).length;
                  return n ? <Text style={{ color: t.warn, fontSize: 12, fontWeight: '600' }}>⚠ {n} exercise{n > 1 ? 's need' : ' needs'} gear not at {location.name} (swaps offered)</Text> : null;
                })()}
              </View>
              <Ionicons name="play-circle" size={30} color={t.accent} />
            </Pressable>
          ))}
        </View>
      )}

      {!active && (
        <Pressable onPress={() => onStart(null)} style={[styles.empty, { borderColor: t.border }]}>
          <Ionicons name="add" size={18} color={t.accent} />
          <Text style={{ color: t.accent, fontWeight: '700' }}>Start an empty workout</Text>
        </Pressable>
      )}

      <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
        <Text style={[styles.cardTitle, { color: t.text }]}>Muscle recovery</Text>
        <Text style={{ color: t.muted, fontSize: 12.5, marginBottom: 10 }}>Based on the sets you've done in the last few days.</Text>
        <View style={styles.muscles}>
          {recovery.map((m) => (
            <View key={m.muscle} style={[styles.muscle, { backgroundColor: recoverySoft(t, m.value) }]}>
              <Text style={{ color: t.text, fontWeight: '600', fontSize: 13 }}>{m.label}</Text>
              <Text style={{ color: recoveryColor(t, m.value), fontWeight: '800', fontSize: 13 }}>{Math.round(m.value * 100)}%</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
        <Text style={[styles.cardTitle, { color: t.text }]}>This week</Text>
        <View style={styles.weekRow}>
          {Array.from({ length: 7 }, (_, i) => {
            const d = addDays(weekStart, i);
            const done = finished.filter((w) => w.date === d);
            return (
              <View key={d} style={{ alignItems: 'center', flex: 1, gap: 4 }}>
                <Text style={{ color: d === today ? t.accent : t.muted, fontSize: 12, fontWeight: d === today ? '800' : '500' }}>{'MTWTFSS'[i]}</Text>
                <View style={[styles.weekDot, { backgroundColor: done.length ? routineColor(done[0].name) : d === today ? t.accentSoft : t.inputBg }]}>
                  {done.length > 0 && <Ionicons name="checkmark" size={16} color="#fff" />}
                </View>
              </View>
            );
          })}
        </View>
        <View style={styles.stats}>
          <Stat t={t} value={`${week.length}/${profile.daysPerWeek}`} label="workouts" />
          <Stat t={t} value={formatVolume(weekVol, u)} label={`${unitLabel(u)} lifted`} />
          <Stat t={t} value={weekKcal ? `~${weekKcal}` : '—'} label="kcal burned" />
        </View>
      </View>

      {profileIncomplete && (
        <Pressable onPress={onProfile} style={[styles.tip, { backgroundColor: t.warnSoft }]}>
          <Ionicons name="person-circle-outline" size={22} color={t.warn} />
          <Text style={{ color: t.text, flex: 1 }}>Add your height, weight and age in your profile so calorie estimates are accurate.</Text>
        </Pressable>
      )}
      {!!profile.healthNotes.trim() && (
        <View style={[styles.tip, { backgroundColor: t.inputBg }]}>
          <Ionicons name="medkit-outline" size={20} color={t.muted} />
          <Text style={{ color: t.muted, flex: 1 }}>{profile.healthNotes.trim()}</Text>
        </View>
      )}
    </ScrollView>
  );
}

function Stat({ t, value, label }: { t: Theme; value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ color: t.text, fontSize: 18, fontWeight: '800' }}>{value}</Text>
      <Text style={{ color: t.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, marginTop: 4 },
  h1: { fontSize: 30, fontWeight: '800' },
  goalPill: { flexDirection: 'row', gap: 6, alignItems: 'center', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
  hero: { borderRadius: 24, padding: 20 },
  heroKicker: { color: 'rgba(255,255,255,0.8)', fontWeight: '800', fontSize: 12, letterSpacing: 1 },
  heroTitle: { color: '#fff', fontSize: 28, fontWeight: '800', marginTop: 4 },
  heroSub: { color: 'rgba(255,255,255,0.9)', fontSize: 14, lineHeight: 20, marginTop: 6 },
  heroBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 14, marginTop: 16 },
  section: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 8 },
  routine: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 14, marginBottom: 10 },
  dot: { width: 10, height: 40, borderRadius: 5 },
  build: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 14, marginTop: 16 },
  buildIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  empty: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 16, paddingVertical: 14, marginTop: 6 },
  card: { borderRadius: 20, padding: 16, marginTop: 16 },
  cardTitle: { fontSize: 17, fontWeight: '800' },
  muscles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  muscle: { flexDirection: 'row', gap: 6, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  weekRow: { flexDirection: 'row', marginTop: 12 },
  weekDot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', marginTop: 16 },
  tip: { flexDirection: 'row', gap: 10, alignItems: 'center', borderRadius: 14, padding: 12, marginTop: 14 },
});
