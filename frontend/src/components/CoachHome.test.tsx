import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addTrainee, listTrainees, removeTrainee } from '../lib/users'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { CoachHome } from './CoachHome'

vi.mock('../lib/users', () => ({
  listTrainees: vi.fn(),
  addTrainee: vi.fn(),
  removeTrainee: vi.fn(),
}))

const zoe = makeProfile({ uid: 't-1', displayName: 'Zoe', email: 'zoe@x.com', role: 'trainee' })
const adam = makeProfile({ uid: 't-2', displayName: 'Adam', email: 'adam@x.com', role: 'trainee' })

describe('CoachHome', () => {
  beforeEach(() => {
    vi.mocked(listTrainees).mockResolvedValue([zoe])
    vi.mocked(addTrainee).mockReset()
    vi.mocked(removeTrainee).mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('lists the trainees', async () => {
    renderWithAuth(<CoachHome />)
    expect(await screen.findByText('Zoe')).toBeInTheDocument()
    expect(screen.getByText('zoe@x.com')).toBeInTheDocument()
  })

  it('shows an empty state with no trainees', async () => {
    vi.mocked(listTrainees).mockResolvedValue([])
    renderWithAuth(<CoachHome />)
    expect(await screen.findByText(/don't have any trainees yet/i)).toBeInTheDocument()
  })

  it('adds a trainee by email and keeps the list sorted', async () => {
    vi.mocked(addTrainee).mockResolvedValue(adam)
    renderWithAuth(<CoachHome />)
    await screen.findByText('Zoe')

    await userEvent.type(screen.getByLabelText('Trainee email'), 'adam@x.com')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))

    expect(addTrainee).toHaveBeenCalledWith('adam@x.com')
    const names = within(screen.getByRole('list'))
      .getAllByRole('listitem')
      .map((li) => li.querySelector('strong')?.textContent)
    expect(names).toEqual(['Adam', 'Zoe'])
    expect(screen.getByLabelText('Trainee email')).toHaveValue('')
  })

  it('shows the error from the backend when adding fails', async () => {
    vi.mocked(addTrainee).mockRejectedValue(new Error('no user with that email'))
    renderWithAuth(<CoachHome />)
    await screen.findByText('Zoe')

    await userEvent.type(screen.getByLabelText('Trainee email'), 'nobody@x.com')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('no user with that email')
  })

  it('removes a trainee after confirming', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.mocked(removeTrainee).mockResolvedValue(undefined)
    renderWithAuth(<CoachHome />)
    await screen.findByText('Zoe')

    await userEvent.click(screen.getByRole('button', { name: 'Remove Zoe' }))

    expect(removeTrainee).toHaveBeenCalledWith('t-1')
    expect(screen.queryByText('Zoe')).not.toBeInTheDocument()
  })

  it('does nothing if the coach cancels the remove', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderWithAuth(<CoachHome />)
    await screen.findByText('Zoe')

    await userEvent.click(screen.getByRole('button', { name: 'Remove Zoe' }))

    expect(removeTrainee).not.toHaveBeenCalled()
    expect(screen.getByText('Zoe')).toBeInTheDocument()
  })
})
