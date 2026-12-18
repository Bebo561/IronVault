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
  src/components/           ProtectedLayout, AppHeader, Avatar, ProfileDetails, WorkoutBlockTile, LifterTile,
                            Breadcrumbs, VideoCard, UploadVideoForm, CommentThread,
                            BlockFormPanel, CoachOnly, ProgramSection, ExerciseCard,
                            ExerciseFormPanel, CopyWeekPanel, ProgressCharts
  src/lib/photos.ts         uploads profile photos to Firebase Storage
  src/lib/workouts.ts       calls the backend's workout block / training log / comment endpoints
  src/lib/exercises.ts      the day-by-day program: plan, move, copy and log exercises
  src/lib/exerciseFormat.ts showing and checking exercises ("4 × 3 @ 140 kg · RPE 8")
  src/lib/progress.ts       loads the progress page (best lifts, charts)
  src/lib/coach.ts          coach-only calls: a lifter's blocks, create/edit/delete blocks
  src/lib/videos.ts         uploads and deletes workout videos in Firebase Storage
  src/lib/users.ts          calls the backend's /users endpoints
  src/lib/authErrors.ts     turns Firebase error codes into friendly messages
  src/pages/                LoginPage, SignupPage, ChooseRolePage, HomePage, TraineeHomePage,
                            CoachHomePage, LifterPage, ProfilePage, UserProfilePage,
                            BlockPage, WeekPage, DayPage, ProgressPage
  src/lib/profileFields.ts  profile form helpers: units, formatting, kg ↔ lb conversion
  src/index.css             theme colors (dark grey + red) at the top
backend/                  Go + Echo API
  cmd/server/               entrypoint
  internal/config/          env-based config
  internal/auth/            Firebase Admin init + Echo auth middleware
  internal/models/          data types (User, WorkoutBlock, WorkoutVideo, DayLog, Comment, Exercise, Progress)
  internal/store/           saving/loading users, workout blocks, videos, day logs, comments and exercises
                            (Firestore + in-memory for tests)
  internal/files/           deletes video files from Firebase Storage (when a block is deleted)
  internal/progress/        progress maths: estimated 1RM, best lifts, volume, PRs (no database)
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
   - **Coaches** (`CoachHomePage`): a tile for each of their lifters and an
     "Add a lifter" form (by email). Clicking a tile opens the lifter's page.
   - **Trainees** (`TraineeHomePage`): a header with the site name and a
     Profile button, their coach (with profile picture), and their workout
     block tiles.
3. A trainee has **at most one coach**, stored as `coachId` on the trainee's
   profile. Removing a trainee only unlinks them; it doesn't delete their account.
