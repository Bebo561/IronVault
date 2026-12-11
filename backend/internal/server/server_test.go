package server

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	fbauth "firebase.google.com/go/v4/auth"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/config"
	"github.com/bebo561/ironvault/backend/internal/files"
	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// fakeVerifier accepts a few hard-coded tokens, each belonging to a test user.
type fakeVerifier struct{}

var fakeTokens = map[string]*fbauth.Token{
	"good-token":    {UID: "user-123", Claims: map[string]any{"email": "test@ironvault.dev"}},
	"coach-token":   {UID: "coach-1", Claims: map[string]any{"email": "coach@ironvault.dev"}},
	"trainee-token": {UID: "trainee-1", Claims: map[string]any{"email": "Trainee@IronVault.dev"}},
}

func (fakeVerifier) VerifyIDToken(_ context.Context, token string) (*fbauth.Token, error) {
	t, ok := fakeTokens[token]
	if !ok {
		return nil, errors.New("bad token")
	}
	return t, nil
}

// call sends one request to the server and returns the response.
func call(t *testing.T, srv http.Handler, method, path, token, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	return rec
}

// testDeps returns in-memory versions of everything the server needs.
func testDeps() Deps {
	return Deps{
		Verifier: fakeVerifier{},
		Accounts: &auth.MemoryAccountDeleter{},
		Users:    store.NewMemoryUserStore(),
		Workouts: store.NewMemoryWorkoutStore(),
		Invites:  store.NewMemoryInviteStore(),
		Files:    &files.MemoryDeleter{},
	}
}

// withWorkouts and withFiles swap in a store or deleter a test wants to inspect.
func withWorkouts(d Deps, workouts store.WorkoutStore) Deps {
	d.Workouts = workouts
	return d
}

func withFiles(d Deps, deleter files.Deleter) Deps {
	d.Files = deleter
	return d
}

func newTestServer() http.Handler {
	cfg := config.Config{AllowedOrigins: []string{"http://localhost:5173"}}
	return New(cfg, testDeps())
}

func TestHealth(t *testing.T) {
	rec := httptest.NewRecorder()
	newTestServer().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v1/health", nil))

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
}

func TestUsersMeRequiresAuth(t *testing.T) {
	rec := httptest.NewRecorder()
	newTestServer().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v1/users/me", nil))

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
}

func TestSignUpThenGetMe(t *testing.T) {
	srv := newTestServer()

	// Sign up: create the profile.
	req := httptest.NewRequest(http.MethodPost, "/api/v1/users", strings.NewReader(`{"displayName":"Ada"}`))
	req.Header.Set("Authorization", "Bearer good-token")
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create status = %d, want 201; body=%s", rec.Code, rec.Body)
	}

	// Fetch it back.
	req = httptest.NewRequest(http.MethodGet, "/api/v1/users/me", nil)
	req.Header.Set("Authorization", "Bearer good-token")
	rec = httptest.NewRecorder()
	srv.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("get status = %d, want 200; body=%s", rec.Code, rec.Body)
	}

	var got models.User
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.UID != "user-123" || got.Email != "test@ironvault.dev" || got.DisplayName != "Ada" {
		t.Errorf("got %+v", got)
	}
}

func TestCORSPreflight(t *testing.T) {
	req := httptest.NewRequest(http.MethodOptions, "/api/v1/users/me", nil)
	req.Header.Set("Origin", "http://localhost:5173")
	req.Header.Set("Access-Control-Request-Method", http.MethodGet)
	req.Header.Set("Access-Control-Request-Headers", "authorization")
	rec := httptest.NewRecorder()
	newTestServer().ServeHTTP(rec, req)

	if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "http://localhost:5173" {
		t.Errorf("Access-Control-Allow-Origin = %q", got)
	}
}

