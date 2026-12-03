package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// newWorkoutHandler returns a handler whose stores contain our test users.
func newWorkoutHandler(t *testing.T) (*WorkoutHandler, *store.MemoryWorkoutStore) {
	users := store.NewMemoryUserStore()
	seedUser(t, users, coachUser)
	seedUser(t, users, traineeUser)
	workouts := store.NewMemoryWorkoutStore()
	return NewWorkoutHandler(users, workouts), workouts
}

func addBlock(t *testing.T, s store.WorkoutStore, b models.WorkoutBlock) {
	t.Helper()
	if err := s.CreateWorkoutBlock(context.Background(), &b); err != nil {
		t.Fatal(err)
	}
}

func TestListMyWorkoutBlocks(t *testing.T) {
	h, workouts := newWorkoutHandler(t)
	now := time.Now()

	addBlock(t, workouts, models.WorkoutBlock{TraineeID: traineeUser.UID, Title: "Old", Weeks: 4, StartDate: now.AddDate(0, 0, -60)})
	addBlock(t, workouts, models.WorkoutBlock{TraineeID: traineeUser.UID, Title: "Next", Weeks: 4, StartDate: now.AddDate(0, 0, 10)})
	addBlock(t, workouts, models.WorkoutBlock{TraineeID: traineeUser.UID, Title: "Current", Weeks: 4, StartDate: now.AddDate(0, 0, -3)})
	addBlock(t, workouts, models.WorkoutBlock{TraineeID: "someone-else", Title: "Not mine", Weeks: 4, StartDate: now})

	c, rec := newContext(http.MethodGet, "", traineeAuth)
	if err := h.ListMyWorkoutBlocks(c); err != nil {
		t.Fatal(err)
	}

	var got []models.WorkoutBlock
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}

	// Newest start date first, only this trainee's blocks, with status filled in.
	want := []struct{ title, status string }{
		{"Next", models.StatusUpcoming},
		{"Current", models.StatusActive},
		{"Old", models.StatusCompleted},
	}
	if len(got) != len(want) {
		t.Fatalf("got %d blocks, want %d: %+v", len(got), len(want), got)
	}
	for i, w := range want {
		if got[i].Title != w.title || got[i].Status != w.status {
			t.Errorf("block %d = %q/%q, want %q/%q", i, got[i].Title, got[i].Status, w.title, w.status)
		}
	}
}

func TestListMyWorkoutBlocksEmpty(t *testing.T) {
	h, _ := newWorkoutHandler(t)

	c, rec := newContext(http.MethodGet, "", traineeAuth)
	if err := h.ListMyWorkoutBlocks(c); err != nil {
		t.Fatal(err)
	}
	if body := rec.Body.String(); body != "[]\n" {
		t.Errorf("body = %q, want []", body)
	}
}

func TestListMyWorkoutBlocksRejectsCoaches(t *testing.T) {
	h, _ := newWorkoutHandler(t)

	c, _ := newContext(http.MethodGet, "", coachAuth)
	expectHTTPError(t, h.ListMyWorkoutBlocks(c), http.StatusForbidden)
}
