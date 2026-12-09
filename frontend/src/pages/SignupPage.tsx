import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/auth'
import { getAuthErrorMessage } from '../lib/authErrors'
import { nextPath, withNext } from '../lib/nextPath'

export function SignupPage() {
  const { user, signup } = useAuth()
  const navigate = useNavigate()
  // Where to go afterwards, e.g. back to an invite link ("/" by default).
  const [searchParams] = useSearchParams()
  const next = nextPath(searchParams)

  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Already signed in (and not in the middle of signing up)? Go to the dashboard.
  if (user && !submitting) {
    return <Navigate to={next} replace />
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')

    // Check the form before calling Firebase.
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      await signup(displayName.trim(), email, password)
      navigate(next, { replace: true })
    } catch (err) {
      setError(getAuthErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1 className="brand">IronVault</h1>
        <h2>Create account</h2>

        <form onSubmit={handleSubmit}>
          <label>
            Display name
            <input
              type="text"
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={50}
              required
            />
          </label>
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
          </label>
          <label>
            Confirm password
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={6}
              required
            />
          </label>

          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}

          <button type="submit" disabled={submitting}>
            {submitting ? 'Creating account…' : 'Sign up'}
          </button>
        </form>

        <p className="switch">
          Already have an account? <Link to={withNext('/login', next)}>Sign in</Link>
        </p>
      </div>
    </main>
  )
}
