import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { fakeUser, mockAuth, renderWithAuth } from '../test/renderWithAuth'
import { ProtectedRoute } from './ProtectedRoute'

function routes() {
  return (
    <Routes>
      <Route path="/login" element={<p>login page</p>} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <p>secret content</p>
          </ProtectedRoute>
        }
      />
    </Routes>
  )
}

describe('ProtectedRoute', () => {
  it('redirects to /login when signed out', () => {
    renderWithAuth(routes(), { auth: mockAuth({ user: null }) })
    expect(screen.getByText('login page')).toBeInTheDocument()
  })

  it('renders children when signed in', () => {
    renderWithAuth(routes(), { auth: mockAuth({ user: fakeUser }) })
    expect(screen.getByText('secret content')).toBeInTheDocument()
  })

  it('shows a loading state while auth initializes', () => {
    renderWithAuth(routes(), { auth: mockAuth({ loading: true }) })
    expect(screen.getByText(/loading/i)).toBeInTheDocument()
  })
})
