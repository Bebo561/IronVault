import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createInvite } from '../lib/invites'
import { addTrainee, listTrainees } from '../lib/users'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { CoachHomePage } from './CoachHomePage'

vi.mock('../lib/users', () => ({
  listTrainees: vi.fn(),
  addTrainee: vi.fn(),
}))
vi.mock('../lib/invites', () => ({
  createInvite: vi.fn(),
  inviteUrl: (code: string) => `https://ironvault.test/invite/${code}`,
}))

const coach = makeProfile({ uid: 'coach-1', displayName: 'Coach Carter', role: 'coach' })
const zoe = makeProfile({ uid: 't-1', displayName: 'Zoe', email: 'zoe@x.com', role: 'trainee' })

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

  it('sends a request by email; the lifter is added once they accept', async () => {
    const user = userEvent.setup()
    vi.mocked(addTrainee).mockResolvedValue({ message: "If adam@x.com has a lifter account without a coach, they'll see your request." })
    renderPage()
    await screen.findByRole('link', { name: /Zoe/ })

    await user.type(screen.getByLabelText('Lifter email'), ' adam@x.com ')
    await user.click(screen.getByRole('button', { name: 'Send request' }))

    expect(addTrainee).toHaveBeenCalledWith('adam@x.com')
    expect(await screen.findByRole('status')).toHaveTextContent("they'll see your request")
    // Not on the list until they accept.
    expect(screen.queryByRole('link', { name: /Adam/ })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Lifter email')).toHaveValue('')
  })

  it('shows the error when adding fails', async () => {
    const user = userEvent.setup()
    vi.mocked(addTrainee).mockRejectedValue(new Error('that lifter is already on your list'))
    renderPage()
    await screen.findByRole('link', { name: /Zoe/ })

    await user.type(screen.getByLabelText('Lifter email'), 'taken@x.com')
    await user.click(screen.getByRole('button', { name: 'Send request' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('that lifter is already on your list')
  })

  it('makes an invite link and copies it', async () => {
    vi.mocked(createInvite).mockResolvedValue({
      code: 'abc123',
      coachId: 'coach-1',
      createdAt: '2027-01-01T00:00:00Z',
      expiresAt: '2027-01-08T00:00:00Z',
    })
    // userEvent.setup() gives us a fake clipboard to check.
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: 'Create invite link' }))
    const box = await screen.findByLabelText('Invite link')
    expect(box).toHaveValue('https://ironvault.test/invite/abc123')
    expect(screen.getByText(/Expires Jan 8, 2027. Works once./)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await navigator.clipboard.readText()).toBe('https://ironvault.test/invite/abc123')
    expect(screen.getByRole('button', { name: 'Copied!' })).toBeInTheDocument()
  })

  it('shows invite errors', async () => {
    vi.mocked(createInvite).mockRejectedValue(new Error('only a coach can do this'))
    renderPage()

    await userEvent.click(screen.getByRole('button', { name: 'Create invite link' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('only a coach can do this')
  })
})
