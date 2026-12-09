import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Avatar } from '../components/Avatar'
import { useAuth } from '../contexts/auth'
import { ApiError } from '../lib/api'
import { formatDate } from '../lib/dates'
import { acceptInvite, getInvite, type InviteInfo } from '../lib/invites'
import { withNext } from '../lib/nextPath'
import { loadMyProfile } from '../lib/users'

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/**
 * /invite/:code — the page a coach's invite link opens. Anyone can see it:
 *   - signed out: "Sign up" or "Sign in", which come back here afterwards,
 *   - signed in: a "Join" button that links them to the coach.
 */
export function InvitePage() {
  const { code = '' } = useParams()
  const { user, loading } = useAuth()
  const navigate = useNavigate()

  const [info, setInfo] = useState<InviteInfo | null>(null)
  const [loadError, setLoadError] = useState('')
  const [joining, setJoining] = useState(false)
  const [joinError, setJoinError] = useState('')

  useEffect(() => {
    getInvite(code)
      .then(setInfo)
      .catch((err: unknown) => {
        setLoadError(
          err instanceof ApiError && err.status === 404 ? "This invite link isn't valid." : errorMessage(err),
        )
      })
  }, [code])

  async function handleJoin() {
    if (!user) return
    setJoinError('')
    setJoining(true)
    try {
      // Makes sure the profile exists (it's normally made at sign-up).
      await loadMyProfile(user.displayName ?? '')
      await acceptInvite(code)
      navigate('/', { replace: true })
    } catch (err) {
      setJoinError(errorMessage(err))
      setJoining(false)
    }
  }

  const here = `/invite/${code}` // where sign in / sign up send people back to

  function body() {
    if (loadError) return <p className="error">{loadError}</p>
    if (!info || loading) return <p className="muted">Loading invite…</p>

    const coachName = info.coach.displayName
    if (info.status !== 'valid') {
      return (
        <p className="error">
          This invite link has {info.status === 'used' ? 'already been used' : 'expired'}. Ask {coachName}{' '}
          for a new one.
        </p>
      )
    }

    return (
      <>
        <div className="invite-coach">
          <Avatar name={coachName} photoUrl={info.coach.photoUrl} size="large" />
          <p>
            <strong>{coachName}</strong> invited you to train with them on IronVault.
          </p>
        </div>

        {user ? (
          <>
            <button type="button" disabled={joining} onClick={() => void handleJoin()}>
              {joining ? 'Joining…' : `Join ${coachName}`}
            </button>
            <p className="muted small-text">Signed in as {user.email}.</p>
          </>
        ) : (
          <>
            <Link className="button-link" to={withNext('/signup', here)}>
              Sign up
            </Link>
            <p className="switch">
              Already have an account? <Link to={withNext('/login', here)}>Sign in</Link>
            </p>
          </>
        )}
        {joinError && (
          <p role="alert" className="error">
            {joinError}
          </p>
        )}
        <p className="muted small-text">This link expires {formatDate(info.expiresAt)}.</p>
      </>
    )
  }

  return (
    <main className="auth-page">
      <div className="auth-card invite-card">
        <h1 className="brand">IronVault</h1>
        {body()}
      </div>
    </main>
  )
}
