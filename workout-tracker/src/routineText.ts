// Turns pasted workout plans into routines:
//
//   Upper A
//   Dumbbell Floor Press – Lie on your back… Excellent chest/triceps stimulus.
//   Standing Dumbbell Bicep Curl (or Hammer Curl) – can superset with…
//   Standing Lateral Raises + Bent-Over Rear Delt Fly (giant set)
//   Bench Press 4x6-8
//
// Headings start routines. Each exercise line is "name – notes"; "or" and "/"
// give alternatives, "+" makes a superset, and "3x10", "4 sets of 8-12",
// "8-12 reps" set the sets and reps.

import { customExercise, matchExercise } from './exercises';
import { Exercise, newId, Routine, RoutineExercise } from './types';

export type ParsedExercise = RoutineExercise & { matched: Exercise | null };
export type ParsedRoutine = { name: string; exercises: ParsedExercise[] };
export type ParseResult = { routines: ParsedRoutine[]; /** Exercises not in the library, made as custom ones. */ newExercises: Exercise[] };

const BULLET = /^\s*(?:[-*•▪◦·]|\d+[.)]|[a-z][.)]|\(\d+\))\s+/i;
const SEPARATOR = /\s+[–—-]\s+|(?<!\d)\s*[–—]\s*(?!\d)|:\s+/;

const SETS_REPS: RegExp[] = [
  /(\d+)\s*[x×]\s*(\d+)(?:\s*(?:-|–|to)\s*(\d+))?/i, // 3x10, 4 x 8-12
  /(\d+)\s*sets?\s*(?:of|x|×)?\s*(\d+)(?:\s*(?:-|–|to)\s*(\d+))?(?:\s*reps?)?/i, // 3 sets of 8-12
];
const REPS_ONLY = /(\d+)\s*(?:-|–|to)\s*(\d+)\s*reps?|(\d+)\s*reps?\b/i;
const SETS_ONLY = /(\d+)\s*sets?\b/i;
const REST = /(\d+)\s*(s|sec|secs|seconds|min|mins|minutes?)\s*rest|rest\s*(?:of\s*)?(\d+)\s*(s|sec|secs|seconds|min|mins|minutes?)/i;

function findVolume(text: string): { sets: number | null; repMin: number | null; repMax: number | null; restSec: number | null } {
  let sets: number | null = null;
  let repMin: number | null = null;
  let repMax: number | null = null;
  for (const re of SETS_REPS) {
    const m = re.exec(text);
    if (m) {
      sets = +m[1];
      repMin = +m[2];
      repMax = m[3] ? +m[3] : +m[2];
      break;
    }
  }
  if (repMin == null) {
    const r = REPS_ONLY.exec(text);
    if (r) {
      repMin = +(r[1] ?? r[3]);
      repMax = +(r[2] ?? r[3]);
    }
  }
  if (sets == null) {
    const s = SETS_ONLY.exec(text);
    if (s) sets = +s[1];
  }
  let restSec: number | null = null;
  const rest = REST.exec(text);
  if (rest) {
    const n = +(rest[1] ?? rest[3]);
    restSec = /^m/i.test(rest[2] ?? rest[4]) ? n * 60 : n;
  }
  if (sets != null && (sets < 1 || sets > 12)) sets = null;
  if (repMin != null && (repMin < 1 || repMin > 100)) repMin = repMax = null;
  return { sets, repMin, repMax: repMax != null && repMin != null ? Math.max(repMin, repMax) : null, restSec };
}

const stripVolume = (s: string) =>
  s
    .replace(SETS_REPS[0], '')
    .replace(SETS_REPS[1], '')
    .replace(REPS_ONLY, '')
    .replace(REST, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[\s,–—-]+$/, '')
    .trim();

