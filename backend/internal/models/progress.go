package models

import "time"

// The three competition lifts that get automatic personal records.
const (
	LiftSquat    = "squat"
	LiftBench    = "bench"
	LiftDeadlift = "deadlift"
)

// ProgressPoint is one dot on an "estimated 1-rep max" chart: the best set
// of one exercise on one training day.
type ProgressPoint struct {
	Date    time.Time `json:"date"`    // the training day's planned date
	E1RM    float64   `json:"e1rm"`    // estimated 1-rep max, in the lifter's units
	Weight  float64   `json:"weight"`  // the set it came from...
	Reps    int       `json:"reps"`    // ...(weight × reps)
	BlockID string    `json:"blockId"` // where it was logged, for linking to the day
	Week    int       `json:"week"`
	Day     int       `json:"day"`
}

// LiftProgress is the chart data for one exercise, oldest point first.
type LiftProgress struct {
	Name   string          `json:"name"`
	Points []ProgressPoint `json:"points"`
}

// LiftBest is one "best lift" card on the progress page.
type LiftBest struct {
	Lift    string  `json:"lift"`    // LiftSquat, LiftBench or LiftDeadlift
	Profile float64 `json:"profile"` // the best saved on the profile (0 = none)

	// The heaviest Done set in the training log (0 = none logged yet).
	Heaviest     float64   `json:"heaviest"`
	HeaviestReps int       `json:"heaviestReps"`
	HeaviestDate time.Time `json:"heaviestDate"`
	BlockID      string    `json:"blockId"`
	Week         int       `json:"week"`
	Day          int       `json:"day"`

	BestE1RM float64 `json:"bestE1rm"` // the highest estimated 1-rep max logged
}

// VolumePoint is one bar on the weekly volume chart: weight × reps of every
// Done set in a calendar week (Monday to Sunday).
type VolumePoint struct {
	WeekStart time.Time `json:"weekStart"` // the Monday
	Volume    float64   `json:"volume"`
}

// WeekCompletion is one bar on the "planned vs done" chart.
type WeekCompletion struct {
	BlockID    string `json:"blockId"`
	BlockTitle string `json:"blockTitle"`
	Week       int    `json:"week"`
	Planned    int    `json:"planned"` // exercises the coach planned that week
	Done       int    `json:"done"`    // ...and how many have at least one Done set
}

// Progress is everything the progress page needs. All weights are in Units.
type Progress struct {
	Trainee       UserSummary      `json:"trainee"`
	Units         string           `json:"units"` // UnitsKg or UnitsLb
	Lifts         []LiftProgress   `json:"lifts"` // squat, bench, deadlift first
	Bests         []LiftBest       `json:"bests"` // always squat, bench, deadlift
	WeeklyVolume  []VolumePoint    `json:"weeklyVolume"`
	PlannedVsDone []WeekCompletion `json:"plannedVsDone"`
}

// PersonalRecord is a new best lift, found when the lifter saves their sets.
type PersonalRecord struct {
	Lift     string  `json:"lift"`     // LiftSquat, LiftBench or LiftDeadlift
	Weight   float64 `json:"weight"`   // the new best, in the lifter's units
	Previous float64 `json:"previous"` // the old best (0 = there wasn't one)
	Units    string  `json:"units"`
}

// LogSetsResponse is what the backend sends back after the lifter saves sets.
type LogSetsResponse struct {
	Exercise Exercise         `json:"exercise"`
	NewPRs   []PersonalRecord `json:"newPRs"` // empty unless they beat a best lift
}
