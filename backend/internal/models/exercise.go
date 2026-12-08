package models

import "time"

// The units a coach can write an exercise's load in.
const (
	LoadUnitKg      = "kg"
	LoadUnitLb      = "lb"
	LoadUnitPercent = "%" // percent of the lifter's 1-rep max
)

// Exercise is one line of a training day's program, written by the coach,
// for example "Squat 4 × 3 @ 140 kg, RPE 8".
//
// The lifter's results (what they actually lifted) are saved on the same
// record in Logged, so the day page can load everything with one query.
type Exercise struct {
	ID        string `json:"id" firestore:"id"`
	BlockID   string `json:"blockId" firestore:"blockId"`
	TraineeID string `json:"traineeId" firestore:"traineeId"`
	Week      int    `json:"week" firestore:"week"`
	Day       int    `json:"day" firestore:"day"`
	Order     int    `json:"order" firestore:"order"` // position on the day: 1, 2, 3, ...

	// ---- What the coach planned ----
	Name      string  `json:"name" firestore:"name"`
	Sets      int     `json:"sets" firestore:"sets"`
	Reps      int     `json:"reps" firestore:"reps"`
	Load      float64 `json:"load" firestore:"load"`           // 0 means "no load given"
	LoadUnit  string  `json:"loadUnit" firestore:"loadUnit"`   // LoadUnitKg, LoadUnitLb or LoadUnitPercent
	TargetRPE float64 `json:"targetRpe" firestore:"targetRpe"` // 0 means "no RPE given"
	Notes     string  `json:"notes" firestore:"notes"`

	// ---- What the lifter did ----
	Logged     []SetLog  `json:"logged" firestore:"logged"`         // one entry per set they filled in
	LoggedUnit string    `json:"loggedUnit" firestore:"loggedUnit"` // "kg" or "lb": the unit of Logged weights
	LoggedAt   time.Time `json:"loggedAt" firestore:"loggedAt"`     // when they last saved their sets

	CreatedAt time.Time `json:"createdAt" firestore:"createdAt"`
}

// SetLog is what the lifter actually did for one set of an exercise.
type SetLog struct {
	Set    int     `json:"set" firestore:"set"` // which set: 1, 2, 3, ...
	Weight float64 `json:"weight" firestore:"weight"`
	Reps   int     `json:"reps" firestore:"reps"`
	RPE    float64 `json:"rpe" firestore:"rpe"` // 0 means "not given"
	Done   bool    `json:"done" firestore:"done"`
}

// IsDone reports whether the lifter has finished at least one set of the
// exercise. We use this for the "3/5 exercises done" counts.
func (e Exercise) IsDone() bool {
	for _, s := range e.Logged {
		if s.Done {
			return true
		}
	}
	return false
}

// ---- Request bodies ----

// ExerciseRequest is the JSON body a coach sends to add or edit an exercise.
type ExerciseRequest struct {
	Name      string  `json:"name"`
	Sets      int     `json:"sets"`
	Reps      int     `json:"reps"`
	Load      float64 `json:"load"`
	LoadUnit  string  `json:"loadUnit"`
	TargetRPE float64 `json:"targetRpe"`
	Notes     string  `json:"notes"`
}

// MoveExerciseRequest moves an exercise up or down the day's list.
type MoveExerciseRequest struct {
	Direction string `json:"direction"` // "up" or "down"
}

// CopyWeekRequest copies one week's program into other weeks.
type CopyWeekRequest struct {
	ToWeeks []int `json:"toWeeks"`
}

// LogSetsRequest is the JSON body a lifter sends to save their sets.
type LogSetsRequest struct {
	Unit string   `json:"unit"` // "kg" or "lb"
	Sets []SetLog `json:"sets"`
}
