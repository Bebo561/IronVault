import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { deleteBlock, updateBlock } from '../lib/coach'
import { getBlockDetail } from '../lib/workouts'
import { testBlock, testTrainee } from '../test/trainingFixtures'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { BlockPage } from './BlockPage'

vi.mock('../lib/workouts', () => ({ getBlockDetail: vi.fn() }))
vi.mock('../lib/coach', () => ({ updateBlock: vi.fn(), deleteBlock: vi.fn() }))

const coach = makeProfile({ uid: 'coach-1', role: 'coach' })

function renderPage(profile = makeProfile({ role: 'trainee' })) {
  return renderWithAuth(
    <Routes>
      <Route path="/blocks/:blockId" element={<BlockPage />} />
      <Route path="/trainees/:traineeId" element={<p>Lifter page</p>} />
    </Routes>,
    { profile, route: '/blocks/b1' },
  )
}

const oneWeek = {
  block: { ...testBlock, weeks: 1 },
  trainee: testTrainee,
  weeks: [{ week: 1, startDate: '2027-01-04T00:00:00Z', endDate: '2027-01-10T00:00:00Z', videoCount: 0, daysLogged: 0, exercisesPlanned: 0, exercisesDone: 0, isCurrent: false }],
}

describe('BlockPage', () => {
  it('shows the block and a tile for each week', async () => {
    vi.mocked(getBlockDetail).mockResolvedValue({
      block: testBlock,
      trainee: testTrainee,
      weeks: [
        { week: 1, startDate: '2027-01-04T00:00:00Z', endDate: '2027-01-10T00:00:00Z', videoCount: 5, daysLogged: 4, exercisesPlanned: 8, exercisesDone: 6, isCurrent: false },
        { week: 2, startDate: '2027-01-11T00:00:00Z', endDate: '2027-01-17T00:00:00Z', videoCount: 1, daysLogged: 1, exercisesPlanned: 8, exercisesDone: 2, isCurrent: true },
        { week: 3, startDate: '2027-01-18T00:00:00Z', endDate: '2027-01-24T00:00:00Z', videoCount: 0, daysLogged: 0, exercisesPlanned: 0, exercisesDone: 0, isCurrent: false },
      ],
    })
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Strength Block' })).toBeInTheDocument()
    expect(getBlockDetail).toHaveBeenCalledWith('b1')
    expect(screen.getByText('Heavy triples')).toBeInTheDocument()
    expect(screen.getByText(/3 weeks · 4 days\/week/)).toBeInTheDocument()

    const week1 = screen.getByRole('link', { name: /Week 1/ })
    expect(week1).toHaveAttribute('href', '/blocks/b1/weeks/1')
    expect(week1).toHaveTextContent('5 videos')
    expect(week1).toHaveTextContent('4/4 days logged')

    const week2 = screen.getByRole('link', { name: /Week 2/ })
    expect(week2).toHaveClass('current')
    expect(week2).toHaveTextContent('This week')
    expect(week2).toHaveTextContent('1 video')
    expect(screen.getByRole('link', { name: /Week 3/ })).not.toHaveClass('current')
  })

  it('shows an error if the block cannot be loaded', async () => {
    vi.mocked(getBlockDetail).mockRejectedValue(new Error('workout block not found'))
    renderPage()
    expect(await screen.findByText(/workout block not found/)).toBeInTheDocument()
  })

  it('does not show trainees the Edit and Delete buttons', async () => {
    vi.mocked(getBlockDetail).mockResolvedValue(oneWeek)
    renderPage()
    await screen.findByRole('heading', { name: 'Strength Block' })
    expect(screen.queryByRole('button', { name: 'Edit block' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete block' })).not.toBeInTheDocument()
  })

  describe('as the coach', () => {
    afterEach(() => {
      vi.clearAllMocks()
      vi.restoreAllMocks()
    })

    it("shows the lifter's name in the breadcrumbs", async () => {
      vi.mocked(getBlockDetail).mockResolvedValue(oneWeek)
      renderPage(coach)
      expect(await screen.findByRole('link', { name: 'Ada' })).toHaveAttribute('href', '/trainees/user-123')
    })

    it('edits the block and reloads it', async () => {
      const user = userEvent.setup()
      vi.mocked(getBlockDetail)
        .mockResolvedValueOnce(oneWeek)
        .mockResolvedValueOnce({ ...oneWeek, block: { ...oneWeek.block, title: 'Peaking', daysPerWeek: 3 } })
      vi.mocked(updateBlock).mockResolvedValue({ ...oneWeek.block, title: 'Peaking' })
      renderPage(coach)

      await user.click(await screen.findByRole('button', { name: 'Edit block' }))
      // The form starts with the block's current values.
      expect(screen.getByLabelText('Title')).toHaveValue('Strength Block')
      expect(screen.getByLabelText('Start date')).toHaveValue('2027-01-04')
      expect(screen.getByLabelText('Days per week')).toHaveValue(4)

      await user.clear(screen.getByLabelText('Title'))
      await user.type(screen.getByLabelText('Title'), 'Peaking')
      await user.clear(screen.getByLabelText('Days per week'))
      await user.type(screen.getByLabelText('Days per week'), '3')
      await user.click(screen.getByRole('button', { name: 'Save changes' }))

      expect(updateBlock).toHaveBeenCalledWith('b1', {
        title: 'Peaking',
        description: 'Heavy triples',
        startDate: '2027-01-04',
        weeks: 1,
        daysPerWeek: 3,
      })
      expect(await screen.findByRole('heading', { name: 'Peaking' })).toBeInTheDocument()
      expect(screen.queryByLabelText('Title')).not.toBeInTheDocument()
    })

    it('deletes the block after confirming and goes back to the lifter', async () => {
      const user = userEvent.setup()
      vi.spyOn(window, 'confirm').mockReturnValue(true)
      vi.mocked(getBlockDetail).mockResolvedValue(oneWeek)
      vi.mocked(deleteBlock).mockResolvedValue(undefined)
      renderPage(coach)

      await user.click(await screen.findByRole('button', { name: 'Delete block' }))

      expect(window.confirm).toHaveBeenCalledWith(expect.stringMatching(/videos, notes and comments/))
      expect(deleteBlock).toHaveBeenCalledWith('b1')
      await waitFor(() => expect(screen.getByText('Lifter page')).toBeInTheDocument())
    })

    it('keeps the block if the delete is cancelled', async () => {
      const user = userEvent.setup()
      vi.spyOn(window, 'confirm').mockReturnValue(false)
      vi.mocked(getBlockDetail).mockResolvedValue(oneWeek)
      renderPage(coach)

      await user.click(await screen.findByRole('button', { name: 'Delete block' }))
      expect(deleteBlock).not.toHaveBeenCalled()
    })
  })
})