4. **Adding a lifter by email sends a request**, saved as `pendingCoachId` on
   the lifter. The lifter sees "Coach X wants to add you" on their home page
   and presses **Accept** or **Decline**; only then can the coach see their
   profile and training. The coach always gets the same answer ("if they have
   a lifter account without a coach, they'll see your request"), so the form
   can't be used to find out who has an account. Invite links (below) are the
   other way to add a lifter.

## Profile page and photos

The Profile button in the header opens `/profile`. Everyone can change their
photo, **screen name** and **bio**, see their email and role, and sign out.
The rest of the form depends on the role:

| Role    | Extra fields | Saved on `users/{uid}` as |
| ------- | ------------ | ------------------------- |
| Coach   | location, certifications | `location`, `certifications` |
| Trainee | units (kg/lb), height, body weight, weight class; best squat, bench and deadlift | `units`, `height`, `bodyWeight`, `weightClass`, `bestSquat`, `bestBench`, `bestDeadlift` |

Trainee numbers are saved in their own units (kg + cm, or lb + inches).
Switching the kg/lb toggle converts the numbers already typed in. Empty
fields are saved as `""` or `0` and hidden when the profile is shown.

**Who can see a profile:** a coach and their lifters can see each other's
(`GET /api/v1/users/:uid`). Trainees open their coach's profile from the coach
card on the home page (`/users/:uid`); coaches see a lifter's bio, stats and best
lifts in the **About** panel on the lifter's page. Anyone else gets a 404.

Photos are uploaded straight from the browser to Firebase Storage at
`profile-photos/{uid}` (`src/lib/photos.ts`). Only the photo's URL is saved in
the backend, with `PUT /api/v1/users/me`. Until someone uploads a photo, a
circle with their initials is shown instead.

## Workout blocks

A workout block is a training program assigned to a trainee for a number of
weeks (`models.WorkoutBlock`). The backend works out each block's status
(Upcoming, Active or Completed) from its start date and length.

Coaches manage blocks from a lifter's page (`/trainees/:uid`, `LifterPage`):

- **＋ New block** opens a form for the title, description, start date, number
  of weeks (1–52) and days per week (1–7).
- On a block page, the coach also gets **Edit block** and **Delete block**.
  Shortening a block hides the videos and notes outside the new range (they come
  back if it gets longer again). Deleting a block deletes **everything in it**:
  its videos (including the files in Firebase Storage), day notes and comments.
- **Remove lifter** unlinks the lifter (their account and training log stay).

Blocks are saved in the `workoutBlocks` collection with these fields:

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

The lifter and their coach use the same pages. Clicking a workout block tile
opens the **block page** (`/blocks/:blockId`), with a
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

The coach sees the same day page without the upload, edit and delete buttons,
and the "how it felt" note as plain text. Coaches watch videos through the
download links saved with each video, so `storage.rules` still only lets the
lifter touch their own files.

### Comments

Under every video, and under the day's note, there's a **comment thread**. The
lifter and their coach can both reply, so they can go back and forth. The
coach's comments have a red **Coach** label next to their name. Anyone can
delete their own comments. Deleting a video deletes its comments too.

The backend only lets two people see or comment on a block: the lifter it
belongs to, and the coach that lifter is linked to **right now**
(`handlers/access.go`). Everyone else gets a 404.

The data is kept in four Firestore collections:

| Collection      | One document per | Main fields |
| --------------- | ---------------- | ----------- |
| `workoutVideos` | uploaded video   | `blockId`, `traineeId`, `week`, `day`, `title`, `note`, `videoUrl`, `storagePath` |
| `dayLogs`       | training day     | `blockId`, `traineeId`, `week`, `day`, `summary` (ID: `{blockId}_w{week}_d{day}`) |
| `comments`      | comment          | `blockId`, `traineeId`, `week`, `day`, `videoId` (`""` = on the day note), `authorId`, `authorName`, `authorRole`, `text` |
| `exercises`     | planned exercise | `blockId`, `traineeId`, `week`, `day`, `order`, `name`, `sets`, `reps`, `load`, `loadUnit`, `targetRpe`, `notes`, `logged`, `loggedUnit`, `loggedAt` |

### Day-by-day program

At the top of every day page is the **Program**: the exercises for that day,
written as a sets × reps line, like **Squat 4 × 3 @ 140 kg · RPE 8**.

- **Coaches** add exercises (name, sets, reps, an optional load in kg, lb or
  % of max, an optional target RPE, and notes), edit them, move them up or
  down, and delete them. They also see what the lifter logged for each set.
- **Lifters** get a row for each set, already filled in with the planned
  weight and reps. They change what was different, add an RPE if they like,
  tick **Done**, and press **Save sets**. Weights are saved in kg or lb:
  the coach's unit if they wrote one, otherwise the lifter's profile setting.
- On the **week page**, each day tile shows "3/5 exercises done" (an exercise
  counts as done once at least one set is ticked). The block page shows the
  same for each week.
- **Copy this week to…** (coaches, on the week page) copies a week's program
  into other weeks. It replaces what was planned there, so it asks first.

The lifter's logged sets are stored on the exercise itself (`logged`), so the
day page loads everything with one query. Deleting a block deletes its
exercises too.

## Progress and personal records

The **progress page** shows how a lifter is doing over time. Lifters open it
from their home page (`/progress`); coaches open it with **View progress** on
a lifter's page (`/trainees/:id/progress`).

- **Best lifts:** cards for squat, bench and deadlift with the heaviest
  finished set (linked to its training day) and the best estimated 1RM.
- **Estimated 1RM:** a line chart per exercise (pick it from the list). Each
  point is the best set of one training day, worked out with the Epley
  formula: weight × (1 + reps ÷ 30). Sets over 12 reps are left out.
- **Weekly volume:** weight × reps of every finished set, Monday to Sunday.
- **Planned vs done:** the last 12 weeks of the program.

Only sets ticked **Done**, with weight and at least one rep, count. Weights
are shown in the lifter's profile units (kg if they haven't chosen).