// TestCoachAndTraineeFlow walks through the whole feature:
// both users sign up and pick a role, the coach adds the trainee,
// the trainee sees their coach, and the coach removes them again.
func TestCoachAndTraineeFlow(t *testing.T) {
	srv := newTestServer()

	steps := []struct {
		name, method, path, token, body string
		wantStatus                      int
		wantBody                        string // optional text the response must contain
	}{
		{"coach signs up", http.MethodPost, "/api/v1/users", "coach-token", `{"displayName":"Coach Carter"}`, http.StatusCreated, `"role":""`},
		{"trainee signs up", http.MethodPost, "/api/v1/users", "trainee-token", `{"displayName":"Tina"}`, http.StatusCreated, `"email":"trainee@ironvault.dev"`},
		{"coach picks role", http.MethodPut, "/api/v1/users/me/role", "coach-token", `{"role":"coach"}`, http.StatusOK, `"role":"coach"`},
		{"trainee picks role", http.MethodPut, "/api/v1/users/me/role", "trainee-token", `{"role":"trainee"}`, http.StatusOK, `"role":"trainee"`},
		{"trainee has no coach yet", http.MethodGet, "/api/v1/trainee/coach", "trainee-token", "", http.StatusNotFound, "no coach yet"},
		{"coach asks to add trainee", http.MethodPost, "/api/v1/coach/trainees", "coach-token", `{"email":"trainee@ironvault.dev"}`, http.StatusAccepted, "they'll see your request"},
		{"not linked until they accept", http.MethodGet, "/api/v1/users/trainee-1", "coach-token", "", http.StatusNotFound, ""},
		{"trainee sees the request", http.MethodGet, "/api/v1/trainee/coach-request", "trainee-token", "", http.StatusOK, `"displayName":"Coach Carter"`},
		{"trainee accepts", http.MethodPost, "/api/v1/trainee/coach-request/accept", "trainee-token", "", http.StatusOK, `"displayName":"Coach Carter"`},
		{"coach sees trainee", http.MethodGet, "/api/v1/coach/trainees", "coach-token", "", http.StatusOK, `"displayName":"Tina"`},
		{"trainee sees coach", http.MethodGet, "/api/v1/trainee/coach", "trainee-token", "", http.StatusOK, `"displayName":"Coach Carter"`},
		{"trainee can't use coach routes", http.MethodGet, "/api/v1/coach/trainees", "trainee-token", "", http.StatusForbidden, ""},
		{"coach removes trainee", http.MethodDelete, "/api/v1/coach/trainees/trainee-1", "coach-token", "", http.StatusNoContent, ""},
		{"trainee has no coach again", http.MethodGet, "/api/v1/trainee/coach", "trainee-token", "", http.StatusNotFound, ""},
		{"trainee edits profile", http.MethodPut, "/api/v1/users/me", "trainee-token", `{"displayName":"Tina T","photoUrl":"https://firebasestorage.googleapis.com/v0/b/x/o/p.png"}`, http.StatusOK, `"photoUrl":"https://firebasestorage.googleapis.com/v0/b/x/o/p.png"`},
		{"trainee lists workout blocks", http.MethodGet, "/api/v1/trainee/workout-blocks", "trainee-token", "", http.StatusOK, "[]"},
		{"coach can't list trainee blocks", http.MethodGet, "/api/v1/trainee/workout-blocks", "coach-token", "", http.StatusForbidden, ""},
		{"unknown block is 404", http.MethodGet, "/api/v1/workout-blocks/nope", "trainee-token", "", http.StatusNotFound, ""},
	}

	for _, step := range steps {
		rec := call(t, srv, step.method, step.path, step.token, step.body)
		if rec.Code != step.wantStatus {
			t.Fatalf("%s: status = %d, want %d; body=%s", step.name, rec.Code, step.wantStatus, rec.Body)
		}
		if step.wantBody != "" && !strings.Contains(rec.Body.String(), step.wantBody) {
			t.Fatalf("%s: body %s does not contain %s", step.name, rec.Body, step.wantBody)
		}
	}
}

