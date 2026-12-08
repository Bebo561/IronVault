import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createBlock, getTraineeOverview } from '../lib/coach'
import { removeTrainee } from '../lib/users'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { testBlock } from '../test/trainingFixtures'
import { LifterPage } from './LifterPage'

vi.mock('../lib/coach', () => ({ getTraineeOverview: vi.fn(), createBlock: vi.fn() }))
vi.mock('../lib/users', () => ({ removeTrainee: vi.fn() }))

const coach = makeProfile({ uid: 'coach-1', role: 'coach' })
const zoe = makeProfile({
  uid: 't-1',
  displayName: 'Zoe',
  email: 'zoe@x.com',
  role: 'trainee',
  coachId: 'coach-1',
  bio: 'Competing in March',
  bestSquat: 120,
})

function renderPage() {
  return renderWithAuth(
    <Routes>
      <Route path="/" element={<p>Coach home</p>} />
      <Route path="/trainees/:traineeId" element={<LifterPage />} />
    </Routes>,
    { profile: coach, route: '/trainees/t-1' },
  )
}

/** Opens the New block form and fills it in. */
async function fillBlockForm(user: ReturnType<typeof userEvent.setup>, weeks = '6') {
  await user.click(await screen.findByRole('button', { name: /new block/i }))
  await user.type(screen.getByLabelText('Title'), 'Hypertrophy')
  await user.type(screen.getByLabelText('Description'), 'Volume phase')
  await user.clear(screen.getByLabelText('Start date'))
  await user.type(screen.getByLabelText('Start date'), '2027-02-01')
  await user.clear(screen.getByLabelText('Weeks'))
  await user.type(screen.getByLabelText('Weeks'), weeks)
  await user.clear(screen.getByLabelText('Days per week'))
  await user.type(screen.getByLabelText('Days per week'), '5')
}

describe('LifterPage', () => {
  beforeEach(() => {
    vi.mocked(getTraineeOverview).mockResolvedValue({ trainee: zoe, blocks: [testBlock] })
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it("shows the lifter and their block tiles", async () => {
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Zoe' })).toBeInTheDocument()
    expect(getTraineeOverview).toHaveBeenCalledWith('t-1')
    expect(screen.getByText('zoe@x.com')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Strength Block/ })).toHaveAttribute('href', '/blocks/b1')
  })

  it("shows the lifter's profile in the About panel", async () => {
    renderPage()
    const about = await screen.findByRole('region', { name: 'About Zoe' })
    expect(about).toHaveTextContent('Competing in March')
    expect(about).toHaveTextContent('120 kg')
  })

  it('shows an empty state with no blocks', async () => {
    vi.mocked(getTraineeOverview).mockResolvedValue({ trainee: zoe, blocks: [] })
    renderPage()
    expect(await screen.findByText(/no workout blocks yet/i)).toBeInTheDocument()
  })

  it('creates a new block and adds its tile', async () => {
    const user = userEvent.setup()
    const created = { ...testBlock, id: 'b2', title: 'Hypertrophy', startDate: '2027-02-01T00:00:00Z', status: 'upcoming' as const }
    vi.mocked(createBlock).mockResolvedValue(created)
    renderPage()

    await fillBlockForm(user)
    await user.click(screen.getByRole('button', { name: 'Create block' }))

    expect(createBlock).toHaveBeenCalledWith('t-1', {
      title: 'Hypertrophy',
      description: 'Volume phase',
      startDate: '2027-02-01',
      weeks: 6,
      daysPerWeek: 5,
    })
    expect(await screen.findByRole('link', { name: /Hypertrophy/ })).toHaveAttribute('href', '/blocks/b2')
    // The form closes and the newest block comes first.
    expect(screen.queryByLabelText('Title')).not.toBeInTheDocument()
    const tileTitles = screen
      .getAllByRole('heading', { level: 4 })
      .filter((h) => h.closest('.workout-tile'))
      .map((h) => h.textContent)
    expect(tileTitles).toEqual(['Hypertrophy', 'Strength Block'])
  })

  it('checks the form before saving', async () => {
    const user = userEvent.setup()
    renderPage()

    await fillBlockForm(user, '60')
    await user.click(screen.getByRole('button', { name: 'Create block' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Weeks must be between 1 and 52.')
    expect(createBlock).not.toHaveBeenCalled()
  })

  it('shows the error from the server', async () => {
    const user = userEvent.setup()
    vi.mocked(createBlock).mockRejectedValue(new Error('start date must look like 2027-01-04'))
    renderPage()

    await fillBlockForm(user)
    await user.click(screen.getByRole('button', { name: 'Create block' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('start date must look like 2027-01-04')
  })

  it('removes the lifter after confirming and goes home', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.mocked(removeTrainee).mockResolvedValue(undefined)
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Remove lifter' }))

    expect(removeTrainee).toHaveBeenCalledWith('t-1')
    await waitFor(() => expect(screen.getByText('Coach home')).toBeInTheDocument())
  })
})
