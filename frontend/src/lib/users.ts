import { ApiError, apiFetch } from './api'
import type { UserSummary } from './workouts'

/** The two kinds of users. An empty string means "not chosen yet". */
export type Role = 'coach' | 'trainee'

/** Matches the Go `models.User` struct in backend/internal/models/user.go. */
export interface UserProfile {
  uid: string
  email: string
  displayName: string
  role: Role | ''
  /** Trainees only: the UID of their coach. Missing when they have no coach. */
  coachId?: string
  /** Trainees only: a coach waiting for them to accept. Missing when none. */
  pendingCoachId?: string
  /** Profile picture URL (Firebase Storage). Missing when there's no photo. */
  photoUrl?: string
  createdAt: string

  // ---- Profile details. Missing means "not filled in". ----
  bio?: string
  /** Coaches only, e.g. "Austin, TX" or "Online". */
  location?: string
  /** Coaches only, e.g. "NSCA-CSCS, USAPL coach". */
  certifications?: string
  /** Trainees only: "kg" (with cm) or "lb" (with inches). Missing means kg. */
  units?: Units
  /** Trainees only: cm or inches, depending on units. */
  height?: number
  /** Trainees only, and the lifts below: kg or lb, depending on units. */
  bodyWeight?: number
  weightClass?: string
  bestSquat?: number
  bestBench?: number
  bestDeadlift?: number
}

export type Units = 'kg' | 'lb'

/**
 * Everything a user can change on their own profile (Go: models.UpdateProfileRequest).
 * Numbers use 0 for "not filled in". Build one from a profile with toEditable().
 */
export interface EditableProfile {
  displayName: string
  photoUrl: string
  bio: string
  location: string
  certifications: string
  units: Units
  height: number
  bodyWeight: number
  weightClass: string
  bestSquat: number
  bestBench: number
  bestDeadlift: number
}

/** Saves the signed-in user's profile in the backend (safe to call more than once). */
export function createUserProfile(displayName: string): Promise<UserProfile> {
  return apiFetch<UserProfile>('/api/v1/users', {
    method: 'POST',
    body: JSON.stringify({ displayName }),
  })
}

/** Loads the signed-in user's profile from the backend. */
export function getMyProfile(): Promise<UserProfile> {
  return apiFetch<UserProfile>('/api/v1/users/me')
}

/**
 * Loads the signed-in user's profile. If it doesn't exist yet (for example,
 * saving it failed during sign-up), it creates it.
 */
export async function loadMyProfile(displayName: string): Promise<UserProfile> {
  try {
    return await getMyProfile()
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return createUserProfile(displayName)
    }
    throw err
  }
}

/** Saves the user's role. This only works once; the role can't be changed later. */
export function setMyRole(role: Role): Promise<UserProfile> {
  return apiFetch<UserProfile>('/api/v1/users/me/role', {
    method: 'PUT',
    body: JSON.stringify({ role }),
  })
}

/**
 * Saves the signed-in user's profile. Send every field (use toEditable() from
 * lib/profileFields.ts to start from the current profile).
 */
export function updateMyProfile(changes: EditableProfile): Promise<UserProfile> {
  return apiFetch<UserProfile>('/api/v1/users/me', {
    method: 'PUT',
    body: JSON.stringify(changes),
  })
}

/** Loads another user's profile. Only works for your coach or your own trainees. */
export function getUserProfile(uid: string): Promise<UserProfile> {
  return apiFetch<UserProfile>(`/api/v1/users/${encodeURIComponent(uid)}`)
}

// ---- Coach only ----

/** Lists the coach's trainees, sorted by name. */
export function listTrainees(): Promise<UserProfile[]> {
  return apiFetch<UserProfile[]>('/api/v1/coach/trainees')
}

/**
 * Asks a lifter to join the coach, by their email. They're added once they
 * accept on their home page. The message is the same whether or not the
 * email has an account (so nobody can use this to find out who signed up).
 */
export function addTrainee(email: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/api/v1/coach/trainees', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

/** Removes a trainee from the coach's list. Their account is not deleted. */
export function removeTrainee(uid: string): Promise<void> {
  return apiFetch<void>(`/api/v1/coach/trainees/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
  })
}

// ---- Trainee only ----

/** Returns the trainee's coach, or null if they don't have one yet. */
export async function getMyCoach(): Promise<UserProfile | null> {
  try {
    return await apiFetch<UserProfile>('/api/v1/trainee/coach')
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null
    }
    throw err
  }
}

/**
 * Deletes the signed-in user's account: their data, photo and login.
 * Sign out afterwards (the login no longer exists).
 */
export function deleteMyAccount(): Promise<void> {
  return apiFetch<void>('/api/v1/users/me', { method: 'DELETE' })
}

/** The coach who asked to add this lifter by email, or null if none. */
export async function getCoachRequest(): Promise<UserSummary | null> {
  try {
    return await apiFetch<UserSummary>('/api/v1/trainee/coach-request')
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null
    }
    throw err
  }
}

/** Accepts the coach's request. Returns the new coach's profile. */
export function acceptCoachRequest(): Promise<UserProfile> {
  return apiFetch<UserProfile>('/api/v1/trainee/coach-request/accept', { method: 'POST' })
}

/** Declines the coach's request. */
export function declineCoachRequest(): Promise<void> {
  return apiFetch<void>('/api/v1/trainee/coach-request', { method: 'DELETE' })
}
