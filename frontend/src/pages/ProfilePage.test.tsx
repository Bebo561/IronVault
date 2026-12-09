import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { uploadProfilePhoto } from '../lib/photos'
import { deleteMyAccount, updateMyProfile } from '../lib/users'
import { toEditable } from '../lib/profileFields'
import { makeProfile, mockAuth, renderWithAuth } from '../test/renderWithAuth'
import { ProfilePage } from './ProfilePage'

vi.mock('../lib/users', () => ({ updateMyProfile: vi.fn(), deleteMyAccount: vi.fn() }))
vi.mock('../lib/photos', () => ({ uploadProfilePhoto: vi.fn() }))

const me = makeProfile({ displayName: 'Tina', email: 'tina@x.com', role: 'trainee' })
const coach = makeProfile({ displayName: 'Carter', role: 'coach', location: 'Austin', certifications: 'CSCS' })
/** What the page sends when nothing else changed. */
const unchanged = toEditable(me)
const PHOTO_URL = 'https://firebasestorage.googleapis.com/v0/b/x/o/p?alt=media&v=1'

function imageFile(sizeBytes: number, type = 'image/png'): File {
  return new File([new Uint8Array(sizeBytes)], 'photo.png', { type })
}

describe('ProfilePage', () => {
  beforeEach(() => {
    vi.mocked(updateMyProfile).mockReset()
    vi.mocked(uploadProfilePhoto).mockReset()
  })

  it('shows the profile details', () => {
    renderWithAuth(<ProfilePage />, { profile: me, route: '/profile' })

    expect(screen.getByLabelText('Screen name')).toHaveValue('Tina')
    expect(screen.getByText('tina@x.com')).toBeInTheDocument()
    expect(screen.getByText('Trainee', { selector: '.role-badge' })).toBeInTheDocument()
  })

  it('saves a new screen name and bio', async () => {
    const updated = { ...me, displayName: 'Tina Turner', bio: 'Powerlifter' }
    vi.mocked(updateMyProfile).mockResolvedValue(updated)
    const { setProfile } = renderWithAuth(<ProfilePage />, { profile: me, route: '/profile' })

    const input = screen.getByLabelText('Screen name')
    await userEvent.clear(input)
    await userEvent.type(input, 'Tina Turner')
    await userEvent.type(screen.getByLabelText(/^Bio/), '  Powerlifter ')
    expect(screen.getByText('14/500')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }))

    expect(updateMyProfile).toHaveBeenCalledWith({ ...unchanged, displayName: 'Tina Turner', bio: 'Powerlifter' })
    expect(setProfile).toHaveBeenCalledWith(updated)
    expect(await screen.findByRole('status')).toHaveTextContent('Profile saved.')
  })

  it("shows trainees body stats and best lifts, but not coach fields", () => {
    renderWithAuth(<ProfilePage />, { profile: me, route: '/profile' })
    expect(screen.getByRole('group', { name: 'Body stats' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Best lifts' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Location')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Certifications')).not.toBeInTheDocument()
  })

  it('saves body stats and best lifts', async () => {
    vi.mocked(updateMyProfile).mockResolvedValue(me)
    renderWithAuth(<ProfilePage />, { profile: me, route: '/profile' })

    await userEvent.type(screen.getByLabelText('Height'), '170')
    await userEvent.type(screen.getByLabelText('Body weight'), '63.5')
    await userEvent.type(screen.getByLabelText('Weight class'), '63 kg')
    await userEvent.type(screen.getByLabelText('Squat'), '120')
    await userEvent.type(screen.getByLabelText('Deadlift'), '150')
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }))

    expect(updateMyProfile).toHaveBeenCalledWith({
      ...unchanged,
      units: 'kg',
      height: 170,
      bodyWeight: 63.5,
      weightClass: '63 kg',
      bestSquat: 120,
      bestBench: 0,
      bestDeadlift: 150,
    })
  })

  it('converts the numbers when switching from kg to lb', async () => {
    renderWithAuth(<ProfilePage />, { profile: { ...me, height: 180, bestSquat: 140 }, route: '/profile' })
    expect(screen.getByLabelText('Squat')).toHaveValue(140)

    await userEvent.click(screen.getByRole('button', { name: 'lb' }))

    expect(screen.getByRole('button', { name: 'lb' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Squat')).toHaveValue(308.6)
    expect(screen.getByLabelText('Height')).toHaveValue(70.9)
  })

  it('shows coaches their location and certifications, but not stats', async () => {
    vi.mocked(updateMyProfile).mockResolvedValue(coach)
    renderWithAuth(<ProfilePage />, { profile: coach, route: '/profile' })

    expect(screen.queryByRole('group', { name: 'Body stats' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Location')).toHaveValue('Austin')
    await userEvent.clear(screen.getByLabelText('Certifications'))
    await userEvent.type(screen.getByLabelText('Certifications'), 'NSCA-CSCS')
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }))

    expect(updateMyProfile).toHaveBeenCalledWith({ ...toEditable(coach), certifications: 'NSCA-CSCS' })
    expect(screen.getByText('Coach', { selector: '.role-badge' })).toBeInTheDocument()
  })

  it('uploads a new photo and saves its URL', async () => {
    vi.mocked(uploadProfilePhoto).mockResolvedValue(PHOTO_URL)
    vi.mocked(updateMyProfile).mockResolvedValue({ ...me, photoUrl: PHOTO_URL })
    const { setProfile } = renderWithAuth(<ProfilePage />, { profile: me, route: '/profile' })

    const file = imageFile(1000)
    await userEvent.upload(screen.getByLabelText('Profile photo file'), file)

    expect(uploadProfilePhoto).toHaveBeenCalledWith('user-123', file)
    expect(updateMyProfile).toHaveBeenCalledWith({ ...unchanged, photoUrl: PHOTO_URL })
    expect(setProfile).toHaveBeenCalledWith({ ...me, photoUrl: PHOTO_URL })
  })

  it('rejects photos that are too big', async () => {
    renderWithAuth(<ProfilePage />, { profile: me, route: '/profile' })

    await userEvent.upload(screen.getByLabelText('Profile photo file'), imageFile(3 * 1024 * 1024))

    expect(await screen.findByRole('alert')).toHaveTextContent(/too big/i)
    expect(uploadProfilePhoto).not.toHaveBeenCalled()
  })

  it('removes the photo', async () => {
    const withPhoto = { ...me, photoUrl: PHOTO_URL }
    vi.mocked(updateMyProfile).mockResolvedValue(me)
    renderWithAuth(<ProfilePage />, { profile: withPhoto, route: '/profile' })

    await userEvent.click(screen.getByRole('button', { name: 'Remove photo' }))

    expect(updateMyProfile).toHaveBeenCalledWith(unchanged)
  })

  it('signs out', async () => {
    const auth = mockAuth()
    renderWithAuth(<ProfilePage />, { auth, profile: me, route: '/profile' })

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(auth.logout).toHaveBeenCalled()
  })

  describe('delete account', () => {
    it('only deletes after typing the email, then signs out', async () => {
      vi.mocked(deleteMyAccount).mockResolvedValue(undefined)
      const auth = mockAuth()
      renderWithAuth(<ProfilePage />, { profile: me, route: '/profile', auth })

      await userEvent.click(screen.getByRole('button', { name: 'Delete my account…' }))
      expect(screen.getByText(/workout blocks, videos, notes/)).toBeInTheDocument()
      const deleteButton = screen.getByRole('button', { name: 'Delete forever' })
      expect(deleteButton).toBeDisabled()

      const input = screen.getByLabelText(/type your email/i)
      await userEvent.type(input, 'wrong@x.com')
      expect(deleteButton).toBeDisabled()

      await userEvent.clear(input)
      await userEvent.type(input, 'TINA@x.com')
      expect(deleteButton).toBeEnabled()
      await userEvent.click(deleteButton)

      expect(deleteMyAccount).toHaveBeenCalled()
      expect(auth.logout).toHaveBeenCalled()
    })

    it('explains what a coach loses', async () => {
      renderWithAuth(<ProfilePage />, { profile: coach, route: '/profile' })
      await userEvent.click(screen.getByRole('button', { name: 'Delete my account…' }))
      expect(screen.getByText(/they keep their accounts and training logs/)).toBeInTheDocument()
    })

    it('shows errors and does not sign out', async () => {
      vi.mocked(deleteMyAccount).mockRejectedValue(new Error('server down'))
      const auth = mockAuth()
      renderWithAuth(<ProfilePage />, { profile: me, route: '/profile', auth })

      await userEvent.click(screen.getByRole('button', { name: 'Delete my account…' }))
      await userEvent.type(screen.getByLabelText(/type your email/i), 'tina@x.com')
      await userEvent.click(screen.getByRole('button', { name: 'Delete forever' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('server down')
      expect(auth.logout).not.toHaveBeenCalled()
    })
  })
})
