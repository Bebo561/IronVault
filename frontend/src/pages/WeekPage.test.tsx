import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { copyWeek } from '../lib/exercises'
import { getWeekDetail, type WeekDetail } from '../lib/workouts'
import { testBlock, testTrainee } from '../test/trainingFixtures'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { WeekPage } from './WeekPage'

vi.mock('../lib/workouts', () => ({ getWeekDetail: vi.fn() }))
vi.mock('../lib/exercises', () => ({ copyWeek: vi.fn() }))

const weekDetail: WeekDetail = {
  block: testBlock, // 3 weeks long
  trainee: testTrainee,
  week: 2,
  startDate: '2027-01-11T00:00:00Z',
  endDate: '2027-01-17T00:00:00Z',
  days: [
    { day: 1, videoCount: 2, hasSummary: true, exercisesPlanned: 5, exercisesDone: 3 },
    { day: 2, videoCount: 0, hasSummary: false, exercisesPlanned: 0, exercisesDone: 0 },
    { day: 3, videoCount: 1, hasSummary: false, exercisesPlanned: 0, exercisesDone: 0 },
    { day: 4, videoCount: 0, hasSummary: false, exercisesPlanned: 0, exercisesDone: 0 },
  ],
}

function renderPage(role: 'coach' | 'trainee') {
  return renderWithAuth(
    <Routes>
      <Route path="/blocks/:blockId/weeks/:week" element={<WeekPage />} />
    </Routes>,
    { profile: makeProfile({ role }), route: '/blocks/b1/weeks/2' },
  )
}

describe('WeekPage', () => {
  beforeEach(() => {
    vi.mocked(getWeekDetail).mockResolvedValue(weekDetail)
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('shows a tile for each training day', async () => {
    renderPage('trainee')

    expect(await screen.findByRole('heading', { name: 'Week 2' })).toBeInTheDocument()
    expect(getWeekDetail).toHaveBeenCalledWith('b1', 2)

    // The breadcrumb links back to the block.
    expect(screen.getByRole('link', { name: 'Strength Block' })).toHaveAttribute('href', '/blocks/b1')

    const day1 = screen.getByRole('link', { name: /Day 1/ })
    expect(day1).toHaveAttribute('href', '/blocks/b1/weeks/2/days/1')
    expect(day1).toHaveTextContent('2 videos')
    expect(day1).toHaveTextContent('✓ Notes added')
    expect(day1).toHaveTextContent('3/5 exercises done')

    const day2 = screen.getByRole('link', { name: /Day 2/ })
    expect(day2).toHaveTextContent('0 videos')
    expect(day2).toHaveTextContent('No notes yet')
    expect(day2).toHaveTextContent('No program yet')
    expect(screen.getAllByRole('link', { name: /^Day \d/ })).toHaveLength(4)
  })

  it('doesn’t let lifters copy weeks', async () => {
    renderPage('trainee')
    await screen.findByRole('heading', { name: 'Week 2' })
    expect(screen.queryByRole('button', { name: /copy this week/i })).not.toBeInTheDocument()
  })

  it('lets the coach copy the week to other weeks after confirming', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.mocked(copyWeek).mockResolvedValue({ copied: 10 })
    renderPage('coach')

    await user.click(await screen.findByRole('button', { name: /copy this week/i }))
    // Later weeks start ticked, earlier ones don't.
    expect(screen.getByRole('checkbox', { name: 'Week 3' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Week 1' })).not.toBeChecked()
    await user.click(screen.getByRole('checkbox', { name: 'Week 1' }))
    await user.click(screen.getByRole('button', { name: 'Copy' }))

    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('replaces'))
    expect(copyWeek).toHaveBeenCalledWith('b1', 2, [1, 3])
    expect(await screen.findByRole('status')).toHaveTextContent('Copied to week 1, 3.')
  })

  it('doesn’t copy if the coach cancels, or chose no weeks', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderPage('coach')

    await user.click(await screen.findByRole('button', { name: /copy this week/i }))
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(copyWeek).not.toHaveBeenCalled()

    await user.click(screen.getByRole('checkbox', { name: 'Week 3' }))
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose at least one week.')
  })
})