**Automatic PRs:** when a lifter saves a squat, bench or deadlift set that is
heavier than the best lift on their profile, the backend raises it and the
day page shows a **🏆 New PR!** badge. Bests only go up. Only plain names
count ("Squat", "Back squat", "Bench press", "Sumo deadlift"…), so a
"Romanian deadlift" won't change your deadlift. The list is in
`backend/internal/progress/progress.go`.

The charts use [Recharts](https://recharts.org) (`components/ProgressCharts.tsx`).
The maths lives in `backend/internal/progress`, which has no database code,
so it's easy to test.

## Account essentials

**Forgot password:** the sign-in page links to `/forgot-password`. Firebase
emails a link where the user picks a new password. The page always says
"If an account exists for that email, we've sent a link", so it can't be used
to find out who has an account.

**Verify your email:** after signing up with email and password, Firebase
sends a verification email. Until the user clicks the link, a banner at the top
of every signed-in page reminds them, with **Resend email** and **I've
verified** buttons. It's only a reminder: nothing is blocked. Google accounts
are already verified, so they never see it. Firebase's own page handles the
link, so there's nothing to set up.

**Delete your account:** at the bottom of the profile page. The user types
their email to confirm, then `DELETE /api/v1/users/me` removes, in order:

1. a lifter's workout blocks and everything in them (videos and their files,
   notes, comments and exercises),
2. a coach's links to their lifters (the lifters keep their accounts and
   training logs, they just have no coach) and the coach's invite links,
3. every comment the user wrote,
4. their profile photo,
5. their Firebase login,
6. their profile.

The profile goes last, so if something fails halfway, pressing Delete again
finishes the job. The code is in `backend/internal/handlers/account.go`.

**Invite links:** on their home page a coach can **Create invite link** and
send it to someone who hasn't signed up yet (by text, email, ...). The link
(`/invite/{code}`) shows "Coach Carter invited you to train with them":

- signed out, they **Sign up** (or **Sign in**) and come straight back,
- signed in, they press **Join Coach Carter** and become that coach's lifter.

Each link works once and expires after 7 days. The code is 16 random bytes,
so links can't be guessed. People who already have a different coach, and
coach accounts, can't use them. Invites are saved in the `invites` Firestore
collection (`code` is the document ID; also `coachId`, `createdAt`,
`expiresAt`, `usedBy`, `usedAt`).

The sign-in and sign-up pages accept `?next=/some/page` to send people back
afterwards. Only paths on this site are allowed (`frontend/src/lib/nextPath.ts`).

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
7. Set `FIREBASE_STORAGE_BUCKET` for the backend to the same bucket name as
   `VITE_FIREBASE_STORAGE_BUCKET`. The backend needs it to delete video files
   when a coach deletes a block. Without it the app still works, but those
   files are left behind in Storage (the backend logs a warning).

## Running locally

Backend (requires Go 1.26+; the Go toolchain will download it automatically):

```bash
cd backend
export FIREBASE_PROJECT_ID=your-project-id GOOGLE_APPLICATION_CREDENTIALS=./service-account.json
export FIREBASE_STORAGE_BUCKET=your-project-id.firebasestorage.app   # your bucket name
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
cd frontend && npm run e2e       # Cypress end-to-end tests, headless
cd frontend && npm run cy:open   # the same, in the Cypress app (watch them click)
cd backend && go test ./...
```

### End-to-end tests (Cypress)

