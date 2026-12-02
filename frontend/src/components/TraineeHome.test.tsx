import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { getMyCoach } from '../lib/users'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { TraineeHome } from './TraineeHome'

vi.mock('../lib/users', () => ({ getMyCoach: vi.fn() }))

describe('TraineeHome', () => {
  it("shows the trainee's coach", async () => {
    vi.mocked(getMyCoach).mockResolvedValue(
      makeProfile({ displayName: 'Coach Carter', email: 'coach@x.com', role: 'coach' }),
    )
    renderWithAuth(<TraineeHome email="me@x.com" />)

    expect(await screen.findByText('Coach Carter')).toBeInTheDocument()
    expect(screen.getByText('coach@x.com')).toBeInTheDocument()
  })

  it('explains what to do when there is no coach yet', async () => {
    vi.mocked(getMyCoach).mockResolvedValue(null)
    renderWithAuth(<TraineeHome email="me@x.com" />)

    expect(await screen.findByText(/don't have a coach yet/i)).toBeInTheDocument()
    expect(screen.getByText('me@x.com')).toBeInTheDocument()
  })

  it('shows an error if loading fails', async () => {
    vi.mocked(getMyCoach).mockRejectedValue(new Error('server down'))
    renderWithAuth(<TraineeHome email="me@x.com" />)

    expect(await screen.findByText(/server down/)).toBeInTheDocument()
  })
})
