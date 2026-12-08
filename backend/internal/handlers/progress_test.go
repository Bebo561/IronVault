package handlers

import (
	"net/http"
	"testing"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/models"
)

func TestGetProgressAccess(t *testing.T) {
	tests := []struct {
		name       string
		user       *auth.User
		uid        string
		wantStatus int // 0 = OK
	}{
		{"the trainee", traineeAuth, traineeUser.UID, 0},
		{"their coach", coachAuth, traineeUser.UID, 0},
		{"another coach", &auth.User{UID: otherCoach.UID}, traineeUser.UID, http.StatusNotFound},
		{"another trainee", traineeAuth, otherTrainee.UID, http.StatusNotFound},
		{"a coach has no progress page", coachAuth, coachUser.UID, http.StatusNotFound},
		{"unknown user", coachAuth, "nobody", http.StatusNotFound},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			et := newExerciseTest(t)
			h := NewProgressHandler(et.users, et.workouts)
			c, _ := logContext(http.MethodGet, "", tt.user, "uid", tt.uid)
			err := h.GetProgress(c)
			if tt.wantStatus == 0 {
				if err != nil {
					t.Fatal(err)
				}
				return
			}
			expectHTTPError(t, err, tt.wantStatus)
		})
	}
}

func TestGetProgress(t *testing.T) {
	et := newExerciseTest(t)
	squat := et.add(t, "1", "1", squatBody)
	c, _ := logContext(http.MethodPut, `{"unit":"kg","sets":[{"set":1,"weight":150,"reps":3,"done":true}]}`, traineeAuth, "exerciseId", squat.ID)
	if err := et.h.LogSets(c); err != nil {
		t.Fatal(err)
	}

	h := NewProgressHandler(et.users, et.workouts)
	c, rec := logContext(http.MethodGet, "", coachAuth, "uid", traineeUser.UID)
	if err := h.GetProgress(c); err != nil {
		t.Fatal(err)
	}
	got := decode[models.Progress](t, rec)

	if got.Trainee.UID != traineeUser.UID || got.Units != models.UnitsKg {
		t.Errorf("trainee/units = %+v %s", got.Trainee, got.Units)
	}
	if len(got.Lifts) != 1 || got.Lifts[0].Name != "Squat" || got.Lifts[0].Points[0].E1RM != 165 {
		t.Errorf("lifts = %+v", got.Lifts)
	}
	// The PR was saved on the profile when the sets were logged.
	if squatBest := got.Bests[0]; squatBest.Heaviest != 150 || squatBest.Profile != 150 || squatBest.BestE1RM != 165 {
		t.Errorf("squat best = %+v", squatBest)
	}
	if len(got.WeeklyVolume) != 1 || got.WeeklyVolume[0].Volume != 450 {
		t.Errorf("volume = %+v", got.WeeklyVolume)
	}
	if len(got.PlannedVsDone) != 1 || got.PlannedVsDone[0].Planned != 1 || got.PlannedVsDone[0].Done != 1 {
		t.Errorf("planned vs done = %+v", got.PlannedVsDone)
	}
}