The Vitest tests check one component at a time. The Cypress tests in
`frontend/cypress/e2e/` open the **real app in a browser** and click through
it like a user: signing in and up, invite links, a coach managing lifters,
blocks and each day's program, a lifter logging sets and getting a new PR,
uploading, editing and deleting workout videos, notes and comments, the
progress charts, profiles (units, photos, viewing your coach or lifter),
breadcrumbs, error messages, who can see which pages, and a phone-sized screen.

They need **no backend and no Firebase project**:

- `npm run e2e` starts the app with `vite --mode e2e`, which reads
  `frontend/.env.e2e` (dummy values, safe to commit). `VITE_E2E=true` swaps the
  Firebase sign-in for `src/contexts/FakeAuthProvider.tsx`, which keeps the
  "signed-in user" in localStorage. It isn't in production builds (CI checks),
  and the real backend would reject it anyway: it has no Firebase token.
- Each test answers the API calls itself with `cy.intercept`. Any `/api` call
  a test forgot to set up gets a 501 error, so it shows up on the page. Firebase
  Storage is faked the same way (see `cypress/support/storage.ts`).

Helpers in `frontend/cypress/support/`:

| Helper | What it does |
| --- | --- |
| `cy.signInAs(profile, { emailVerified })` | Signs someone in before the page loads and answers `GET /api/v1/users/me` with their profile |
| `cy.mockApi(method, path, body, status)` | Answers one API call; add `.as('name')` to wait for it and check what was sent |
| `cy.confirmDialogs(answer)` | Answers the page's "Are you sure?" dialogs with OK (`true`) or Cancel (`false`); check the question with `cy.get('@confirm')` |
| `cy.fillSignup(name, email)` | Fills in and sends the sign-up form |
| `mockStorage()`, `storageUrl(path)`, `fakeFile(name, type)` | A fake Firebase Storage: accepts uploads (`@storageUpload`) and deletes (`@storageDelete`), gives download links, and makes small in-memory files for `cy.selectFile` |
| `mockLifterHome()`, `mockCoachHome()`, `mockInvite()`, `mockTrainingPages(day)` | Answer every call a whole page makes |
| `data.ts` | The test people (`coach`, `lifter`, `newUser`), a block, week and day (plain or with logged sets, a video and comments), progress data, and profiles with every field filled in (`coachWithDetails`, `lifterWithStats`) |

