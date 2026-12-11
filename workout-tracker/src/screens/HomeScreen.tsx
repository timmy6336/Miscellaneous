// Home: what to train today, muscle recovery, this week.

import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Bar } from '../components/visual';
import { addDays, DAY, daysBetween, fromKey, relative } from '../dates';
import { activeDays, consistency, effectivePlanDays, MINUTE_OPTIONS, StarterStage, starterStage, WeekPlan, weekPlan } from '../habits';
import { TodaySession, todaySession } from '../todayPlan';
import { Activity, ActivityGroup, ACTIVITY_KINDS, activitySummary, groupActivities } from '../activities';
import { ActivityPartsSheet, ActivitySheet } from '../components/ActivitySheet';
import { isAvailable } from '../equipment';
import { BuildParams } from './StretchBuilder';
import { MUSCLE_LABEL } from '../exercises';
import { useStore } from '../store';
import { GOALS, muscleRecovery, recommend, recoveryList, routineMuscles, volumeOf } from '../training';
import { recoveryColor, recoverySoft, routineColor, shadow, Theme } from '../theme';
import { Profile, Routine } from '../types';
import { formatVolume, unitLabel } from '../units';

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

type StartOpts = { warmup?: boolean; warmMin?: number; coolMin?: number | null; plannedMin?: number | null };

