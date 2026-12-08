package models

import (
	"fmt"
	"time"
)

// WorkoutVideo is a video a trainee uploaded for one day of a workout block,
// for example a video of their heaviest squat set.
//
// The video file itself lives in Firebase Storage. We only save its URL and
// its path (the path is needed to delete the file later).
type WorkoutVideo struct {
	ID          string    `json:"id" firestore:"id"`
	BlockID     string    `json:"blockId" firestore:"blockId"`
	TraineeID   string    `json:"traineeId" firestore:"traineeId"`
	Week        int       `json:"week" firestore:"week"`
	Day         int       `json:"day" firestore:"day"`
	Title       string    `json:"title" firestore:"title"`
	Note        string    `json:"note" firestore:"note"`               // comments about this video
	VideoURL    string    `json:"videoUrl" firestore:"videoUrl"`       // where to watch it
	StoragePath string    `json:"storagePath" firestore:"storagePath"` // where the file is in Firebase Storage
	CreatedAt   time.Time `json:"createdAt" firestore:"createdAt"`
}

// DayLog holds the trainee's note about how a whole training day felt.
// There is at most one DayLog per block, week and day (see DayLogID).
type DayLog struct {
	ID        string    `json:"id" firestore:"id"`
	BlockID   string    `json:"blockId" firestore:"blockId"`
	TraineeID string    `json:"traineeId" firestore:"traineeId"`
	Week      int       `json:"week" firestore:"week"`
	Day       int       `json:"day" firestore:"day"`
	Summary   string    `json:"summary" firestore:"summary"` // "how did the workout feel?"
	UpdatedAt time.Time `json:"updatedAt" firestore:"updatedAt"`
}

// DayLogID builds the document ID for a day's log, e.g. "abc123_w2_d3".
// Using a fixed ID means saving again overwrites the same log.
func DayLogID(blockID string, week, day int) string {
	return fmt.Sprintf("%s_w%d_d%d", blockID, week, day)
}

// ---- Request bodies ----

// CreateVideoRequest is sent after the frontend has uploaded a video file.
type CreateVideoRequest struct {
	Title       string `json:"title"`
	Note        string `json:"note"`
	VideoURL    string `json:"videoUrl"`
	StoragePath string `json:"storagePath"`
}

// UpdateVideoRequest changes a video's title and note.
type UpdateVideoRequest struct {
	Title string `json:"title"`
	Note  string `json:"note"`
}

// SaveSummaryRequest saves the "how did the workout feel?" note for a day.
type SaveSummaryRequest struct {
	Summary string `json:"summary"`
}

// ---- Responses ----

// WeekProgress is one week tile on the block page.
type WeekProgress struct {
	Week       int       `json:"week"`
	StartDate  time.Time `json:"startDate"`
	EndDate    time.Time `json:"endDate"`    // the last day of the week
	VideoCount int       `json:"videoCount"` // videos uploaded this week
	DaysLogged int       `json:"daysLogged"` // days with a "how it felt" note
	// Planned vs done: exercises the coach planned this week, and how many
	// of them the lifter has logged at least one finished set for.
	ExercisesPlanned int  `json:"exercisesPlanned"`
	ExercisesDone    int  `json:"exercisesDone"`
	IsCurrent        bool `json:"isCurrent"` // true if today is in this week
}

// UserSummary is the small piece of a user's profile that pages need to show
// who someone is (for example the lifter's name in the coach's breadcrumbs).
type UserSummary struct {
	UID         string `json:"uid"`
	DisplayName string `json:"displayName"`
	PhotoURL    string `json:"photoUrl,omitempty"`
}

// SummaryOf returns the UserSummary for a user.
func SummaryOf(u User) UserSummary {
	return UserSummary{UID: u.UID, DisplayName: u.DisplayName, PhotoURL: u.PhotoURL}
}

// BlockDetail is everything the block page needs.
type BlockDetail struct {
	Block   WorkoutBlock   `json:"block"`
	Trainee UserSummary    `json:"trainee"`
	Weeks   []WeekProgress `json:"weeks"`
}

// DayProgress is one day tile on the week page.
type DayProgress struct {
	Day        int  `json:"day"`
	VideoCount int  `json:"videoCount"`
	HasSummary bool `json:"hasSummary"`

	ExercisesPlanned int `json:"exercisesPlanned"`
	ExercisesDone    int `json:"exercisesDone"`
}

// WeekDetail is everything the week page needs.
type WeekDetail struct {
	Block     WorkoutBlock  `json:"block"`
	Trainee   UserSummary   `json:"trainee"`
	Week      int           `json:"week"`
	StartDate time.Time     `json:"startDate"`
	EndDate   time.Time     `json:"endDate"`
	Days      []DayProgress `json:"days"`
}

// DayDetail is everything the day page needs.
type DayDetail struct {
	Block     WorkoutBlock   `json:"block"`
	Trainee   UserSummary    `json:"trainee"`
	Week      int            `json:"week"`
	Day       int            `json:"day"`
	Exercises []Exercise     `json:"exercises"` // the day's program, in order
	Videos    []WorkoutVideo `json:"videos"`
	Summary   string         `json:"summary"`
	Comments  []Comment      `json:"comments"` // oldest first
}
