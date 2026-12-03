import { Profile } from './types';

export const KG_PER_LB = 0.45359237;
export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const lbToKg = (lb: number) => lb * KG_PER_LB;

export type Units = Profile['units'];

export const unitLabel = (u: Units) => (u === 'imperial' ? 'lb' : 'kg');

/** kg -> number in the user's unit. */
export const toShown = (kg: number, u: Units) => (u === 'imperial' ? kgToLb(kg) : kg);
export const fromShown = (v: number, u: Units) => (u === 'imperial' ? lbToKg(v) : v);

/** Smallest sensible weight jump in the user's unit for this equipment. */
export function step(equipment: string | null, u: Units): number {
  if (u === 'imperial') return equipment === 'barbell' || equipment === 'e-z curl bar' ? 5 : 5;
  return equipment === 'dumbbell' || equipment === 'kettlebells' ? 2 : 2.5;
}

/** Rounds kg to the nearest loadable weight in the user's unit; returns kg. */
export function roundLoad(kg: number, equipment: string | null, u: Units): number {
  const s = step(equipment, u);
  const shown = Math.max(s, Math.round(toShown(kg, u) / s) * s);
  return fromShown(shown, u);
}

export const formatWeight = (kg: number | null | undefined, u: Units) => {
  if (kg == null) return 'BW';
  const v = toShown(kg, u);
  return `${Math.round(v * 10) / 10}`.replace(/\.0$/, '');
};

export const formatWeightUnit = (kg: number | null | undefined, u: Units) => (kg == null ? 'bodyweight' : `${formatWeight(kg, u)} ${unitLabel(u)}`);

/** Total volume, whole numbers with separators: "12,480". */
export const formatVolume = (kg: number, u: Units) => Math.round(toShown(kg, u)).toLocaleString('en-US');
