// Health Connect (Android): read weight, resting heart rate and heart rate
// during workouts from your watch/scale apps, and save finished workouts
// back so they show up alongside everything else. All optional.

import { Platform } from 'react-native';
import type * as HCModule from 'react-native-health-connect';
import { Workout } from './types';

type HC = typeof HCModule;
// Only loaded on Android (the native module doesn't exist elsewhere).
const hc: HC | null = Platform.OS === 'android' ? (require('react-native-health-connect') as HC) : null;

const PERMISSIONS = [
  { accessType: 'read', recordType: 'Weight' },
  { accessType: 'read', recordType: 'RestingHeartRate' },
  { accessType: 'read', recordType: 'HeartRate' },
  { accessType: 'read', recordType: 'Steps' },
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
