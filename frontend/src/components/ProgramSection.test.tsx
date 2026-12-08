import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createExercise,
  deleteExercise,
  logSets,
  moveExercise,
  updateExercise,
  type Exercise,
} from '../lib/exercises'
import { makeExercise } from '../test/trainingFixtures'
import { ProgramSection } from './ProgramSection'

vi.mock('../lib/exercises', () => ({
  createExercise: vi.fn(),
  updateExercise: vi.fn(),
  deleteExercise: vi.fn(),
  moveExercise: vi.fn(),
  logSets: vi.fn(),
}))

const squat = makeExercise({ id: 'e1', name: 'Squat', order: 1 })
const bench = makeExercise({ id: 'e2', name: 'Bench', order: 2, sets: 2, reps: 8, load: 70, loadUnit: '%', targetRpe: 0 })

function renderSection(isCoach: boolean, exercises: Exercise[] = [squat, bench]) {
  const onChange = vi.fn()
  render(
    <ProgramSection
      exercises={exercises}
      isCoach={isCoach}
      blockId="b1"
      week={2}
      day={3}
      profileUnits="lb"
      onChange={onChange}
    />,
  )
  return onChange
}

/** The list item for an exercise, found by its heading. */
function item(name: string) {
  return screen.getByRole('heading', { name }).closest('li')!
}

afterEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

