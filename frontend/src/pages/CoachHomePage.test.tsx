import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addTrainee, listTrainees } from '../lib/users'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { CoachHomePage } from './CoachHomePage'

vi.mock('../lib/users', () => ({
  listTrainees: vi.fn(),
  addTrainee: vi.fn(),
}))

const coach = makeProfile({ uid: 'coach-1', displayName: 'Coach Carter', role: 'coach' })
const zoe = makeProfile({ uid: 't-1', displayName: 'Zoe', email: 'zoe@x.com', role: 'trainee' })
const adam = makeProfile({ uid: 't-2', displayName: 'Adam', email: 'adam@x.com', role: 'trainee' })

function renderPage() {
  return renderWithAuth(<CoachHomePage />, { profile: coach })
}

describe('CoachHomePage', () => {
  beforeEach(() => {
    vi.mocked(listTrainees).mockResolvedValue([zoe])
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('shows the header and a tile for each lifter that links to their page', async () => {
    renderPage()

    expect(screen.getByRole('link', { name: 'Profile' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Welcome back, Coach Carter' })).toBeInTheDocument()
    const tile = await screen.findByRole('link', { name: /Zoe/ })
    expect(tile).toHaveAttribute('href', '/trainees/t-1')
    expect(tile).toHaveTextContent('zoe@x.com')
  })

  it('shows an empty state with no lifters', async () => {
    vi.mocked(listTrainees).mockResolvedValue([])
    renderPage()
    expect(await screen.findByText(/don't have any lifters yet/i)).toBeInTheDocument()
  })

  it('shows an error if the lifters cannot be loaded', async () => {
    vi.mocked(listTrainees).mockRejectedValue(new Error('server down'))
    renderPage()
    expect(await screen.findByText(/server down/)).toBeInTheDocument()
  })

  it('adds a lifter by email and keeps the tiles sorted by name', async () => {
    const user = userEvent.setup()
    vi.mocked(addTrainee).mockResolvedValue(adam)
    renderPage()
    await screen.findByRole('link', { name: /Zoe/ })

    await user.type(screen.getByLabelText('Lifter email'), ' adam@x.com ')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    expect(addTrainee).toHaveBeenCalledWith('adam@x.com')
    await screen.findByRole('link', { name: /Adam/ })
    const names = screen.getAllByRole('link', { name: /@x\.com/ }).map((tile) => tile.textContent)
    expect(names[0]).toContain('Adam')
    expect(names[1]).toContain('Zoe')
    expect(screen.getByLabelText('Lifter email')).toHaveValue('')
  })

  it('shows the error when adding fails', async () => {
    const user = userEvent.setup()
    vi.mocked(addTrainee).mockRejectedValue(new Error('that trainee already has a coach'))
    renderPage()
    await screen.findByRole('link', { name: /Zoe/ })

    await user.type(screen.getByLabelText('Lifter email'), 'taken@x.com')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('that trainee already has a coach')
  })
})
