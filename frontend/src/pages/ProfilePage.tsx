import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { Avatar } from '../components/Avatar'
import { useAuth } from '../contexts/auth'
import { useProfile } from '../contexts/profile'
import { checkPhotoFile } from '../lib/photoValidation'
import { uploadProfilePhoto } from '../lib/photos'
import { updateMyProfile } from '../lib/users'

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong'
}

/** The signed-in user's profile: photo, name, email, role and sign out. */
export function ProfilePage() {
  const { logout } = useAuth()
  const { profile, setProfile } = useProfile()
  const fileInput = useRef<HTMLInputElement>(null)

  const [displayName, setDisplayName] = useState(profile.displayName)
  const [busy, setBusy] = useState<'saving' | 'uploading' | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  /** Saves the profile in the backend and updates the screen. */
  async function save(changes: { displayName: string; photoUrl: string }, message: string) {
    const updated = await updateMyProfile(changes)
    setProfile(updated)
    setSuccess(message)
  }

  async function handleSaveName(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSuccess('')
    setBusy('saving')
    try {
      await save({ displayName: displayName.trim(), photoUrl: profile.photoUrl ?? '' }, 'Name saved.')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  async function handlePhotoChosen(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // so choosing the same file again still triggers onChange
    if (!file) return

    setError('')
    setSuccess('')
    const problem = checkPhotoFile(file)
    if (problem) {
      setError(problem)
      return
    }

    setBusy('uploading')
    try {
      // 1. Upload the image to Firebase Storage. 2. Save its URL in our backend.
      const photoUrl = await uploadProfilePhoto(profile.uid, file)
      await save({ displayName: profile.displayName, photoUrl }, 'Photo updated.')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  async function handleRemovePhoto() {
    setError('')
    setSuccess('')
    setBusy('saving')
    try {
      await save({ displayName: profile.displayName, photoUrl: '' }, 'Photo removed.')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="app-page">
      <AppHeader />

      <main className="app-main narrow">
        <Link to="/" className="back-link">
          ← Back to home
        </Link>

        <div className="profile-card">
          <div className="profile-photo">
            <Avatar name={profile.displayName} photoUrl={profile.photoUrl} size="large" />
            <div className="profile-photo-buttons">
              {/* The real file input is hidden; this button opens it. */}
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                hidden
                aria-label="Profile photo file"
                onChange={handlePhotoChosen}
              />
              <button
                type="button"
                className="secondary small"
                disabled={busy !== null}
                onClick={() => fileInput.current?.click()}
              >
                {busy === 'uploading' ? 'Uploading…' : 'Change photo'}
              </button>
              {profile.photoUrl && (
                <button
                  type="button"
                  className="danger small"
                  disabled={busy !== null}
                  onClick={() => void handleRemovePhoto()}
                >
                  Remove photo
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleSaveName}>
            <label>
              Display name
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={50}
                required
              />
            </label>
            <button
              type="submit"
              disabled={busy !== null || displayName.trim() === profile.displayName}
            >
              {busy === 'saving' ? 'Saving…' : 'Save name'}
            </button>
          </form>

          <dl className="profile-details">
            <dt>Email</dt>
            <dd>{profile.email}</dd>
            <dt>Role</dt>
            <dd>
              <span className="role-badge">{profile.role === 'coach' ? 'Coach' : 'Trainee'}</span>
            </dd>
          </dl>

          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {success && (
            <p role="status" className="success">
              {success}
            </p>
          )}

          <button type="button" className="secondary" onClick={() => void logout()}>
            Sign out
          </button>
        </div>
      </main>
    </div>
  )
}
