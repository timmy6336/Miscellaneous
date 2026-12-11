import { Ionicons } from '@expo/vector-icons';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { parseProfileLink } from './src/link';
import { readActivities, readBodyComposition, readHealth } from './src/health';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BodyScans } from './src/screens/BodyScans';
import { BuildScreen } from './src/screens/BuildScreen';
import { EquipmentScreen } from './src/screens/EquipmentScreen';
import { ExerciseDetail } from './src/screens/ExerciseDetail';
import { HistoryScreen, WorkoutDetail } from './src/screens/HistoryScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { RoutineEditor } from './src/screens/RoutineEditor';
import { RoutinesScreen } from './src/screens/RoutinesScreen';
import { WorkoutScreen } from './src/screens/WorkoutScreen';
import { StretchBuilder, BuildParams } from './src/screens/StretchBuilder';
import { StretchPlayer } from './src/screens/StretchPlayer';
import { StretchSession } from './src/screens/WorkoutScreen';
import { startWorkout } from './src/session';
import { activeDays, consistency, effectivePlanDays, upcomingReminders, weekPlan } from './src/habits';
import { updateWidget } from './src/widget/update';
import { clearLastResponse, scheduleReminders, useLastNotificationResponse } from './src/notify';
import { Onboarding } from './src/screens/Onboarding';
import { planStretches, warmupFor } from './src/stretching';
import { todaySession } from './src/todayPlan';
import { StoreProvider, useStore } from './src/store';
import { Theme } from './src/theme';
import { Routine } from './src/types';

SplashScreen.preventAutoHideAsync().catch(() => {});

type Tab = 'home' | 'routines' | 'history' | 'library' | 'profile';
type Route =
  | { name: 'workout' }
  | { name: 'exercise'; id: string }
  | { name: 'routine'; routine: Routine; isNew: boolean }
  | { name: 'past'; id: string }
  | { name: 'build' }
  | { name: 'equipment' }
  | { name: 'scans' }
  | { name: 'stretchBuild'; params: BuildParams }
  | { name: 'stretchPlay'; session: StretchSession };

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider fallback={(t) => <View style={{ flex: 1, backgroundColor: t.bg }} />}>
        <Main />
      </StoreProvider>
    </SafeAreaProvider>
  );
}

