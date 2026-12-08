import type { EditableProfile, Units, UserProfile } from './users'

/** Copies the fields a user can edit out of their profile, filling in blanks. */
export function toEditable(profile: UserProfile): EditableProfile {
  return {
    displayName: profile.displayName,
    photoUrl: profile.photoUrl ?? '',
    bio: profile.bio ?? '',
    location: profile.location ?? '',
    certifications: profile.certifications ?? '',
    units: profile.units ?? 'kg',
    height: profile.height ?? 0,
    bodyWeight: profile.bodyWeight ?? 0,
    weightClass: profile.weightClass ?? '',
    bestSquat: profile.bestSquat ?? 0,
    bestBench: profile.bestBench ?? 0,
    bestDeadlift: profile.bestDeadlift ?? 0,
  }
}

/** "kg" or "lb" (missing means kg). */
export function weightUnit(units: Units | undefined): Units {
  return units ?? 'kg'
}

/** Heights go with the weight unit: kg uses cm, lb uses inches. */
export function heightUnit(units: Units | undefined): 'cm' | 'in' {
  return units === 'lb' ? 'in' : 'cm'
}

/** e.g. "140 kg". */
export function formatWeight(value: number, units: Units | undefined): string {
  return `${value} ${weightUnit(units)}`
}

/** e.g. "178 cm" or "70 in". */
export function formatHeight(value: number, units: Units | undefined): string {
  return `${value} ${heightUnit(units)}`
}

const LB_PER_KG = 2.20462
const IN_PER_CM = 1 / 2.54

/** Rounds to one decimal place, e.g. 308.6471 → 308.6. */
function round1(n: number): number {
  return Math.round(n * 10) / 10
}

/** The number fields that change when switching between kg and lb. */
export interface StatNumbers {
  height: number
  bodyWeight: number
  bestSquat: number
  bestBench: number
  bestDeadlift: number
}

/**
 * Converts the stats when a lifter switches units, so 140 kg becomes 308.6 lb
 * instead of 140 lb. Zero ("not filled in") stays zero.
 */
export function convertStats(stats: StatNumbers, from: Units, to: Units): StatNumbers {
  if (from === to) return stats
  const weight = to === 'lb' ? LB_PER_KG : 1 / LB_PER_KG
  const length = to === 'lb' ? IN_PER_CM : 1 / IN_PER_CM
  return {
    height: round1(stats.height * length),
    bodyWeight: round1(stats.bodyWeight * weight),
    bestSquat: round1(stats.bestSquat * weight),
    bestBench: round1(stats.bestBench * weight),
    bestDeadlift: round1(stats.bestDeadlift * weight),
  }
}
