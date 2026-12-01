import { useEffect, useState } from 'react'
import { useAuth } from '../contexts/auth'
import { apiFetch } from '../lib/api'

interface MeResponse {
  uid: string
  email: string
}

export function DashboardPage() {
  const { user, logout } = useAuth()
  const [me, setMe] = useState<MeResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    apiFetch<MeResponse>('/api/v1/me')
      .then(setMe)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)))
  }, [])

  return (
    <main className="dashboard">
      <header>
        <h1>IronVault</h1>
        <button type="button" onClick={() => void logout()}>
          Sign out
        </button>
      </header>
      <p>Welcome, {user?.displayName ?? user?.email}</p>
      <section>
        <h2>Backend</h2>
        {me && <p>Authenticated with the API as UID {me.uid}</p>}
        {error && <p className="error">API error: {error}</p>}
        {!me && !error && <p className="status">Contacting API…</p>}
      </section>
    </main>
  )
}