function Main() {
  const store = useStore();
  const { t, active, byId, workouts } = store;
  const [tab, setTab] = useState<Tab>('home');
  const [stack, setStack] = useState<Route[]>([]);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  const push = (r: Route) => setStack((s) => [...s, r]);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const openExercise = (id: string) => push({ name: 'exercise', id });

  /** A short general stretch (the daily reminder, or "just stretch" on a busy day). */
  const quickStretch = (minutes: number) => {
    const p = planStretches({ kind: 'mobility', muscles: new Map(), minutes, location: store.location, seed: Number(store.today.replace(/-/g, '')) }, store.library);
    push({ name: 'stretchPlay', session: { items: p.items, name: `${minutes}-minute stretch`, kind: 'mobility' } });
  };

  const start = (routine: Routine | null, opts: { warmup?: boolean; warmMin?: number; coolMin?: number | null; plannedMin?: number | null } = {}) => {
    if (active) {
      Alert.alert('A workout is already running', `Finish or discard “${active.name}” first.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Go to it', onPress: () => push({ name: 'workout' }) },
      ]);
      return;
    }
    const w = { ...startWorkout(routine, byId, { workouts, goal: store.profile.goal, units: store.profile.units, today: store.today, location: store.location, warmups: store.settings.warmupSets !== false }), plannedMin: opts.plannedMin ?? null, cooldownMin: opts.coolMin ?? null };
    store.upsertWorkout(w);
    // Warm up for exactly these exercises first (a linked saved warm-up wins); closing it lands in the workout.
    const saved = routine?.warmupId && routine.warmupId !== 'none' ? store.stretches.find((s) => s.id === routine.warmupId) : null;
    const warm: StretchSession | null = !opts.warmup
      ? null
      : saved
        ? { items: saved.items, name: saved.name, kind: 'pre', workoutId: w.id }
        : { ...warmupFor(w.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.length })), byId, store.library, store.location, opts.warmMin ?? 6), workoutId: w.id };
    // Starting from the builder replaces it with the workout.
    setStack((s) => [...s.filter((r) => r.name !== 'build'), { name: 'workout' }, ...(warm ? [{ name: 'stretchPlay' as const, session: warm }] : [])]);
  };

  // Keep reminders in step with the plan and what you've done.
  const { settings, stretchLogs, today, routines, profile } = store;
  const active_ = useMemo(() => activeDays(workouts, stretchLogs), [workouts, stretchLogs]);
  const reminderKey = JSON.stringify([settings.reminders, settings.reminderTime, settings.stretchReminder, settings.stretchTime, settings.planDays, settings.starter, settings.sessionMinutes, settings.locationId, profile.goal, today, t.scheme, routines.map((r) => r.id + r.updatedAt), [...active_.keys()].filter((d) => d >= today.slice(0, 8))]);
  useEffect(() => {
    if (!settings.onboarded) return;
    const id = setTimeout(() => {
      let todayLabel: string | undefined;
      try {
        const s = todaySession({ routines, workouts, activities: store.activities, byId, library: store.library, today, now: Date.now(), profile, settings, location: store.location, minutes: settings.sessionMinutes });
        todayLabel = `${s.title} · about ${s.minutes} min`;
        // The home-screen widget shows the same thing.
        const plan = weekPlan(effectivePlanDays(settings, today), active_, today, settings.planSince);
        const cons = consistency(active_, plan.target, today);
        const trainedToday = active_.get(today) === 'workout';
        const st = plan.days.find((d) => d.date === today)?.status;
        updateWidget({
          date: today,
          kicker: trainedToday ? 'DONE TODAY ✓' : st === 'moved' ? 'MAKE-UP SESSION' : st === 'planned' ? 'TODAY' : 'OFF DAY · OPTIONAL',
          title: trainedToday ? 'Nice work 🎉' : s.title,
          sub: trainedToday ? `${plan.done} of ${plan.target} this week` : `${s.minutes} min · warm-up & cool-down`,
          trainedToday,
          streak: cons.streak,
          days: plan.days.map((d) => d.status),
          todayIndex: plan.days.findIndex((d) => d.date === today),
          dark: t.scheme === 'dark',
        });
      } catch {}
      scheduleReminders(upcomingReminders({ settings, active: active_, today, now: new Date(), todayLabel }));
    }, 1500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reminderKey, settings.onboarded]);

  // App links: body stats from Recipe Book; "train" (from the home-screen widget) opens Train.
  const storeRef = useRef(store);
  storeRef.current = store;
  useEffect(() => {
    const handle = (url: string | null | undefined) => {
      if (!url) return;
      const s = storeRef.current;
      const p = parseProfileLink(url);
      if (p) {
        s.setProfile({ ...s.profile, sex: p.sex, birthYear: p.birthYear, heightCm: p.heightCm, weightKg: p.weightKg, units: p.units ?? s.profile.units });
        s.logBodyWeight(s.today, p.weightKg);
        setStack([]);
        setTab('profile');
        Alert.alert('Profile updated', 'Height, weight and age came from Recipe Book, so calorie estimates use them.');
      } else if (/^replog:\/\/+train/i.test(url)) {
        setTab('home');
        setStack(s.active ? [{ name: 'workout' }] : []);
      } else if (/^replog:\/\/+stretch/i.test(url)) {
        setTab('home');
        setStack([]);
        quickStretch(2);
      }
    };
    Linking.getInitialURL().then(handle).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => handle(e.url));
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Health Connect: pick up the latest weight and resting heart rate each day.
  useEffect(() => {
    if (!settings.health) return;
    readHealth().then((h) => {
      if (!h) return;
      const s = storeRef.current;
      const patch: Partial<typeof s.profile> = {};
      if (h.weightKg && Math.abs(h.weightKg - (s.profile.weightKg ?? 0)) > 0.05) {
        patch.weightKg = h.weightKg;
        s.logBodyWeight(h.weighedAt ? h.weighedAt.slice(0, 10) : s.today, h.weightKg);
      }
      if (h.restingHr && h.restingHr !== s.profile.restingHr) patch.restingHr = h.restingHr;
      if (Object.keys(patch).length) s.setProfile({ ...s.profile, ...patch });
    });
    // Hikes from AllTrails, runs from Strava… recorded in the last month.
    readActivities(30).then((list) => list?.length && storeRef.current.saveActivities(list));
    // Smart scales that save body fat to Health Connect: one scan per day (yours typed/read in win).
    readBodyComposition(90).then((list) => {
      const s = storeRef.current;
      for (const scan of list) if (!s.scans.some((x) => x.date === scan.date && x.source !== 'health')) s.saveScan(scan);
    });
  }, [settings.health, today]);

  // Tapping a reminder: stretch reminders start the stretch; workout ones open Train.
  const response = useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!response || !settings.onboarded) return;
    const id = response.notification.request.identifier + response.notification.date;
    if (handled.current === id) return;
    handled.current = id;
    clearLastResponse();
    const action = (response.notification.request.content.data as { action?: string } | undefined)?.action;
    setTab('home');
    if (action === 'stretch') {
      setStack([]);
      quickStretch(2);
    } else if (action === 'train') setStack(active ? [{ name: 'workout' }] : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response, settings.onboarded]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!stack.length) {
        if (tab !== 'home') {
          setTab('home');
          return true;
        }
        return false;
      }
      if (stack[stack.length - 1].name === 'routine') return false; // editor asks itself
      pop();
      return true;
    });
    return () => sub.remove();
  }, [stack, tab, pop]);

  const top = stack[stack.length - 1];
  let screen: React.ReactNode;
  if (!settings.onboarded && !top) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: t.bg }]} edges={['top', 'left', 'right', 'bottom']}>
        <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
        <Onboarding
          onDone={(first) => {
            if (!first) return;
            // Straight into a first session, warm-up and cool-down included.
            const s = todaySession({ routines, workouts, byId, library: store.library, today, now: Date.now(), profile: store.profile, settings: { ...store.settings, ...first.settings }, location: first.location, minutes: first.minutes });
            start(s.routine, { warmup: true, warmMin: s.warmMin, coolMin: s.coolMin, plannedMin: s.asked || null });
          }}
        />
      </SafeAreaView>
    );
  }
  if (top?.name === 'workout' && active) {
    screen = (
      <WorkoutScreen
        workout={active}
        onClose={pop}
        onOpenExercise={openExercise}
        onStretch={(session, replace) => (replace ? setStack((s) => [...s.slice(0, -1), { name: 'stretchPlay', session }]) : push({ name: 'stretchPlay', session }))}
        onBuildStretch={() => push({ name: 'stretchBuild', params: { kind: 'pre', routineId: active.routineId } })}
      />
    );
  } else if (top?.name === 'stretchPlay') {
    screen = <StretchPlayer key={JSON.stringify(top.session.items).length + top.session.name} items={top.session.items} name={top.session.name} kind={top.session.kind} workoutId={top.session.workoutId} onClose={pop} />;
  } else if (top?.name === 'stretchBuild') {
    screen = (
      <StretchBuilder
        params={top.params}
        onBack={pop}
        onOpenExercise={openExercise}
        onStart={(session) => setStack((s) => [...s.slice(0, -1), { name: 'stretchPlay', session }])}
      />
    );
  } else if (top?.name === 'exercise' && byId.get(top.id)) {
    screen = <ExerciseDetail key={top.id} exercise={byId.get(top.id)!} onBack={pop} />;
  } else if (top?.name === 'build') {
    screen = <BuildScreen onBack={pop} onStart={(r, warmup) => start(r, { warmup })} onEquipment={() => push({ name: 'equipment' })} onOpenExercise={openExercise} />;
  } else if (top?.name === 'scans') {
    screen = <BodyScans onBack={pop} />;
  } else if (top?.name === 'equipment') {
    screen = <EquipmentScreen onBack={pop} />;
  } else if (top?.name === 'routine') {
    screen = <RoutineEditor initial={top.routine} isNew={top.isNew} onClose={pop} onOpenExercise={openExercise} />;
  } else if (top?.name === 'past' && workouts.find((w) => w.id === top.id)) {
    const w = workouts.find((x) => x.id === top.id)!;
    screen = (
      <WorkoutDetail
        workout={w}
        onBack={pop}
        onOpenExercise={openExercise}
        onRepeat={() => {
          const routine = store.routines.find((r) => r.id === w.routineId) ?? {
            id: '',
            name: w.name,
            notes: '',
            createdAt: 0,
            updatedAt: 0,
            exercises: w.exercises.map((e) => ({ id: e.id, exerciseId: e.exerciseId, name: e.name, sets: e.sets.length, repMin: e.repMin, repMax: e.repMax, restSec: e.restSec, note: e.note, alternatives: [], group: e.group })),
          };
          pop();
          start(routine.id ? routine : { ...routine, id: '' });
        }}
      />
    );
  } else if (top) {
    // The route's target is gone (e.g. workout finished); fall back to the tab.
    screen = null;
    setTimeout(pop, 0);
  } else if (tab === 'routines') {
    screen = (
      <RoutinesScreen
        onEdit={(routine, isNew) => push({ name: 'routine', routine, isNew })}
        onStart={start}
        onEditStretch={(id) => push({ name: 'stretchBuild', params: { editId: id } })}
        onNewStretch={() => push({ name: 'stretchBuild', params: {} })}
        onStartStretch={(session) => push({ name: 'stretchPlay', session })}
      />
    );
  } else if (tab === 'history') {
    screen = <HistoryScreen onOpen={(id) => push({ name: 'past', id })} />;
  } else if (tab === 'library') {
    screen = <LibraryScreen onOpen={openExercise} />;
  } else if (tab === 'profile') {
    screen = <ProfileScreen onEquipment={() => push({ name: 'equipment' })} onScans={() => push({ name: 'scans' })} />;
  } else {
    screen = <HomeScreen onStart={start} onQuickStretch={quickStretch} onResume={() => push({ name: 'workout' })} onRoutines={() => setTab('routines')} onProfile={() => setTab('profile')} onBuild={() => push({ name: 'build' })} onEquipment={() => push({ name: 'equipment' })} onStretch={(params) => push({ name: 'stretchBuild', params })} />;
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: t.bg }]} edges={['top', 'left', 'right']}>
      <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
      <View style={styles.flex}>{screen}</View>
      {!top && active && (
        <Pressable onPress={() => push({ name: 'workout' })} style={[styles.activeBar, { backgroundColor: t.energy }]}>
          <Ionicons name="pulse" size={18} color="#fff" />
          <Text style={{ color: '#fff', fontWeight: '800', flex: 1 }} numberOfLines={1}>
            {active.name} in progress
          </Text>
          <Text style={{ color: '#fff', fontWeight: '700' }}>Resume ›</Text>
        </Pressable>
      )}
      {!top && <TabBar t={t} tab={tab} onTab={setTab} />}
    </SafeAreaView>
  );
}

const TABS: { key: Tab; icon: 'flash' | 'list' | 'calendar' | 'barbell' | 'person'; label: string }[] = [
  { key: 'home', icon: 'flash', label: 'Train' },
  { key: 'routines', icon: 'list', label: 'Routines' },
  { key: 'history', icon: 'calendar', label: 'History' },
  { key: 'library', icon: 'barbell', label: 'Exercises' },
  { key: 'profile', icon: 'person', label: 'Profile' },
];

function TabBar({ t, tab, onTab }: { t: Theme; tab: Tab; onTab: (t: Tab) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabBar, { backgroundColor: t.card, borderColor: t.border, paddingBottom: insets.bottom + 6 }]}>
      {TABS.map(({ key, icon, label }) => {
        const on = tab === key;
        return (
          <Pressable key={key} onPress={() => onTab(key)} style={styles.tab} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label}>
            <View style={[styles.tabPill, on && { backgroundColor: t.accentSoft }]}>
              <Ionicons name={on ? icon : (`${icon}-outline` as const)} size={22} color={on ? t.accent : t.muted} />
            </View>
            <Text style={{ color: on ? t.accent : t.muted, fontSize: 11.5, fontWeight: on ? '700' : '500' }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tabBar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 3 },
  tabPill: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: 14 },
  activeBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
});
