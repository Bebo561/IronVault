package handlers

import (
	"context"
	"net/http"
	"strings"
	"testing"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// exerciseTest reuses the training log test data (block-1: 3 weeks, 4 days,
// trainee-1 coached by coach-1) and adds an ExerciseHandler.
type exerciseTest struct {
	logTest
	h *ExerciseHandler
}

func newExerciseTest(t *testing.T) exerciseTest {
	t.Helper()
	lt := newLogTest(t)
	return exerciseTest{logTest: lt, h: NewExerciseHandler(lt.users, lt.workouts)}
}

const squatBody = `{"name":" Squat ","sets":4,"reps":3,"load":140,"loadUnit":"kg","targetRpe":8,"notes":"Belt on"}`

// add makes the coach add an exercise to block-1 and returns it.
func (et exerciseTest) add(t *testing.T, week, day, body string) models.Exercise {
	t.Helper()
	c, rec := logContext(http.MethodPost, body, coachAuth, dayParams(week, day)...)
	if err := et.h.CreateExercise(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201", rec.Code)
	}
	return decode[models.Exercise](t, rec)
}

// get loads an exercise straight from the store.
func (et exerciseTest) get(t *testing.T, id string) *models.Exercise {
	t.Helper()
	ex, err := et.workouts.GetExercise(context.Background(), id)
	if err != nil {
		t.Fatal(err)
	}
	return ex
}

func TestCoachAddsExercises(t *testing.T) {
	et := newExerciseTest(t)
	squat := et.add(t, "1", "2", squatBody)
	bench := et.add(t, "1", "2", `{"name":"Bench","sets":3,"reps":5,"loadUnit":"%","load":80}`)

	if squat.Name != "Squat" || squat.Sets != 4 || squat.Reps != 3 || squat.Load != 140 || squat.TargetRPE != 8 ||
		squat.TraineeID != traineeUser.UID || squat.Week != 1 || squat.Day != 2 || squat.Order != 1 {
		t.Errorf("squat = %+v", squat)
	}
	if bench.Order != 2 {
		t.Errorf("bench order = %d, want 2", bench.Order)
	}

	// Both show on the day page, in order. The trainee sees them too.
	c, rec := logContext(http.MethodGet, "", traineeAuth, dayParams("1", "2")...)
	if err := et.logTest.h.GetDay(c); err != nil {
		t.Fatal(err)
	}
	day := decode[models.DayDetail](t, rec)
	if len(day.Exercises) != 2 || day.Exercises[0].ID != squat.ID || day.Exercises[1].ID != bench.ID {
		t.Errorf("exercises = %+v", day.Exercises)
	}
}

func TestCreateExerciseValidation(t *testing.T) {
	tests := []struct{ name, body string }{
		{"no name", `{"name":" ","sets":3,"reps":5,"loadUnit":"kg"}`},
		{"name too long", `{"name":"` + strings.Repeat("a", 101) + `","sets":3,"reps":5,"loadUnit":"kg"}`},
		{"zero sets", `{"name":"Squat","sets":0,"reps":5,"loadUnit":"kg"}`},
		{"too many sets", `{"name":"Squat","sets":21,"reps":5,"loadUnit":"kg"}`},
		{"zero reps", `{"name":"Squat","sets":3,"reps":0,"loadUnit":"kg"}`},
		{"bad unit", `{"name":"Squat","sets":3,"reps":5,"loadUnit":"stone"}`},
		{"negative load", `{"name":"Squat","sets":3,"reps":5,"load":-1,"loadUnit":"kg"}`},
		{"too heavy", `{"name":"Squat","sets":3,"reps":5,"load":1501,"loadUnit":"kg"}`},
		{"percent over 100", `{"name":"Squat","sets":3,"reps":5,"load":101,"loadUnit":"%"}`},
		{"RPE too low", `{"name":"Squat","sets":3,"reps":5,"loadUnit":"kg","targetRpe":4}`},
		{"RPE not a half step", `{"name":"Squat","sets":3,"reps":5,"loadUnit":"kg","targetRpe":7.3}`},
		{"notes too long", `{"name":"Squat","sets":3,"reps":5,"loadUnit":"kg","notes":"` + strings.Repeat("a", 301) + `"}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			et := newExerciseTest(t)
			c, _ := logContext(http.MethodPost, tt.body, coachAuth, dayParams("1", "1")...)
			expectHTTPError(t, et.h.CreateExercise(c), http.StatusBadRequest)
		})
	}
}

func TestCreateExerciseAccess(t *testing.T) {
	tests := []struct {
		name       string
		user       *auth.User
		params     []string
		wantStatus int
	}{
		{"trainee can't plan", traineeAuth, dayParams("1", "1"), http.StatusForbidden},
		{"another coach's lifter", &auth.User{UID: otherCoach.UID}, dayParams("1", "1"), http.StatusNotFound},
		{"block of a lifter who isn't theirs", coachAuth, []string{"blockId", "other-block", "week", "1", "day", "1"}, http.StatusNotFound},
		{"week past the end", coachAuth, dayParams("4", "1"), http.StatusNotFound},
		{"day past the end", coachAuth, dayParams("1", "5"), http.StatusNotFound},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			et := newExerciseTest(t)
			c, _ := logContext(http.MethodPost, squatBody, tt.user, tt.params...)
			expectHTTPError(t, et.h.CreateExercise(c), tt.wantStatus)
		})
	}
}

func TestUpdateExerciseKeepsMatchingLogs(t *testing.T) {
	et := newExerciseTest(t)
	squat := et.add(t, "1", "1", squatBody)

	// The trainee logs sets 1 and 4...
	c, _ := logContext(http.MethodPut, `{"unit":"kg","sets":[{"set":1,"weight":140,"reps":3,"done":true},{"set":4,"weight":140,"reps":3,"done":true}]}`,
		traineeAuth, "exerciseId", squat.ID)
	if err := et.h.LogSets(c); err != nil {
		t.Fatal(err)
	}

	// ...then the coach changes it to 3 sets, so set 4 is dropped.
	c, rec := logContext(http.MethodPut, `{"name":"Pause squat","sets":3,"reps":2,"load":120,"loadUnit":"kg"}`,
		coachAuth, "exerciseId", squat.ID)
	if err := et.h.UpdateExercise(c); err != nil {
		t.Fatal(err)
	}
	got := decode[models.Exercise](t, rec)
	if got.Name != "Pause squat" || got.Sets != 3 || got.Load != 120 || got.TargetRPE != 0 || got.Notes != "" {
		t.Errorf("updated = %+v", got)
	}
	if len(got.Logged) != 1 || got.Logged[0].Set != 1 {
		t.Errorf("logged = %+v, want only set 1", got.Logged)
	}
}

func TestExerciseByIDAccess(t *testing.T) {
	et := newExerciseTest(t)
	squat := et.add(t, "1", "1", squatBody)

	// An exercise on a lifter who isn't linked to this coach.
	theirs := models.Exercise{BlockID: "other-block", TraineeID: otherTrainee.UID, Week: 1, Day: 1, Name: "Hidden", Sets: 1, Reps: 1}
	if err := et.workouts.CreateExercise(context.Background(), &theirs); err != nil {
		t.Fatal(err)
	}

	tests := []struct {
		name       string
		user       *auth.User
		id         string
		wantStatus int
	}{
		{"unknown exercise", coachAuth, "nope", http.StatusNotFound},
		{"someone else's exercise", coachAuth, theirs.ID, http.StatusNotFound},
		{"another coach", &auth.User{UID: otherCoach.UID}, squat.ID, http.StatusNotFound},
		{"trainee can't edit", traineeAuth, squat.ID, http.StatusForbidden},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			c, _ := logContext(http.MethodPut, squatBody, tt.user, "exerciseId", tt.id)
			expectHTTPError(t, et.h.UpdateExercise(c), tt.wantStatus)
			c, _ = logContext(http.MethodDelete, "", tt.user, "exerciseId", tt.id)
			expectHTTPError(t, et.h.DeleteExercise(c), tt.wantStatus)
		})
	}
}

func TestDeleteExercise(t *testing.T) {
	et := newExerciseTest(t)
	squat := et.add(t, "1", "1", squatBody)

	c, rec := logContext(http.MethodDelete, "", coachAuth, "exerciseId", squat.ID)
	if err := et.h.DeleteExercise(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusNoContent {
		t.Errorf("status = %d, want 204", rec.Code)
	}
	if _, err := et.workouts.GetExercise(context.Background(), squat.ID); err != store.ErrExerciseNotFound {
		t.Errorf("exercise still there: %v", err)
	}
}

func TestMoveExercise(t *testing.T) {
	et := newExerciseTest(t)
	a := et.add(t, "1", "1", `{"name":"A","sets":1,"reps":1,"loadUnit":"kg"}`)
	b := et.add(t, "1", "1", `{"name":"B","sets":1,"reps":1,"loadUnit":"kg"}`)
	c3 := et.add(t, "1", "1", `{"name":"C","sets":1,"reps":1,"loadUnit":"kg"}`)

	move := func(id, direction string) []models.Exercise {
		t.Helper()
		c, rec := logContext(http.MethodPut, `{"direction":"`+direction+`"}`, coachAuth, "exerciseId", id)
		if err := et.h.MoveExercise(c); err != nil {
			t.Fatal(err)
		}
		return decode[[]models.Exercise](t, rec)
	}
	names := func(list []models.Exercise) string {
		var s []string
		for _, ex := range list {
			s = append(s, ex.Name)
		}
		return strings.Join(s, "")
	}

	if got := names(move(c3.ID, "up")); got != "ACB" {
		t.Errorf("after moving C up: %s, want ACB", got)
	}
	if got := names(move(a.ID, "up")); got != "ACB" {
		t.Errorf("moving the first one up should do nothing: %s", got)
	}
	if got := names(move(a.ID, "down")); got != "CAB" {
		t.Errorf("after moving A down: %s, want CAB", got)
	}
	if et.get(t, b.ID).Order != 3 || et.get(t, c3.ID).Order != 1 {
		t.Errorf("orders weren't saved")
	}

	c, _ := logContext(http.MethodPut, `{"direction":"sideways"}`, coachAuth, "exerciseId", a.ID)
	expectHTTPError(t, et.h.MoveExercise(c), http.StatusBadRequest)
}

func TestCopyWeek(t *testing.T) {
	et := newExerciseTest(t)
	squat := et.add(t, "1", "1", squatBody)
	et.add(t, "1", "3", `{"name":"Deadlift","sets":1,"reps":5,"loadUnit":"kg"}`)
	old := et.add(t, "2", "1", `{"name":"Old plan","sets":1,"reps":1,"loadUnit":"kg"}`)

	// The trainee has logged week 1's squat; the copy shouldn't include that.
	c, _ := logContext(http.MethodPut, `{"unit":"kg","sets":[{"set":1,"weight":140,"reps":3,"done":true}]}`, traineeAuth, "exerciseId", squat.ID)
	if err := et.h.LogSets(c); err != nil {
		t.Fatal(err)
	}

	c, rec := logContext(http.MethodPost, `{"toWeeks":[2,3]}`, coachAuth, "blockId", "block-1", "week", "1")
	if err := et.h.CopyWeek(c); err != nil {
		t.Fatal(err)
	}
	if got := decode[map[string]int](t, rec)["copied"]; got != 4 {
		t.Errorf("copied = %d, want 4", got)
	}

	all, _ := et.workouts.ListExercisesForBlock(context.Background(), "block-1")
	perWeek := map[int][]string{}
	for _, ex := range all {
		perWeek[ex.Week] = append(perWeek[ex.Week], ex.Name)
		if ex.Week != 1 && len(ex.Logged) != 0 {
			t.Errorf("copied exercise has logs: %+v", ex)
		}
		if ex.ID == old.ID {
			t.Errorf("week 2's old plan should have been replaced")
		}
	}
	for _, w := range []int{1, 2, 3} {
		if got := strings.Join(perWeek[w], ","); got != "Squat,Deadlift" {
			t.Errorf("week %d = %s, want Squat,Deadlift", w, got)
		}
	}
}

func TestCopyWeekValidation(t *testing.T) {
	tests := []struct{ name, body string }{
		{"no weeks", `{"toWeeks":[]}`},
		{"same week", `{"toWeeks":[1]}`},
		{"week past the end", `{"toWeeks":[4]}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			et := newExerciseTest(t)
			c, _ := logContext(http.MethodPost, tt.body, coachAuth, "blockId", "block-1", "week", "1")
			expectHTTPError(t, et.h.CopyWeek(c), http.StatusBadRequest)
		})
	}

	et := newExerciseTest(t)
	c, _ := logContext(http.MethodPost, `{"toWeeks":[2]}`, traineeAuth, "blockId", "block-1", "week", "1")
	expectHTTPError(t, et.h.CopyWeek(c), http.StatusForbidden)
}

