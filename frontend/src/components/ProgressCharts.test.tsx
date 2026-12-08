import { cloneElement, type ReactElement } from 'react'
import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { E1rmChart, PlannedVsDoneChart, VolumeChart } from './ProgressCharts'

// jsdom can't measure sizes, so ResponsiveContainer would draw nothing.
// Give the chart inside it a fixed size instead.
vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('recharts')>()),
  ResponsiveContainer: ({ children }: { children: ReactElement<{ width?: number; height?: number }> }) =>
    cloneElement(children, { width: 600, height: 300 }),
}))

const point = { date: '2027-01-04T00:00:00Z', e1rm: 165, weight: 150, reps: 3, blockId: 'b1', week: 1, day: 1 }

describe('ProgressCharts', () => {
  it('draws the e1RM line with the dates on the x axis', () => {
    const { container } = render(
      <E1rmChart lift={{ name: 'Squat', points: [point, { ...point, date: '2027-01-11T00:00:00Z', e1rm: 170 }] }} units="kg" />,
    )
    expect(container.querySelector('.recharts-line')).not.toBeNull()
    expect(container).toHaveTextContent('Jan 4')
    expect(container).toHaveTextContent('Jan 11')
  })

  it('draws volume bars and planned-vs-done bars', () => {
    const volume = render(<VolumeChart points={[{ weekStart: '2027-01-04T00:00:00Z', volume: 4500 }]} units="kg" />)
    expect(volume.container.querySelector('.recharts-bar')).not.toBeNull()

    const planned = render(
      <PlannedVsDoneChart weeks={[{ blockId: 'b1', blockTitle: 'Strength', week: 1, planned: 4, done: 3 }]} />,
    )
    expect(planned.container).toHaveTextContent('W1')
    expect(planned.container).toHaveTextContent('Planned')
    expect(planned.container).toHaveTextContent('Done')
  })
})
