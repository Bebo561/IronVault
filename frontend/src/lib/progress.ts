import { apiFetch } from './api'
import type { Units } from './users'
import type { UserSummary } from './workouts'

/** The three competition lifts that get automatic best lifts. */
export type MainLift = 'squat' | 'bench' | 'deadlift'

/** One dot on an e1RM chart: the best set of a lift on one training day (Go: models.ProgressPoint). */
export interface ProgressPoint {
  /** The training day's planned date (ISO). */
  date: string
  /** Estimated 1-rep max, in the lifter's units. */
  e1rm: number
  weight: number
  reps: number
  blockId: string
  week: number
  day: number
}

/** Chart data for one exercise, oldest point first (Go: models.LiftProgress). */
export interface LiftProgress {
  name: string
  points: ProgressPoint[]
}

/** One "best lift" card (Go: models.LiftBest). Weights are 0 when there's nothing yet. */
export interface LiftBest {
  lift: MainLift
  /** The best saved on the profile. */
  profile: number
  /** The heaviest Done set in the training log, and where it was. */
  heaviest: number
  heaviestReps: number
  heaviestDate: string
  blockId: string
  week: number
  day: number
  bestE1rm: number
}

/** One bar of the weekly volume chart (weight × reps per calendar week). */
export interface VolumePoint {
  /** The Monday the week starts on (ISO). */
  weekStart: string
  volume: number
}

/** One bar of the "planned vs done" chart. */
export interface WeekCompletion {
  blockId: string
  blockTitle: string
  week: number
  planned: number
  done: number
}

/** Everything on the progress page (Go: models.Progress). All weights are in `units`. */
export interface Progress {
  trainee: UserSummary
  units: Units
  lifts: LiftProgress[]
  bests: LiftBest[]
  weeklyVolume: VolumePoint[]
  plannedVsDone: WeekCompletion[]
}

/** A new best lift, found when the lifter saved their sets (Go: models.PersonalRecord). */
export interface PersonalRecord {
  lift: MainLift
  weight: number
  /** The old best (0 if there wasn't one). */
  previous: number
  units: Units
}

/** Loads a lifter's progress. Works for the lifter themself and for their coach. */
export function getProgress(uid: string): Promise<Progress> {
  return apiFetch<Progress>(`/api/v1/users/${encodeURIComponent(uid)}/progress`)
}
