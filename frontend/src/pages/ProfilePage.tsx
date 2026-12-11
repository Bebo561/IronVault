import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { Avatar } from '../components/Avatar'
import { useAuth } from '../contexts/auth'
import { useProfile } from '../contexts/profile'
import { checkPhotoFile, PHOTO_TYPES } from '../lib/photoValidation'
import { uploadProfilePhoto } from '../lib/photos'
import { convertStats, heightUnit, toEditable, type StatNumbers } from '../lib/profileFields'
import { deleteMyAccount, updateMyProfile, type EditableProfile, type Units, type UserProfile } from '../lib/users'

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong'
}

// The number fields are kept as text while the user types ("" = not filled in).
type StatKey = keyof StatNumbers
type StatText = Record<StatKey, string>
const STAT_KEYS: StatKey[] = ['height', 'bodyWeight', 'bestSquat', 'bestBench', 'bestDeadlift']

function statsToText(stats: StatNumbers): StatText {
  const text = {} as StatText
  for (const key of STAT_KEYS) text[key] = stats[key] ? String(stats[key]) : ''
  return text
}

function textToStats(text: StatText): StatNumbers {
  const stats = {} as StatNumbers
  for (const key of STAT_KEYS) stats[key] = text[key].trim() === '' ? 0 : Number(text[key])
  return stats
}

const BIO_MAX = 500

/**
 * "Delete account": the user types their email to confirm, then everything
 * is deleted and they're signed out. This can't be undone.
 */
