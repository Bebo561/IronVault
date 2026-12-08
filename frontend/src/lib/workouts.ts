import { apiFetch } from './api'
import type { Exercise } from './exercises'

export type WorkoutStatus = 'upcoming' | 'active' | 'completed'

/** Matches the Go `models.WorkoutBlock` struct in backend/internal/models/workout_block.go. */
export interface WorkoutBlock {
  id: string
  traineeId: string
  coachId: string
  title: string
  description: string
  weeks: number
  /** Training days in each week (0 means 7). */
  daysPerWeek: number
  /** ISO date string, e.g. "2027-01-04T00:00:00Z" */
  startDate: string
  createdAt: string
  /** Worked out by the backend from the dates. */
  status: WorkoutStatus
}

/** A video a trainee uploaded for one day (Go: models.WorkoutVideo). */
export interface WorkoutVideo {
  id: string
  blockId: string
  traineeId: string
  week: number
  day: number
  title: string
  note: string
  videoUrl: string
  storagePath: string
  createdAt: string
}

/** Who someone is: enough to show their name and picture (Go: models.UserSummary). */
export interface UserSummary {
  uid: string
  displayName: string
  photoUrl?: string
}

/** A comment on a training day, by the trainee or their coach (Go: models.Comment). */
export interface Comment {
  id: string
  blockId: string
  traineeId: string
  week: number
  day: number
  /** The video it replies to. "" means it replies to the day's "how it felt" note. */
  videoId: string
  authorId: string
  authorName: string
  authorRole: 'coach' | 'trainee'
  text: string
  createdAt: string
}

/** One week tile on the block page. */
export interface WeekProgress {
  week: number
  startDate: string
  endDate: string
  videoCount: number
  daysLogged: number
  /** Planned vs done: exercises planned this week, and how many have a finished set. */
  exercisesPlanned: number
  exercisesDone: number
  isCurrent: boolean
}

export interface BlockDetail {
  block: WorkoutBlock
  /** The lifter the block belongs to. */
  trainee: UserSummary
  weeks: WeekProgress[]
}

/** One day tile on the week page. */
export interface DayProgress {
  day: number
  videoCount: number
  hasSummary: boolean
  exercisesPlanned: number
  exercisesDone: number
}

export interface WeekDetail {
  block: WorkoutBlock
  trainee: UserSummary
  week: number
  startDate: string
  endDate: string
  days: DayProgress[]
}

export interface DayDetail {
  block: WorkoutBlock
  trainee: UserSummary
  week: number
  day: number
  /** The day's program, in order. */
  exercises: Exercise[]
  videos: WorkoutVideo[]
  /** The "how did the workout feel?" note ("" if not written yet). */
  summary: string
  /** Comments on the day's videos and note, oldest first. */
  comments: Comment[]
}

/** Trainee-only routes: their block list, uploading videos and writing notes. */
const BASE = '/api/v1/trainee'

/**
 * Builds the API path for a block, week or day.
 * By default it's the shared path the trainee AND their coach can use to view
 * pages and comment. Pass BASE as `prefix` for the trainee-only routes.
 */
function blockPath(blockId: string, week?: number, day?: number, prefix = '/api/v1'): string {
  let path = `${prefix}/workout-blocks/${encodeURIComponent(blockId)}`
  if (week !== undefined) path += `/weeks/${week}`
  if (day !== undefined) path += `/days/${day}`
  return path
}

/** Lists the signed-in trainee's workout blocks, newest first. */
export function listMyWorkoutBlocks(): Promise<WorkoutBlock[]> {
  return apiFetch<WorkoutBlock[]>(`${BASE}/workout-blocks`)
}

/** The block page: the block plus progress for each week. */
export function getBlockDetail(blockId: string): Promise<BlockDetail> {
  return apiFetch<BlockDetail>(blockPath(blockId))
}

/** The week page: the week's dates plus progress for each day. */
export function getWeekDetail(blockId: string, week: number): Promise<WeekDetail> {
  return apiFetch<WeekDetail>(blockPath(blockId, week))
}

/** The day page: the day's program, videos, its "how it felt" note and the comments. */
export function getDayDetail(blockId: string, week: number, day: number): Promise<DayDetail> {
  return apiFetch<DayDetail>(blockPath(blockId, week, day))
}

/** Saves a video's details after its file was uploaded to Firebase Storage. */
export function addVideo(
  blockId: string,
  week: number,
  day: number,
  video: { title: string; note: string; videoUrl: string; storagePath: string },
): Promise<WorkoutVideo> {
  return apiFetch<WorkoutVideo>(`${blockPath(blockId, week, day, BASE)}/videos`, {
    method: 'POST',
    body: JSON.stringify(video),
  })
}

/** Changes a video's title and note. */
export function updateVideo(
  videoId: string,
  changes: { title: string; note: string },
): Promise<WorkoutVideo> {
  return apiFetch<WorkoutVideo>(`${BASE}/videos/${encodeURIComponent(videoId)}`, {
    method: 'PUT',
    body: JSON.stringify(changes),
  })
}

/** Deletes a video's record. (Delete the file too, with deleteWorkoutVideoFile.) */
export function deleteVideo(videoId: string): Promise<void> {
  return apiFetch<void>(`${BASE}/videos/${encodeURIComponent(videoId)}`, { method: 'DELETE' })
}

/** Saves the "how did the workout feel?" note for a day. */
export function saveDaySummary(
  blockId: string,
  week: number,
  day: number,
  summary: string,
): Promise<void> {
  return apiFetch<void>(`${blockPath(blockId, week, day, BASE)}/summary`, {
    method: 'PUT',
    body: JSON.stringify({ summary }),
  })
}

/** Adds a comment. Pass a videoId to reply to a video, or leave it out for the day's note. */
export function addComment(
  blockId: string,
  week: number,
  day: number,
  comment: { videoId?: string; text: string },
): Promise<Comment> {
  return apiFetch<Comment>(`${blockPath(blockId, week, day)}/comments`, {
    method: 'POST',
    body: JSON.stringify(comment),
  })
}

/** Deletes one of your own comments. */
export function deleteComment(commentId: string): Promise<void> {
  return apiFetch<void>(`/api/v1/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' })
}
