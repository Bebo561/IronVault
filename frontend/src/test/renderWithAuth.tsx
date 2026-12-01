import type { ReactElement } from 'react'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { User } from 'firebase/auth'
import { vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../contexts/auth'

export function mockAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: null,
    loading: false,
    signInWithEmail: vi.fn().mockResolvedValue(undefined),
    signUpWithEmail: vi.fn().mockResolvedValue(undefined),
    signInWithGoogle: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

export const fakeUser = { uid: 'user-123', email: 'test@ironvault.dev' } as User

export function renderWithAuth(
  ui: ReactElement,
  { auth = mockAuth(), route = '/' }: { auth?: AuthContextValue; route?: string } = {},
) {
  return {
    auth,
    ...render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </AuthContext.Provider>,
    ),
  }
}
