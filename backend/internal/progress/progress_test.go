package progress

import (
	"testing"
	"time"

	"github.com/bebo561/ironvault/backend/internal/models"
)

func TestE1RM(t *testing.T) {
	tests := []struct {
		weight float64
		reps   int
		want   float64
	}{
		{100, 1, 100},    // a single is just its weight
		{150, 3, 165},    // 150 × (1 + 3/30)
		{100, 10, 133.3}, // rounded to one decimal
	}
	for _, tt := range tests {
		if got := round1(E1RM(tt.weight, tt.reps)); got != tt.want {
			t.Errorf("E1RM(%v, %d) = %v, want %v", tt.weight, tt.reps, got, tt.want)
		}
	}
}

func TestToUnits(t *testing.T) {
	if got := round1(ToUnits(100, "kg", "lb")); got != 220.5 {
		t.Errorf("100 kg = %v lb, want 220.5", got)
	}
	if got := round1(ToUnits(220.462, "lb", "kg")); got != 100 {
		t.Errorf("220.462 lb = %v kg, want 100", got)
	}
	if got := ToUnits(100, "", "kg"); got != 100 {
		t.Errorf("an empty unit counts as kg, got %v", got)
	}
}

func TestMainLift(t *testing.T) {
	tests := map[string]string{
		"Squat":              models.LiftSquat,
		"  Back-Squat ":      models.LiftSquat,
		"Bench Press":        models.LiftBench,
		"Sumo deadlift":      models.LiftDeadlift,
		"Romanian deadlift":  "",
		"Front squat":        "",
		"Close grip bench":   "",
		"Paused bench press": "",
	}
	for name, want := range tests {
		if got := MainLift(name); got != want {
			t.Errorf("MainLift(%q) = %q, want %q", name, got, want)
		}
	}
}

func TestNewPRs(t *testing.T) {
	sets := func(logs ...models.SetLog) models.Exercise {
		return models.Exercise{Name: "Deadlift", Logged: logs, LoggedUnit: models.UnitsKg}
	}
	user := models.User{ProfileStats: models.ProfileStats{BestDeadlift: 200}}

	if got := NewPRs(user, sets(models.SetLog{Set: 1, Weight: 210, Reps: 2, Done: true})); len(got) != 1 ||
		got[0] != (models.PersonalRecord{Lift: models.LiftDeadlift, Weight: 210, Previous: 200, Units: models.UnitsKg}) {
		t.Errorf("heavier set: %+v", got)
	}
	if got := NewPRs(user, sets(models.SetLog{Set: 1, Weight: 200, Reps: 5, Done: true})); got != nil {
		t.Errorf("equal set shouldn't be a PR: %+v", got)
	}
	if got := NewPRs(user, sets(models.SetLog{Set: 1, Weight: 250, Reps: 1, Done: false})); got != nil {
		t.Errorf("un-ticked set shouldn't count: %+v", got)
	}
	if got := NewPRs(user, sets(models.SetLog{Set: 1, Weight: 250, Reps: 0, Done: true})); got != nil {
		t.Errorf("a set with 0 reps shouldn't count: %+v", got)
	}

	// 100 kg = 220.5 lb against a profile in lb.
	lbUser := models.User{ProfileStats: models.ProfileStats{Units: models.UnitsLb, BestDeadlift: 220}}
	if got := NewPRs(lbUser, sets(models.SetLog{Set: 1, Weight: 100, Reps: 1, Done: true})); len(got) != 1 || got[0].Weight != 220.5 {
		t.Errorf("kg log on an lb profile: %+v", got)
	}
}

