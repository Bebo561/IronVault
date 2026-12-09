import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../lib/api'
import { acceptInvite, getInvite, type InviteInfo } from '../lib/invites'
import { loadMyProfile } from '../lib/users'
import { fakeUser, makeProfile, mockAuth, renderWithAuth } from '../test/renderWithAuth'
import { InvitePage } from './InvitePage'

vi.mock('../lib/invites', () => ({ getInvite: vi.fn(), acceptInvite: vi.fn() }))
vi.mock('../lib/users', () => ({ loadMyProfile: vi.fn() }))
// The real api module starts Firebase, so use a stand-in ApiError.
vi.mock('../lib/api', () => ({
  ApiError: class ApiError extends Error {
    status: number
    constructor(status: number, message: string) {
      super(message)
      this.status = status
    }
  },
}))

const valid: InviteInfo = {
  coach: { uid: 'coach-1', displayName: 'Coach Carter' },
  status: 'valid',
  expiresAt: '2027-01-08T00:00:00Z',
}

function renderPage(signedIn: boolean) {
  return renderWithAuth(
    <Routes>
      <Route path="/invite/:code" element={<InvitePage />} />
      <Route path="/" element={<p>home page</p>} />
    </Routes>,
    { route: '/invite/abc123', auth: mockAuth({ user: signedIn ? fakeUser : null }) },
  )
}

describe('InvitePage', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('asks signed-out visitors to sign up or sign in, then come back', async () => {
    vi.mocked(getInvite).mockResolvedValue(valid)
    renderPage(false)

    expect(await screen.findByText(/invited you to train/)).toHaveTextContent('Coach Carter invited you')
    expect(getInvite).toHaveBeenCalledWith('abc123')
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute(
      'href',
      '/signup?next=%2Finvite%2Fabc123',
    )
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login?next=%2Finvite%2Fabc123')
    expect(screen.getByText(/expires Jan 8, 2027/)).toBeInTheDocument()
  })

  it('lets a signed-in user join, then goes home', async () => {
    vi.mocked(getInvite).mockResolvedValue(valid)
    vi.mocked(loadMyProfile).mockResolvedValue(makeProfile())
    vi.mocked(acceptInvite).mockResolvedValue(makeProfile({ role: 'trainee', coachId: 'coach-1' }))
    renderPage(true)

    await userEvent.click(await screen.findByRole('button', { name: 'Join Coach Carter' }))
    expect(acceptInvite).toHaveBeenCalledWith('abc123')
    expect(await screen.findByText('home page')).toBeInTheDocument()
  })

  it('shows why joining failed', async () => {
    vi.mocked(getInvite).mockResolvedValue(valid)
    vi.mocked(loadMyProfile).mockResolvedValue(makeProfile())
    vi.mocked(acceptInvite).mockRejectedValue(new Error('you already have a coach'))
    renderPage(true)

    await userEvent.click(await screen.findByRole('button', { name: 'Join Coach Carter' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('you already have a coach')
  })

  it('explains expired and used links', async () => {
    vi.mocked(getInvite).mockResolvedValue({ ...valid, status: 'expired' })
    const { unmount } = renderPage(true)
    expect(await screen.findByText(/has expired/)).toHaveTextContent('Ask Coach Carter for a new one')
    expect(screen.queryByRole('button', { name: /join/i })).not.toBeInTheDocument()
    unmount()

    vi.mocked(getInvite).mockResolvedValue({ ...valid, status: 'used' })
    renderPage(false)
    expect(await screen.findByText(/already been used/)).toBeInTheDocument()
  })

  it('explains unknown links', async () => {
    vi.mocked(getInvite).mockRejectedValue(new ApiError(404, 'not found'))
    renderPage(false)
    expect(await screen.findByText("This invite link isn't valid.")).toBeInTheDocument()
  })
})
