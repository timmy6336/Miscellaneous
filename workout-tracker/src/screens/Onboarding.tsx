// First run: three quick questions, then straight into a first workout.

import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Button, Chip, Stepper } from '../components/ui';
import { DAY } from '../dates';
import { DEFAULT_LOCATIONS, Equipment, Location } from '../equipment';
import { defaultPlanDays, MINUTE_OPTIONS, STARTER } from '../habits';
import { askPermission } from '../notify';
import { useStore } from '../store';
import { shadow, Theme } from '../theme';
import { Experience, Goal, Settings } from '../types';
import { fromShown, unitLabel } from '../units';

type Where = 'none' | 'home' | 'gym';
export type FirstRun = { settings: Partial<Settings>; location: Location | null; minutes: number };

const GOAL_CHOICES: { goal: Goal; emoji: string; label: string; sub: string }[] = [
  { goal: 'maintain', emoji: '🌱', label: 'Get fit and healthy', sub: 'Feel better, move better' },
  { goal: 'muscle', emoji: '💪', label: 'Build muscle', sub: 'Look and feel stronger' },
  { goal: 'fat_loss', emoji: '🔥', label: 'Lose fat', sub: 'Keep muscle while you slim down' },
  { goal: 'strength', emoji: '🏋️', label: 'Get stronger', sub: 'Lift heavier' },
  { goal: 'endurance', emoji: '🏃', label: 'Endurance and tone', sub: 'Lighter, more reps' },
];
const EXPERIENCE: { key: Experience; label: string }[] = [
  { key: 'beginner', label: 'New to this' },
  { key: 'intermediate', label: 'Some experience' },
  { key: 'advanced', label: 'Experienced' },
];
const EXTRAS: { key: Equipment; label: string }[] = [
  { key: 'bench', label: 'Bench' },
  { key: 'pullup_bar', label: 'Pull-up bar' },
  { key: 'bands', label: 'Bands' },
  { key: 'kettlebells', label: 'Kettlebells' },
];
const TIMES = [
  { v: '07:00', label: 'Morning · 7:00' },
  { v: '12:00', label: 'Lunch · 12:00' },
  { v: '17:30', label: 'After work · 5:30' },
  { v: '19:30', label: 'Evening · 7:30' },
];