// TestTrainingLogFlow checks the block → week → day routes are wired up:
// upload a video, write a note, see the counts, then delete the video.
func TestTrainingLogFlow(t *testing.T) {
	workouts := store.NewMemoryWorkoutStore()
	cfg := config.Config{AllowedOrigins: []string{"http://localhost:5173"}}
	srv := New(cfg, withWorkouts(testDeps(), workouts))

	call(t, srv, http.MethodPost, "/api/v1/users", "trainee-token", `{"displayName":"Tina"}`)
	call(t, srv, http.MethodPut, "/api/v1/users/me/role", "trainee-token", `{"role":"trainee"}`)
	block := &models.WorkoutBlock{ID: "b1", TraineeID: "trainee-1", Title: "Strength", Weeks: 2, DaysPerWeek: 3, StartDate: time.Now()}
	if err := workouts.CreateWorkoutBlock(context.Background(), block); err != nil {
		t.Fatal(err)
	}

	day := "/api/v1/trainee/workout-blocks/b1/weeks/1/days/2"
	dayPage := "/api/v1/workout-blocks/b1/weeks/1/days/2"
	video := `{"title":"Bench","note":"Smooth","videoUrl":"https://firebasestorage.googleapis.com/v0/b/x/o/v.mp4","storagePath":"workout-videos/trainee-1/b1/v.mp4"}`

	rec := call(t, srv, http.MethodPost, day+"/videos", "trainee-token", video)
	if rec.Code != http.StatusCreated {
		t.Fatalf("add video: %d %s", rec.Code, rec.Body)
	}
	var created models.WorkoutVideo
	_ = json.Unmarshal(rec.Body.Bytes(), &created)

	steps := []struct {
		name, method, path, body string
		wantStatus               int
		wantBody                 string
	}{
		{"save note", http.MethodPut, day + "/summary", `{"summary":"Felt strong"}`, http.StatusOK, "Felt strong"},
		{"day page", http.MethodGet, dayPage, "", http.StatusOK, `"summary":"Felt strong"`},
		{"week page", http.MethodGet, "/api/v1/workout-blocks/b1/weeks/1", "", http.StatusOK, `{"day":2,"videoCount":1,"hasSummary":true,`},
		{"block page", http.MethodGet, "/api/v1/workout-blocks/b1", "", http.StatusOK, `"videoCount":1,"daysLogged":1`},
		{"edit video", http.MethodPut, "/api/v1/trainee/videos/" + created.ID, `{"title":"Bench 5x5","note":""}`, http.StatusOK, "Bench 5x5"},
		{"delete video", http.MethodDelete, "/api/v1/trainee/videos/" + created.ID, "", http.StatusNoContent, ""},
		{"day page after delete", http.MethodGet, dayPage, "", http.StatusOK, `"videos":[]`},
	}
	for _, step := range steps {
		rec := call(t, srv, step.method, step.path, "trainee-token", step.body)
		if rec.Code != step.wantStatus {
			t.Fatalf("%s: status = %d, want %d; body=%s", step.name, rec.Code, step.wantStatus, rec.Body)
		}
		if step.wantBody != "" && !strings.Contains(rec.Body.String(), step.wantBody) {
			t.Fatalf("%s: body %s does not contain %s", step.name, rec.Body, step.wantBody)
		}
	}
}

