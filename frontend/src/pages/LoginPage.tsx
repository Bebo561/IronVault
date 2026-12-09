import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/auth'
import { getAuthErrorMessage } from '../lib/authErrors'
import { nextPath, withNext } from '../lib/nextPath'

export function LoginPage() {
  const { user, login, loginWithGoogle } = useAuth()
  const navigate = useNavigate()
  // Where to go afterwards, e.g. back to an invite link ("/" by default).
  const [searchParams] = useSearchParams()
  const next = nextPath(searchParams)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Already signed in? Go straight to the dashboard.
  // (While a Google sign-in is still saving the profile, stay here until it finishes.)
  if (user && !submitting) {
    return <Navigate to={next} replace />
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await login(email, password)
      navigate(next, { replace: true })
    } catch (err) {
      setError(getAuthErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleGoogle() {
    setError('')
    setSubmitting(true)
    try {
      await loginWithGoogle()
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
        <h2>Sign in</h2>

        <form onSubmit={handleSubmit}>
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
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <Link to="/forgot-password" className="forgot-link">
            Forgot password?
          </Link>

          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}

          <button type="submit" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="divider">or</div>

        <button type="button" className="google" disabled={submitting} onClick={handleGoogle}>
          Continue with Google
        </button>

        <p className="switch">
          Don't have an account? <Link to={withNext('/signup', next)}>Sign up</Link>
        </p>
      </div>
    </main>
  )
}
