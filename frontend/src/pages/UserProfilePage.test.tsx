import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../lib/api'
import { getUserProfile } from '../lib/users'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { UserProfilePage } from './UserProfilePage'

vi.mock('../lib/users', () => ({ getUserProfile: vi.fn() }))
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

const me = makeProfile({ role: 'trainee' })

function renderPage(uid = 'c-1') {
  return renderWithAuth(
    <Routes>
      <Route path="/users/:uid" element={<UserProfilePage />} />
    </Routes>,
    { profile: me, route: `/users/${uid}` },
  )
}

describe('UserProfilePage', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it("shows a coach's profile", async () => {
    vi.mocked(getUserProfile).mockResolvedValue(
      makeProfile({ uid: 'c-1', displayName: 'Coach Carter', role: 'coach', bio: '10 years coaching', location: 'Online', certifications: 'NSCA-CSCS' }),
    )
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Coach Carter' })).toBeInTheDocument()
    expect(getUserProfile).toHaveBeenCalledWith('c-1')
    expect(screen.getByText('Coach', { selector: '.role-badge' })).toBeInTheDocument()
    expect(screen.getByText('10 years coaching')).toBeInTheDocument()
    expect(screen.getByText('Online')).toBeInTheDocument()
    expect(screen.getByText('NSCA-CSCS')).toBeInTheDocument()
  })

  it("shows a trainee's stats", async () => {
    vi.mocked(getUserProfile).mockResolvedValue(
      makeProfile({ uid: 't-1', displayName: 'Zoe', role: 'trainee', units: 'lb', bestDeadlift: 405, weightClass: '148 lb' }),
    )
    renderPage('t-1')

    expect(await screen.findByText('405 lb')).toBeInTheDocument()
    expect(screen.getByText('148 lb')).toBeInTheDocument()
  })

  it('says "Profile not found" for people you are not linked to', async () => {
    vi.mocked(getUserProfile).mockRejectedValue(new ApiError(404, 'profile not found'))
    renderPage('stranger')
    expect(await screen.findByText('Profile not found.')).toBeInTheDocument()
  })
})