// TestCoachBlockFlow walks through a coach managing a trainee's training:
// add the trainee, create a block, the trainee uploads a video, the coach
// comments on it, edits the block, and finally deletes it.
func TestCoachBlockFlow(t *testing.T) {
	deleter := &files.MemoryDeleter{}
	cfg := config.Config{AllowedOrigins: []string{"http://localhost:5173"}}
	srv := New(cfg, withFiles(testDeps(), deleter))

	setup := []struct{ method, path, token, body string }{
		{http.MethodPost, "/api/v1/users", "coach-token", `{"displayName":"Coach Carter"}`},
		{http.MethodPut, "/api/v1/users/me/role", "coach-token", `{"role":"coach"}`},
		{http.MethodPost, "/api/v1/users", "trainee-token", `{"displayName":"Tina"}`},
		{http.MethodPut, "/api/v1/users/me/role", "trainee-token", `{"role":"trainee"}`},
		{http.MethodPost, "/api/v1/coach/trainees", "coach-token", `{"email":"trainee@ironvault.dev"}`},
		{http.MethodPost, "/api/v1/trainee/coach-request/accept", "trainee-token", ""},
	}
	for _, s := range setup {
		if rec := call(t, srv, s.method, s.path, s.token, s.body); rec.Code >= 300 {
			t.Fatalf("%s %s: %d %s", s.method, s.path, rec.Code, rec.Body)
		}
	}

	// The coach creates a block.
	start := time.Now().UTC().Format("2006-01-02")
	rec := call(t, srv, http.MethodPost, "/api/v1/coach/trainees/trainee-1/workout-blocks", "coach-token",
		`{"title":"Strength","startDate":"`+start+`","weeks":2,"daysPerWeek":3}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create block: %d %s", rec.Code, rec.Body)
	}
	var block models.WorkoutBlock
	_ = json.Unmarshal(rec.Body.Bytes(), &block)

	// The trainee uploads a video.
	rec = call(t, srv, http.MethodPost, "/api/v1/trainee/workout-blocks/"+block.ID+"/weeks/1/days/1/videos", "trainee-token",
		`{"title":"Squat","videoUrl":"https://firebasestorage.googleapis.com/v0/b/x/o/v.mp4","storagePath":"workout-videos/trainee-1/`+block.ID+`/v.mp4"}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("add video: %d %s", rec.Code, rec.Body)
	}
	var video models.WorkoutVideo
	_ = json.Unmarshal(rec.Body.Bytes(), &video)

	dayPage := "/api/v1/workout-blocks/" + block.ID + "/weeks/1/days/1"
	steps := []struct {
		name, method, path, token, body string
		wantStatus                      int
		wantBody                        string
	}{
		{"trainee fills in their profile", http.MethodPut, "/api/v1/users/me", "trainee-token", `{"displayName":"Tina","bio":"Powerlifter","units":"kg","bestSquat":180}`, http.StatusOK, `"bestSquat":180`},
		{"coach reads the trainee's profile", http.MethodGet, "/api/v1/users/trainee-1", "coach-token", "", http.StatusOK, `"bio":"Powerlifter"`},
		{"trainee reads the coach's profile", http.MethodGet, "/api/v1/users/coach-1", "trainee-token", "", http.StatusOK, `"displayName":"Coach Carter"`},
		{"coach sees the trainee's blocks", http.MethodGet, "/api/v1/coach/trainees/trainee-1", "coach-token", "", http.StatusOK, `"title":"Strength"`},
		{"coach opens the day", http.MethodGet, dayPage, "coach-token", "", http.StatusOK, `"title":"Squat"`},
		{"coach comments on the video", http.MethodPost, dayPage + "/comments", "coach-token", `{"videoId":"` + video.ID + `","text":"Great depth"}`, http.StatusCreated, `"authorRole":"coach"`},
		{"trainee replies", http.MethodPost, dayPage + "/comments", "trainee-token", `{"videoId":"` + video.ID + `","text":"Thanks!"}`, http.StatusCreated, `"authorRole":"trainee"`},
		{"trainee sees both comments", http.MethodGet, dayPage, "trainee-token", "", http.StatusOK, `"text":"Great depth"`},
		{"coach can't upload videos", http.MethodPost, "/api/v1/trainee/workout-blocks/" + block.ID + "/weeks/1/days/1/videos", "coach-token", `{}`, http.StatusForbidden, ""},
		{"coach edits the block", http.MethodPut, "/api/v1/coach/workout-blocks/" + block.ID, "coach-token", `{"title":"Strength 2","startDate":"` + start + `","weeks":3,"daysPerWeek":4}`, http.StatusOK, `"weeks":3`},
		{"coach deletes the block", http.MethodDelete, "/api/v1/coach/workout-blocks/" + block.ID, "coach-token", "", http.StatusNoContent, ""},
		{"the block is gone", http.MethodGet, "/api/v1/workout-blocks/" + block.ID, "trainee-token", "", http.StatusNotFound, ""},
	}
	for _, step := range steps {
		rec := call(t, srv, step.method, step.path, step.token, step.body)
		if rec.Code != step.wantStatus {
			t.Fatalf("%s: status = %d, want %d; body=%s", step.name, rec.Code, step.wantStatus, rec.Body)
		}
		if step.wantBody != "" && !strings.Contains(rec.Body.String(), step.wantBody) {
			t.Fatalf("%s: body %s does not contain %s", step.name, rec.Body, step.wantBody)
		}
	}

	if paths := deleter.Paths(); len(paths) != 1 || paths[0] != video.StoragePath {
		t.Errorf("deleted files = %v, want [%s]", paths, video.StoragePath)
	}
}

