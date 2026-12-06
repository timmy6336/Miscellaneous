// "Train now": today's whole session in one tap, sized to the minutes you have.
// Your best routine for today (cut down to fit), or one built from what's rested.

import type { Activity } from './activities';
import { Location } from './equipment';
import { generateWorkout, toRoutine } from './generator';
import { fitRoutine, routineMinutes, sessionPlan, starterStage } from './habits';
import { recommend, Recommendation } from './training';
import { Exercise, Profile, Routine, Settings, Workout } from './types';

export type TodaySession = {
  routine: Routine;
  title: string;
  /** Rough total, warm-up and cool-down included. */
  minutes: number;
  warmMin: number;
  /** Cool-down length (null = sized to what you did). */
  coolMin: number | null;
  /** Minutes asked for (0 = a routine's full length). */
  asked: number;
  source: 'routine' | 'built' | 'starter';
  rec: Recommendation;
  /** A full-length routine's minutes, to show on the "Full" chip. */
  full: number | null;
};

export function todaySession(o: {
  routines: Routine[];
  workouts: Workout[];
  activities?: Activity[];
  byId: Map<string, Exercise>;
  library: Exercise[];
  today: string;
  now: number;
  profile: Profile;
  settings: Settings;
  location: Location | null;
  /** 0 = full routine. */
  minutes: number;
  seed?: number;
}): TodaySession {
  const { profile, settings, today } = o;
  const rec = recommend(o.routines, o.workouts, o.byId, today, o.now, profile.daysPerWeek, o.activities ?? []);
  const stage = starterStage(settings.starter, today);
  const starter = !!stage && !stage.finished;
  // Your own routine, unless it's a suggested rest day (then something light from what's rested).
  const pick = !starter ? rec.routine : null;
  if (pick) {
    const full = routineMinutes(pick, profile.goal, o.byId);
    if (!o.minutes || o.minutes >= full) return { routine: pick, title: pick.name, minutes: full, warmMin: 6, coolMin: null, asked: 0, source: 'routine', rec, full };
    const p = sessionPlan(o.minutes, profile.goal);
    const r = fitRoutine(pick, o.minutes, profile.goal, o.byId);
    return { routine: r, title: pick.name, minutes: Math.min(o.minutes, routineMinutes(r, profile.goal, o.byId)), warmMin: p.warmMin, coolMin: p.coolMin, asked: o.minutes, source: 'routine', rec, full };
  }
  const minutes = o.minutes || (starter ? stage!.minutes : 45);
  const sup = !starter && settings.supersets !== false && minutes <= 45;
  const p = sessionPlan(minutes, profile.goal, sup);
  const g = generateWorkout(
    { count: p.count, focus: starter ? 'full' : 'auto', location: o.location, goal: profile.goal, experience: profile.experience, seed: o.seed ?? 1, sets: starter ? stage!.sets : p.sets, restSec: p.restSec, mixUpDays: settings.mixUpDays, supersets: sup },
    { library: o.library, byId: o.byId, workouts: o.workouts, routines: o.routines, today, now: o.now, activities: o.activities },
  );
  const title = starter ? `Starter week ${stage!.week}` : g.title;
  return { routine: { ...toRoutine(g, title), id: '' }, title, minutes, warmMin: p.warmMin, coolMin: p.coolMin, asked: minutes, source: starter ? 'starter' : 'built', rec, full: null };
}
