// Builds src/data/extra.json: exercises from everkinetic and yoga poses from
// yoga-api, in the app's format, skipping anything already in the main database.
//
//   git clone --depth 1 https://github.com/everkinetic/data everkinetic
//   git clone --depth 1 https://github.com/alexcumplido/yoga-api yoga-api
//   (export yoga-api/db/database.db's poses to JSON; see README)
//   npx tsx scripts/build-extra.ts everkinetic/exercises.json yoga-poses.json
//
// Sources:
//   everkinetic data, CC BY-SA 4.0, https://github.com/everkinetic/data
//   yoga-api by Alexandre Cumplido Bou, MIT, https://github.com/alexcumplido/yoga-api

import { readFileSync, writeFileSync } from 'node:fs';
import { MAIN_DB as BUNDLED, matchExercise, normalize } from '../src/exercises';
import { Exercise, Muscle } from '../src/types';

const [ekPath, yogaPath] = process.argv.slice(2);
const out: Exercise[] = [];

// ---------------------------------------------------------------------------
// everkinetic

const MUSCLE: Record<string, Muscle> = {
  biceps: 'biceps', triceps: 'triceps', chest: 'chest', quadriceps: 'quadriceps', shoulders: 'shoulders', abdominals: 'abdominals',
  calves: 'calves', lats: 'lats', 'lower back': 'lower back', hamstrings: 'hamstrings', hamstring: 'hamstrings', 'middle back': 'middle back',
  trapezius: 'traps', traps: 'traps', gluts: 'glutes', glutes: 'glutes', 'lateral deltoid': 'shoulders', 'rear deltoid': 'shoulders',
  'posterior deltoid': 'shoulders', 'anterior deltoid': 'shoulders', 'lower abdominals': 'abdominals', core: 'abdominals', obliques: 'abdominals',
  back: 'middle back', forearms: 'forearms', forearm: 'forearms', adductors: 'adductors', abductors: 'abductors', 'neck extensors': 'neck',
  'neck flexors': 'neck', 'neck side flexors': 'neck', neck: 'neck', arms: 'biceps', 'upper back': 'middle back', rhomboids: 'middle back',
};
const muscles = (v: unknown): Muscle[] => {
  const parts = (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []).flatMap((x: string) => x.split(/,\s*/));
  return [...new Set(parts.map((p) => MUSCLE[p.trim().toLowerCase()]).filter(Boolean))];
};
const equipment = (list: string[], name: string): string => {
  const l = list.map((x) => x.toLowerCase());
  const has = (re: RegExp) => l.some((x) => re.test(x));
  if (has(/smith/) || /smith/i.test(name)) return 'machine';
  if (has(/barbell|ez bar|v-bar|t-bar/)) return has(/t-bar/) ? 'other' : 'barbell';
  if (has(/dumb+el/)) return 'dumbbell';
  if (has(/cable/)) return 'cable';
  if (has(/machine/)) return 'machine';
  if (has(/band/)) return 'bands';
  if (has(/medicine ball/)) return 'medicine ball';
  if (has(/swiss|stability|exercise ball/)) return 'exercise ball';
  if (has(/bosu|balance board|weight plate|^weight$/)) return 'other';
  if (has(/bar\b|parallel bars/)) return 'other';
  return 'body only';
};