function DeleteAccount({ email, isCoach }: { email: string; isCoach: boolean }) {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  const confirmed = typed.trim().toLowerCase() === email.toLowerCase()

  async function handleDelete(e: FormEvent) {
    e.preventDefault()
    if (!confirmed) return
    setError('')
    setDeleting(true)
    try {
      await deleteMyAccount()
      await logout() // the login is gone, so sign out here too
      navigate('/login', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
      setDeleting(false)
    }
  }

  if (!open) {
    return (
      <section className="danger-zone">
        <h3>Delete account</h3>
        <button type="button" className="danger" onClick={() => setOpen(true)}>
          Delete my account…
        </button>
      </section>
    )
  }

  return (
    <section className="danger-zone">
      <h3>Delete account</h3>
      <p>This permanently deletes:</p>
      <ul>
        <li>your profile, photo and login</li>
        {isCoach ? (
          <>
            <li>your comments and invite links</li>
            <li>your link to your lifters (they keep their accounts and training logs)</li>
          </>
        ) : (
          <>
            <li>all your workout blocks, videos, notes and logged sets</li>
            <li>your comments</li>
          </>
        )}
      </ul>
      <p>
        <strong>This can't be undone.</strong>
      </p>
      <form onSubmit={handleDelete}>
        <label>
          Type your email ({email}) to confirm
          <input type="email" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="danger-actions">
          <button type="button" className="secondary" disabled={deleting} onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button type="submit" className="danger" disabled={!confirmed || deleting}>
            {deleting ? 'Deleting…' : 'Delete forever'}
          </button>
        </div>
      </form>
    </section>
  )
}

/**
 * The signed-in user's own profile. Everyone has a photo, screen name and bio.
 * Coaches add their location and certifications; trainees add body stats and
 * best lifts. Their coach (or lifters) can see these details.
 */
export function ProfilePage() {
  const { logout } = useAuth()
  const { profile, setProfile } = useProfile()
  const isCoach = profile.role === 'coach'
  const fileInput = useRef<HTMLInputElement>(null)

  // The form starts with the saved profile.
  const saved = toEditable(profile)
  const [displayName, setDisplayName] = useState(saved.displayName)
  const [bio, setBio] = useState(saved.bio)
  const [location, setLocation] = useState(saved.location)
  const [certifications, setCertifications] = useState(saved.certifications)
  const [units, setUnits] = useState<Units>(saved.units)
  const [weightClass, setWeightClass] = useState(saved.weightClass)
  const [stats, setStats] = useState<StatText>(statsToText(saved))

  const [busy, setBusy] = useState<'saving' | 'uploading' | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  /** Saves the profile in the backend and updates the screen. */
  async function save(changes: EditableProfile, message: string): Promise<UserProfile> {
    const updated = await updateMyProfile(changes)
    setProfile(updated)
    setSuccess(message)
    return updated
  }

  /** Runs a save, showing "Saving…" and any error. */
  async function run(kind: 'saving' | 'uploading', action: () => Promise<unknown>) {
    setError('')
    setSuccess('')
    setBusy(kind)
    try {
      await action()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  function handleSaveProfile(e: FormEvent) {
    e.preventDefault()
    const numbers = textToStats(stats)
    if (STAT_KEYS.some((key) => Number.isNaN(numbers[key]) || numbers[key] < 0)) {
      setSuccess('')
      setError('Stats and lifts must be positive numbers.')
      return
    }
    void run('saving', () =>
      save(
        {
          ...toEditable(profile), // keeps the photo as it is
          displayName: displayName.trim(),
          bio: bio.trim(),
          location: location.trim(),
          certifications: certifications.trim(),
          units,
          weightClass: weightClass.trim(),
          ...numbers,
        },
        'Profile saved.',
      ),
    )
  }

  /** Switching kg ↔ lb converts the numbers already typed in. */
  function handleUnitsChange(next: Units) {
    if (next === units) return
    const numbers = textToStats(stats)
    if (STAT_KEYS.every((key) => !Number.isNaN(numbers[key]))) {
      setStats(statsToText(convertStats(numbers, units, next)))
    }
    setUnits(next)
  }

  function handlePhotoChosen(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // so choosing the same file again still triggers onChange
    if (!file) return

    const problem = checkPhotoFile(file)
    if (problem) {
      setSuccess('')
      setError(problem)
      return
    }
    void run('uploading', async () => {
      // 1. Upload the image to Firebase Storage. 2. Save its URL in our backend.
      const photoUrl = await uploadProfilePhoto(profile.uid, file)
      await save({ ...toEditable(profile), photoUrl }, 'Photo updated.')
    })
  }

  function handleRemovePhoto() {
    void run('saving', () => save({ ...toEditable(profile), photoUrl: '' }, 'Photo removed.'))
  }

  /** One number input for the stats, with its unit after it. */
  function statInput(key: StatKey, label: string, unit: string) {
    return (
      <label>
        {label}
        <span className="input-with-unit">
          <input
            aria-label={label}
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={stats[key]}
            onChange={(e) => setStats((current) => ({ ...current, [key]: e.target.value }))}
          />
          <span className="unit" aria-hidden="true">
            {unit}
          </span>
        </span>
      </label>
    )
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
                accept={PHOTO_TYPES.join(",")}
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
                <button type="button" className="danger small" disabled={busy !== null} onClick={handleRemovePhoto}>
                  Remove photo
                </button>
              )}
            </div>
          </div>

          <form className="profile-form" onSubmit={handleSaveProfile}>
            <h3>Your profile</h3>
            <label>
              Screen name
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={50}
                required
              />
            </label>
            <label>
              Bio
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={BIO_MAX}
                rows={3}
                placeholder={isCoach ? 'Your coaching style and experience' : 'Your training background and goals'}
              />
              <span className="char-count">
                {bio.length}/{BIO_MAX}
              </span>
            </label>

            {isCoach ? (
              <>
                <label>
                  Location
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    maxLength={100}
                    placeholder="City, or Online"
                  />
                </label>
                <label>
                  Certifications
                  <textarea
                    value={certifications}
                    onChange={(e) => setCertifications(e.target.value)}
                    maxLength={300}
                    rows={2}
                    placeholder="e.g. NSCA-CSCS, USAPL Club Coach"
                  />
                </label>
              </>
            ) : (
              <>
                <fieldset className="profile-section">
                  <legend>Body stats</legend>
                  <div className="units-toggle" role="group" aria-label="Units">
                    {(['kg', 'lb'] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        className={units === u ? 'selected' : 'secondary'}
                        aria-pressed={units === u}
                        onClick={() => handleUnitsChange(u)}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                  <div className="form-row">
                    {statInput('height', 'Height', heightUnit(units))}
                    {statInput('bodyWeight', 'Body weight', units)}
                    <label>
                      Weight class
                      <input
                        type="text"
                        value={weightClass}
                        onChange={(e) => setWeightClass(e.target.value)}
                        maxLength={20}
                        placeholder={units === 'kg' ? 'e.g. 83 kg' : 'e.g. 181 lb'}
                      />
                    </label>
                  </div>
                </fieldset>

                <fieldset className="profile-section">
                  <legend>Best lifts</legend>
                  <div className="form-row">
                    {statInput('bestSquat', 'Squat', units)}
                    {statInput('bestBench', 'Bench', units)}
                    {statInput('bestDeadlift', 'Deadlift', units)}
                  </div>
                </fieldset>
              </>
            )}

            <button type="submit" disabled={busy !== null}>
              {busy === 'saving' ? 'Saving…' : 'Save profile'}
            </button>
          </form>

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

          <dl className="profile-details">
            <dt>Email</dt>
            <dd>{profile.email}</dd>
            <dt>Role</dt>
            <dd>
              <span className="role-badge">{isCoach ? 'Coach' : 'Trainee'}</span>
            </dd>
          </dl>

          <button type="button" className="secondary" onClick={() => void logout()}>
            Sign out
          </button>
        </div>

        <DeleteAccount email={profile.email} isCoach={isCoach} />
      </main>
    </div>
  )
}
