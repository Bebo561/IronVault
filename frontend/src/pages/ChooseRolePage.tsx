import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../contexts/profile'
import { setMyRole, type Role } from '../lib/users'

// The two choices shown on the page.
const options: { role: Role; title: string; description: string }[] = [
  {
    role: 'coach',
    title: "I'm a Coach",
    description: 'Manage your trainees and add new ones.',
  },
  {
    role: 'trainee',
    title: "I'm a Trainee",
    description: 'Train under a coach and see who is coaching you.',
  },
]

/** Shown the first time a user logs in, so they can pick coach or trainee. */
export function ChooseRolePage() {
  const { profile, setProfile } = useProfile()
  const navigate = useNavigate()

  const [selected, setSelected] = useState<Role | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleContinue() {
    if (!selected) return
    setError('')
    setSaving(true)
    try {
      const updated = await setMyRole(selected)
      setProfile(updated)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setSaving(false)
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card wide">
        <h1 className="brand">IronVault</h1>
        <h2>Welcome, {profile.displayName}! How will you use IronVault?</h2>

        <div className="role-options">
          {options.map((option) => (
            <button
              key={option.role}
              type="button"
              className={`role-option ${selected === option.role ? 'selected' : ''}`}
              aria-pressed={selected === option.role}
              onClick={() => setSelected(option.role)}
            >
              <strong>{option.title}</strong>
              <span>{option.description}</span>
            </button>
          ))}
        </div>

        <p className="muted small-text">You can't change this later.</p>

        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}

        <button type="button" disabled={!selected || saving} onClick={handleContinue}>
          {saving ? 'Saving…' : 'Continue'}
        </button>
      </div>
    </main>
  )
}
