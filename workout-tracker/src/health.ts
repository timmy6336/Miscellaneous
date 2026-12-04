// Health Connect (Android): read weight, resting heart rate and heart rate
// during workouts from your watch/scale apps, and save finished workouts
// back so they show up alongside everything else. All optional.

import { Platform } from 'react-native';
import type * as HCModule from 'react-native-health-connect';
import { Activity, appName, dateOf, kindFromHealthType } from './activities';
import { BodyScan } from './bodyScan';
import { Workout } from './types';

type HC = typeof HCModule;
// Only loaded on Android (the native module doesn't exist elsewhere).
const hc: HC | null = Platform.OS === 'android' ? (require('react-native-health-connect') as HC) : null;

const PERMISSIONS = [
  { accessType: 'read', recordType: 'Weight' },
  { accessType: 'read', recordType: 'RestingHeartRate' },
  { accessType: 'read', recordType: 'HeartRate' },
  { accessType: 'read', recordType: 'Steps' },
  // Hikes, runs, rides… recorded by other apps (AllTrails, Strava, Garmin…).
  { accessType: 'read', recordType: 'ExerciseSession' },
  { accessType: 'read', recordType: 'Distance' },
  { accessType: 'read', recordType: 'ElevationGained' },
  { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
  // Body composition from smart scales.
  { accessType: 'read', recordType: 'BodyFat' },
  { accessType: 'read', recordType: 'LeanBodyMass' },
  { accessType: 'read', recordType: 'BasalMetabolicRate' },
  { accessType: 'write', recordType: 'ExerciseSession' },
  { accessType: 'write', recordType: 'ActiveCaloriesBurned' },
] as const;

export type HealthStatus = 'unavailable' | 'needs-update' | 'ready';

let initialized = false;
async function init(): Promise<boolean> {
  if (!hc) return false;
  if (initialized) return true;
  try {
    initialized = await hc.initialize();
  } catch {
    initialized = false;
  }
  return initialized;
}

export async function healthStatus(): Promise<HealthStatus> {
  if (!hc) return 'unavailable';
  try {
    const s = await hc.getSdkStatus();
    return s === hc.SdkAvailabilityStatus.SDK_AVAILABLE ? 'ready' : s === hc.SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED ? 'needs-update' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/** Asks for access. True if at least reading weight or heart rate was allowed. */
export async function connectHealth(): Promise<boolean> {
  if (!(await init())) return false;
  try {
    const granted = await hc!.requestPermission(PERMISSIONS.map((p) => ({ ...p })));
    return granted.length > 0;
  } catch {
    return false;
  }
}

export const openHealthSettings = () => hc?.openHealthConnectSettings();

async function granted(recordType: string, accessType: 'read' | 'write' = 'read'): Promise<boolean> {
  if (!(await init())) return false;
  try {
    const list = await hc!.getGrantedPermissions();
    return list.some((p) => 'recordType' in p && p.recordType === recordType && p.accessType === accessType);
  } catch {
    return false;
  }
}

const range = (from: Date, to: Date) => ({ timeRangeFilter: { operator: 'between' as const, startTime: from.toISOString(), endTime: to.toISOString() } });

export type HealthSnapshot = { weightKg: number | null; weighedAt: string | null; restingHr: number | null; stepsToday: number | null };

/** Latest weight (last 60 days), latest resting heart rate, and today's steps. */
export async function readHealth(now = new Date()): Promise<HealthSnapshot | null> {
  if (!(await init())) return null;
  const out: HealthSnapshot = { weightKg: null, weighedAt: null, restingHr: null, stepsToday: null };
  const since = new Date(now.getTime() - 60 * 864e5);
  try {
    if (await granted('Weight')) {
      const r = await hc!.readRecords('Weight', { ...range(since, now), ascendingOrder: false, pageSize: 1 });
      const w = r.records[0];
      if (w) {
        out.weightKg = w.weight.inKilograms ?? null;
        out.weighedAt = w.time;
      }
    }
    if (await granted('RestingHeartRate')) {
      const r = await hc!.readRecords('RestingHeartRate', { ...range(since, now), ascendingOrder: false, pageSize: 1 });
      out.restingHr = r.records[0]?.beatsPerMinute ?? null;
    }
    if (await granted('Steps')) {
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const a = await hc!.aggregateRecord({ recordType: 'Steps', ...range(midnight, now) });
      out.stepsToday = a.COUNT_TOTAL ?? null;
    }
  } catch {
    // Partial data is fine.
  }
  return out;
}

/** Average heart rate during a workout, from a watch, if there is enough of it. */
export async function workoutHeartRate(startedAt: number, endedAt: number): Promise<number | null> {
  if (!(await granted('HeartRate'))) return null;
  try {
    const r = await hc!.readRecords('HeartRate', range(new Date(startedAt), new Date(endedAt)));
    const samples = r.records.flatMap((x) => x.samples).filter((s) => s.beatsPerMinute > 30 && s.beatsPerMinute < 230);
    // Need readings across a decent part of the session.
    if (samples.length < 5) return null;
    return Math.round(samples.reduce((a, s) => a + s.beatsPerMinute, 0) / samples.length);
  } catch {
    return null;
  }
}

/** Saves a finished workout (and its calories) to Health Connect. */
export async function saveWorkoutToHealth(w: Workout): Promise<boolean> {
  if (!w.endedAt || !(await granted('ExerciseSession', 'write'))) return false;
  const startTime = new Date(w.startedAt).toISOString();
  const endTime = new Date(w.endedAt).toISOString();
  try {
    const records: Parameters<HC['insertRecords']>[0] = [
      { recordType: 'ExerciseSession', exerciseType: hc!.ExerciseType.STRENGTH_TRAINING, title: w.name, startTime, endTime, clientRecordId: `replog-${w.id}`, clientRecordVersion: 1 } as never,
    ];
    if (w.kcal && (await granted('ActiveCaloriesBurned', 'write'))) records.push({ recordType: 'ActiveCaloriesBurned', energy: { unit: 'kilocalories', value: w.kcal }, startTime, endTime } as never);
    await hc!.insertRecords(records);
    return true;
  } catch {
    return false;
  }
}

const OWN_PACKAGE = 'com.timmy6336.replog';

/** Whether reading other apps' activities is allowed (asks for it again if not). */
export async function canReadActivities(): Promise<boolean> {
  return granted('ExerciseSession');
}

/**
 * Activities other apps saved to Health Connect in the last `days` (hikes from
 * AllTrails, runs from Strava…), with distance, climb, calories and heart rate
 * filled in from the same time window. Lifting sessions are skipped (they're
 * logged here), and so are Rep Log's own sessions.
 */
export async function readActivities(days = 30, now = new Date()): Promise<Activity[] | null> {
  if (!(await granted('ExerciseSession'))) return null;
  try {
    const since = new Date(now.getTime() - days * 864e5);
    const r = await hc!.readRecords('ExerciseSession', { ...range(since, now), pageSize: 200 });
    const [canDist, canElev, canKcal, canSteps] = await Promise.all([granted('Distance'), granted('ElevationGained'), granted('ActiveCaloriesBurned'), granted('Steps')]);
    const out: Activity[] = [];
    for (const s of r.records) {
      const origin = s.metadata?.dataOrigin ?? null;
      if (origin === OWN_PACKAGE || s.metadata?.clientRecordId?.startsWith('replog-')) continue;
      const kind = kindFromHealthType(s.exerciseType);
      if (!kind) continue;
      const start = new Date(s.startTime);
      const end = new Date(s.endTime);
      if (end.getTime() - start.getTime() < 5 * 60000) continue; // ignore accidental blips
      const win = range(start, end);
      const [dist, elev, kcal, steps, hr] = await Promise.all([
        canDist ? hc!.aggregateRecord({ recordType: 'Distance', ...win }).then((a) => a.DISTANCE?.inKilometers ?? null, () => null) : null,
        canElev ? hc!.aggregateRecord({ recordType: 'ElevationGained', ...win }).then((a) => a.ELEVATION_GAINED_TOTAL?.inMeters ?? null, () => null) : null,
        canKcal ? hc!.aggregateRecord({ recordType: 'ActiveCaloriesBurned', ...win }).then((a) => a.ACTIVE_CALORIES_TOTAL?.inKilocalories ?? null, () => null) : null,
        canSteps ? hc!.aggregateRecord({ recordType: 'Steps', ...win }).then((a) => a.COUNT_TOTAL ?? null, () => null) : null,
        workoutHeartRate(start.getTime(), end.getTime()),
      ]);
      const app = appName(origin);
      out.push({
        id: `hc-${s.metadata?.id ?? s.startTime}`,
        date: dateOf(start.getTime()),
        startedAt: start.getTime(),
        endedAt: end.getTime(),
        kind,
        name: (s.title && String(s.title).trim()) || '',
        distanceKm: dist && dist > 0.05 ? Math.round(dist * 100) / 100 : null,
        elevationM: elev && elev > 1 ? Math.round(elev) : null,
        kcal: kcal && kcal > 1 ? Math.round(kcal) : null,
        avgHr: hr,
        steps: steps || null,
        effort: null,
        notes: '',
        source: 'health',
        externalId: s.metadata?.id ?? `${origin}-${s.startTime}`,
        app: app ?? (origin ? origin.split('.').slice(-1)[0] : null),
      });
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * Body composition a smart scale's app saved to Health Connect (last `days`),
 * one scan per day: body fat, lean mass, BMR and that day's weight.
 */
export async function readBodyComposition(days = 90, now = new Date()): Promise<BodyScan[]> {
  if (!(await granted('BodyFat'))) return [];
  try {
    const win = range(new Date(now.getTime() - days * 864e5), now);
    const [fat, lean, bmr, weight] = await Promise.all([
      hc!.readRecords('BodyFat', win).then((r) => r.records, () => []),
      granted('LeanBodyMass').then((ok) => (ok ? hc!.readRecords('LeanBodyMass', win).then((r) => r.records, () => []) : [])),
      granted('BasalMetabolicRate').then((ok) => (ok ? hc!.readRecords('BasalMetabolicRate', win).then((r) => r.records, () => []) : [])),
      granted('Weight').then((ok) => (ok ? hc!.readRecords('Weight', win).then((r) => r.records, () => []) : [])),
    ]);
    const byDay = new Map<string, BodyScan>();
    const day = (time: string) => dateOf(new Date(time).getTime());
    for (const f of fat) {
      const d = day(f.time);
      byDay.set(d, { id: `hc-scan-${d}`, date: d, weightKg: null, bodyFatPct: Math.round(f.percentage * 10) / 10, fatMassKg: null, skeletalMuscleKg: null, leanMassKg: null, bmr: null, visceralFat: null, waterPct: null, metabolicAge: null, waistHip: null, lean: null, source: 'health', from: appName(f.metadata?.dataOrigin) });
    }
    // Only days with a body fat reading count as a scan; fill in the rest from the same day.
    for (const l of lean) {
      const s = byDay.get(day(l.time));
      if (s) s.leanMassKg = Math.round(l.mass.inKilograms * 10) / 10;
    }
    for (const b of bmr) {
      const s = byDay.get(day(b.time));
      if (s) s.bmr = Math.round(b.basalMetabolicRate.inKilocaloriesPerDay);
    }
    for (const w of weight) {
      const s = byDay.get(day(w.time));
      if (s) s.weightKg = Math.round(w.weight.inKilograms * 10) / 10;
    }
    for (const s of byDay.values()) if (s.weightKg && s.bodyFatPct) s.fatMassKg = Math.round(s.weightKg * s.bodyFatPct) / 100;
    return [...byDay.values()];
  } catch {
    return [];
  }
}