if (ekPath) {
  const ek = JSON.parse(readFileSync(ekPath, 'utf8')) as any[];
  let dupes = 0;
  for (const e of ek) {
    const primary = muscles(e.primary);
    if (!primary.length || !Array.isArray(e.steps) || !e.steps.length) continue;
    const m = matchExercise(e.title, BUNDLED);
    // Same exercise only if the names really agree (not just "contains squat").
    const words = (x: string) => new Set(normalize(x).split(' ').filter((w) => !['with', 'using', 'the', 'a', 'on', 'dumbbell', 'barbell', 'cable', 'machine'].includes(w)));
    const a = words(e.title);
    const b = m ? words(m.exercise.name) : new Set<string>();
    const overlap = [...a].filter((w) => b.has(w)).length / Math.max(1, Math.max(a.size, b.size));
    if (m && (m.via === 'exact' || m.via === 'alias' || overlap >= 0.75 || (m.via === 'fuzzy' && m.score >= 0.95))) {
      dupes++;
      continue;
    }
    if (out.some((x) => normalize(x.name) === normalize(e.title))) continue;
    const steps: string[] = e.steps.map((s: string) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (Array.isArray(e.tips)) steps.push(...e.tips.map((t: string) => `Tip: ${t.trim()}`));
    out.push({
      id: `ek:${e.name}`,
      name: e.title.trim().replace(/Fly’s|Fly's/g, 'Flyes'),
      force: null,
      level: 'intermediate',
      mechanic: e.type === 'compound' || e.type === 'isolation' ? e.type : null,
      equipment: equipment(e.equipment ?? [], e.title),
      primary,
      secondary: muscles(e.secondary).filter((x) => !primary.includes(x)),
      category: 'strength',
      instructions: steps,
      images: 0,
      imageUrls: (e.img ?? []).map((p: string) => `https://raw.githubusercontent.com/everkinetic/data/main/src/images-web/${p.split('/').pop()}`),
      url: e.url ?? null,
      origin: 'everkinetic',
    });
  }
  console.log(`everkinetic: ${ek.length} total, ${dupes} already in the main database, ${out.length} added`);
}

// ---------------------------------------------------------------------------
// Yoga poses: muscles stretched, whether it's a stretch (vs strength/balance), one side at a time.

type Pose = { id: number; english: string; sanskrit: string; description: string; benefits: string; png: string; svg: string; categories: string[]; levels: string[] };
const POSES: Record<string, { primary: Muscle[]; secondary: Muscle[]; stretch: boolean; sides: 1 | 2; level?: string }> = {
  Boat: { primary: ['abdominals'], secondary: ['quadriceps'], stretch: false, sides: 1 },
  'Half Boat': { primary: ['abdominals'], secondary: ['quadriceps'], stretch: false, sides: 1 },
  Bow: { primary: ['chest', 'quadriceps'], secondary: ['abdominals', 'shoulders'], stretch: true, sides: 1 },
  Bridge: { primary: ['lower back', 'glutes'], secondary: ['chest', 'quadriceps'], stretch: true, sides: 1, level: 'beginner' },
  Butterfly: { primary: ['adductors'], secondary: ['lower back'], stretch: true, sides: 1 },
  Camel: { primary: ['quadriceps', 'chest'], secondary: ['abdominals', 'shoulders'], stretch: true, sides: 1 },
  Cow: { primary: ['abdominals'], secondary: ['chest', 'lower back'], stretch: true, sides: 1 },
  Chair: { primary: ['quadriceps'], secondary: ['glutes', 'shoulders'], stretch: false, sides: 1 },
  'Crescent Lunge': { primary: ['quadriceps'], secondary: ['abdominals', 'shoulders'], stretch: true, sides: 2 },
  Crow: { primary: ['shoulders'], secondary: ['abdominals', 'triceps'], stretch: false, sides: 1 },
  Dolphin: { primary: ['shoulders'], secondary: ['hamstrings', 'abdominals'], stretch: false, sides: 1 },
  'Downward-Facing Dog': { primary: ['hamstrings', 'calves'], secondary: ['shoulders', 'lats'], stretch: true, sides: 1, level: 'beginner' },
  Eagle: { primary: ['shoulders', 'abductors'], secondary: ['middle back', 'glutes'], stretch: false, sides: 2 },
  'Extended Hand to Toe': { primary: ['hamstrings'], secondary: ['abductors'], stretch: false, sides: 2 },
  'Extended Side Angle': { primary: ['adductors', 'abdominals'], secondary: ['quadriceps', 'lats'], stretch: true, sides: 2 },
  'Forearm Stand': { primary: ['shoulders'], secondary: ['abdominals'], stretch: false, sides: 1 },
  'Forward Bend with Shoulder Opener': { primary: ['hamstrings', 'shoulders'], secondary: ['lower back', 'chest'], stretch: true, sides: 1 },
  'Half-Moon': { primary: ['abductors'], secondary: ['hamstrings', 'abdominals'], stretch: false, sides: 2 },
  Handstand: { primary: ['shoulders'], secondary: ['triceps'], stretch: false, sides: 1 },
  'Low Lunge': { primary: ['quadriceps'], secondary: ['chest', 'abdominals'], stretch: true, sides: 2, level: 'beginner' },
  Pigeon: { primary: ['hamstrings', 'quadriceps'], secondary: ['glutes'], stretch: true, sides: 2 },
  'King Pigeon': { primary: ['glutes', 'quadriceps'], secondary: ['chest', 'shoulders'], stretch: true, sides: 2 },
  Plow: { primary: ['lower back'], secondary: ['hamstrings', 'shoulders'], stretch: false, sides: 1 },
  Pyramid: { primary: ['hamstrings'], secondary: ['lower back', 'shoulders'], stretch: true, sides: 2 },
  'Reverse Warrior': { primary: ['lats', 'abdominals'], secondary: ['quadriceps', 'adductors'], stretch: true, sides: 2 },
  'Seated Forward Bend': { primary: ['hamstrings'], secondary: ['lower back', 'calves'], stretch: true, sides: 1, level: 'beginner' },
  Lotus: { primary: ['adductors'], secondary: ['glutes'], stretch: false, sides: 1 },
  'Half Lord of the Fishes': { primary: ['lower back', 'middle back'], secondary: ['glutes', 'abdominals'], stretch: true, sides: 2, level: 'intermediate' },
  'Shoulder Stand': { primary: ['shoulders'], secondary: ['lower back'], stretch: false, sides: 1 },
  Sphinx: { primary: ['abdominals', 'lower back'], secondary: ['chest'], stretch: true, sides: 1 },
  Splits: { primary: ['hamstrings', 'quadriceps'], secondary: ['adductors'], stretch: false, sides: 2 },
  'Garland Pose': { primary: ['adductors'], secondary: ['lower back', 'calves'], stretch: true, sides: 1 },
  'Standing Forward Bend': { primary: ['hamstrings'], secondary: ['lower back', 'calves'], stretch: true, sides: 1 },
  'Crescent Moon': { primary: ['lats', 'abdominals'], secondary: ['shoulders'], stretch: true, sides: 2 },
  'Side Splits': { primary: ['adductors', 'hamstrings'], secondary: ['lower back'], stretch: true, sides: 1, level: 'intermediate' },
  Tree: { primary: ['calves'], secondary: ['adductors', 'abdominals'], stretch: false, sides: 2 },
  Triangle: { primary: ['hamstrings', 'adductors'], secondary: ['abdominals', 'lats'], stretch: true, sides: 2 },
  'Upward-Facing Dog': { primary: ['abdominals', 'chest'], secondary: ['lower back', 'shoulders'], stretch: true, sides: 1 },
  'Warrior One': { primary: ['quadriceps'], secondary: ['shoulders', 'chest'], stretch: true, sides: 2 },
  'Warrior Two': { primary: ['adductors', 'quadriceps'], secondary: ['shoulders'], stretch: true, sides: 2 },
  'Warrior Three': { primary: ['hamstrings', 'glutes'], secondary: ['lower back'], stretch: false, sides: 2 },
  Wheel: { primary: ['chest', 'shoulders'], secondary: ['quadriceps', 'abdominals'], stretch: false, sides: 1 },
  'Wild Thing': { primary: ['chest', 'shoulders'], secondary: ['abdominals'], stretch: false, sides: 2 },
};
// Already in the main database (or not an exercise).
const SKIP_POSES = new Set(['Cat', "Child's Pose", 'Corpse', 'Plank', 'Side Plank']);

if (yogaPath) {
  const poses = JSON.parse(readFileSync(yogaPath, 'utf8')) as Pose[];
  let n = 0;
  for (const p of poses) {
    if (SKIP_POSES.has(p.english)) continue;
    const meta = POSES[p.english];
    if (!meta) {
      console.warn('No muscle mapping for pose', p.english);
      continue;
    }
    const sentences = p.description.replace(/\s+/g, ' ').trim().split(/(?<=\.)\s+(?=[A-Z])/).filter(Boolean);
    const steps = [...sentences, 'Breathe slowly and steadily; ease off if anything pinches or hurts.'];
    if (meta.sides === 2) steps.push('Hold, then repeat on the other side.');
    steps.push(`Benefits: ${p.benefits.replace(/\s+/g, ' ').trim()}`);
    const level = (meta.level ?? (p.levels.includes('Beginner') ? 'beginner' : p.levels.includes('Expert') && !p.levels.includes('Intermediate') ? 'expert' : 'intermediate')).toLowerCase();
    out.push({
      id: `yoga:${p.id}`,
      name: `${p.english} Pose (${p.sanskrit})`.replace(' Pose Pose', ' Pose'),
      force: 'static',
      level,
      mechanic: null,
      equipment: 'body only',
      primary: meta.primary,
      secondary: meta.secondary,
      category: meta.stretch ? 'stretching' : 'yoga',
      instructions: steps,
      images: 0,
      imageUrls: [p.png].filter(Boolean),
      url: null,
      origin: 'yoga',
      sides: meta.sides,
    });
    n++;
  }
  console.log(`yoga: ${poses.length} poses, ${n} added (${out.filter((e) => e.origin === 'yoga' && e.category === 'stretching').length} usable as stretches)`);
}

out.sort((a, b) => a.name.localeCompare(b.name));
writeFileSync(new URL('../src/data/extra.json', import.meta.url), JSON.stringify(out));
console.log(`wrote ${out.length} exercises`);
