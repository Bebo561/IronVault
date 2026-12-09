import type { ReactElement } from 'react'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { User } from 'firebase/auth'
import { vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../contexts/auth'
import { ProfileContext } from '../contexts/profile'
import type { UserProfile } from '../lib/users'

export function mockAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: null,
    loading: false,
    login: vi.fn().mockResolvedValue(undefined),
    signup: vi.fn().mockResolvedValue(undefined),
    loginWithGoogle: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(undefined),
    resetPassword: vi.fn().mockResolvedValue(undefined),
    emailVerified: true,
    resendVerification: vi.fn().mockResolvedValue(undefined),
    refreshVerification: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

export const fakeUser = { uid: 'user-123', email: 'test@ironvault.dev', displayName: 'Ada' } as User

/** Builds a test profile. Pass fields to override the defaults. */
export function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    uid: 'user-123',
    email: 'test@ironvault.dev',
    displayName: 'Ada',
    role: '',
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

/**
 * Renders a component with fake auth (and, optionally, a fake profile) and a
 * router, so tests don't need Firebase or the backend.
 */
export function renderWithAuth(
  ui: ReactElement,
  {
    auth = mockAuth(),
    route = '/',
    profile,
    setProfile = vi.fn(),
  }: {
    auth?: AuthContextValue
    route?: string
    profile?: UserProfile
    setProfile?: (p: UserProfile) => void
  } = {},
) {
  const routed = <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
  return {
    auth,
    setProfile,
    ...render(
      <AuthContext.Provider value={auth}>
        {profile ? (
          <ProfileContext.Provider value={{ profile, setProfile }}>{routed}</ProfileContext.Provider>
        ) : (
          routed
        )}
      </AuthContext.Provider>,
    ),
  }
}