func TestLogSets(t *testing.T) {
	et := newExerciseTest(t)
	squat := et.add(t, "1", "1", squatBody)

	c, rec := logContext(http.MethodPut,
		`{"unit":"lb","sets":[{"set":2,"weight":315,"reps":3,"rpe":8.5,"done":true},{"set":1,"weight":305,"reps":3,"done":true}]}`,
		traineeAuth, "exerciseId", squat.ID)
	if err := et.h.LogSets(c); err != nil {
		t.Fatal(err)
	}
	got := decode[models.LogSetsResponse](t, rec).Exercise
	if got.LoggedUnit != "lb" || got.LoggedAt.IsZero() || len(got.Logged) != 2 ||
		got.Logged[0].Set != 1 || got.Logged[1].RPE != 8.5 || !got.IsDone() {
		t.Errorf("logged = %+v", got)
	}

	// Saving again replaces the sets.
	c, _ = logContext(http.MethodPut, `{"unit":"lb","sets":[]}`, traineeAuth, "exerciseId", squat.ID)
	if err := et.h.LogSets(c); err != nil {
		t.Fatal(err)
	}
	if ex := et.get(t, squat.ID); len(ex.Logged) != 0 || ex.IsDone() {
		t.Errorf("after clearing: %+v", ex.Logged)
	}
}

