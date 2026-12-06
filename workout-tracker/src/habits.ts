// Habit helpers: fitting a session to the minutes you have, the weekly plan
// (which reshuffles when you miss a day), showing-up streaks and milestones,
// the 4-week starter path, reminders, and easier/harder exercise swaps.

import { addDays, daysBetween, fromKey } from './dates';
import { isAvailable, Location } from './equipment';
import { normalize } from './exercises';
import { GOALS, schemeFor } from './training';
import { Exercise, Goal, Routine, RoutineExercise, Settings, Workout } from './types';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------------------
// Sessions sized by time

export const MINUTE_OPTIONS = [10, 20, 30, 45, 60];

export type SessionPlan = { minutes: number; warmMin: number; coolMin: number; liftMin: number; sets: number; restSec: number; count: number };

/** Average time for one set, plus the rest after it (isolation rests are shorter). */
const setMinutes = (restSec: number) => (45 + restSec * 0.85) / 60;

/**
 * How to spend `minutes`: a short warm-up and cool-down, and as many exercises
 * as fit in between. Short sessions use fewer sets and shorter rests.
 */
export function sessionPlan(minutes: number, goal: Goal, supersets = false): SessionPlan {
  const g = GOALS[goal];
  const warmMin = minutes <= 10 ? 2 : minutes <= 20 ? 3 : minutes <= 30 ? 4 : 6;
  const coolMin = minutes <= 10 ? 2 : minutes <= 20 ? 3 : minutes <= 30 ? 4 : 6;
  const liftMin = Math.max(4, minutes - warmMin - coolMin);
  const sets = minutes <= 20 ? 2 : minutes <= 45 ? Math.min(g.sets, 3) : g.sets;
  const restSec = minutes <= 10 ? Math.min(g.rest, 45) : minutes <= 20 ? Math.min(g.rest, 60) : minutes <= 30 ? Math.min(g.rest, 90) : minutes <= 45 ? Math.min(g.rest, 120) : g.rest;
  // Supersets: two exercises share each rest, so more fit in the same time.
  const perExercise = supersets ? (45 + 8 + (restSec * 0.85) / 2) / 60 : setMinutes(restSec);
  const count = clamp(Math.round(liftMin / (sets * perExercise)), 2, 8);
  return { minutes, warmMin, coolMin, liftMin, sets, restSec, count };
}

/** Rough length of a routine, warm-up and cool-down included. */
export function routineMinutes(r: Routine, goal: Goal, byId: Map<string, Exercise>): number {
  const lift = r.exercises.reduce((a, re) => {
    const s = schemeFor(re, byId.get(re.exerciseId), goal);
    return a + s.sets * ((45 + s.restSec) / 60);
  }, 0);
  return Math.round(lift + 10);
}

/**
 * A routine cut down to fit `minutes`: big compound lifts are kept first,
 * sets and rests shrink, and the order stays as written. Same id, so it still
 * counts as that routine in your history.
 */
export function fitRoutine(r: Routine, minutes: number, goal: Goal, byId: Map<string, Exercise>): Routine {
  const plan = sessionPlan(minutes, goal);
  if (routineMinutes(r, goal, byId) <= minutes + 2) return r;
  const items = r.exercises.map((re, i) => {
    const ex = byId.get(re.exerciseId);
    const s = schemeFor(re, ex, goal);
    const sets = Math.min(s.sets, plan.sets);
    const restSec = Math.min(s.restSec, plan.restSec);
    return { re, i, sets, restSec, cost: sets * ((45 + restSec) / 60), rank: ex?.mechanic === 'compound' ? 0 : 1 };
  });
  const keep = new Set<number>();
  let used = 0;
  for (const it of [...items].sort((a, b) => a.rank - b.rank || a.i - b.i)) {
    if (keep.size >= 2 && used + it.cost > plan.liftMin) continue;
    keep.add(it.i);
    used += it.cost;
  }
  const kept = items.filter((it) => keep.has(it.i));
  const groups = new Map<string, number>();
  for (const it of kept) if (it.re.group) groups.set(it.re.group, (groups.get(it.re.group) ?? 0) + 1);
  return {
    ...r,
    exercises: kept.map(({ re, sets, restSec }): RoutineExercise => ({ ...re, sets, restSec, group: re.group && (groups.get(re.group) ?? 0) > 1 ? re.group : null })),
  };
}

// ---------------------------------------------------------------------------
// Showing up

export type ActiveKind = 'workout' | 'stretch';

/** Every day you did something: a workout, or at least a short stretch. */
export function activeDays(workouts: Workout[], stretchLogs: { date: string; completed: number }[]): Map<string, ActiveKind> {
  const m = new Map<string, ActiveKind>();
  for (const l of stretchLogs) if (l.completed > 0) m.set(l.date, 'stretch');
  // Hikes, runs… don't count here: they're tracked for calories and recovery, not the workout plan.
  for (const w of workouts) if (w.endedAt) m.set(w.date, 'workout');
  return m;
}