func TestBuild(t *testing.T) {
	// The block starts on Monday 4 Jan 2027, so week 1 day 3 is Wednesday 6 Jan.
	start := time.Date(2027, 1, 4, 0, 0, 0, 0, time.UTC)
	block := models.WorkoutBlock{ID: "b1", Title: "Strength", Weeks: 2, DaysPerWeek: 3, StartDate: start}
	trainee := models.User{UID: "t1", DisplayName: "Tina", ProfileStats: models.ProfileStats{BestSquat: 140}}

	done := func(weight float64, reps int) models.SetLog {
		return models.SetLog{Weight: weight, Reps: reps, Done: true}
	}
	exercises := []models.Exercise{
		// Week 1 day 3: two squat exercises on the same day; only the best point is kept.
		{BlockID: "b1", Week: 1, Day: 3, Name: "Back squat", LoggedUnit: "kg", Logged: []models.SetLog{done(140, 3), done(150, 1)}},
		{BlockID: "b1", Week: 1, Day: 3, Name: "Squat", LoggedUnit: "kg", Logged: []models.SetLog{done(145, 2)}},
		// Week 2 day 1: a heavier squat, plus a light set that's not done.
		{BlockID: "b1", Week: 2, Day: 1, Name: "Squat", LoggedUnit: "kg", Logged: []models.SetLog{done(155, 2), {Weight: 200, Reps: 1}}},
		// Another exercise, with a 15-rep set (volume only, no e1RM point).
		{BlockID: "b1", Week: 2, Day: 2, Name: "Leg press", LoggedUnit: "kg", Logged: []models.SetLog{done(200, 15), done(220, 8)}},
		// Planned but not logged.
		{BlockID: "b1", Week: 2, Day: 3, Name: "Bench", LoggedUnit: ""},
		// Outside the block (it only has 3 days per week): skipped.
		{BlockID: "b1", Week: 1, Day: 5, Name: "Squat", LoggedUnit: "kg", Logged: []models.SetLog{done(300, 1)}},
		// A block that isn't this trainee's: skipped.
		{BlockID: "other", Week: 1, Day: 1, Name: "Squat", LoggedUnit: "kg", Logged: []models.SetLog{done(300, 1)}},
	}

	got := Build(trainee, []models.WorkoutBlock{block}, exercises)

	if got.Units != models.UnitsKg || got.Trainee.DisplayName != "Tina" {
		t.Errorf("units/trainee = %s %+v", got.Units, got.Trainee)
	}

	// Squat first, then leg press.
	if len(got.Lifts) != 2 || got.Lifts[0].Name != "Squat" || got.Lifts[1].Name != "Leg press" {
		t.Fatalf("lifts = %+v", got.Lifts)
	}
	squat := got.Lifts[0].Points
	if len(squat) != 2 {
		t.Fatalf("squat points = %+v", squat)
	}
	// Day 1 best: 140×3 → 154, 150×1 → 150, 145×2 → 154.7. The best wins.
	wednesday := time.Date(2027, 1, 6, 0, 0, 0, 0, time.UTC)
	if squat[0].E1RM != 154.7 || squat[0].Weight != 145 || !squat[0].Date.Equal(wednesday) {
		t.Errorf("first squat point = %+v", squat[0])
	}
	if squat[1].E1RM != 165.3 || squat[1].Week != 2 || squat[1].Day != 1 {
		t.Errorf("second squat point = %+v", squat[1])
	}
	if lp := got.Lifts[1].Points; len(lp) != 1 || lp[0].Weight != 220 {
		t.Errorf("leg press points = %+v (15-rep sets have no e1RM)", lp)
	}

	// Best squat: heaviest 155 kg (not the un-ticked 200), best e1RM 165.3.
	sq := got.Bests[0]
	if sq.Lift != models.LiftSquat || sq.Profile != 140 || sq.Heaviest != 155 || sq.HeaviestReps != 2 ||
		sq.BestE1RM != 165.3 || sq.Week != 2 || sq.Day != 1 {
		t.Errorf("squat best = %+v", sq)
	}
	if got.Bests[1].Lift != models.LiftBench || got.Bests[1].Heaviest != 0 || got.Bests[2].Lift != models.LiftDeadlift {
		t.Errorf("bests = %+v", got.Bests)
	}

	// Volume, by Monday: week 1 = 420 + 150 + 290; week 2 = 310 + 3000 + 1760.
	if v := got.WeeklyVolume; len(v) != 2 || v[0].Volume != 860 || v[1].Volume != 5070 || !v[0].WeekStart.Equal(start) {
		t.Errorf("volume = %+v", v)
	}

	// Planned vs done: week 1 has 2 exercises (both done), week 2 has 3 (2 done).
	want := []models.WeekCompletion{
		{BlockID: "b1", BlockTitle: "Strength", Week: 1, Planned: 2, Done: 2},
		{BlockID: "b1", BlockTitle: "Strength", Week: 2, Planned: 3, Done: 2},
	}
	if len(got.PlannedVsDone) != 2 || got.PlannedVsDone[0] != want[0] || got.PlannedVsDone[1] != want[1] {
		t.Errorf("planned vs done = %+v", got.PlannedVsDone)
	}
}

func TestBuildConvertsToProfileUnits(t *testing.T) {
	block := models.WorkoutBlock{ID: "b1", Weeks: 1, DaysPerWeek: 1, StartDate: time.Date(2027, 1, 4, 0, 0, 0, 0, time.UTC)}
	trainee := models.User{ProfileStats: models.ProfileStats{Units: models.UnitsLb}}
	ex := models.Exercise{BlockID: "b1", Week: 1, Day: 1, Name: "Bench", LoggedUnit: "kg",
		Logged: []models.SetLog{{Weight: 100, Reps: 1, Done: true}}}

	got := Build(trainee, []models.WorkoutBlock{block}, []models.Exercise{ex})
	if got.Units != models.UnitsLb || got.Bests[1].Heaviest != 220.5 || got.Lifts[0].Points[0].E1RM != 220.5 {
		t.Errorf("got %+v", got)
	}
}

func TestBuildWithNothingLogged(t *testing.T) {
	got := Build(models.User{}, nil, nil)
	if got.Lifts == nil || got.WeeklyVolume == nil || got.PlannedVsDone == nil || len(got.Bests) != 3 {
		t.Errorf("lists should be empty, not nil (so the JSON has [] not null): %+v", got)
	}
}
