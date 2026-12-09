import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadMyProfile } from '../lib/users'
import { fakeUser, makeProfile, mockAuth, renderWithAuth } from '../test/renderWithAuth'
import { ProtectedLayout } from './ProtectedLayout'

// Replace the real API calls with fakes we control.
vi.mock('../lib/users', () => ({ loadMyProfile: vi.fn() }))

function routes() {
  return (
    <Routes>
      <Route path="/login" element={<p>login page</p>} />
      <Route element={<ProtectedLayout />}>
        <Route path="/" element={<p>home page</p>} />
        <Route path="/choose-role" element={<p>choose role page</p>} />
      </Route>
    </Routes>
  )
}

describe('ProtectedLayout', () => {
  beforeEach(() => {
    vi.mocked(loadMyProfile).mockReset()
  })

  it('redirects to /login when signed out', () => {
    renderWithAuth(routes(), { auth: mockAuth({ user: null }) })
    expect(screen.getByText('login page')).toBeInTheDocument()
  })

  it('shows a loading state while auth initializes', () => {
    renderWithAuth(routes(), { auth: mockAuth({ loading: true }) })
    expect(screen.getByText(/loading/i)).toBeInTheDocument()
  })

  it('sends users without a role to /choose-role', async () => {
    vi.mocked(loadMyProfile).mockResolvedValue(makeProfile({ role: '' }))
    renderWithAuth(routes(), { auth: mockAuth({ user: fakeUser }) })

    expect(await screen.findByText('choose role page')).toBeInTheDocument()
    expect(loadMyProfile).toHaveBeenCalledWith('Ada')
  })

  it('shows the home page when the role is set', async () => {
    vi.mocked(loadMyProfile).mockResolvedValue(makeProfile({ role: 'coach' }))
    renderWithAuth(routes(), { auth: mockAuth({ user: fakeUser }) })

    expect(await screen.findByText('home page')).toBeInTheDocument()
  })

  it('sends users who already have a role away from /choose-role', async () => {
    vi.mocked(loadMyProfile).mockResolvedValue(makeProfile({ role: 'trainee' }))
    renderWithAuth(routes(), { auth: mockAuth({ user: fakeUser }), route: '/choose-role' })

    expect(await screen.findByText('home page')).toBeInTheDocument()
  })

  it('shows an error when the profile fails to load', async () => {
    vi.mocked(loadMyProfile).mockRejectedValue(new Error('server down'))
    renderWithAuth(routes(), { auth: mockAuth({ user: fakeUser }) })

    expect(await screen.findByText(/server down/)).toBeInTheDocument()
  })

  it('reminds unverified users to verify their email', async () => {
    vi.mocked(loadMyProfile).mockResolvedValue(makeProfile({ role: 'trainee' }))
    renderWithAuth(routes(), { auth: mockAuth({ user: fakeUser, emailVerified: false }) })
    expect(await screen.findByText('home page')).toBeInTheDocument()
    expect(screen.getByText(/verify your email/i)).toBeInTheDocument()
  })
})