describe('ProgramSection for coaches', () => {
  it('lists the exercises with what was planned and logged', () => {
    const logged = makeExercise({
      logged: [{ set: 1, weight: 140, reps: 5, rpe: 8, done: true }],
      loggedUnit: 'kg',
    })
    renderSection(true, [logged])

    expect(screen.getByText('3 × 5 @ 140 kg · RPE 8')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Squat logged sets' })).toHaveTextContent('Set 1: 140 kg × 5 @ RPE 8 ✓')
  })

  it('shows an empty state', () => {
    renderSection(true, [])
    expect(screen.getByText(/nothing planned yet/i)).toBeInTheDocument()
  })

  it('adds an exercise', async () => {
    const user = userEvent.setup()
    const created = makeExercise({ id: 'e3', name: 'Deadlift', order: 3 })
    vi.mocked(createExercise).mockResolvedValue(created)
    const onChange = renderSection(true)

    await user.click(screen.getByRole('button', { name: /add exercise/i }))
    await user.type(screen.getByLabelText('Exercise'), 'Deadlift')
    await user.clear(screen.getByLabelText('Sets'))
    await user.type(screen.getByLabelText('Sets'), '1')
    await user.clear(screen.getByLabelText('Reps'))
    await user.type(screen.getByLabelText('Reps'), '3')
    await user.type(screen.getByLabelText('Load'), '200')
    await user.type(screen.getByLabelText('Target RPE'), '9')
    await user.type(screen.getByLabelText('Notes'), 'Hook grip')
    await user.click(screen.getByRole('button', { name: 'Add exercise' }))

    expect(createExercise).toHaveBeenCalledWith('b1', 2, 3, {
      name: 'Deadlift',
      sets: 1,
      reps: 3,
      load: 200,
      loadUnit: 'kg',
      targetRpe: 9,
      notes: 'Hook grip',
    })
    expect(onChange).toHaveBeenCalledWith([squat, bench, created])
  })

  it('checks the form before saving', async () => {
    const user = userEvent.setup()
    renderSection(true)

    await user.click(screen.getByRole('button', { name: /add exercise/i }))
    await user.type(screen.getByLabelText('Exercise'), 'Squat')
    await user.type(screen.getByLabelText('Target RPE'), '4')
    await user.click(screen.getByRole('button', { name: 'Add exercise' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Target RPE')
    expect(createExercise).not.toHaveBeenCalled()
  })

  it('edits an exercise', async () => {
    const user = userEvent.setup()
    const updated = { ...bench, reps: 6 }
    vi.mocked(updateExercise).mockResolvedValue(updated)
    const onChange = renderSection(true)

    await user.click(within(item('Bench')).getByRole('button', { name: 'Edit' }))
    // The form starts with the exercise's values.
    expect(screen.getByLabelText('Exercise')).toHaveValue('Bench')
    expect(screen.getByLabelText('Unit')).toHaveValue('%')
    await user.clear(screen.getByLabelText('Reps'))
    await user.type(screen.getByLabelText('Reps'), '6')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(updateExercise).toHaveBeenCalledWith('e2', expect.objectContaining({ name: 'Bench', reps: 6, load: 70, loadUnit: '%' }))
    expect(onChange).toHaveBeenCalledWith([squat, updated])
  })

  it('moves an exercise', async () => {
    const user = userEvent.setup()
    vi.mocked(moveExercise).mockResolvedValue([bench, squat])
    const onChange = renderSection(true)

    // The first one can't move up and the last one can't move down.
    expect(screen.getByRole('button', { name: 'Move Squat up' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Move Bench down' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Move Bench up' }))
    expect(moveExercise).toHaveBeenCalledWith('e2', 'up')
    expect(onChange).toHaveBeenCalledWith([bench, squat])
  })

  it('deletes an exercise after confirming', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.mocked(deleteExercise).mockResolvedValue(undefined)
    const onChange = renderSection(true)

    await user.click(within(item('Squat')).getByRole('button', { name: 'Delete' }))
    expect(deleteExercise).toHaveBeenCalledWith('e1')
    expect(onChange).toHaveBeenCalledWith([bench])
  })
})

describe('ProgramSection for lifters', () => {
  it('shows the plan without coach buttons', () => {
    renderSection(false)
    expect(screen.queryByRole('button', { name: /add exercise/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.getByText('2 × 8 @ 70%')).toBeInTheDocument()
  })

  it('shows an empty state', () => {
    renderSection(false, [])
    expect(screen.getByText(/hasn’t planned this day/i)).toBeInTheDocument()
  })

  it('starts each set with the planned weight and reps', () => {
    renderSection(false)
    const squatItem = within(item('Squat'))
    expect(squatItem.getByLabelText('Set 1 weight')).toHaveValue(140)
    expect(squatItem.getByLabelText('Set 3 reps')).toHaveValue(5)
    // Squat is planned in kg, so it's logged in kg.
    expect(squatItem.getByText('Weight (kg)')).toBeInTheDocument()
    // Bench is a percentage, so the weight starts empty and uses the profile's lb.
    const benchItem = within(item('Bench'))
    expect(benchItem.getByLabelText('Set 1 weight')).toHaveValue(null)
    expect(benchItem.getByText('Weight (lb)')).toBeInTheDocument()
  })

  it('logs the sets', async () => {
    const user = userEvent.setup()
    const saved = makeExercise({ logged: [{ set: 1, weight: 145, reps: 5, rpe: 8.5, done: true }], loggedUnit: 'kg' })
    vi.mocked(logSets).mockResolvedValue({ exercise: saved, newPRs: [] })
    const onChange = renderSection(false)

    const squatItem = within(item('Squat'))
    await user.clear(squatItem.getByLabelText('Set 1 weight'))
    await user.type(squatItem.getByLabelText('Set 1 weight'), '145')
    await user.type(squatItem.getByLabelText('Set 1 RPE'), '8.5')
    await user.click(squatItem.getByLabelText('Set 1 done'))
    expect(squatItem.getByText('1/3 sets')).toBeInTheDocument()
    await user.click(squatItem.getByRole('button', { name: 'Save sets' }))

    expect(logSets).toHaveBeenCalledWith('e1', 'kg', [
      { set: 1, weight: 145, reps: 5, rpe: 8.5, done: true },
      { set: 2, weight: 140, reps: 5, rpe: 0, done: false },
      { set: 3, weight: 140, reps: 5, rpe: 0, done: false },
    ])
    expect(await squatItem.findByRole('status')).toHaveTextContent('Sets saved.')
    expect(onChange).toHaveBeenCalledWith([saved, bench])
    expect(screen.queryByText(/new pr/i)).not.toBeInTheDocument()
  })

  it('shows a New PR badge when a set beats the best lift', async () => {
    const user = userEvent.setup()
    vi.mocked(logSets).mockResolvedValue({
      exercise: squat,
      newPRs: [{ lift: 'squat', weight: 150, previous: 145, units: 'kg' }],
    })
    renderSection(false)

    const squatItem = within(item('Squat'))
    await user.click(squatItem.getByLabelText('Set 1 done'))
    await user.click(squatItem.getByRole('button', { name: 'Save sets' }))

    expect(await squatItem.findByText(/New PR! Squat 150 kg/)).toHaveTextContent('🏆 New PR! Squat 150 kg (was 145 kg)')
  })

  it('shows sets that were already logged', () => {
    renderSection(false, [
      makeExercise({ logged: [{ set: 2, weight: 150, reps: 4, rpe: 9, done: true }], loggedUnit: 'lb' }),
    ])
    expect(screen.getByLabelText('Set 2 weight')).toHaveValue(150)
    expect(screen.getByLabelText('Set 2 done')).toBeChecked()
    expect(screen.getByLabelText('Set 1 done')).not.toBeChecked()
    expect(screen.getByText('Weight (lb)')).toBeInTheDocument()
  })

  it('rejects a bad RPE', async () => {
    const user = userEvent.setup()
    renderSection(false)

    const squatItem = within(item('Squat'))
    await user.type(squatItem.getByLabelText('Set 2 RPE'), '11')
    await user.click(squatItem.getByRole('button', { name: 'Save sets' }))

    expect(squatItem.getByRole('alert')).toHaveTextContent('Set 2: RPE')
    expect(logSets).not.toHaveBeenCalled()
  })
})