export function HomeScreen({
  onStart,
  onQuickStretch,
  onResume,
  onRoutines,
  onProfile,
  onBuild,
  onEquipment,
  onStretch,
}: {
  onStart: (r: Routine | null, opts?: StartOpts) => void;
  onQuickStretch: (minutes: number) => void;
  onResume: () => void;
  onRoutines: () => void;
  onProfile: () => void;
  onBuild: () => void;
  onEquipment: () => void;
  onStretch: (p: BuildParams) => void;
}) {
  const { t, routines, workouts, byId, library, today, profile, active, location, stretchLogs, settings, updateSettings, activities } = useStore();
  const [logging, setLogging] = useState<{ a: Activity | null } | null>(null);
  // This week's other activities, newest first.
  const recent = useMemo(() => groupActivities(activities.filter((a) => a.date >= addDays(today, -6))).slice(0, 3), [activities, today]);
  const [parts, setParts] = useState<ActivityGroup | null>(null);
  const now = Date.now();
  const [minutes, setMinutes] = useState(settings.sessionMinutes);
  const [seed, setSeed] = useState(1);
  const active_ = useMemo(() => activeDays(workouts, stretchLogs), [workouts, stretchLogs]);
  const plan = useMemo(() => weekPlan(effectivePlanDays(settings, today), active_, today, settings.planSince), [settings, active_, today]);
  const cons = useMemo(() => consistency(active_, plan.target, today), [active_, plan.target, today]);
  const coach = settings.coach;
  const stage = coach ? starterStage(settings.starter, today) : null;
  // Without the coach, routines are done as written.
  const asked = !coach && routines.length ? 0 : minutes;
  const session = useMemo(
    () => todaySession({ routines, workouts, activities, byId, library, today, now: Date.now(), profile, settings: coach ? settings : { ...settings, starter: null }, location, minutes: asked, seed }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [routines, workouts, activities, byId, library, today, profile, settings.starter, settings.mixUpDays, coach, location, asked, seed],
  );
  const rec = useMemo(() => recommend(routines, workouts, byId, today, now, profile.daysPerWeek, activities), [routines, workouts, byId, today, profile.daysPerWeek, activities]);
  const recovery = useMemo(() => recoveryList(muscleRecovery(workouts.filter((w) => w.endedAt), byId, now, activities)), [workouts, byId, activities]);
  const finished = workouts.filter((w) => w.endedAt);
  // Week = Monday..Sunday.
  const dow = (fromKey(today).getDay() + 6) % 7;
  const weekStart = addDays(today, -dow);
  const week = finished.filter((w) => w.date >= weekStart && w.date <= today);
  const weekVol = week.reduce((a, w) => a + w.exercises.reduce((b, e) => b + volumeOf(e.sets), 0), 0);
  const weekKcal = week.reduce((a, w) => a + (w.kcal ?? 0), 0) + activities.filter((a) => a.date >= weekStart && a.date <= today).reduce((s, a) => s + (a.kcal ?? 0), 0);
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
            Started {Math.round((now - active.startedAt) / 60000)} min ago · {active.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done && !s.warmup).length, 0)} sets done
          </Text>
          <View style={styles.heroBtn}>
            <Text style={{ color: t.energy, fontWeight: '800', fontSize: 16 }}>Resume</Text>
            <Ionicons name="play" size={18} color={t.energy} />
          </View>
        </Pressable>
      ) : (
        <TodayCard
          t={t}
          session={session}
          minutes={asked}
          coach={coach}
          setMinutes={(m) => (setMinutes(m), updateSettings({ sessionMinutes: m }))}
          plan={plan}
          today={today}
          stage={stage}
          trainedToday={active_.get(today) === 'workout'}
          hasRoutines={routines.length > 0}
          onStart={() => onStart(session.routine, { warmup: true, warmMin: session.warmMin, coolMin: session.coolMin, plannedMin: session.asked || null })}
          onShuffle={() => setSeed((x) => x + 1)}
          onCustomise={onBuild}
          onStretch={() => onQuickStretch(5)}
          onRoutines={onRoutines}
        />
      )}

      {coach && !!cons.today && (
        <View style={[styles.milestone, { backgroundColor: t.energySoft }]}>
          <Text style={{ fontSize: 28 }}>🎉</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '800', fontSize: 16 }}>{cons.today}</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>Consistency is what changes things. Keep it up.</Text>
          </View>
          <Pressable
            onPress={() => Share.share({ message: `${cons.today} ${cons.streak > 1 ? `${cons.streak}-week streak. ` : ''}Tracking it with Rep Log 💪` }).catch(() => {})}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Share"
          >
            <Ionicons name="share-social-outline" size={22} color={t.energy} />
          </Pressable>
        </View>
      )}

      <WeekCard t={t} coach={coach} extras={new Map(activities.filter((a) => a.date >= weekStart).map((a) => [a.date, ACTIVITY_KINDS[a.kind].emoji]))} volume={weekVol} units={u} plan={plan} cons={cons} stage={stage} today={today} names={new Map(finished.filter((w) => w.date >= weekStart).map((w) => [w.date, w.name]))} kcal={weekKcal} onPlan={onProfile} />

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

      <Pressable onPress={() => setLogging({ a: null })} style={({ pressed }) => [styles.build, { backgroundColor: t.card, opacity: pressed ? 0.8 : 1 }, shadow(t)]} accessibilityRole="button">
        <View style={[styles.buildIcon, { backgroundColor: t.accentSoft }]}>
          <Text style={{ fontSize: 22 }}>🥾</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontWeight: '800', fontSize: 16 }}>Log a hike, run or ride</Text>
          <Text style={{ color: t.muted, fontSize: 12.5 }}>{settings.health ? 'Ones from AllTrails, Strava… sync in from Health Connect' : 'Or import a GPX file; counts towards recovery'}</Text>
        </View>
        <Ionicons name="add-circle" size={24} color={t.accent} />
      </Pressable>
      {recent.length > 0 && (
        <View style={{ marginTop: 10, gap: 8 }}>
          {recent.map((g) => {
            const a = g.total;
            return (
            <Pressable key={g.key} onPress={() => (g.items.length === 1 ? setLogging({ a }) : setParts(g))} style={[styles.activity, { backgroundColor: t.card }, shadow(t)]} accessibilityRole="button">
              <Text style={{ fontSize: 20 }}>{ACTIVITY_KINDS[a.kind].emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontWeight: '700' }} numberOfLines={1}>
                  {g.label} <Text style={{ color: t.muted, fontWeight: '400' }}>· {relative(a.date, today)}</Text>
                </Text>
                <Text style={{ color: t.muted, fontSize: 12.5 }} numberOfLines={1}>
                  {activitySummary(a, profile.units)}
                  {a.app ? ` · ${a.app}` : ''}
                </Text>
              </View>
            </Pressable>
            );
          })}
        </View>
      )}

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
        <Text style={{ color: t.muted, fontSize: 12.5, marginBottom: 10 }}>Based on the sets and activities from the last few days.</Text>
        <View style={styles.muscles}>
          {recovery.map((m) => (
            <View key={m.muscle} style={[styles.muscle, { backgroundColor: recoverySoft(t, m.value) }]}>
              <Text style={{ color: t.text, fontWeight: '600', fontSize: 13 }}>{m.label}</Text>
              <Text style={{ color: recoveryColor(t, m.value), fontWeight: '800', fontSize: 13 }}>{Math.round(m.value * 100)}%</Text>
            </View>
          ))}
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
      <ActivitySheet visible={!!logging} editing={logging?.a ?? null} onClose={() => setLogging(null)} />
      <ActivityPartsSheet group={parts} onClose={() => setParts(null)} onOpen={(a) => (setParts(null), setLogging({ a }))} />
    </ScrollView>
  );
}