To add a test, copy a spec in `frontend/cypress/e2e/`, sign someone in, mock
the calls the page makes, then `cy.visit` it. When a test fails, Cypress saves
a screenshot in `frontend/cypress/screenshots/` (in CI, download it from the
run's summary page).

**CI:** GitHub Actions (`.github/workflows/ci.yml`) runs every check on each
pull request and push to `main`: `gofmt`, `go vet`, `go test -race` and a
Docker build for the backend; `tsc`, `oxlint`, `vitest` and a production build
for the frontend; and the Cypress tests. Dependabot (`.github/dependabot.yml`) opens weekly pull
requests to update dependencies.

## Deploying

The frontend goes on **Firebase Hosting** and the backend on **Cloud Run**.
Firebase Hosting forwards every `/api/...` request to the Cloud Run service
(see the rewrites in `firebase.json`), so the browser only ever sees one
website: no CORS problems, and `VITE_API_BASE_URL` stays empty. Every other
path serves `index.html`, so links like `/invite/abc` work when opened
directly.

You need the [gcloud CLI](https://cloud.google.com/sdk/docs/install) and the
[Firebase CLI](https://firebase.google.com/docs/cli) (`npm install -g firebase-tools`),
both signed in (`gcloud auth login`, `firebase login`). Replace `PROJECT_ID`
below with your Firebase project ID.

**1. One-time setup**

```bash
cp .firebaserc.example .firebaserc        # then put your project ID in it
gcloud config set project PROJECT_ID
gcloud services enable run.googleapis.com artifactregistry.googleapis.com cloudbuild.googleapis.com
```

Cloud Run runs as the project's default compute service account
(`PROJECT_NUMBER-compute@developer.gserviceaccount.com`). In
**IAM & Admin → IAM**, give it these roles so the backend can use Firebase:
*Firebase Authentication Admin*, *Cloud Datastore User* and
*Storage Object Admin*. No key file is needed: Cloud Run provides the
credentials.

**2. Backend**

```bash
gcloud run deploy ironvault-api --source backend --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars FIREBASE_PROJECT_ID=PROJECT_ID,FIREBASE_STORAGE_BUCKET=PROJECT_ID.firebasestorage.app,ALLOWED_ORIGINS=https://PROJECT_ID.web.app
```

This builds `backend/Dockerfile` and deploys it. `--allow-unauthenticated`
is correct: Cloud Run lets requests in, and the backend itself checks each
user's Firebase token. The service name and region must match the rewrite in
`firebase.json`.

**3. Frontend**

Create `frontend/.env.production.local` (git-ignored) with the same values as
`.env.local`, leaving `VITE_API_BASE_URL` empty, then:

```bash
cd frontend && npm ci && npm run build && cd ..
firebase deploy --only hosting,firestore:rules,storage
```

That uploads the site, `firestore.rules` (which blocks all direct browser
access, since only the backend uses Firestore) and `storage.rules`.

**4. Firebase Console**

- **Authentication → Settings → Authorized domains:** add your Hosting domain
  (`PROJECT_ID.web.app`, plus any custom domain), or sign-in and the links in
  emails won't work there.
- **Authentication → Templates:** set the sender name and check the
  password-reset and verification emails.

**5. Check it works**

- `https://PROJECT_ID.web.app/api/v1/health` returns `{"status":"ok"}`.
- Sign up, verify your email, make an invite link as a coach, open it in a
  private window and refresh the page.

To ship an update, repeat step 2 (backend) and/or step 3 (frontend).

**Limits:** the API refuses request bodies over 1 MB (videos and photos go
straight to Storage) and allows about 20 requests a second per IP address.
The public invite lookup allows only about 1 a second, so invite codes can't
be guessed. The numbers are in `backend/internal/server/server.go`.

### Before launch

- [ ] **Backups:** turn on Firestore point-in-time recovery, or schedule
      exports (Firestore → Disaster recovery).
- [ ] **Budget alert:** Billing → Budgets & alerts, so a surprise bill
      can't sneak up on you.
- [ ] **Errors:** Cloud Run → Logs shows the backend's logs; set an alert
      for 5xx responses (Cloud Monitoring → Alerting).
- [ ] Try every email (verification, password reset) on a real inbox.

## API

| Method | Path                           | Auth | Description |
| ------ | ------------------------------ | ---- | ----------- |
| GET    | `/healthz`                     | no   | liveness probe |
| GET    | `/api/v1/health`               | no   | health check |
| POST   | `/api/v1/users`                | yes  | create the caller's profile (body: `{"displayName": "Ada"}`) |
| GET    | `/api/v1/users/me`             | yes  | get the caller's profile |
| PUT    | `/api/v1/users/me`             | yes  | update your whole profile (body: `{"displayName", "photoUrl", "bio", "location", "certifications", "units", "height", "bodyWeight", "weightClass", "bestSquat", "bestBench", "bestDeadlift"}`; the other role's fields are ignored) |
| GET    | `/api/v1/users/:uid`           | yes  | another user's profile: only your coach or your own trainees (404 otherwise) |
| PUT    | `/api/v1/users/me/role`        | yes  | choose a role once (body: `{"role": "coach"}` or `"trainee"`) |
| GET    | `/api/v1/coach/trainees`       | coach | list the coach's trainees |
| POST   | `/api/v1/coach/trainees`       | coach | ask a lifter to join you (body: `{"email": "t@example.com"}`); always 202 `{"message"}`, 409 only if they're already yours |
| DELETE | `/api/v1/coach/trainees/:uid`  | coach | remove a trainee from the coach's list |
| GET    | `/api/v1/coach/trainees/:uid`  | coach | one of the coach's trainees and their workout blocks |
| POST   | `/api/v1/coach/trainees/:uid/workout-blocks` | coach | create a block (body: `{"title", "description", "startDate": "2027-01-04", "weeks", "daysPerWeek"}`) |
| PUT    | `/api/v1/coach/workout-blocks/:blockId` | coach | edit a block (same body) |
| DELETE | `/api/v1/coach/workout-blocks/:blockId` | coach | delete a block with its videos (and files), notes, comments and exercises |
| POST   | `/api/v1/coach/workout-blocks/:blockId/weeks/:week/days/:day/exercises` | coach | add an exercise to the end of a day (body: `{"name", "sets", "reps", "load", "loadUnit": "kg"\|"lb"\|"%", "targetRpe", "notes"}`) |
| PUT    | `/api/v1/coach/exercises/:exerciseId` | coach | edit an exercise (same body) |
| PUT    | `/api/v1/coach/exercises/:exerciseId/move` | coach | move an exercise (body: `{"direction": "up"}` or `"down"`); returns the day's exercises |
| DELETE | `/api/v1/coach/exercises/:exerciseId` | coach | delete an exercise |
| POST   | `/api/v1/coach/workout-blocks/:blockId/weeks/:week/copy` | coach | copy a week's program into other weeks, replacing theirs (body: `{"toWeeks": [2, 3]}`) |
| GET    | `/api/v1/workout-blocks/:blockId` | trainee or their coach | the block plus progress for each week |
| GET    | `/api/v1/workout-blocks/:blockId/weeks/:week` | trainee or their coach | the week's dates plus progress for each day |
| GET    | `/api/v1/workout-blocks/:blockId/weeks/:week/days/:day` | trainee or their coach | the day's program, videos, "how it felt" note and comments |
| POST   | `/api/v1/workout-blocks/:blockId/weeks/:week/days/:day/comments` | trainee or their coach | add a comment (body: `{"videoId": "..." or "", "text": "..."}`) |
| DELETE | `/api/v1/comments/:commentId` | the author | delete your own comment |
| GET    | `/api/v1/trainee/coach`        | trainee | get the trainee's coach (404 if none yet) |
| GET    | `/api/v1/trainee/coach-request` | trainee | the coach who asked to add you: `{"uid", "displayName", "photoUrl"}` (404 if none) |
| POST   | `/api/v1/trainee/coach-request/accept` | trainee | accept: that coach becomes yours; returns the coach (409 if you already have one) |
| DELETE | `/api/v1/trainee/coach-request` | trainee | decline the request |
| GET    | `/api/v1/trainee/workout-blocks` | trainee | list the trainee's workout blocks, newest first, with status |
| POST   | `/api/v1/trainee/workout-blocks/:blockId/weeks/:week/days/:day/videos` | trainee | save an uploaded video (body: `{"title", "note", "videoUrl", "storagePath"}`) |
| PUT    | `/api/v1/trainee/workout-blocks/:blockId/weeks/:week/days/:day/summary` | trainee | save the "how it felt" note (body: `{"summary": "..."}`) |
| PUT    | `/api/v1/trainee/videos/:videoId` | trainee | edit a video's title and note |
| DELETE | `/api/v1/trainee/videos/:videoId` | trainee | delete a video's record and its comments |
| PUT    | `/api/v1/trainee/exercises/:exerciseId/log` | trainee | save the sets you did (body: `{"unit": "kg", "sets": [{"set": 1, "weight": 140, "reps": 3, "rpe": 8, "done": true}]}`); returns `{"exercise", "newPRs"}` and raises your best lifts |
| GET    | `/api/v1/users/:uid/progress` | the trainee or their coach | best lifts, estimated 1RM per exercise, weekly volume and planned vs done |
| DELETE | `/api/v1/users/me`             | yes  | delete your account: your data, photo and Firebase login (see "Account essentials") |
| POST   | `/api/v1/coach/invites`        | coach | make an invite link; returns `{"code", "coachId", "createdAt", "expiresAt"}` |
| GET    | `/api/v1/invites/:code`        | no   | look up an invite: `{"coach": {"uid", "displayName", "photoUrl"}, "status": "valid"\|"expired"\|"used", "expiresAt"}` (404 if unknown) |
| POST   | `/api/v1/invites/:code/accept` | yes  | join the invite's coach (410 if expired or used, 409 if you're a coach or already have a coach) |
