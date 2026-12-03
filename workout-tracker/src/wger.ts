// Online lookup in wger (https://wger.de), a free open-source exercise database,
// for exercises that aren't in the bundled list.

import { Exercise, Muscle } from './types';

const BASE = 'https://wger.de';

/** wger muscle names (English or Latin) -> ours. */
const MUSCLES: [RegExp, Muscle][] = [
  [/biceps|brachialis/i, 'biceps'],
  [/triceps/i, 'triceps'],
  [/pectoralis|chest/i, 'chest'],
  [/deltoid|shoulder/i, 'shoulders'],
  [/latissimus|lats/i, 'lats'],
  [/trapezius|traps/i, 'traps'],
  [/rhomboid|middle back/i, 'middle back'],
  [/erector|lower back/i, 'lower back'],
  [/rectus abdominis|obliq|abs\b|serratus/i, 'abdominals'],
  [/quadriceps|quads/i, 'quadriceps'],
  [/biceps femoris|hamstring/i, 'hamstrings'],
  [/gluteus|glutes/i, 'glutes'],
  [/gastrocnemius|soleus|calves/i, 'calves'],
  [/brachioradialis|forearm/i, 'forearms'],
  [/adductor/i, 'adductors'],
  [/abductor/i, 'abductors'],
];

const toMuscle = (m: any): Muscle | null => {
  const names = [m?.name_en, m?.name].filter((x) => typeof x === 'string').join(' ');
  // "Biceps femoris" is a hamstring, check it first.
  if (/biceps femoris/i.test(names)) return 'hamstrings';
  return MUSCLES.find(([re]) => re.test(names))?.[1] ?? null;
};

export type WgerHit = { baseId: number; name: string; category: string | null; image: string | null };

export function parseSearch(json: any): WgerHit[] {
  const list = Array.isArray(json?.suggestions) ? json.suggestions : [];
  return list
    .map((s: any) => {
      const d = s?.data ?? {};
      const baseId = Number(d.base_id ?? d.id);
      if (!Number.isFinite(baseId)) return null;
      const img = typeof d.image === 'string' ? (d.image.startsWith('http') ? d.image : BASE + d.image) : null;
      return { baseId, name: String(d.name ?? s.value ?? '').trim(), category: d.category ?? null, image: img };
    })
    .filter((x: WgerHit | null): x is WgerHit => !!x && !!x.name);
}

const stripHtml = (html: string) =>
  html
    .replace(/<\/(p|li|h\d)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

/** Turns a wger /exerciseinfo/ response into an Exercise. English text preferred (language 2). */
export function parseInfo(json: any, fallbackName = ''): Exercise | null {
  if (!json || typeof json !== 'object') return null;
  const tr: any[] = Array.isArray(json.translations) ? json.translations : Array.isArray(json.exercises) ? json.exercises : [];
  const en = tr.find((t) => t?.language === 2) ?? tr[0];
  const name = String(en?.name ?? json.name ?? fallbackName).trim();
  if (!name) return null;
  const text = stripHtml(String(en?.description ?? ''));
  const instructions = text
    .split(/\n+/)
    .flatMap((p) => (p.length > 220 ? p.split(/(?<=\.)\s+(?=[A-Z])/) : [p]))
    .map((x) => x.trim())
    .filter((x) => x.length > 2);
  const uniq = (ms: (Muscle | null)[]) => [...new Set(ms.filter((m): m is Muscle => !!m))];
  const primary = uniq((json.muscles ?? []).map(toMuscle));
  const secondary = uniq((json.muscles_secondary ?? []).map(toMuscle)).filter((m) => !primary.includes(m));
  const equipNames: string[] = (json.equipment ?? []).map((e: any) => String(e?.name ?? '').toLowerCase());
  const equipment = equipNames.some((n) => n.includes('dumbbell'))
    ? 'dumbbell'
    : equipNames.some((n) => n.includes('barbell') || n.includes('sz-bar'))
      ? 'barbell'
      : equipNames.some((n) => n.includes('kettlebell'))
        ? 'kettlebells'
        : equipNames.some((n) => n.includes('bench') || n.includes('mat') || n.includes('none') || n.includes('body'))
          ? 'body only'
          : equipNames[0] ?? null;
  const imageUrls: string[] = (json.images ?? []).map((i: any) => i?.image).filter((u: any) => typeof u === 'string').map((u: string) => (u.startsWith('http') ? u : BASE + u));
  return {
    id: `wger:${json.id ?? json.uuid ?? name}`,
    name,
    force: null,
    level: 'beginner',
    mechanic: primary.length + secondary.length > 2 ? 'compound' : 'isolation',
    equipment,
    primary: primary.length ? primary : secondary.slice(0, 1),
    secondary,
    category: String(json.category?.name ?? '').toLowerCase() === 'cardio' ? 'cardio' : 'strength',
    instructions,
    images: 0,
    imageUrls,
    source: 'wger',
    url: json.id ? `${BASE}/en/exercise/${json.id}/view/` : null,
  };
}

async function get(path: string): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(BASE + path, { headers: { Accept: 'application/json' }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`wger returned ${res.status}`);
    return await res.json();
  } catch (e) {
    throw new Error(ctrl.signal.aborted ? 'wger took too long to answer.' : `Couldn’t reach wger.de (${(e as Error).message}). Check your connection.`);
  } finally {
    clearTimeout(timer);
  }
}

export async function searchWger(term: string): Promise<WgerHit[]> {
  return parseSearch(await get(`/api/v2/exercise/search/?language=en&term=${encodeURIComponent(term)}`));
}

export async function fetchWgerExercise(hit: WgerHit): Promise<Exercise | null> {
  return parseInfo(await get(`/api/v2/exerciseinfo/${hit.baseId}/?format=json`), hit.name);
}