function TodayCard({
  t,
  session,
  minutes,
  setMinutes,
  coach,
  plan,
  today,
  stage,
  trainedToday,
  hasRoutines,
  onStart,
  onShuffle,
  onCustomise,
  onStretch,
  onRoutines,
}: {
  t: Theme;
  session: TodaySession;
  minutes: number;
  setMinutes: (m: number) => void;
  coach: boolean;
  plan: WeekPlan;
  today: string;
  stage: StarterStage | null;
  trainedToday: boolean;
  hasRoutines: boolean;
  onStart: () => void;
  onShuffle: () => void;
  onCustomise: () => void;
  onStretch: () => void;
  onRoutines: () => void;
}) {
  const todayStatus = plan.days.find((d) => d.date === today)?.status;
  const rest = hasRoutines && session.rec.rest && !trainedToday;
  const starter = stage && !stage.finished;
  const kicker = !coach
    ? trainedToday
      ? 'TRAINED TODAY ✓'
      : rest
        ? 'SUGGESTED: REST DAY'
        : 'SUGGESTED FOR TODAY'
    : trainedToday
    ? 'DONE TODAY ✓ · BONUS SESSION?'
    : starter
      ? `STARTER PLAN · WEEK ${stage!.week} OF 4`
      : rest
        ? 'REST DAY SUGGESTED · OPTIONAL'
        : todayStatus === 'moved'
          ? 'MAKE-UP SESSION · NEVER MISS TWICE'
          : todayStatus === 'planned'
            ? 'TODAY’S WORKOUT'
            : 'OFF DAY · BONUS SESSION?';
  const bg = trainedToday || rest ? t.good : t.accent;
  const n = session.routine.exercises.length;
  const [bonus, setBonus] = useState(false);
  if (trainedToday && !bonus)
    return (
      <View style={[styles.hero, { backgroundColor: t.good }, shadow(t, 2)]}>
        <Text style={styles.heroKicker}>{coach ? 'DONE TODAY ✓' : 'TRAINED TODAY ✓'}</Text>
        <Text style={styles.heroTitle}>{coach ? 'Nice work 🎉' : 'Recover 🌿'}</Text>
        <Text style={styles.heroSub}>
          {plan.remaining ? `${plan.done} of ${plan.target} this week. ` : 'Week complete. '}
          {coach ? 'Recover, eat some protein and sleep well. That’s where the progress happens.' : 'Next suggestion tomorrow, based on what’s recovered.'}
        </Text>
        <View style={styles.heroLinks}>
          {coach && (
            <Pressable onPress={onStretch} hitSlop={6} style={styles.heroLink} accessibilityRole="button">
              <Text style={{ fontSize: 13 }}>🧘</Text>
              <Text style={styles.heroLinkText}>Stretch 5 min</Text>
            </Pressable>
          )}
          <Pressable onPress={() => setBonus(true)} hitSlop={6} style={styles.heroLink} accessibilityRole="button">
            <Ionicons name="add-circle-outline" size={15} color="#fff" />
            <Text style={styles.heroLinkText}>{coach ? 'Bonus session' : 'Train again'}</Text>
          </Pressable>
        </View>
      </View>
    );
  // With a routine, only offer times shorter than the routine itself.
  const options = [...MINUTE_OPTIONS.filter((m) => session.full == null || m < session.full - 3).map((m) => ({ m, label: `${m}` })), ...(session.full != null || (hasRoutines && session.source === 'routine') ? [{ m: 0, label: `Full${session.full ? ` · ${session.full}` : ''}` }] : [])];
  return (
    <View style={[styles.hero, { backgroundColor: bg }, shadow(t, 2)]}>
      <Text style={styles.heroKicker}>{kicker}</Text>
      <Text style={styles.heroTitle}>{session.title}</Text>
      {!coach && !rest && session.source === 'routine' && <Text style={styles.heroSub}>{session.rec.headline}</Text>}
      {rest && <Text style={styles.heroSub}>{session.rec.headline}{coach ? ' Here’s something light if you still want to move.' : ' Or, if you’re training anyway:'}</Text>}
      {starter && !rest && <Text style={styles.heroSub}>{stage!.focus}</Text>}
      {(coach || session.source !== 'routine') && (
      <View style={styles.minRow} accessibilityRole="radiogroup" accessibilityLabel="Minutes you have">
        <Ionicons name="time-outline" size={16} color="rgba(255,255,255,0.85)" />
        {options.map((o) => {
          const on = o.m === minutes || (o.m === 0 && minutes === 0);
          return (
            <Pressable key={o.m} onPress={() => setMinutes(o.m)} style={[styles.minChip, on && { backgroundColor: '#fff' }]} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={o.m ? `${o.m} minutes` : 'Full routine'}>
              <Text style={{ color: on ? bg : '#fff', fontWeight: '800', fontSize: 13 }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      )}
      <Text style={[styles.heroSub, { marginTop: 8 }]}>
        About {session.minutes} min: warm-up, {n} exercise{n === 1 ? '' : 's'}, cool-down
      </Text>
      <Text style={[styles.heroSub, { marginTop: 2, opacity: 0.85 }]} numberOfLines={2}>
        {session.routine.exercises.map((e) => e.name).join(' · ')}
      </Text>
      <Pressable onPress={onStart} disabled={!n} style={[styles.heroBtn, !n && { opacity: 0.5 }]} accessibilityRole="button" accessibilityLabel="Start today's session">
        <Ionicons name="play" size={18} color={bg} />
        <Text style={{ color: bg, fontWeight: '800', fontSize: 16 }}>Start · {session.minutes} min</Text>
      </Pressable>
      <View style={styles.heroLinks}>
        {session.source !== 'routine' && (
          <Pressable onPress={onShuffle} hitSlop={6} style={styles.heroLink} accessibilityRole="button">
            <Ionicons name="shuffle" size={15} color="#fff" />
            <Text style={styles.heroLinkText}>Shuffle</Text>
          </Pressable>
        )}
        <Pressable onPress={hasRoutines && session.source === 'routine' ? onRoutines : onCustomise} hitSlop={6} style={styles.heroLink} accessibilityRole="button">
          <Ionicons name="options-outline" size={15} color="#fff" />
          <Text style={styles.heroLinkText}>{hasRoutines && session.source === 'routine' ? 'Other routine' : 'Customise'}</Text>
        </Pressable>
        {coach && (
          <Pressable onPress={onStretch} hitSlop={6} style={styles.heroLink} accessibilityRole="button">
            <Text style={{ fontSize: 13 }}>🧘</Text>
            <Text style={styles.heroLinkText}>Just stretch 5 min</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function WeekCard({ t, coach, extras, volume, units, plan, cons, stage, today, names, kcal, onPlan }: { t: Theme; coach: boolean; extras: Map<string, string>; volume: number; units: Profile['units']; plan: WeekPlan; cons: ReturnType<typeof consistency>; stage: StarterStage | null; today: string; names: Map<string, string>; kcal: number; onPlan: () => void }) {
  const moved = plan.days.filter((d) => d.status === 'moved');
  const missed = plan.days.filter((d) => d.status === 'missed');
  const note =
    plan.remaining === 0
      ? `${plan.target === 1 ? 'Done' : `All ${plan.target} done`} this week.${coach ? ' Anything more is a bonus.' : ''}`
      : coach && moved.length && missed.length
        ? `Missed ${missed.map((d) => DAY[fromKey(d.date).getDay()]).join(', ')}? No problem: moved to ${moved.map((d) => (d.date === today ? 'today' : DAY[fromKey(d.date).getDay()])).join(' and ')}.`
        : `${plan.done} of ${plan.target} done · ${plan.remaining} to go`;
  return (
    <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={[styles.cardTitle, { color: t.text, flex: 1 }]}>{stage && !stage.finished ? `Starter week ${stage.week} of 4` : 'This week'}</Text>
        <Pressable onPress={onPlan} hitSlop={8} accessibilityRole="button">
          <Text style={{ color: t.accent, fontWeight: '700', fontSize: 13 }}>Edit plan</Text>
        </Pressable>
      </View>
      <View style={styles.weekRow}>
        {plan.days.map((d, i) => {
          const isToday = d.date === today;
          const bg = d.status === 'done' ? routineColor(names.get(d.date) ?? 'W') : d.status === 'stretch' ? t.goodSoft : d.status === 'planned' || d.status === 'moved' ? t.accentSoft : t.inputBg;
          return (
            <View key={d.date} style={{ alignItems: 'center', flex: 1, gap: 4 }} accessibilityLabel={`${DAY[fromKey(d.date).getDay()]}: ${d.status}`}>
              <Text style={{ color: isToday ? t.accent : t.muted, fontSize: 12, fontWeight: isToday ? '800' : '500' }}>{'MTWTFSS'[i]}</Text>
              <View style={[styles.weekDot, { backgroundColor: bg }, (d.status === 'moved' || isToday) && { borderWidth: 2, borderColor: t.accent, borderStyle: d.status === 'moved' ? 'dashed' : 'solid' }]}>
                {d.status === 'done' && <Ionicons name="checkmark" size={16} color="#fff" />}
                {d.status === 'stretch' && <Text style={{ fontSize: 12 }}>🧘</Text>}
                {(d.status === 'planned' || d.status === 'moved') && !extras.has(d.date) && <Ionicons name="barbell-outline" size={14} color={t.accent} />}
                {d.status === 'missed' && !extras.has(d.date) && <View style={{ width: 8, height: 2, backgroundColor: t.faint, borderRadius: 1 }} />}
                {/* Hikes, runs… shown for reference; they don't tick off a workout day. */}
                {d.status !== 'done' && extras.has(d.date) && <Text style={{ fontSize: 13 }}>{extras.get(d.date)}</Text>}
              </View>
            </View>
          );
        })}
      </View>
      <Text style={{ color: t.muted, fontSize: 12.5, textAlign: 'center', marginTop: 10 }}>{note}</Text>
      {coach ? (
        <View style={styles.stats}>
          <Stat t={t} value={cons.streak ? `🔥 ${cons.streak}` : '—'} label="week streak" />
          <Stat t={t} value={String(cons.days)} label="days showed up" />
          <Stat t={t} value={kcal ? `~${kcal}` : '—'} label="kcal this week" />
        </View>
      ) : (
        <View style={styles.stats}>
          <Stat t={t} value={`${plan.done}/${plan.target}`} label="workouts" />
          <Stat t={t} value={formatVolume(volume, units)} label={`${unitLabel(units)} lifted`} />
          <Stat t={t} value={kcal ? `~${kcal}` : '—'} label="kcal burned" />
        </View>
      )}
      {coach && cons.nextDays != null && (
        <Text style={{ color: t.faint, fontSize: 12, textAlign: 'center', marginTop: 8 }}>
          {cons.nextDays - cons.days} more day{cons.nextDays - cons.days === 1 ? '' : 's'} to your {cons.nextDays}-day milestone{cons.best > cons.streak ? ` · best streak ${cons.best} weeks` : ''}
        </Text>
      )}
    </View>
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
  minRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  minChip: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)' },
  heroLinks: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 18, marginTop: 12 },
  heroLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  heroLinkText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  activity: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  milestone: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 14, marginTop: 16 },
});
