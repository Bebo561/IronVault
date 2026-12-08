package handlers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// newContext builds an Echo request context that looks like it already
// passed auth.Middleware, so we can test the handlers on their own.
func newContext(method, body string, user *auth.User) (echo.Context, *httptest.ResponseRecorder) {
	e := echo.New()
	req := httptest.NewRequest(method, "/", strings.NewReader(body))
	req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	rec := httptest.NewRecorder()
	c := e.NewContext(req, rec)
	if user != nil {
		auth.SetUser(c, user)
	}
	return c, rec
}

var testUser = &auth.User{UID: "user-123", Email: "ada@ironvault.dev"}

func TestCreateUser(t *testing.T) {
	h := NewUserHandler(store.NewMemoryUserStore())
	c, rec := newContext(http.MethodPost, `{"displayName":"  Ada  "}`, testUser)

	if err := h.CreateUser(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201", rec.Code)
	}

	var got models.User
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.UID != "user-123" || got.Email != "ada@ironvault.dev" || got.DisplayName != "Ada" {
		t.Errorf("got %+v", got)
	}
	if got.CreatedAt.IsZero() {
		t.Error("CreatedAt should be set")
	}
}

func TestCreateUserTwiceReturnsExisting(t *testing.T) {
	h := NewUserHandler(store.NewMemoryUserStore())

	c, _ := newContext(http.MethodPost, `{"displayName":"Ada"}`, testUser)
	if err := h.CreateUser(c); err != nil {
		t.Fatal(err)
	}

	c, rec := newContext(http.MethodPost, `{"displayName":"Someone Else"}`, testUser)
	if err := h.CreateUser(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), `"displayName":"Ada"`) {
		t.Errorf("expected the original profile, got %s", rec.Body)
	}
}

func TestCreateUserUsesProviderNameWhenBlank(t *testing.T) {
	h := NewUserHandler(store.NewMemoryUserStore())
	googleUser := &auth.User{UID: "g-1", Email: "g@ironvault.dev", Name: "Grace Hopper"}
	c, rec := newContext(http.MethodPost, `{}`, googleUser)

	if err := h.CreateUser(c); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(rec.Body.String(), `"displayName":"Grace Hopper"`) {
		t.Errorf("got %s", rec.Body)
	}
}

func TestCreateUserValidation(t *testing.T) {
	tests := []struct {
		name string
		body string
	}{
		{"missing name", `{"displayName":"   "}`},
		{"name too long", `{"displayName":"` + strings.Repeat("a", 51) + `"}`},
		{"bad json", `{not json`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			h := NewUserHandler(store.NewMemoryUserStore())
			c, _ := newContext(http.MethodPost, tt.body, testUser)

			err := h.CreateUser(c)
			httpErr, ok := err.(*echo.HTTPError)
			if !ok || httpErr.Code != http.StatusBadRequest {
				t.Errorf("err = %v, want 400", err)
			}
		})
	}
}

func TestGetMeNotFound(t *testing.T) {
	h := NewUserHandler(store.NewMemoryUserStore())
	c, _ := newContext(http.MethodGet, "", testUser)

	err := h.GetMe(c)
	httpErr, ok := err.(*echo.HTTPError)
	if !ok || httpErr.Code != http.StatusNotFound {
		t.Errorf("err = %v, want 404", err)
	}
}

func TestHandlersRequireAuth(t *testing.T) {
	h := NewUserHandler(store.NewMemoryUserStore())

	c, _ := newContext(http.MethodPost, `{"displayName":"Ada"}`, nil)
	if httpErr, ok := h.CreateUser(c).(*echo.HTTPError); !ok || httpErr.Code != http.StatusUnauthorized {
		t.Error("CreateUser should return 401 without a user")
	}

	c, _ = newContext(http.MethodGet, "", nil)
	if httpErr, ok := h.GetMe(c).(*echo.HTTPError); !ok || httpErr.Code != http.StatusUnauthorized {
		t.Error("GetMe should return 401 without a user")
	}
}

