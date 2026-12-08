package handlers

import (
	"context"
	"net/http"
	"testing"
	"time"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/files"
	"github.com/bebo561/ironvault/backend/internal/models"
)

// coachBlockTest reuses the logTest data (block-1 belongs to our trainee,
// who is linked to coachUser) and adds a CoachBlockHandler on top.
type coachBlockTest struct {
	logTest
	cb    *CoachBlockHandler
	files *files.MemoryDeleter
}

func newCoachBlockTest(t *testing.T) coachBlockTest {
	t.Helper()
	lt := newLogTest(t)
	deleter := &files.MemoryDeleter{}
	return coachBlockTest{
		logTest: lt,
		cb:      NewCoachBlockHandler(lt.users, lt.workouts, deleter),
		files:   deleter,
	}
}

const validBlockBody = `{"title":" Peaking ","description":"Get strong","startDate":"2027-01-04","weeks":4,"daysPerWeek":3}`

func TestGetTraineeOverview(t *testing.T) {
	ct := newCoachBlockTest(t)
	c, rec := logContext(http.MethodGet, "", coachAuth, "uid", traineeUser.UID)
	if err := ct.cb.GetTrainee(c); err != nil {
		t.Fatal(err)
	}
	got := decode[models.TraineeOverview](t, rec)
	if got.Trainee.UID != traineeUser.UID || len(got.Blocks) != 1 || got.Blocks[0].Status != models.StatusActive {
		t.Errorf("overview = %+v", got)
	}
}

func TestCoachRoutesHideOtherTrainees(t *testing.T) {
	ct := newCoachBlockTest(t)
	other := &auth.User{UID: otherCoach.UID}

	c, _ := logContext(http.MethodGet, "", other, "uid", traineeUser.UID)
	expectHTTPError(t, ct.cb.GetTrainee(c), http.StatusNotFound)

	c, _ = logContext(http.MethodPost, validBlockBody, other, "uid", traineeUser.UID)
	expectHTTPError(t, ct.cb.CreateBlock(c), http.StatusNotFound)

	c, _ = logContext(http.MethodPut, validBlockBody, other, "blockId", "block-1")
	expectHTTPError(t, ct.cb.UpdateBlock(c), http.StatusNotFound)

	c, _ = logContext(http.MethodDelete, "", other, "blockId", "block-1")
	expectHTTPError(t, ct.cb.DeleteBlock(c), http.StatusNotFound)

	// Trainees can't use the coach routes at all.
	c, _ = logContext(http.MethodDelete, "", traineeAuth, "blockId", "block-1")
	expectHTTPError(t, ct.cb.DeleteBlock(c), http.StatusForbidden)
}

func TestCreateBlock(t *testing.T) {
	ct := newCoachBlockTest(t)
	c, rec := logContext(http.MethodPost, validBlockBody, coachAuth, "uid", traineeUser.UID)
	if err := ct.cb.CreateBlock(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201", rec.Code)
	}

	got := decode[models.WorkoutBlock](t, rec)
	wantStart := time.Date(2027, 1, 4, 0, 0, 0, 0, time.UTC)
	if got.ID == "" || got.Title != "Peaking" || got.Weeks != 4 || got.DaysPerWeek != 3 ||
		got.TraineeID != traineeUser.UID || got.CoachID != coachUser.UID || !got.StartDate.Equal(wantStart) {
		t.Errorf("block = %+v", got)
	}
	blocks, _ := ct.workouts.ListWorkoutBlocksForTrainee(context.Background(), traineeUser.UID)
	if len(blocks) != 2 {
		t.Errorf("trainee has %d blocks, want 2", len(blocks))
	}
}

