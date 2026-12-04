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
  src/contexts/profile.ts   ProfileContext + useProfile hook (the user's profile and role)
  src/components/           ProtectedLayout, AppHeader, Avatar, CoachHome, WorkoutBlockTile,
                            Breadcrumbs, VideoCard, UploadVideoForm, TraineeOnly
  src/lib/photos.ts         uploads profile photos to Firebase Storage
  src/lib/workouts.ts       calls the backend's workout block / training log endpoints
  src/lib/videos.ts         uploads and deletes workout videos in Firebase Storage
  src/lib/users.ts          calls the backend's /users endpoints
  src/lib/authErrors.ts     turns Firebase error codes into friendly messages
  src/pages/                LoginPage, SignupPage, ChooseRolePage, HomePage,
                            TraineeHomePage, ProfilePage, BlockPage, WeekPage, DayPage
  src/index.css             theme colors (dark grey + red) at the top
backend/                  Go + Echo API
  cmd/server/               entrypoint
  internal/config/          env-based config
  internal/auth/            Firebase Admin init + Echo auth middleware
  internal/models/          data types (User, WorkoutBlock, WorkoutVideo, DayLog)
  internal/store/           saving/loading users, workout blocks, videos and day logs
                            (Firestore + in-memory for tests)
  internal/handlers/        HTTP handlers
  internal/server/          router / middleware wiring
```

## How auth works

1. The user signs in on the frontend with Firebase Auth.
2. `apiFetch` attaches `Authorization: Bearer <Firebase ID token>` to API calls.
3. The Echo `auth.Middleware` verifies the token with the Firebase Admin SDK and
   puts the user in the request context (`auth.UserFromContext`).

### Sign-up flow

1. `SignupPage` calls `signup()` in `AuthProvider`.
2. Firebase creates the account (`createUserWithEmailAndPassword`) and saves
   the display name (`updateProfile`).
3. The frontend calls `POST /api/v1/users`. The backend saves a `User` document
   in Firestore at `users/{uid}`.
4. The dashboard loads the profile with `GET /api/v1/users/me`.

Google sign-in also calls `POST /api/v1/users`. That's safe to repeat, because
an existing profile is returned instead of being overwritten.

## User roles: coaches and trainees

Every user is either a **coach** or a **trainee** (`role` on `models.User`).

1. After the first login, `ProtectedLayout` sees that `role` is empty and sends
   the user to `/choose-role`. The choice is saved with `PUT /api/v1/users/me/role`
   and **can't be changed** later.
2. `HomePage` then shows:
   - **Coaches** (`CoachHome`): their trainees, an "Add trainee" form (by email)
     and a Remove button for each trainee.
   - **Trainees** (`TraineeHomePage`): a header with the site name and a
     Profile button, their coach (with profile picture), and their workout
     block tiles.
3. A trainee has **at most one coach**, stored as `coachId` on the trainee's
   profile. A coach can only add someone who has already signed up and chosen
   "Trainee". Removing a trainee only unlinks them; it doesn't delete their account.

## Profile page and photos

The Profile button in the header opens `/profile`. Users can change their photo
and display name, see their email and role, and sign out there.

Photos are uploaded straight from the browser to Firebase Storage at
`profile-photos/{uid}` (`src/lib/photos.ts`). Only the photo's URL is saved in
the backend, with `PUT /api/v1/users/me`. Until someone uploads a photo, a
circle with their initials is shown instead.

## Workout blocks

A workout block is a training program assigned to a trainee for a number of
weeks (`models.WorkoutBlock`). The backend works out each block's status
(Upcoming, Active or Completed) from its start date and length.

There's no screen for coaches to create blocks yet. To try the tiles, add a
document by hand in Firebase Console → Firestore → `workoutBlocks` collection,
with these fields:

| Field         | Type      | Example |
| ------------- | --------- | ------- |
| `traineeId`   | string    | the trainee's UID (the document ID in `users`) |
| `coachId`     | string    | the coach's UID |
| `title`       | string    | `Strength Block 1` |
| `description` | string    | `Heavy triples on the main lifts` |
| `weeks`       | number    | `6` |
| `daysPerWeek` | number    | `4` (training days per week; leave out for 7) |
| `startDate`   | timestamp | `January 4, 2027 at 12:00:00 AM UTC` |
| `createdAt`   | timestamp | any date |

## Training log: block → week → day

Clicking a workout block tile opens the **block page** (`/blocks/:blockId`), with a
tile for each week. Each week tile shows its dates, the number of videos, and how
many days have notes; the current week is highlighted. Clicking a week opens the
**week page**, with a tile for each training day (`daysPerWeek` of them). Clicking
a day opens the **day page**, where the trainee can:

- **Upload a workout video** with the red Upload button: a video file of up to
  100 MB, plus a title and a note. The file goes straight from the browser to
  Firebase Storage at `workout-videos/{uid}/{blockId}/...` (`src/lib/videos.ts`),
  and then its details are saved with `POST .../videos`.
- **Edit** a video's title and note, or **delete** the video (the file is
  removed from Storage too).
- Write a note about **how the whole workout felt** at the bottom of the page.

The data is kept in two Firestore collections:

| Collection      | One document per | Main fields |
| --------------- | ---------------- | ----------- |
| `workoutVideos` | uploaded video   | `blockId`, `traineeId`, `week`, `day`, `title`, `note`, `videoUrl`, `storagePath` |
| `dayLogs`       | training day     | `blockId`, `traineeId`, `week`, `day`, `summary` (ID: `{blockId}_w{week}_d{day}`) |

## Firebase setup

1. Create a project in the [Firebase Console](https://console.firebase.google.com/).
2. **Authentication → Sign-in method**: enable *Email/Password* and *Google*.
3. **Project settings → General → Your apps**: add a Web app and copy its config
   into `frontend/.env.local` (see `frontend/.env.example`).
4. **Firestore Database**: create a database (the backend stores profiles in a
   `users` collection).
5. **Storage**: click *Get started* to create a bucket, then open the *Rules*
   tab, paste the contents of `storage.rules`, and click *Publish*. Publish it
   again whenever `storage.rules` changes (it now covers workout videos too). New Firebase
   projects need the pay-as-you-go **Blaze** plan to use Cloud Storage.
   `VITE_FIREBASE_STORAGE_BUCKET` in `frontend/.env.local` must match the bucket name.
6. **Project settings → Service accounts**: generate a private key, save it as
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

| Method | Path                           | Auth | Description |
| ------ | ------------------------------ | ---- | ----------- |
| GET    | `/healthz`                     | no   | liveness probe |
| GET    | `/api/v1/health`               | no   | health check |
| POST   | `/api/v1/users`                | yes  | create the caller's profile (body: `{"displayName": "Ada"}`) |
| GET    | `/api/v1/users/me`             | yes  | get the caller's profile |
| PUT    | `/api/v1/users/me`             | yes  | update name/photo (body: `{"displayName": "Ada", "photoUrl": "https://firebasestorage.googleapis.com/..."}`) |
| PUT    | `/api/v1/users/me/role`        | yes  | choose a role once (body: `{"role": "coach"}` or `"trainee"`) |
| GET    | `/api/v1/coach/trainees`       | coach | list the coach's trainees |
| POST   | `/api/v1/coach/trainees`       | coach | add a trainee (body: `{"email": "t@example.com"}`) |
| DELETE | `/api/v1/coach/trainees/:uid`  | coach | remove a trainee from the coach's list |
| GET    | `/api/v1/trainee/coach`        | trainee | get the trainee's coach (404 if none yet) |
| GET    | `/api/v1/trainee/workout-blocks` | trainee | list the trainee's workout blocks, newest first, with status |
| GET    | `/api/v1/trainee/workout-blocks/:blockId` | trainee | the block plus progress for each week |
| GET    | `/api/v1/trainee/workout-blocks/:blockId/weeks/:week` | trainee | the week's dates plus progress for each day |
| GET    | `/api/v1/trainee/workout-blocks/:blockId/weeks/:week/days/:day` | trainee | the day's videos and "how it felt" note |
| POST   | `/api/v1/trainee/workout-blocks/:blockId/weeks/:week/days/:day/videos` | trainee | save an uploaded video (body: `{"title", "note", "videoUrl", "storagePath"}`) |
| PUT    | `/api/v1/trainee/workout-blocks/:blockId/weeks/:week/days/:day/summary` | trainee | save the "how it felt" note (body: `{"summary": "..."}`) |
| PUT    | `/api/v1/trainee/videos/:videoId` | trainee | edit a video's title and note |
| DELETE | `/api/v1/trainee/videos/:videoId` | trainee | delete a video's record |
