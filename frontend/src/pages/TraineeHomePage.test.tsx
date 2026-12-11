import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { acceptCoachRequest, declineCoachRequest, getCoachRequest, getMyCoach } from '../lib/users'
import { listMyWorkoutBlocks, type WorkoutBlock } from '../lib/workouts'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { TraineeHomePage } from './TraineeHomePage'

vi.mock('../lib/users', () => ({
  getMyCoach: vi.fn(),
  getCoachRequest: vi.fn(),
  acceptCoachRequest: vi.fn(),
  declineCoachRequest: vi.fn(),
}))
vi.mock('../lib/workouts', () => ({ listMyWorkoutBlocks: vi.fn() }))

const me = makeProfile({ displayName: 'Tina', email: 'tina@x.com', role: 'trainee' })
const coach = makeProfile({
  uid: 'c-1',
  displayName: 'Coach Carter',
  email: 'carter@x.com',
  role: 'coach',
  photoUrl: 'https://firebasestorage.googleapis.com/carter.png',
})

function block(overrides: Partial<WorkoutBlock>): WorkoutBlock {
  return {
    id: 'b',
    traineeId: 'user-123',
    coachId: 'c-1',
    title: 'Block',
    description: '',
    weeks: 4,
    daysPerWeek: 4,
    startDate: '2027-01-04T00:00:00Z',
    createdAt: '2026-12-01T00:00:00Z',
    status: 'upcoming',
    ...overrides,
  }
}

describe('TraineeHomePage', () => {
  beforeEach(() => {
    vi.mocked(getMyCoach).mockResolvedValue(coach)
    vi.mocked(getCoachRequest).mockResolvedValue(null)
    vi.mocked(listMyWorkoutBlocks).mockResolvedValue([])
  })

  it('shows the coach with their profile picture', async () => {
    renderWithAuth(<TraineeHomePage />, { profile: me })

    expect(await screen.findByText('Coach Carter')).toBeInTheDocument()
    expect(screen.getByText('carter@x.com')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: "Coach Carter's profile picture" })).toHaveAttribute(
      'src',
      coach.photoUrl,
    )
  })

  it("links the coach card to the coach's profile", async () => {
    renderWithAuth(<TraineeHomePage />, { profile: me })
    const card = await screen.findByRole('link', { name: /Coach Carter/ })
    expect(card).toHaveAttribute('href', `/users/${coach.uid}`)
    expect(card).toHaveTextContent('View profile')
  })

  it('links to the progress page', async () => {
    renderWithAuth(<TraineeHomePage />, { profile: me })
    expect(await screen.findByRole('link', { name: /view progress/i })).toHaveAttribute('href', '/progress')
  })

  it('explains what to do when there is no coach yet', async () => {
    vi.mocked(getMyCoach).mockResolvedValue(null)
    renderWithAuth(<TraineeHomePage />, { profile: me })

    expect(await screen.findByText(/don't have a coach yet/i)).toBeInTheDocument()
    expect(screen.getByText('tina@x.com')).toBeInTheDocument()
  })

  it('lets the lifter accept a coach request', async () => {
    vi.mocked(getMyCoach).mockResolvedValue(null)
    vi.mocked(getCoachRequest).mockResolvedValue({ uid: 'c-1', displayName: 'Coach Carter' })
    vi.mocked(acceptCoachRequest).mockResolvedValue(coach)
    renderWithAuth(<TraineeHomePage />, { profile: me })

    expect(await screen.findByText(/wants to add you as their lifter/)).toHaveTextContent('Coach Carter')
    await userEvent.click(screen.getByRole('button', { name: 'Accept' }))

    expect(acceptCoachRequest).toHaveBeenCalled()
    expect(await screen.findByRole('link', { name: /Coach Carter/ })).toHaveAttribute('href', '/users/c-1')
    expect(screen.queryByText(/wants to add you/)).not.toBeInTheDocument()
  })

  it('lets the lifter decline a coach request', async () => {
    vi.mocked(getMyCoach).mockResolvedValue(null)
    vi.mocked(getCoachRequest).mockResolvedValue({ uid: 'c-1', displayName: 'Coach Carter' })
    vi.mocked(declineCoachRequest).mockResolvedValue(undefined)
    renderWithAuth(<TraineeHomePage />, { profile: me })

    await userEvent.click(await screen.findByRole('button', { name: 'Decline' }))

    expect(declineCoachRequest).toHaveBeenCalled()
    expect(await screen.findByText(/don't have a coach yet/i)).toBeInTheDocument()
  })

  it('shows a tile for each workout block', async () => {
    vi.mocked(listMyWorkoutBlocks).mockResolvedValue([
      block({ id: '1', title: 'Peaking', status: 'upcoming', weeks: 3, description: 'Get ready to max out' }),
      block({ id: '2', title: 'Strength', status: 'active', weeks: 1 }),
      block({ id: '3', title: 'Hypertrophy', status: 'completed', weeks: 6 }),
    ])
    renderWithAuth(<TraineeHomePage />, { profile: me })

    expect(await screen.findByRole('heading', { name: 'Peaking' })).toBeInTheDocument()
    expect(screen.getByText('Get ready to max out')).toBeInTheDocument()
    expect(screen.getByText('3 weeks')).toBeInTheDocument()
    expect(screen.getByText('1 week')).toBeInTheDocument()
    expect(screen.getByText('Upcoming')).toHaveClass('status-badge', 'upcoming')
    expect(screen.getByText('Active')).toHaveClass('status-badge', 'active')
    expect(screen.getByText('Completed')).toHaveClass('status-badge', 'completed')
    expect(screen.getByText(/Starts Jan 4, 2027/)).toBeInTheDocument()

    // Each tile opens its block page.
    expect(screen.getByRole('link', { name: /Peaking/ })).toHaveAttribute('href', '/blocks/1')
  })

  it('shows an empty state when there are no workout blocks', async () => {
    renderWithAuth(<TraineeHomePage />, { profile: me })
    expect(await screen.findByText(/hasn't assigned any workout blocks yet/i)).toBeInTheDocument()
  })

  it('shows errors from the backend', async () => {
    vi.mocked(getMyCoach).mockRejectedValue(new Error('coach down'))
    vi.mocked(listMyWorkoutBlocks).mockRejectedValue(new Error('blocks down'))
    renderWithAuth(<TraineeHomePage />, { profile: me })

    expect(await screen.findByText(/coach down/)).toBeInTheDocument()
    expect(await screen.findByText(/blocks down/)).toBeInTheDocument()
  })
})