func TestBlockValidation(t *testing.T) {
	tests := []struct {
		name, body string
	}{
		{"missing title", `{"title":" ","startDate":"2027-01-04","weeks":4,"daysPerWeek":3}`},
		{"bad date", `{"title":"A","startDate":"Jan 4","weeks":4,"daysPerWeek":3}`},
		{"no weeks", `{"title":"A","startDate":"2027-01-04","weeks":0,"daysPerWeek":3}`},
		{"too many weeks", `{"title":"A","startDate":"2027-01-04","weeks":53,"daysPerWeek":3}`},
		{"no days", `{"title":"A","startDate":"2027-01-04","weeks":4,"daysPerWeek":0}`},
		{"too many days", `{"title":"A","startDate":"2027-01-04","weeks":4,"daysPerWeek":8}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			ct := newCoachBlockTest(t)
			c, _ := logContext(http.MethodPost, tt.body, coachAuth, "uid", traineeUser.UID)
			expectHTTPError(t, ct.cb.CreateBlock(c), http.StatusBadRequest)

			c, _ = logContext(http.MethodPut, tt.body, coachAuth, "blockId", "block-1")
			expectHTTPError(t, ct.cb.UpdateBlock(c), http.StatusBadRequest)
		})
	}
}

func TestUpdateBlock(t *testing.T) {
	ct := newCoachBlockTest(t)
	c, rec := logContext(http.MethodPut, validBlockBody, coachAuth, "blockId", "block-1")
	if err := ct.cb.UpdateBlock(c); err != nil {
		t.Fatal(err)
	}
	got := decode[models.WorkoutBlock](t, rec)
	if got.ID != "block-1" || got.Title != "Peaking" || got.Weeks != 4 || got.DaysPerWeek != 3 || got.Status != models.StatusUpcoming {
		t.Errorf("block = %+v", got)
	}
	saved, _ := ct.workouts.GetWorkoutBlock(context.Background(), "block-1")
	if saved.Title != "Peaking" || saved.TraineeID != traineeUser.UID {
		t.Errorf("saved = %+v", saved)
	}
}

func TestDeleteBlockDeletesEverything(t *testing.T) {
	ct := newCoachBlockTest(t)
	v := ct.addVideo(t, 1, 1, "Squat")
	ct.addSummary(t, 1, 1, "Good")
	ct.comment(t, coachAuth, "1", "1", `{"videoId":"`+v.ID+`","text":"Nice"}`)
	ex := models.Exercise{BlockID: "block-1", TraineeID: traineeUser.UID, Week: 1, Day: 1, Name: "Squat", Sets: 3, Reps: 5}
	if err := ct.workouts.CreateExercise(context.Background(), &ex); err != nil {
		t.Fatal(err)
	}

	c, rec := logContext(http.MethodDelete, "", coachAuth, "blockId", "block-1")
	if err := ct.cb.DeleteBlock(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusNoContent {
		t.Errorf("status = %d, want 204", rec.Code)
	}

	ctx := context.Background()
	if _, err := ct.workouts.GetWorkoutBlock(ctx, "block-1"); err == nil {
		t.Error("block still exists")
	}
	videos, _ := ct.workouts.ListVideosForBlock(ctx, "block-1")
	logs, _ := ct.workouts.ListDayLogsForBlock(ctx, "block-1")
	comments, _ := ct.workouts.ListCommentsForBlock(ctx, "block-1")
	exercises, _ := ct.workouts.ListExercisesForBlock(ctx, "block-1")
	if len(videos)+len(logs)+len(comments)+len(exercises) != 0 {
		t.Errorf("left behind: %d videos, %d logs, %d comments, %d exercises", len(videos), len(logs), len(comments), len(exercises))
	}
	if paths := ct.files.Paths(); len(paths) != 1 || paths[0] != testVideoPath {
		t.Errorf("deleted files = %v, want [%s]", paths, testVideoPath)
	}
	// The other trainee's block is untouched.
	if _, err := ct.workouts.GetWorkoutBlock(ctx, "other-block"); err != nil {
		t.Errorf("other block: %v", err)
	}
}
