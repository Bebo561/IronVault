package models

import "time"

// The possible values of WorkoutBlock.Status.
const (
	StatusUpcoming  = "upcoming"  // hasn't started yet
	StatusActive    = "active"    // in progress right now
	StatusCompleted = "completed" // finished
)

// WorkoutBlock is a training program a coach assigns to a trainee,
// lasting a number of weeks (e.g. "Strength Block 1, 6 weeks").
type WorkoutBlock struct {
	ID          string    `json:"id" firestore:"id"`
	TraineeID   string    `json:"traineeId" firestore:"traineeId"` // who the block is for
	CoachID     string    `json:"coachId" firestore:"coachId"`     // who created it
	Title       string    `json:"title" firestore:"title"`
	Description string    `json:"description" firestore:"description"`
	Weeks       int       `json:"weeks" firestore:"weeks"`             // how long the block lasts
	DaysPerWeek int       `json:"daysPerWeek" firestore:"daysPerWeek"` // training days in each week (0 = use 7)
	StartDate   time.Time `json:"startDate" firestore:"startDate"`     // first day of the block
	CreatedAt   time.Time `json:"createdAt" firestore:"createdAt"`

	// Status is worked out from the dates every time we send a block to the
	// frontend, so it's never saved (`firestore:"-"` means "skip this field").
	Status string `json:"status" firestore:"-"`
}

// BlockRequest is the JSON body a coach sends to create or edit a block.
type BlockRequest struct {
	Title       string `json:"title"`
	Description string `json:"description"`
	StartDate   string `json:"startDate"` // a date like "2027-01-04"
	Weeks       int    `json:"weeks"`
	DaysPerWeek int    `json:"daysPerWeek"`
}

// defaultDaysPerWeek is used when a block doesn't say how many days it has.
const defaultDaysPerWeek = 7

// Days returns how many training days each week of the block has.
func (b WorkoutBlock) Days() int {
	if b.DaysPerWeek <= 0 {
		return defaultDaysPerWeek
	}
	return b.DaysPerWeek
}

// WeekStart returns the first moment of the given week (week 1 = StartDate).
func (b WorkoutBlock) WeekStart(week int) time.Time {
	return b.StartDate.AddDate(0, 0, 7*(week-1))
}

// HasWeek reports whether the block has the given week number (1, 2, 3, ...).
func (b WorkoutBlock) HasWeek(week int) bool {
	return week >= 1 && week <= b.Weeks
}

// HasWeekDay reports whether the block has the given week and day numbers.
func (b WorkoutBlock) HasWeekDay(week, day int) bool {
	return b.HasWeek(week) && day >= 1 && day <= b.Days()
}

// EndDate is the moment the block finishes: StartDate plus Weeks weeks.
func (b WorkoutBlock) EndDate() time.Time {
	return b.StartDate.AddDate(0, 0, 7*b.Weeks)
}

// StatusAt says whether the block is upcoming, active or completed at the
// given time. We pass "now" in (instead of calling time.Now() here) so tests
// can use fixed dates.
func (b WorkoutBlock) StatusAt(now time.Time) string {
	switch {
	case now.Before(b.StartDate):
		return StatusUpcoming
	case now.Before(b.EndDate()):
		return StatusActive
	default:
		return StatusCompleted
	}
}
