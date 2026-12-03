import { ApiError, apiFetch } from './api'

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
  /** Profile picture URL (Firebase Storage). Missing when there's no photo. */
  photoUrl?: string
  createdAt: string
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

/** Changes the signed-in user's display name and/or photo. Send both fields. */
export function updateMyProfile(changes: {
  displayName: string
  photoUrl: string
}): Promise<UserProfile> {
  return apiFetch<UserProfile>('/api/v1/users/me', {
    method: 'PUT',
    body: JSON.stringify(changes),
  })
}

// ---- Coach only ----

/** Lists the coach's trainees, sorted by name. */
export function listTrainees(): Promise<UserProfile[]> {
  return apiFetch<UserProfile[]>('/api/v1/coach/trainees')
}

/** Adds an existing trainee to the coach's list, by their email. */
export function addTrainee(email: string): Promise<UserProfile> {
  return apiFetch<UserProfile>('/api/v1/coach/trainees', {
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
