import { createContext, useContext } from 'react'
import type { UserProfile } from '../lib/users'

export interface ProfileContextValue {
  /** The signed-in user's profile from our backend (includes their role). */
  profile: UserProfile
  /** Replace the profile, e.g. after the user picks a role. */
  setProfile: (profile: UserProfile) => void
}

export const ProfileContext = createContext<ProfileContextValue | undefined>(undefined)

/**
 * Use this in pages inside ProtectedLayout to get the user's profile.
 * ProtectedLayout makes sure the profile is loaded before those pages show.
 */
export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext)
  if (!ctx) {
    throw new Error('useProfile must be used inside ProtectedLayout')
  }
  return ctx
}
