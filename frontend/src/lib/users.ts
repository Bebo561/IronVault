import { apiFetch } from './api'

/** Matches the Go `models.User` struct in backend/internal/models/user.go. */
export interface UserProfile {
  uid: string
  email: string
  displayName: string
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
