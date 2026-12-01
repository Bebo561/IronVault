# IronVault

| Layer    | Stack                                                       |
| -------- | ----------------------------------------------------------- |
| Frontend | React + TypeScript, Vite, React Router, Firebase Auth       |
| Tests    | Vitest + Testing Library (frontend), `go test` (backend)    |
| Backend  | Go + Echo, Firebase Admin SDK (verifies ID tokens)          |

```
frontend/                 React + TS app (Vite)
  src/lib/firebase.ts       Firebase client init
  src/lib/api.ts            fetch wrapper that sends the Firebase ID token
  src/contexts/             AuthProvider + useAuth hook
  src/components/           ProtectedRoute
  src/pages/                LoginPage (email/password + Google), DashboardPage
backend/                  Go + Echo API
  cmd/server/               entrypoint
  internal/config/          env-based config
  internal/auth/            Firebase Admin init + Echo auth middleware
  internal/handlers/        HTTP handlers
  internal/server/          router / middleware wiring
```

## How auth works

1. The user signs in on the frontend with Firebase Auth.
2. `apiFetch` attaches `Authorization: Bearer <Firebase ID token>` to API calls.
3. The Echo `auth.Middleware` verifies the token with the Firebase Admin SDK and
   puts the user in the request context (`auth.UserFromContext`).

## Firebase setup

1. Create a project in the [Firebase Console](https://console.firebase.google.com/).
2. **Authentication → Sign-in method**: enable *Email/Password* and *Google*.
3. **Project settings → General → Your apps**: add a Web app and copy its config
   into `frontend/.env.local` (see `frontend/.env.example`).
4. **Project settings → Service accounts**: generate a private key, save it as
   `backend/service-account.json` (git-ignored), and set the variables in
   `backend/.env.example`. Alternatively run `gcloud auth application-default login`.

## Running locally

Backend (requires Go 1.26+; the Go toolchain will download it automatically):

```bash
cd backend
export FIREBASE_PROJECT_ID=your-project-id GOOGLE_APPLICATION_CREDENTIALS=./service-account.json
go run ./cmd/server
```

Frontend (Node 20+):

```bash
cd frontend
cp .env.example .env.local   # then fill in values
npm install
npm run dev
```

The Vite dev server (http://localhost:5173) proxies `/api` to the backend on `:8080`.

## Tests

```bash
cd frontend && npm test          # watch mode; `npm run test:run` for a single run
cd backend && go test ./...
```

## API

| Method | Path             | Auth | Description               |
| ------ | ---------------- | ---- | ------------------------- |
| GET    | `/healthz`       | no   | liveness probe            |
| GET    | `/api/v1/health` | no   | health check              |
| GET    | `/api/v1/me`     | yes  | returns the caller's uid/email |
