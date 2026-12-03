// Builds src/data/exercises.json from the Free Exercise DB (public domain,
// https://github.com/yuhonas/free-exercise-db). Run: node scripts/build-exercises.mjs [path-or-url]
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2] ?? 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';
const raw = src.startsWith('http') ? await (await fetch(src)).json() : JSON.parse(readFileSync(src, 'utf8'));

const out = raw
  .map((x) => ({
    id: x.id,
    name: x.name.trim(),
    force: x.force ?? null,
    level: x.level,
    mechanic: x.mechanic ?? null,
    equipment: x.equipment ?? null,
    primary: x.primaryMuscles,
    secondary: x.secondaryMuscles,
    category: x.category,
    instructions: x.instructions.map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean),
    images: x.images.length,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

writeFileSync(new URL('../src/data/exercises.json', import.meta.url), JSON.stringify(out));
console.log(`${out.length} exercises`);