// TestProgramFlow walks through the day-by-day program: the coach plans an
// exercise, copies the week, the trainee logs their sets, and the week page
// shows planned vs done.
func TestProgramFlow(t *testing.T) {
	cfg := config.Config{AllowedOrigins: []string{"http://localhost:5173"}}
	srv := New(cfg, testDeps())

	setup := []struct{ method, path, token, body string }{
		{http.MethodPost, "/api/v1/users", "coach-token", `{"displayName":"Coach Carter"}`},
		{http.MethodPut, "/api/v1/users/me/role", "coach-token", `{"role":"coach"}`},
		{http.MethodPost, "/api/v1/users", "trainee-token", `{"displayName":"Tina"}`},
		{http.MethodPut, "/api/v1/users/me/role", "trainee-token", `{"role":"trainee"}`},
		{http.MethodPost, "/api/v1/coach/trainees", "coach-token", `{"email":"trainee@ironvault.dev"}`},
		{http.MethodPost, "/api/v1/trainee/coach-request/accept", "trainee-token", ""},
	}
	for _, s := range setup {
		if rec := call(t, srv, s.method, s.path, s.token, s.body); rec.Code >= 300 {
			t.Fatalf("%s %s: %d %s", s.method, s.path, rec.Code, rec.Body)
		}
	}

	start := time.Now().UTC().Format("2006-01-02")
	rec := call(t, srv, http.MethodPost, "/api/v1/coach/trainees/trainee-1/workout-blocks", "coach-token",
		`{"title":"Strength","startDate":"`+start+`","weeks":3,"daysPerWeek":2}`)
	var block models.WorkoutBlock
	_ = json.Unmarshal(rec.Body.Bytes(), &block)

	coachBlock := "/api/v1/coach/workout-blocks/" + block.ID
	rec = call(t, srv, http.MethodPost, coachBlock+"/weeks/1/days/1/exercises", "coach-token",
		`{"name":"Squat","sets":3,"reps":5,"load":140,"loadUnit":"kg","targetRpe":8}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("add exercise: %d %s", rec.Code, rec.Body)
	}
	var squat models.Exercise
	_ = json.Unmarshal(rec.Body.Bytes(), &squat)

	steps := []struct {
		name, method, path, token, body string
		wantStatus                      int
		wantBody                        string
	}{
		{"trainee can't plan exercises", http.MethodPost, coachBlock + "/weeks/1/days/1/exercises", "trainee-token", `{"name":"Curl","sets":3,"reps":10,"loadUnit":"kg"}`, http.StatusForbidden, ""},
		{"coach copies week 1 to weeks 2 and 3", http.MethodPost, coachBlock + "/weeks/1/copy", "coach-token", `{"toWeeks":[2,3]}`, http.StatusOK, `"copied":2`},
		{"week 3 has the squat", http.MethodGet, "/api/v1/workout-blocks/" + block.ID + "/weeks/3/days/1", "trainee-token", "", http.StatusOK, `"name":"Squat"`},
		{"trainee logs their sets", http.MethodPut, "/api/v1/trainee/exercises/" + squat.ID + "/log", "trainee-token", `{"unit":"kg","sets":[{"set":1,"weight":140,"reps":5,"rpe":8,"done":true}]}`, http.StatusOK, `"newPRs":[{"lift":"squat","weight":140`},
		{"the squat is a new best lift", http.MethodGet, "/api/v1/users/trainee-1", "trainee-token", "", http.StatusOK, `"bestSquat":140`},
		{"coach sees the lifter's progress", http.MethodGet, "/api/v1/users/trainee-1/progress", "coach-token", "", http.StatusOK, `"name":"Squat"`},
		{"trainee sees their own progress", http.MethodGet, "/api/v1/users/trainee-1/progress", "trainee-token", "", http.StatusOK, `"heaviest":140`},
		{"a coach has no progress", http.MethodGet, "/api/v1/users/coach-1/progress", "trainee-token", "", http.StatusNotFound, ""},
		{"coach can't log sets", http.MethodPut, "/api/v1/trainee/exercises/" + squat.ID + "/log", "coach-token", `{"unit":"kg","sets":[]}`, http.StatusForbidden, ""},
		{"week page shows planned vs done", http.MethodGet, "/api/v1/workout-blocks/" + block.ID + "/weeks/1", "coach-token", "", http.StatusOK, `"exercisesPlanned":1,"exercisesDone":1`},
		{"block page counts every week", http.MethodGet, "/api/v1/workout-blocks/" + block.ID, "coach-token", "", http.StatusOK, `"exercisesPlanned":1,"exercisesDone":0`},
		{"coach deletes the exercise", http.MethodDelete, "/api/v1/coach/exercises/" + squat.ID, "coach-token", "", http.StatusNoContent, ""},
		{"week 1 day 1 is empty again", http.MethodGet, "/api/v1/workout-blocks/" + block.ID + "/weeks/1/days/1", "trainee-token", "", http.StatusOK, `"exercises":[]`},
	}
	for _, step := range steps {
		rec := call(t, srv, step.method, step.path, step.token, step.body)
		if rec.Code != step.wantStatus {
			t.Fatalf("%s: status = %d, want %d; body=%s", step.name, rec.Code, step.wantStatus, rec.Body)
		}
		if step.wantBody != "" && !strings.Contains(rec.Body.String(), step.wantBody) {
			t.Fatalf("%s: body %s does not contain %s", step.name, rec.Body, step.wantBody)
		}
	}
}

// TestInviteFlow: a coach makes an invite link, a brand-new user signs up,
// accepts it, and shows up in the coach's lifters.
func TestInviteFlow(t *testing.T) {
	srv := newTestServer()

	// The coach makes their profile and an invite.
	call(t, srv, http.MethodPost, "/api/v1/users", "coach-token", `{"displayName":"Coach Carter"}`)
	call(t, srv, http.MethodPut, "/api/v1/users/me/role", "coach-token", `{"role":"coach"}`)
	rec := call(t, srv, http.MethodPost, "/api/v1/coach/invites", "coach-token", "")
	if rec.Code != http.StatusCreated {
		t.Fatalf("create invite: %d %s", rec.Code, rec.Body)
	}
	var invite models.Invite
	_ = json.Unmarshal(rec.Body.Bytes(), &invite)

	// Anyone can look the invite up, without signing in.
	rec = call(t, srv, http.MethodGet, "/api/v1/invites/"+invite.Code, "", "")
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"status":"valid"`) {
		t.Fatalf("lookup: %d %s", rec.Code, rec.Body)
	}

	// Accepting needs a sign-in.
	rec = call(t, srv, http.MethodPost, "/api/v1/invites/"+invite.Code+"/accept", "", "")
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("accept signed out: %d", rec.Code)
	}

	// A new user signs up and accepts.
	call(t, srv, http.MethodPost, "/api/v1/users", "trainee-token", `{"displayName":"Tina"}`)
	rec = call(t, srv, http.MethodPost, "/api/v1/invites/"+invite.Code+"/accept", "trainee-token", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("accept: %d %s", rec.Code, rec.Body)
	}

	rec = call(t, srv, http.MethodGet, "/api/v1/coach/trainees", "coach-token", "")
	if !strings.Contains(rec.Body.String(), `"uid":"trainee-1"`) {
		t.Errorf("trainee not in coach's list: %s", rec.Body)
	}
	rec = call(t, srv, http.MethodGet, "/api/v1/invites/"+invite.Code, "", "")
	if !strings.Contains(rec.Body.String(), `"status":"used"`) {
		t.Errorf("invite not used: %s", rec.Body)
	}
}

// TestDeleteAccountFlow: deleting your account removes your profile and login.
func TestDeleteAccountFlow(t *testing.T) {
	deps := testDeps()
	srv := New(config.Config{}, deps)
	call(t, srv, http.MethodPost, "/api/v1/users", "trainee-token", `{"displayName":"Tina"}`)

	rec := call(t, srv, http.MethodDelete, "/api/v1/users/me", "trainee-token", "")
	if rec.Code != http.StatusNoContent {
		t.Fatalf("delete: %d %s", rec.Code, rec.Body)
	}
	rec = call(t, srv, http.MethodGet, "/api/v1/users/me", "trainee-token", "")
	if rec.Code != http.StatusNotFound {
		t.Errorf("profile after delete: %d", rec.Code)
	}
	if uids := deps.Accounts.(*auth.MemoryAccountDeleter).UIDs(); len(uids) != 1 || uids[0] != "trainee-1" {
		t.Errorf("logins deleted = %v", uids)
	}
}

// TestBodyLimit: the API refuses bodies over MaxBodySize.
func TestBodyLimit(t *testing.T) {
	srv := newTestServer()
	big := `{"displayName":"` + strings.Repeat("a", 2<<20) + `"}` // about 2 MB
	rec := call(t, srv, http.MethodPost, "/api/v1/users", "trainee-token", big)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Errorf("status = %d, want 413", rec.Code)
	}
}