func TestLogSetsValidation(t *testing.T) {
	tests := []struct{ name, body string }{
		{"no unit", `{"sets":[]}`},
		{"set 0", `{"unit":"kg","sets":[{"set":0,"weight":100,"reps":3}]}`},
		{"more sets than planned", `{"unit":"kg","sets":[{"set":5,"weight":100,"reps":3}]}`},
		{"same set twice", `{"unit":"kg","sets":[{"set":1,"weight":100,"reps":3},{"set":1,"weight":100,"reps":3}]}`},
		{"too heavy", `{"unit":"kg","sets":[{"set":1,"weight":1501,"reps":3}]}`},
		{"too many reps", `{"unit":"kg","sets":[{"set":1,"weight":100,"reps":101}]}`},
		{"bad RPE", `{"unit":"kg","sets":[{"set":1,"weight":100,"reps":3,"rpe":11}]}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			et := newExerciseTest(t)
			squat := et.add(t, "1", "1", squatBody)
			c, _ := logContext(http.MethodPut, tt.body, traineeAuth, "exerciseId", squat.ID)
			expectHTTPError(t, et.h.LogSets(c), http.StatusBadRequest)
		})
	}
}

func TestLogSetsOnlyOwnExercises(t *testing.T) {
	et := newExerciseTest(t)
	theirs := models.Exercise{BlockID: "other-block", TraineeID: otherTrainee.UID, Week: 1, Day: 1, Name: "Hidden", Sets: 1, Reps: 1}
	if err := et.workouts.CreateExercise(context.Background(), &theirs); err != nil {
		t.Fatal(err)
	}
	c, _ := logContext(http.MethodPut, `{"unit":"kg","sets":[]}`, traineeAuth, "exerciseId", theirs.ID)
	expectHTTPError(t, et.h.LogSets(c), http.StatusNotFound)
}

func TestExercisesHiddenWhenBlockShortened(t *testing.T) {
	et := newExerciseTest(t)
	late := et.add(t, "3", "4", squatBody)

	// The coach shortens the block to 2 weeks of 3 days.
	block, _ := et.workouts.GetWorkoutBlock(context.Background(), "block-1")
	block.Weeks, block.DaysPerWeek = 2, 3
	if err := et.workouts.UpdateWorkoutBlock(context.Background(), block); err != nil {
		t.Fatal(err)
	}

	c, _ := logContext(http.MethodPut, `{"unit":"kg","sets":[]}`, traineeAuth, "exerciseId", late.ID)
	expectHTTPError(t, et.h.LogSets(c), http.StatusNotFound)

	// And it isn't counted on the block page.
	c, rec := logContext(http.MethodGet, "", coachAuth, "blockId", "block-1")
	if err := et.logTest.h.GetBlock(c); err != nil {
		t.Fatal(err)
	}
	for _, w := range decode[models.BlockDetail](t, rec).Weeks {
		if w.ExercisesPlanned != 0 {
			t.Errorf("week %d planned = %d, want 0", w.Week, w.ExercisesPlanned)
		}
	}
}

func TestWeekPageCountsExercises(t *testing.T) {
	et := newExerciseTest(t)
	squat := et.add(t, "1", "2", squatBody)
	et.add(t, "1", "2", `{"name":"Bench","sets":3,"reps":5,"loadUnit":"kg"}`)

	c, _ := logContext(http.MethodPut, `{"unit":"kg","sets":[{"set":1,"weight":140,"reps":3,"done":true}]}`, traineeAuth, "exerciseId", squat.ID)
	if err := et.h.LogSets(c); err != nil {
		t.Fatal(err)
	}

	c, rec := logContext(http.MethodGet, "", traineeAuth, "blockId", "block-1", "week", "1")
	if err := et.logTest.h.GetWeek(c); err != nil {
		t.Fatal(err)
	}
	day2 := decode[models.WeekDetail](t, rec).Days[1]
	if day2.ExercisesPlanned != 2 || day2.ExercisesDone != 1 {
		t.Errorf("day 2 = %+v, want 2 planned and 1 done", day2)
	}
}

func TestLogSetsRaisesBestLift(t *testing.T) {
	et := newExerciseTest(t)

	// Tina's profile is in lb, with a best squat of 300 lb.
	tina, _ := et.users.GetUser(context.Background(), traineeUser.UID)
	tina.Units, tina.BestSquat, tina.BestBench = models.UnitsLb, 300, 200
	if err := et.users.UpdateUser(context.Background(), tina); err != nil {
		t.Fatal(err)
	}

	squat := et.add(t, "1", "1", squatBody) // named " Squat "
	logSets := func(id, body string) models.LogSetsResponse {
		t.Helper()
		c, rec := logContext(http.MethodPut, body, traineeAuth, "exerciseId", id)
		if err := et.h.LogSets(c); err != nil {
			t.Fatal(err)
		}
		return decode[models.LogSetsResponse](t, rec)
	}

	// 140 kg = 308.6 lb beats 300 lb. The un-ticked 150 kg set doesn't count.
	got := logSets(squat.ID, `{"unit":"kg","sets":[{"set":1,"weight":140,"reps":3,"done":true},{"set":2,"weight":150,"reps":1,"done":false}]}`)
	want := models.PersonalRecord{Lift: models.LiftSquat, Weight: 308.6, Previous: 300, Units: models.UnitsLb}
	if len(got.NewPRs) != 1 || got.NewPRs[0] != want {
		t.Errorf("newPRs = %+v, want [%+v]", got.NewPRs, want)
	}
	saved, _ := et.users.GetUser(context.Background(), traineeUser.UID)
	if saved.BestSquat != 308.6 || saved.BestBench != 200 {
		t.Errorf("bests = squat %v, bench %v", saved.BestSquat, saved.BestBench)
	}

	// Saving a lighter set doesn't lower the best.
	got = logSets(squat.ID, `{"unit":"kg","sets":[{"set":1,"weight":100,"reps":3,"done":true}]}`)
	if len(got.NewPRs) != 0 {
		t.Errorf("newPRs = %+v, want none", got.NewPRs)
	}
	if saved, _ := et.users.GetUser(context.Background(), traineeUser.UID); saved.BestSquat != 308.6 {
		t.Errorf("best squat = %v, want 308.6", saved.BestSquat)
	}

	// Variations like a Romanian deadlift never count.
	rdl := et.add(t, "1", "2", `{"name":"Romanian deadlift","sets":1,"reps":5,"loadUnit":"kg"}`)
	if got := logSets(rdl.ID, `{"unit":"kg","sets":[{"set":1,"weight":250,"reps":5,"done":true}]}`); len(got.NewPRs) != 0 {
		t.Errorf("RDL newPRs = %+v, want none", got.NewPRs)
	}
}
