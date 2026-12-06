import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { getWeekDetail } from '../lib/workouts'
import { testBlock, testTrainee } from '../test/trainingFixtures'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { WeekPage } from './WeekPage'

vi.mock('../lib/workouts', () => ({ getWeekDetail: vi.fn() }))

describe('WeekPage', () => {
  it('shows a tile for each training day', async () => {
    vi.mocked(getWeekDetail).mockResolvedValue({
      block: testBlock,
      trainee: testTrainee,
      week: 2,
      startDate: '2027-01-11T00:00:00Z',
      endDate: '2027-01-17T00:00:00Z',
      days: [
        { day: 1, videoCount: 2, hasSummary: true },
        { day: 2, videoCount: 0, hasSummary: false },
        { day: 3, videoCount: 1, hasSummary: false },
        { day: 4, videoCount: 0, hasSummary: false },
      ],
    })
    renderWithAuth(
      <Routes>
        <Route path="/blocks/:blockId/weeks/:week" element={<WeekPage />} />
      </Routes>,
      { profile: makeProfile({ role: 'trainee' }), route: '/blocks/b1/weeks/2' },
    )

    expect(await screen.findByRole('heading', { name: 'Week 2' })).toBeInTheDocument()
    expect(getWeekDetail).toHaveBeenCalledWith('b1', 2)

    // The breadcrumb links back to the block.
    expect(screen.getByRole('link', { name: 'Strength Block' })).toHaveAttribute('href', '/blocks/b1')

    const day1 = screen.getByRole('link', { name: /Day 1/ })
    expect(day1).toHaveAttribute('href', '/blocks/b1/weeks/2/days/1')
    expect(day1).toHaveTextContent('2 videos')
    expect(day1).toHaveTextContent('✓ Notes added')

    const day2 = screen.getByRole('link', { name: /Day 2/ })
    expect(day2).toHaveTextContent('0 videos')
    expect(day2).toHaveTextContent('No notes yet')
    expect(screen.getAllByRole('link', { name: /^Day \d/ })).toHaveLength(4)
  })
})