/** "Goblet Squat (hold one DB at chest) or Dumbbell Front Squat" -> names and notes. */
function splitNames(namePart: string): { names: string[]; notes: string[]; superset: boolean } {
  const notes: string[] = [];
  const altsFromParens: string[] = [];
  let s = namePart.replace(/\(([^)]*)\)/g, (_, inner: string) => {
    const t = inner.trim();
    // "(or Hammer Curl)" is an alternative if it's a real exercise; "(or double-leg if preferred)" is a note.
    if (/^or\s+/i.test(t) && matchExercise(t.replace(/^or\s+/i, ''))) altsFromParens.push(t.replace(/^or\s+/i, ''));
    else if (t) notes.push(t);
    return ' ';
  });
  s = s.replace(/\s+/g, ' ').trim();
  const superset = /\s\+\s|\s&\s/.test(s);
  const groups = s.split(/\s+\+\s+|\s+&\s+/);
  if (superset) return { names: groups.map((g) => g.split(/\s+or\s+|\s*\/\s*/i)[0].trim()).filter(Boolean), notes, superset: true };
  const names = s.split(/\s+or\s+|\s*\/\s*/i).map((x) => x.trim()).filter(Boolean);
  return { names: [...names, ...altsFromParens], notes, superset: false };
}

const looksLikeHeading = (line: string) => {
  if (/[:]$/.test(line) && line.split(/\s+/).length <= 6) return true;
  if (SEPARATOR.test(line) && !/^(day|week)\s*\d/i.test(line)) return false;
  if (findVolume(line).sets != null) return false;
  const words = line.split(/\s+/);
  if (words.length > 6) return false;
  if (/^(day\s*\d+|week\s*\d+|upper|lower|push|pull|legs?|full\s*body|chest|back|arms|shoulders|core|cardio|routine|workout)\b/i.test(line)) return true;
  if (/\b[A-D]$/.test(line) || /\bday\b/i.test(line)) return true;
  return !matchExercise(line);
};

/** Parses a whole pasted plan into one or more routines. */
export function parseRoutines(text: string, library?: Exercise[]): ParseResult {
  const out: ParsedRoutine[] = [];
  let current: ParsedRoutine | null = null;
  let groupCode = 0;
  const created = new Map<string, Exercise>();

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(BULLET, '').replace(/\*\*/g, '').replace(/^#+\s*/, '').trim();
    if (!line) continue;
    if (!BULLET.test(raw) && looksLikeHeading(line)) {
      current = { name: line.replace(/[:]$/, '').trim(), exercises: [] };
      out.push(current);
      continue;
    }
    if (!current) {
      current = { name: 'My routine', exercises: [] };
      out.push(current);
    }

    const sep = SEPARATOR.exec(line);
    let namePart = sep ? line.slice(0, sep.index) : line;
    let notePart = sep ? line.slice(sep.index + sep[0].length) : '';
    const volume = findVolume(line);
    namePart = stripVolume(namePart);
    notePart = stripVolume(notePart);
    const { names, notes, superset } = splitNames(namePart);
    if (!names.length) continue;
    const note = [...notes, notePart].map((x) => x.trim()).filter(Boolean).join('. ').replace(/\.\./g, '.');

    const resolve = (name: string): { id: string; matched: Exercise | null; made: Exercise | null } => {
      const m = matchExercise(name, library);
      if (m) return { id: m.exercise.id, matched: m.exercise, made: null };
      const key = name.toLowerCase();
      const ex = created.get(key) ?? customExercise(capitalize(name));
      created.set(key, ex);
      return { id: ex.id, matched: null, made: ex };
    };

    const group = superset ? String.fromCharCode(65 + (groupCode++ % 26)) : null;
    const list = superset ? names : [names[0]];
    const alternatives = superset ? [] : names.slice(1).map((n) => resolve(n));
    for (const name of list) {
      const r = resolve(name);
      current.exercises.push({
        id: newId(),
        exerciseId: r.id,
        name: capitalize(name),
        sets: volume.sets ?? 3,
        repMin: volume.repMin,
        repMax: volume.repMax,
        restSec: volume.restSec,
        note,
        alternatives: [...new Set(alternatives.map((a) => a.id))].filter((id) => id !== r.id),
        group,
        matched: r.matched,
      });
    }
  }
  return { routines: out.filter((r) => r.exercises.length), newExercises: [...created.values()] };
}

export function toRoutine(p: ParsedRoutine, now = Date.now()): Routine {
  return {
    id: newId(),
    name: p.name,
    exercises: p.exercises.map(({ matched, ...e }) => e),
    notes: '',
    createdAt: now,
    updatedAt: now,
  };
}

const capitalize = (s: string) => s.trim().replace(/^./, (c) => c.toUpperCase());