func TestSetRole(t *testing.T) {
	s := store.NewMemoryUserStore()
	seedUser(t, s, models.User{UID: testUser.UID, Email: testUser.Email, DisplayName: "Ada"})
	h := NewUserHandler(s)

	c, rec := newContext(http.MethodPut, `{"role":"coach"}`, testUser)
	if err := h.SetRole(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"role":"coach"`) {
		t.Fatalf("status = %d, body = %s", rec.Code, rec.Body)
	}

	saved, _ := s.GetUser(c.Request().Context(), testUser.UID)
	if saved.Role != models.RoleCoach {
		t.Errorf("saved role = %q, want coach", saved.Role)
	}
}

func TestSetRoleErrors(t *testing.T) {
	tests := []struct {
		name         string
		existingRole string
		body         string
		wantStatus   int
	}{
		{"invalid role", "", `{"role":"admin"}`, http.StatusBadRequest},
		{"missing role", "", `{}`, http.StatusBadRequest},
		{"role already chosen", models.RoleTrainee, `{"role":"coach"}`, http.StatusConflict},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := store.NewMemoryUserStore()
			seedUser(t, s, models.User{UID: testUser.UID, Email: testUser.Email, Role: tt.existingRole})
			c, _ := newContext(http.MethodPut, tt.body, testUser)

			expectHTTPError(t, NewUserHandler(s).SetRole(c), tt.wantStatus)
		})
	}
}

func TestSetRoleWithoutProfile(t *testing.T) {
	c, _ := newContext(http.MethodPut, `{"role":"coach"}`, testUser)
	expectHTTPError(t, NewUserHandler(store.NewMemoryUserStore()).SetRole(c), http.StatusNotFound)
}

func TestUpdateMe(t *testing.T) {
	const photo = "https://firebasestorage.googleapis.com/v0/b/demo/o/profile-photos%2Fuser-123?alt=media"

	s := store.NewMemoryUserStore()
	seedUser(t, s, models.User{UID: testUser.UID, Email: testUser.Email, DisplayName: "Ada", Role: models.RoleTrainee})
	h := NewUserHandler(s)

	c, rec := newContext(http.MethodPut, `{"displayName":" Ada Lovelace ","photoUrl":"`+photo+`"}`, testUser)
	if err := h.UpdateMe(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}

	saved, _ := s.GetUser(c.Request().Context(), testUser.UID)
	if saved.DisplayName != "Ada Lovelace" || saved.PhotoURL != photo {
		t.Errorf("saved %+v", saved)
	}
	if saved.Role != models.RoleTrainee {
		t.Errorf("role should be unchanged, got %q", saved.Role)
	}

	// Sending an empty photoUrl removes the photo.
	c, _ = newContext(http.MethodPut, `{"displayName":"Ada Lovelace","photoUrl":""}`, testUser)
	if err := h.UpdateMe(c); err != nil {
		t.Fatal(err)
	}
	saved, _ = s.GetUser(c.Request().Context(), testUser.UID)
	if saved.PhotoURL != "" {
		t.Errorf("PhotoURL = %q, want empty", saved.PhotoURL)
	}
}

func TestUpdateMeValidation(t *testing.T) {
	tests := []struct {
		name string
		body string
	}{
		{"empty name", `{"displayName":"  "}`},
		{"name too long", `{"displayName":"` + strings.Repeat("a", 51) + `"}`},
		{"photo from another website", `{"displayName":"Ada","photoUrl":"https://evil.example.com/me.png"}`},
		{"bad json", `{nope`},
		{"bio too long", `{"displayName":"Ada","bio":"` + strings.Repeat("é", 501) + `"}`},
		{"unknown units", `{"displayName":"Ada","units":"stone"}`},
		{"weight class too long", `{"displayName":"Ada","weightClass":"` + strings.Repeat("a", 21) + `"}`},
		{"negative height", `{"displayName":"Ada","height":-1}`},
		{"height too big", `{"displayName":"Ada","height":301}`},
		{"body weight too big", `{"displayName":"Ada","bodyWeight":1501}`},
		{"negative squat", `{"displayName":"Ada","bestSquat":-5}`},
		{"deadlift too big", `{"displayName":"Ada","bestDeadlift":2000}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := store.NewMemoryUserStore()
			seedUser(t, s, models.User{UID: testUser.UID, Email: testUser.Email, DisplayName: "Ada", Role: models.RoleTrainee})
			c, _ := newContext(http.MethodPut, tt.body, testUser)

			expectHTTPError(t, NewUserHandler(s).UpdateMe(c), http.StatusBadRequest)
		})
	}
}

