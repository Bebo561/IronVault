package handlers

import (
	"context"
	"net/http"
	"strings"
	"testing"

	"github.com/bebo561/ironvault/backend/internal/store"
)

func TestGetCoach(t *testing.T) {
	s := store.NewMemoryUserStore()
	seedUser(t, s, coachUser)
	trainee := traineeUser
	trainee.CoachID = coachUser.UID
	seedUser(t, s, trainee)

	c, rec := newContext(http.MethodGet, "", traineeAuth)
	if err := NewTraineeHandler(s).GetCoach(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"displayName":"Coach Carter"`) {
		t.Errorf("status = %d, body = %s", rec.Code, rec.Body)
	}
}

func TestGetCoachNoCoachYet(t *testing.T) {
	s := store.NewMemoryUserStore()
	seedUser(t, s, traineeUser)

	c, _ := newContext(http.MethodGet, "", traineeAuth)
	expectHTTPError(t, NewTraineeHandler(s).GetCoach(c), http.StatusNotFound)
}

func TestGetCoachRejectsCoaches(t *testing.T) {
	s := store.NewMemoryUserStore()
	seedUser(t, s, coachUser)

	c, _ := newContext(http.MethodGet, "", coachAuth)
	expectHTTPError(t, NewTraineeHandler(s).GetCoach(c), http.StatusForbidden)
}

// newRequestStore seeds a coach and a lifter that coach asked to add.
func newRequestStore(t *testing.T) *store.MemoryUserStore {
	t.Helper()
	s := store.NewMemoryUserStore()
	seedUser(t, s, coachUser)
	seedUser(t, s, otherCoach)
	trainee := traineeUser
	trainee.PendingCoachID = coachUser.UID
	seedUser(t, s, trainee)
	return s
}

func TestCoachRequestAccept(t *testing.T) {
	s := newRequestStore(t)
	h := NewTraineeHandler(s)

	c, rec := newContext(http.MethodGet, "", traineeAuth)
	if err := h.GetCoachRequest(c); err != nil {
		t.Fatal(err)
	}
	// Only the coach's name and photo, not their email.
	body := rec.Body.String()
	if !strings.Contains(body, `"displayName":"Coach Carter"`) || strings.Contains(body, coachUser.Email) {
		t.Errorf("body = %s", body)
	}

	c, _ = newContext(http.MethodPost, "", traineeAuth)
	if err := h.AcceptCoachRequest(c); err != nil {
		t.Fatal(err)
	}
	saved, _ := s.GetUser(context.Background(), traineeUser.UID)
	if saved.CoachID != coachUser.UID || saved.PendingCoachID != "" {
		t.Errorf("saved = %+v", saved)
	}

	// The request is used up.
	c, _ = newContext(http.MethodGet, "", traineeAuth)
	expectHTTPError(t, h.GetCoachRequest(c), http.StatusNotFound)
}

func TestCoachRequestDecline(t *testing.T) {
	s := newRequestStore(t)
	h := NewTraineeHandler(s)

	c, rec := newContext(http.MethodDelete, "", traineeAuth)
	if err := h.DeclineCoachRequest(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusNoContent {
		t.Errorf("status = %d", rec.Code)
	}
	saved, _ := s.GetUser(context.Background(), traineeUser.UID)
	if saved.CoachID != "" || saved.PendingCoachID != "" {
		t.Errorf("saved = %+v", saved)
	}
	c, _ = newContext(http.MethodPost, "", traineeAuth)
	expectHTTPError(t, h.AcceptCoachRequest(c), http.StatusNotFound)
}

func TestCoachRequestRefusals(t *testing.T) {
	// Already has a coach.
	s := newRequestStore(t)
	u, _ := s.GetUser(context.Background(), traineeUser.UID)
	u.CoachID = otherCoach.UID
	_ = s.UpdateUser(context.Background(), u)
	c, _ := newContext(http.MethodPost, "", traineeAuth)
	expectHTTPError(t, NewTraineeHandler(s).AcceptCoachRequest(c), http.StatusConflict)

	// The coach deleted their account.
	s = newRequestStore(t)
	_ = s.DeleteUser(context.Background(), coachUser.UID)
	c, _ = newContext(http.MethodPost, "", traineeAuth)
	expectHTTPError(t, NewTraineeHandler(s).AcceptCoachRequest(c), http.StatusNotFound)

	// Coaches can't use these routes.
	s = newRequestStore(t)
	c, _ = newContext(http.MethodPost, "", coachAuth)
	expectHTTPError(t, NewTraineeHandler(s).AcceptCoachRequest(c), http.StatusForbidden)
}
