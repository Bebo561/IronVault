import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './contexts/AuthProvider'
import { FakeAuthProvider } from './contexts/FakeAuthProvider'
import './index.css'

// The Cypress tests (`npm run e2e`) run with VITE_E2E=true and use a pretend
// sign-in instead of Firebase. Vite replaces this check when it builds, so a
// normal build doesn't include the fake one at all.
const Auth = import.meta.env.VITE_E2E === 'true' ? FakeAuthProvider : AuthProvider

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Auth>
        <App />
      </Auth>
    </BrowserRouter>
  </StrictMode>,
)
