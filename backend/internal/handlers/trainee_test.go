package handlers

import (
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