export function Onboarding({ onDone }: { onDone: (first: FirstRun | null) => void }) {
  const store = useStore();
  const { t, profile, settings } = store;
  const u = profile.units;
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState<Goal>('maintain');
  const [exp, setExp] = useState<Experience>('beginner');
  const [where, setWhere] = useState<Where>('home');
  const [dumbbells, setDumbbells] = useState(true);
  const [extras, setExtras] = useState<Equipment[]>(['bench']);
  const [maxDb, setMaxDb] = useState(u === 'imperial' ? 50 : 22.5);
  const [days, setDays] = useState<number[]>(defaultPlanDays(3));
  const [minutes, setMinutes] = useState(20);
  const [remind, setRemind] = useState(true);
  const [time, setTime] = useState('17:30');
  const [starter, setStarter] = useState(true);
  const [coachPref, setCoachPref] = useState<boolean | null>(null);
  // The habit coach is on for beginners unless they say otherwise.
  const coach = coachPref ?? exp === 'beginner';
  const beginner = exp === 'beginner';

  const finish = async (startNow: boolean) => {
    const home: Location = { ...DEFAULT_LOCATIONS[0], equipment: where === 'none' ? [] : [...(dumbbells ? (['dumbbells'] as Equipment[]) : []), ...extras], maxDumbbellKg: dumbbells ? fromShown(maxDb, u) : null };
    const locations = [home, ...settings.locations.filter((l) => l.id !== 'home')];
    const locationId = where === 'gym' ? 'gym' : 'home';
    const reminders = remind ? await askPermission() : false;
    const patch: Partial<Settings> = {
      onboarded: true,
      coach,
      locations,
      locationId,
      planDays: days,
      planSince: store.today,
      sessionMinutes: minutes,
      reminders,
      reminderTime: time,
      starter: coach && beginner && starter ? { startedOn: store.today } : null,
    };
    store.setProfile({ ...profile, goal, experience: exp, daysPerWeek: days.length });
    store.updateSettings(patch);
    onDone(startNow ? { settings: patch, location: locations.find((l) => l.id === locationId) ?? null, minutes: coach && beginner && starter ? STARTER[0].minutes : minutes } : null);
  };

  const pages = [
    // 0: goal + experience
    <View key="goal">
      <Text style={[styles.h1, { color: t.text }]}>What brings you here?</Text>
      <Text style={[styles.sub, { color: t.muted }]}>Three quick questions and you’re training. You can change any of it later.</Text>
      {GOAL_CHOICES.map((g) => (
        <Choice key={g.goal} t={t} on={goal === g.goal} emoji={g.emoji} label={g.label} sub={g.sub} onPress={() => setGoal(g.goal)} />
      ))}
      <Text style={[styles.label, { color: t.muted }]}>LIFTING EXPERIENCE</Text>
      <View style={styles.chips}>
        {EXPERIENCE.map((e) => (
          <Chip key={e.key} t={t} label={e.label} on={exp === e.key} onPress={() => setExp(e.key)} />
        ))}
      </View>
    </View>,
    // 1: where
    <View key="where">
      <Text style={[styles.h1, { color: t.text }]}>Where will you train?</Text>
      <Text style={[styles.sub, { color: t.muted }]}>Workouts only use what you have.</Text>
      <Choice t={t} on={where === 'none'} emoji="🏠" label="At home, no equipment" sub="Bodyweight only" onPress={() => setWhere('none')} />
      <Choice t={t} on={where === 'home'} emoji="🏋️" label="At home, with some gear" sub="Dumbbells, a bench, bands…" onPress={() => setWhere('home')} />
      <Choice t={t} on={where === 'gym'} emoji="🏢" label="At a gym" sub="Everything available" onPress={() => setWhere('gym')} />
      {where === 'home' && (
        <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
          <Pressable onPress={() => setDumbbells(!dumbbells)} style={styles.row} accessibilityRole="checkbox" accessibilityState={{ checked: dumbbells }}>
            <Ionicons name={dumbbells ? 'checkbox' : 'square-outline'} size={22} color={t.accent} />
            <Text style={{ color: t.text, flex: 1, fontWeight: '600' }}>Dumbbells</Text>
          </Pressable>
          {dumbbells && (
            <View style={[styles.row, { marginTop: 4 }]}>
              <Text style={{ color: t.muted, flex: 1 }}>Heaviest, each ({unitLabel(u)})</Text>
              <Stepper t={t} value={maxDb} onChange={setMaxDb} min={u === 'imperial' ? 5 : 2.5} max={u === 'imperial' ? 150 : 70} step={u === 'imperial' ? 5 : 2.5} />
            </View>
          )}
          <View style={[styles.chips, { marginTop: 8 }]}>
            {EXTRAS.map((x) => (
              <Chip key={x.key} t={t} label={x.label} on={extras.includes(x.key)} onPress={() => setExtras(extras.includes(x.key) ? extras.filter((k) => k !== x.key) : [...extras, x.key])} />
            ))}
          </View>
        </View>
      )}
    </View>,
    // 2: plan
    <View key="plan">
      <Text style={[styles.h1, { color: t.text }]}>Make it a habit</Text>
      <Text style={[styles.sub, { color: t.muted }]}>Pick days that realistically work. Showing up beats perfect plans; if you miss one, the week reshuffles.</Text>
      <Text style={[styles.label, { color: t.muted }]}>DAYS</Text>
      <View style={styles.days}>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => {
          const on = days.includes(d);
          return (
            <Pressable key={d} onPress={() => setDays(on ? days.filter((x) => x !== d) : [...days, d])} style={[styles.day, { backgroundColor: on ? t.accent : t.inputBg }]} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={DAY[d]}>
              <Text style={{ color: on ? '#fff' : t.text, fontWeight: '700' }}>{DAY[d].slice(0, 2)}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ color: t.faint, fontSize: 12.5, marginTop: 6 }}>{days.length} day{days.length === 1 ? '' : 's'} a week{days.length > 4 && beginner ? '. Lots for a beginner; 2–3 is plenty to start.' : ''}</Text>
      <Text style={[styles.label, { color: t.muted }]}>TIME YOU USUALLY HAVE</Text>
      <View style={styles.chips}>
        {MINUTE_OPTIONS.map((m) => (
          <Chip key={m} t={t} label={`${m} min`} on={minutes === m} onPress={() => setMinutes(m)} />
        ))}
      </View>
      <View style={[styles.card, { backgroundColor: t.card }, shadow(t)]}>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '700' }}>Remind me on those days</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>A friendly nudge, never more than one a day</Text>
          </View>
          <Switch value={remind} onValueChange={setRemind} trackColor={{ true: t.accent }} />
        </View>
        {remind && (
          <View style={[styles.chips, { marginTop: 10 }]}>
            {TIMES.map((x) => (
              <Chip key={x.v} t={t} label={x.label} on={time === x.v} onPress={() => setTime(x.v)} />
            ))}
          </View>
        )}
      </View>
      <View style={[styles.card, styles.row, { backgroundColor: t.card }, shadow(t)]}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontWeight: '700' }}>Habit coach</Text>
          <Text style={{ color: t.muted, fontSize: 12.5 }}>Sessions sized to your time, streaks, gentle nudges. Turn off for a plain routine tracker with recommendations.</Text>
        </View>
        <Switch value={coach} onValueChange={setCoachPref} trackColor={{ true: t.good }} />
      </View>
      {coach && beginner && (
        <Pressable onPress={() => setStarter(!starter)} style={[styles.card, styles.row, { backgroundColor: starter ? t.goodSoft : t.card }, shadow(t)]} accessibilityRole="checkbox" accessibilityState={{ checked: starter }}>
          <Ionicons name={starter ? 'checkbox' : 'square-outline'} size={22} color={t.good} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '700' }}>Start with the 4-week starter plan</Text>
            <Text style={{ color: t.muted, fontSize: 12.5 }}>Two 20-minute full-body sessions a week, building to three 30-minute ones. Easy to stick with.</Text>
          </View>
        </Pressable>
      )}
    </View>,
  ];

  const last = step === pages.length - 1;
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.progress}>
        {pages.map((_, i) => (
          <View key={i} style={[styles.dot, { backgroundColor: i <= step ? t.accent : t.border }]} />
        ))}
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>{pages[step]}</ScrollView>
      <View style={[styles.bottom, { borderColor: t.border }]}>
        {last ? (
          <>
            <Button t={t} icon="play" label="Start my first workout" disabled={!days.length} onPress={() => finish(true)} />
            <Button t={t} kind="ghost" label="Look around first" disabled={!days.length} onPress={() => finish(false)} style={{ marginTop: 4 }} />
          </>
        ) : (
          <Button t={t} icon="arrow-forward" label="Next" onPress={() => setStep(step + 1)} />
        )}
        {step > 0 && <Button t={t} kind="ghost" label="Back" onPress={() => setStep(step - 1)} style={{ marginTop: 2 }} />}
        {step === 0 && (
          <Pressable onPress={() => (store.updateSettings({ onboarded: true }), onDone(null))} style={{ alignSelf: 'center', padding: 8 }}>
            <Text style={{ color: t.faint }}>Skip setup</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function Choice({ t, on, emoji, label, sub, onPress }: { t: Theme; on: boolean; emoji: string; label: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.choice, { backgroundColor: on ? t.accentSoft : t.card, borderColor: on ? t.accent : 'transparent' }, shadow(t)]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
      <Text style={{ fontSize: 26 }}>{emoji}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontWeight: '800', fontSize: 16 }}>{label}</Text>
        <Text style={{ color: t.muted, fontSize: 13 }}>{sub}</Text>
      </View>
      <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? t.accent : t.faint} />
    </Pressable>
  );
}

/** The same time choices, for the profile screen. */
export const REMINDER_TIMES = TIMES;

const styles = StyleSheet.create({
  progress: { flexDirection: 'row', gap: 6, justifyContent: 'center', paddingTop: 12 },
  dot: { width: 28, height: 5, borderRadius: 3 },
  h1: { fontSize: 28, fontWeight: '800', marginTop: 8 },
  sub: { fontSize: 15, lineHeight: 21, marginTop: 6, marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, marginTop: 20, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 18, padding: 14, marginTop: 10, borderWidth: 2 },
  card: { borderRadius: 18, padding: 14, marginTop: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  days: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  bottom: { padding: 16, borderTopWidth: StyleSheet.hairlineWidth },
});
