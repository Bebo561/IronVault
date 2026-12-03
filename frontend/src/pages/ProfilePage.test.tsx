import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { uploadProfilePhoto } from '../lib/photos'
import { updateMyProfile } from '../lib/users'
import { makeProfile, mockAuth, renderWithAuth } from '../test/renderWithAuth'
import { ProfilePage } from './ProfilePage'

vi.mock('../lib/users', () => ({ updateMyProfile: vi.fn() }))
vi.mock('../lib/photos', () => ({ uploadProfilePhoto: vi.fn() }))

const me = makeProfile({ displayName: 'Tina', email: 'tina@x.com', role: 'trainee' })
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

    expect(screen.getByLabelText('Display name')).toHaveValue('Tina')
    expect(screen.getByText('tina@x.com')).toBeInTheDocument()
    expect(screen.getByText('Trainee', { selector: '.role-badge' })).toBeInTheDocument()
  })

  it('saves a new display name', async () => {
    const updated = { ...me, displayName: 'Tina Turner' }
    vi.mocked(updateMyProfile).mockResolvedValue(updated)
    const { setProfile } = renderWithAuth(<ProfilePage />, { profile: me, route: '/profile' })

    const input = screen.getByLabelText('Display name')
    await userEvent.clear(input)
    await userEvent.type(input, 'Tina Turner')
    await userEvent.click(screen.getByRole('button', { name: 'Save name' }))

    expect(updateMyProfile).toHaveBeenCalledWith({ displayName: 'Tina Turner', photoUrl: '' })
    expect(setProfile).toHaveBeenCalledWith(updated)
    expect(await screen.findByRole('status')).toHaveTextContent('Name saved.')
  })

  it('uploads a new photo and saves its URL', async () => {
    vi.mocked(uploadProfilePhoto).mockResolvedValue(PHOTO_URL)
    vi.mocked(updateMyProfile).mockResolvedValue({ ...me, photoUrl: PHOTO_URL })
    const { setProfile } = renderWithAuth(<ProfilePage />, { profile: me, route: '/profile' })

    const file = imageFile(1000)
    await userEvent.upload(screen.getByLabelText('Profile photo file'), file)

    expect(uploadProfilePhoto).toHaveBeenCalledWith('user-123', file)
    expect(updateMyProfile).toHaveBeenCalledWith({ displayName: 'Tina', photoUrl: PHOTO_URL })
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

    expect(updateMyProfile).toHaveBeenCalledWith({ displayName: 'Tina', photoUrl: '' })
  })

  it('signs out', async () => {
    const auth = mockAuth()
    renderWithAuth(<ProfilePage />, { auth, profile: me, route: '/profile' })

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(auth.logout).toHaveBeenCalled()
  })
})