// TestInviteLookupRateLimit: guessing invite codes gets slowed down.
func TestInviteLookupRateLimit(t *testing.T) {
	deps := testDeps()
	deps.Limits = Limits{PerSecond: 100, Burst: 100, InvitePerSecond: 0.01, InviteBurst: 3}
	srv := New(config.Config{}, deps)

	for i := range 3 {
		if rec := call(t, srv, http.MethodGet, "/api/v1/invites/guess", "", ""); rec.Code != http.StatusNotFound {
			t.Fatalf("request %d: status = %d, want 404", i+1, rec.Code)
		}
	}
	rec := call(t, srv, http.MethodGet, "/api/v1/invites/guess", "", "")
	if rec.Code != http.StatusTooManyRequests {
		t.Errorf("status = %d, want 429", rec.Code)
	}
	// Other routes still work: only the invite lookup is this strict.
	if rec := call(t, srv, http.MethodGet, "/api/v1/health", "", ""); rec.Code != http.StatusOK {
		t.Errorf("health status = %d", rec.Code)
	}
}

// TestGeneralRateLimit: every API route has a (looser) limit per IP.
func TestGeneralRateLimit(t *testing.T) {
	deps := testDeps()
	deps.Limits = Limits{PerSecond: 0.01, Burst: 2, InvitePerSecond: 100, InviteBurst: 100}
	srv := New(config.Config{}, deps)

	call(t, srv, http.MethodGet, "/api/v1/health", "", "")
	call(t, srv, http.MethodGet, "/api/v1/health", "", "")
	if rec := call(t, srv, http.MethodGet, "/api/v1/health", "", ""); rec.Code != http.StatusTooManyRequests {
		t.Errorf("status = %d, want 429", rec.Code)
	}
	// /healthz is outside /api/v1, so Cloud Run's health checks never get limited.
	if rec := call(t, srv, http.MethodGet, "/healthz", "", ""); rec.Code != http.StatusOK {
		t.Errorf("healthz status = %d", rec.Code)
	}
}
