package handlers

import (
	"context"
	"errors"
	"testing"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// seedUser saves a user in the store before a test runs.
func seedUser(t *testing.T, s store.UserStore, u models.User) {
	t.Helper()
	if err := s.CreateUser(context.Background(), &u); err != nil {
		t.Fatal(err)
	}
}

// expectHTTPError fails the test unless err is an echo.HTTPError with the given status code.
func expectHTTPError(t *testing.T, err error, wantStatus int) {
	t.Helper()
	var httpErr *echo.HTTPError
	if !errors.As(err, &httpErr) || httpErr.Code != wantStatus {
		t.Errorf("err = %v, want HTTP %d", err, wantStatus)
	}
}

// Test users for the coach and trainee tests.
var (
	coachAuth   = &auth.User{UID: "coach-1", Email: "coach@ironvault.dev"}
	traineeAuth = &auth.User{UID: "trainee-1", Email: "trainee@ironvault.dev"}

	coachUser   = models.User{UID: "coach-1", Email: "coach@ironvault.dev", DisplayName: "Coach Carter", Role: models.RoleCoach}
	otherCoach  = models.User{UID: "coach-2", Email: "other@ironvault.dev", DisplayName: "Other Coach", Role: models.RoleCoach}
	traineeUser = models.User{UID: "trainee-1", Email: "trainee@ironvault.dev", DisplayName: "Tina Trainee", Role: models.RoleTrainee}
	noRoleUser  = models.User{UID: "new-1", Email: "new@ironvault.dev", DisplayName: "New Person"}
)
