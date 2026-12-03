package server

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	fbauth "firebase.google.com/go/v4/auth"

	"github.com/bebo561/ironvault/backend/internal/config"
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

func newTestServer() http.Handler {
	cfg := config.Config{AllowedOrigins: []string{"http://localhost:5173"}}
	return New(cfg, fakeVerifier{}, store.NewMemoryUserStore(), store.NewMemoryWorkoutStore())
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
		{"coach adds trainee", http.MethodPost, "/api/v1/coach/trainees", "coach-token", `{"email":"trainee@ironvault.dev"}`, http.StatusCreated, `"coachId":"coach-1"`},
		{"coach sees trainee", http.MethodGet, "/api/v1/coach/trainees", "coach-token", "", http.StatusOK, `"displayName":"Tina"`},
		{"trainee sees coach", http.MethodGet, "/api/v1/trainee/coach", "trainee-token", "", http.StatusOK, `"displayName":"Coach Carter"`},
		{"trainee can't use coach routes", http.MethodGet, "/api/v1/coach/trainees", "trainee-token", "", http.StatusForbidden, ""},
		{"coach removes trainee", http.MethodDelete, "/api/v1/coach/trainees/trainee-1", "coach-token", "", http.StatusNoContent, ""},
		{"trainee has no coach again", http.MethodGet, "/api/v1/trainee/coach", "trainee-token", "", http.StatusNotFound, ""},
		{"trainee edits profile", http.MethodPut, "/api/v1/users/me", "trainee-token", `{"displayName":"Tina T","photoUrl":"https://firebasestorage.googleapis.com/v0/b/x/o/p.png"}`, http.StatusOK, `"photoUrl":"https://firebasestorage.googleapis.com/v0/b/x/o/p.png"`},
		{"trainee lists workout blocks", http.MethodGet, "/api/v1/trainee/workout-blocks", "trainee-token", "", http.StatusOK, "[]"},
		{"coach can't list trainee blocks", http.MethodGet, "/api/v1/trainee/workout-blocks", "coach-token", "", http.StatusForbidden, ""},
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