func TestUpdateMeCoachValidation(t *testing.T) {
	tests := []struct{ name, body string }{
		{"location too long", `{"displayName":"Coach","location":"` + strings.Repeat("a", 101) + `"}`},
		{"certifications too long", `{"displayName":"Coach","certifications":"` + strings.Repeat("a", 301) + `"}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := store.NewMemoryUserStore()
			seedUser(t, s, models.User{UID: testUser.UID, Email: testUser.Email, DisplayName: "Coach", Role: models.RoleCoach})
			c, _ := newContext(http.MethodPut, tt.body, testUser)
			expectHTTPError(t, NewUserHandler(s).UpdateMe(c), http.StatusBadRequest)
		})
	}
}

// fullProfileBody has every field filled in, for both roles.
const fullProfileBody = `{
	"displayName": "Ada", "photoUrl": "", "bio": "  Lifting since 2019  ",
	"location": " Austin, TX ", "certifications": " NSCA-CSCS ",
	"units": "lb", "height": 66, "bodyWeight": 181.5, "weightClass": " 181 lb ",
	"bestSquat": 405, "bestBench": 275, "bestDeadlift": 500
}`

func TestUpdateMeTraineeDetails(t *testing.T) {
	s := store.NewMemoryUserStore()
	seedUser(t, s, models.User{UID: testUser.UID, Email: testUser.Email, DisplayName: "Ada", Role: models.RoleTrainee})

	c, _ := newContext(http.MethodPut, fullProfileBody, testUser)
	if err := NewUserHandler(s).UpdateMe(c); err != nil {
		t.Fatal(err)
	}

	saved, _ := s.GetUser(c.Request().Context(), testUser.UID)
	want := models.ProfileStats{Units: "lb", Height: 66, BodyWeight: 181.5, WeightClass: "181 lb", BestSquat: 405, BestBench: 275, BestDeadlift: 500}
	if saved.ProfileStats != want {
		t.Errorf("stats = %+v, want %+v", saved.ProfileStats, want)
	}
	if saved.Bio != "Lifting since 2019" {
		t.Errorf("bio = %q", saved.Bio)
	}
	// Coach-only fields are not saved for a trainee.
	if saved.Location != "" || saved.Certifications != "" {
		t.Errorf("trainee got coach fields: %+v", saved)
	}
}

func TestUpdateMeCoachDetails(t *testing.T) {
	s := store.NewMemoryUserStore()
	seedUser(t, s, models.User{UID: testUser.UID, Email: testUser.Email, DisplayName: "Ada", Role: models.RoleCoach})

	c, rec := newContext(http.MethodPut, fullProfileBody, testUser)
	if err := NewUserHandler(s).UpdateMe(c); err != nil {
		t.Fatal(err)
	}

	saved, _ := s.GetUser(c.Request().Context(), testUser.UID)
	if saved.Location != "Austin, TX" || saved.Certifications != "NSCA-CSCS" || saved.Bio != "Lifting since 2019" {
		t.Errorf("saved %+v", saved)
	}
	// Trainee-only stats are not saved for a coach, and not sent back either.
	if saved.ProfileStats != (models.ProfileStats{}) {
		t.Errorf("coach got stats: %+v", saved.ProfileStats)
	}
	if strings.Contains(rec.Body.String(), "bestSquat") {
		t.Errorf("response should leave out empty stats: %s", rec.Body)
	}
}

func TestGetUserVisibility(t *testing.T) {
	linkedTrainee := traineeUser
	linkedTrainee.CoachID = coachUser.UID
	linkedTrainee.Bio = "Hi coach"

	tests := []struct {
		name       string
		caller     *auth.User
		uid        string
		wantStatus int
	}{
		{"yourself", traineeAuth, traineeUser.UID, http.StatusOK},
		{"coach sees their trainee", coachAuth, traineeUser.UID, http.StatusOK},
		{"trainee sees their coach", traineeAuth, coachUser.UID, http.StatusOK},
		{"another coach", &auth.User{UID: otherCoach.UID}, traineeUser.UID, http.StatusNotFound},
		{"trainee can't see another coach", traineeAuth, otherCoach.UID, http.StatusNotFound},
		{"another trainee", &auth.User{UID: otherTrainee.UID}, traineeUser.UID, http.StatusNotFound},
		{"unknown user", coachAuth, "nobody", http.StatusNotFound},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := store.NewMemoryUserStore()
			seedUser(t, s, coachUser)
			seedUser(t, s, otherCoach)
			seedUser(t, s, linkedTrainee)
			seedUser(t, s, otherTrainee)

			c, rec := newContext(http.MethodGet, "", tt.caller)
			c.SetParamNames("uid")
			c.SetParamValues(tt.uid)
			err := NewUserHandler(s).GetUser(c)

			if tt.wantStatus != http.StatusOK {
				expectHTTPError(t, err, tt.wantStatus)
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if got := decode[models.User](t, rec); got.UID != tt.uid {
				t.Errorf("got %+v", got)
			}
		})
	}
}