export const weekStart = (d: string) => addDays(d, -((fromKey(d).getDay() + 6) % 7));

export type DayStatus = 'done' | 'stretch' | 'planned' | 'moved' | 'missed' | 'rest';
export type PlanDay = { date: string; planned: boolean; status: DayStatus };
export type WeekPlan = { days: PlanDay[]; target: number; done: number; remaining: number; missed: number; todayIsTraining: boolean };

/** The planned days to use: during the starter path, fewer of them, spread out. */
export function effectivePlanDays(settings: Pick<Settings, 'planDays' | 'starter'>, today: string): number[] {
  const days = [...new Set(settings.planDays)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const stage = starterStage(settings.starter, today);
  if (!stage || stage.finished || stage.sessions >= days.length) return days;
  // Pick `sessions` days spread across the week (Mon-first order).
  const n = stage.sessions;
  return Array.from({ length: n }, (_, i) => days[Math.round((i * (days.length - 1)) / Math.max(1, n - 1))]).filter((d, i, a) => a.indexOf(d) === i);
}

/**
 * This week (Monday to Sunday) against your plan. Missed planned days don't
 * just turn red: the sessions still owed move to the free days left, spaced
 * out where possible, so the week can still be completed.
 */
export function weekPlan(planDays: number[], active: Map<string, ActiveKind>, today: string, since: string | null = null): WeekPlan {
  const start = weekStart(today);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  // Days before the plan started aren't planned (so not missed either).
  const isPlanned = (d: string) => planDays.includes(fromKey(d).getDay()) && (!since || d >= since);
  const trained = (d: string) => active.get(d) === 'workout';
  const target = dates.filter((d) => isPlanned(d) || (since != null && d < since && trained(d))).length;
  const done = dates.filter((d) => d <= today && trained(d)).length;
  const futurePlanned = dates.filter((d) => d >= today && isPlanned(d) && !trained(d));
  let deficit = Math.max(0, target - done - futurePlanned.length);
  const moved = new Set<string>();
  const busy = (d: string) => (isPlanned(d) && d >= today) || trained(d) || moved.has(d);
  for (const strict of [true, false]) {
    for (const d of dates) {
      if (deficit <= 0) break;
      if (d < today || busy(d) || (d === today && trained(d))) continue;
      // Prefer a day that isn't right next to another session (this week only).
      if (strict && ((d > start && busy(addDays(d, -1))) || (d < dates[6] && busy(addDays(d, 1))))) continue;
      moved.add(d);
      deficit--;
    }
  }
  const days = dates.map((date): PlanDay => {
    const planned = isPlanned(date);
    const kind = active.get(date);
    const status: DayStatus =
      kind === 'workout' ? 'done' : moved.has(date) ? 'moved' : planned && date >= today ? 'planned' : planned && date < today ? 'missed' : kind === 'stretch' ? 'stretch' : 'rest';
    return { date, planned, status };
  });
  const t = days.find((d) => d.date === today)!;
  return {
    days,
    target,
    done,
    remaining: Math.max(0, target - done),
    missed: days.filter((d) => d.status === 'missed').length,
    todayIsTraining: t.status === 'planned' || t.status === 'moved',
  };
}

export const DAY_MILESTONES = [1, 3, 5, 10, 20, 30, 50, 75, 100, 150, 200, 300, 365, 500, 750, 1000];
export const WEEK_MILESTONES = [2, 4, 8, 12, 16, 26, 39, 52, 78, 104];

export type Consistency = {
  /** Days you showed up (workout or stretch), ever. */
  days: number;
  workouts: number;
  /** Weeks in a row hitting your target (this week counts once it's hit). */
  streak: number;
  best: number;
  /** Days you showed up this week. */
  thisWeek: number;
  target: number;
  nextDays: number | null;
  nextWeeks: number | null;
  /** A milestone reached today, to celebrate. */
  today: string | null;
};

/**
 * Consistency, not volume: a week counts when you show up on as many days
 * as you planned. A stretch-only day counts as showing up: on a bad day,
 * five minutes keeps the habit alive.
 */
export function consistency(active: Map<string, ActiveKind>, target: number, today: string): Consistency {
  const need = clamp(target, 1, 7);
  const perWeek = new Map<string, number>();
  let days = 0;
  let workouts = 0;
  for (const [d, k] of active) {
    if (d > today) continue;
    days++;
    if (k === 'workout') workouts++;
    const w = weekStart(d);
    perWeek.set(w, (perWeek.get(w) ?? 0) + 1);
  }
  const cur = weekStart(today);
  const met = (w: string) => (perWeek.get(w) ?? 0) >= need;
  let streak = met(cur) ? 1 : 0;
  for (let w = addDays(cur, -7); met(w); w = addDays(w, -7)) streak++;
  // Longest run of met weeks.
  let best = 0;
  let run = 0;
  const weeks = [...perWeek.keys()].sort();
  if (weeks.length) {
    for (let w = weeks[0]; w <= cur; w = addDays(w, 7)) {
      run = met(w) ? run + 1 : 0;
      best = Math.max(best, run);
    }
  }
  const prevStreak = streak - (met(cur) ? 1 : 0);
  const todayActive = active.has(today);
  let hit: string | null = null;
  if (todayActive && DAY_MILESTONES.includes(days)) hit = days === 1 ? 'Your first session. The hardest one is done.' : `${days} days of showing up.`;
  // This week was completed today.
  if (todayActive && met(cur) && (perWeek.get(cur) ?? 0) === need && WEEK_MILESTONES.includes(prevStreak + 1)) hit = `${prevStreak + 1} weeks in a row on plan.`;
  return {
    days,
    workouts,
    streak,
    best,
    thisWeek: perWeek.get(cur) ?? 0,
    target: need,
    nextDays: DAY_MILESTONES.find((m) => m > days) ?? null,
    nextWeeks: WEEK_MILESTONES.find((m) => m > streak) ?? null,
    today: hit,
  };
}

// ---------------------------------------------------------------------------
// Starter path

export const STARTER = [
  { sessions: 2, minutes: 20, sets: 2, focus: 'Learn the moves: light weights, slow and controlled.' },
  { sessions: 2, minutes: 25, sets: 2, focus: 'Same idea, a little more. The app nudges weights up when it gets easy.' },
  { sessions: 3, minutes: 25, sets: 3, focus: 'Three short sessions this week.' },
  { sessions: 3, minutes: 30, sets: 3, focus: 'Last starter week: full-length sets. You’re building the habit.' },
];

export type StarterStage = (typeof STARTER)[number] & { week: number; finished: boolean; weekStart: string };

export function starterStage(starter: Settings['starter'] | undefined, today: string): StarterStage | null {
  if (!starter) return null;
  const n = Math.max(0, daysBetween(starter.startedOn, today));
  const week = Math.floor(n / 7) + 1;
  const s = STARTER[Math.min(week, STARTER.length) - 1];
  return { ...s, week: Math.min(week, STARTER.length), finished: week > STARTER.length, weekStart: addDays(starter.startedOn, (week - 1) * 7) };
}

// ---------------------------------------------------------------------------
// Reminders

export type Reminder = { id: string; at: Date; title: string; body: string; action: 'train' | 'stretch' };

const at = (date: string, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = fromKey(date);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
};

const TITLES = ['Time to train 💪', 'Your workout is ready', 'Quick session today?', 'Let’s move 🏃'];

/**
 * Notifications for the next two weeks, worked out from your plan and what
 * you've done. Rescheduled whenever anything changes, so a day you've already
 * trained never nags, a missed day gets a gentle "never miss twice" nudge the
 * day after, and this week's reshuffled days get reminders too.
 */
export function upcomingReminders(o: {
  settings: Pick<Settings, 'planDays' | 'starter' | 'reminders' | 'reminderTime' | 'stretchReminder' | 'stretchTime' | 'sessionMinutes'> & { planSince?: string | null; coach?: boolean };
  active: Map<string, ActiveKind>;
  today: string;
  now: Date;
  /** What today's session would be ("Upper A", "Full body · 20 min"). */
  todayLabel?: string;
  days?: number;
}): Reminder[] {
  const { settings, active, today, now } = o;
  const out: Reminder[] = [];
  const horizon = o.days ?? 14;
  const minutes = settings.sessionMinutes || 30;
  const plan = (d: string) => effectivePlanDays(settings, d);
  const thisWeek = weekPlan(plan(today), active, today, settings.planSince ?? null);
  const trainingDay = (d: string) => {
    const wk = thisWeek.days.find((x) => x.date === d);
    if (wk) return wk.status === 'planned' || wk.status === 'moved';
    return plan(d).includes(fromKey(d).getDay());
  };
  for (let i = 0; i < horizon; i++) {
    const d = addDays(today, i);
    if (settings.reminders && !active.has(d)) {
      const when = at(d, settings.reminderTime);
      const yesterday = addDays(d, -1);
      const missedYesterday = trainingDay(yesterday) ? !active.has(yesterday) : (thisWeek.days.find((x) => x.date === yesterday)?.status === 'missed');
      if (when > now && trainingDay(d)) {
        out.push({
          id: `train-${d}`,
          at: when,
          title: settings.coach !== false && missedYesterday && i <= 1 ? 'Fresh start today' : TITLES[i % TITLES.length],
          body:
            settings.coach !== false && missedYesterday && i <= 1
              ? 'Missed last time? No problem. Even 10 minutes today keeps the habit going.'
              : i === 0 && o.todayLabel
                ? `${o.todayLabel}. Tap to start.`
                : `Your ${minutes}-minute session is ready. Warm-up and cool-down included. Tap to start.`,
          action: 'train',
        });
      } else if (settings.coach !== false && when > now && !trainingDay(d) && i >= 1 && trainingDay(yesterday) && yesterday >= today) {
        // Never miss twice: only fires if yesterday's session didn't happen (it'd be rescheduled away otherwise).
        out.push({ id: `catchup-${d}`, at: when, title: 'Never miss twice', body: 'Yesterday slipped by. A 10-minute session or a 5-minute stretch today keeps your streak alive.', action: 'train' });
      }
    }
    if (settings.stretchReminder) {
      const when = at(d, settings.stretchTime);
      if (when > now && !(i === 0 && active.has(d))) out.push({ id: `stretch-${d}`, at: when, title: 'Two-minute stretch 🧘', body: 'A quick stretch to loosen up. Tap to start.', action: 'stretch' });
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** Spread `n` training days across the week (Mon/Wed/Fri for 3…), as weekday numbers. */
export function defaultPlanDays(n: number): number[] {
  const sets: Record<number, number[]> = { 1: [3], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6], 7: [0, 1, 2, 3, 4, 5, 6] };
  return sets[clamp(n, 1, 7)];
}

// ---------------------------------------------------------------------------
// Easier / harder versions of an exercise

const EASIER = ['incline', 'knee', 'kneeling', 'wall', 'assisted', 'band', 'machine', 'supported', 'seated', 'partial', 'box', 'bench', 'negative', 'bodyweight'];
const HARDER = ['decline', 'weighted', 'single', 'one', 'pistol', 'deficit', 'pause', 'elevated', 'plyo', 'jump', 'clap', 'explosive', 'archer', 'bulgarian', 'handstand', 'spiderman', 'feet'];
const LEVEL: Record<string, number> = { beginner: 0, intermediate: 1, expert: 2 };
const FILLER = new Set(['dumbbell', 'barbell', 'with', 'the', 'on', 'a', 'to', 'of', 'and', 'grip', 'medium', 'close', 'wide', 'up', 'ups']);
const words = (e: Exercise) => new Set(normalize(e.name).split(' ').filter((w) => w && !FILLER.has(w)));
const family = (c: string) => (c === 'stretching' ? 'stretch' : c === 'cardio' ? 'cardio' : 'strength');

/**
 * A slightly easier or harder version of an exercise for the same muscles
 * (wall/incline push-up ← push-up → decline/feet-elevated push-up), using
 * what's available where you are.
 */
export function variations(e: Exercise, dir: 'easier' | 'harder', library: Exercise[], location: Location | null, limit = 3): Exercise[] {
  const ew = words(e);
  const out: { c: Exercise; s: number }[] = [];
  for (const c of library) {
    if (c.id === e.id || !c.primary.length || family(c.category) !== family(e.category) || !c.primary.includes(e.primary[0])) continue;
    if (!isAvailable(c, location)) continue;
    const cw = words(c);
    const shared = [...cw].filter((w) => ew.has(w)).length;
    const sim = shared / Math.max(1, Math.min(cw.size, ew.size));
    const added = [...cw].filter((w) => !ew.has(w));
    const removed = [...ew].filter((w) => !cw.has(w));
    let dirScore = 0;
    // Jumps only as a harder version of a bodyweight move.
    if (c.category === 'plyometrics' && (dir === 'easier' || e.equipment !== 'body only')) continue;
    // An incline makes push-ups easier, but not presses or curls.
    const easierWord = (w: string) => EASIER.includes(w) && (w !== 'incline' || ew.has('pushup'));
    for (const w of added) dirScore += easierWord(w) ? (dir === 'easier' ? 1 : -1) : HARDER.includes(w) ? (dir === 'harder' ? 1 : -1) : 0;
    for (const w of removed) dirScore += easierWord(w) ? (dir === 'harder' ? 1 : -1) : HARDER.includes(w) ? (dir === 'easier' ? 1 : -1) : 0;
    const lv = (LEVEL[c.level] ?? 1) - (LEVEL[e.level] ?? 1);
    dirScore += (dir === 'easier' ? -lv : lv) * 0.8;
    if (dirScore <= 0) continue;
    const overlap = c.primary.filter((m) => e.primary.includes(m)).length / Math.max(c.primary.length, e.primary.length);
    const s = sim * 3 + Math.min(dirScore, 2) + overlap - (c.mechanic !== e.mechanic ? 0.3 : 0);
    if (sim > 0 || overlap >= 1) out.push({ c, s });
  }
  return out
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.c);
}
