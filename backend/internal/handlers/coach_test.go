package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// newCoachTestStore returns a store with a coach, another coach, a trainee
// and a user who hasn't picked a role.
func newCoachTestStore(t *testing.T) *store.MemoryUserStore {
	s := store.NewMemoryUserStore()
	seedUser(t, s, coachUser)
	seedUser(t, s, otherCoach)
	seedUser(t, s, traineeUser)
	seedUser(t, s, noRoleUser)
	return s
}

func TestAddTraineeSendsRequest(t *testing.T) {
	s := newCoachTestStore(t)
	h := NewCoachHandler(s)

	// Email with different case and spaces should still match.
	c, rec := newContext(http.MethodPost, `{"email":"  Trainee@IronVault.dev "}`, coachAuth)
	if err := h.AddTrainee(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusAccepted {
		t.Fatalf("status = %d, want 202", rec.Code)
	}

	// The lifter isn't linked until they accept.
	saved, _ := s.GetUser(context.Background(), traineeUser.UID)
	if saved.CoachID != "" || saved.PendingCoachID != coachUser.UID {
		t.Errorf("CoachID = %q, PendingCoachID = %q", saved.CoachID, saved.PendingCoachID)
	}
}

// TestAddTraineeDoesNotRevealAccounts: unknown emails, coaches, people with
// no role and lifters with another coach all get the same answer, and
// nobody is changed.
func TestAddTraineeDoesNotRevealAccounts(t *testing.T) {
	var answers []string
	for _, email := range []string{"nobody@ironvault.dev", "other@ironvault.dev", "new@ironvault.dev", "trainee@ironvault.dev"} {
		s := newCoachTestStore(t)
		withCoach := traineeUser
		withCoach.CoachID = otherCoach.UID
		_ = s.UpdateUser(context.Background(), &withCoach)

		c, rec := newContext(http.MethodPost, `{"email":"`+email+`"}`, coachAuth)
		if err := NewCoachHandler(s).AddTrainee(c); err != nil {
			t.Fatalf("%s: %v", email, err)
		}
		if rec.Code != http.StatusAccepted {
			t.Errorf("%s: status = %d, want 202", email, rec.Code)
		}
		var resp models.AddTraineeResponse
		_ = json.Unmarshal(rec.Body.Bytes(), &resp)
		answers = append(answers, strings.Replace(resp.Message, email, "EMAIL", 1))

		for _, uid := range []string{otherCoach.UID, noRoleUser.UID, traineeUser.UID} {
			u, _ := s.GetUser(context.Background(), uid)
			if u.PendingCoachID != "" {
				t.Errorf("%s: %s got a request", email, uid)
			}
		}
	}
	for _, a := range answers[1:] {
		if a != answers[0] {
			t.Errorf("answers differ: %q vs %q", a, answers[0])
		}
	}
}

func TestAddTraineeErrors(t *testing.T) {
	s := newCoachTestStore(t)
	c, _ := newContext(http.MethodPost, `{"email":""}`, coachAuth)
	expectHTTPError(t, NewCoachHandler(s).AddTrainee(c), http.StatusBadRequest)

	// Your own lifter: you already know about them, so saying so is fine.
	u := traineeUser
	u.CoachID = coachUser.UID
	_ = s.UpdateUser(context.Background(), &u)
	c, _ = newContext(http.MethodPost, `{"email":"trainee@ironvault.dev"}`, coachAuth)
	expectHTTPError(t, NewCoachHandler(s).AddTrainee(c), http.StatusConflict)
}

func TestCoachRoutesRejectTrainees(t *testing.T) {
	h := NewCoachHandler(newCoachTestStore(t))

	c, _ := newContext(http.MethodGet, "", traineeAuth)
	expectHTTPError(t, h.ListTrainees(c), http.StatusForbidden)

	c, _ = newContext(http.MethodPost, `{"email":"trainee@ironvault.dev"}`, traineeAuth)
	expectHTTPError(t, h.AddTrainee(c), http.StatusForbidden)

	c, _ = newContext(http.MethodDelete, "", traineeAuth)
	expectHTTPError(t, h.RemoveTrainee(c), http.StatusForbidden)
}

func TestListTrainees(t *testing.T) {
	s := newCoachTestStore(t)
	// Two trainees for our coach (added out of order) and one for another coach.
	seedUser(t, s, models.User{UID: "t-z", Email: "z@ironvault.dev", DisplayName: "Zoe", Role: models.RoleTrainee, CoachID: coachUser.UID})
	seedUser(t, s, models.User{UID: "t-a", Email: "a@ironvault.dev", DisplayName: "Adam", Role: models.RoleTrainee, CoachID: coachUser.UID})
	seedUser(t, s, models.User{UID: "t-x", Email: "x@ironvault.dev", DisplayName: "Xena", Role: models.RoleTrainee, CoachID: otherCoach.UID})

	c, rec := newContext(http.MethodGet, "", coachAuth)
	if err := NewCoachHandler(s).ListTrainees(c); err != nil {
		t.Fatal(err)
	}

	var got []models.User
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[0].DisplayName != "Adam" || got[1].DisplayName != "Zoe" {
		t.Errorf("got %+v, want Adam then Zoe", got)
	}
}

func TestListTraineesEmpty(t *testing.T) {
	c, rec := newContext(http.MethodGet, "", coachAuth)
	if err := NewCoachHandler(newCoachTestStore(t)).ListTrainees(c); err != nil {
		t.Fatal(err)
	}
	// Should be an empty JSON list, not null, so the frontend can loop over it.
	if body := rec.Body.String(); body != "[]\n" {
		t.Errorf("body = %q, want []", body)
	}
}

func TestRemoveTrainee(t *testing.T) {
	s := newCoachTestStore(t)
	u := traineeUser
	u.CoachID = coachUser.UID
	_ = s.UpdateUser(context.Background(), &u)

	c, rec := newContext(http.MethodDelete, "", coachAuth)
	c.SetParamNames("uid")
	c.SetParamValues(traineeUser.UID)
	if err := NewCoachHandler(s).RemoveTrainee(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204", rec.Code)
	}

	saved, _ := s.GetUser(context.Background(), traineeUser.UID)
	if saved.CoachID != "" {
		t.Errorf("CoachID = %q, want empty", saved.CoachID)
	}
}

func TestRemoveTraineeNotYours(t *testing.T) {
	s := newCoachTestStore(t)
	u := traineeUser
	u.CoachID = otherCoach.UID
	_ = s.UpdateUser(context.Background(), &u)

	for _, uid := range []string{traineeUser.UID, "does-not-exist"} {
		c, _ := newContext(http.MethodDelete, "", coachAuth)
		c.SetParamNames("uid")
		c.SetParamValues(uid)
		expectHTTPError(t, NewCoachHandler(s).RemoveTrainee(c), http.StatusNotFound)
	}

	// The other coach's link must be untouched.
	saved, _ := s.GetUser(context.Background(), traineeUser.UID)
	if saved.CoachID != otherCoach.UID {
		t.Errorf("CoachID = %q, want %q", saved.CoachID, otherCoach.UID)
	}
}
