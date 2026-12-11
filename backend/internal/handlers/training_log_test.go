package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

const (
	testVideoURL  = "https://firebasestorage.googleapis.com/v0/b/demo/o/video.mp4?alt=media"
	testVideoPath = "workout-videos/trainee-1/block-1/123-squat.mp4"
)

// logTest holds a TrainingLogHandler whose stores contain:
//   - our coach and trainee (from helpers_test.go), linked together,
//     plus a second coach and a second trainee
//   - "block-1": 3 weeks, 4 days per week, belongs to our trainee, started 10 days ago
//   - "other-block": belongs to the second trainee
type logTest struct {
	h        *TrainingLogHandler
	users    *store.MemoryUserStore
	workouts *store.MemoryWorkoutStore
}

var otherTrainee = models.User{UID: "trainee-2", Email: "t2@ironvault.dev", DisplayName: "Other", Role: models.RoleTrainee}

func newLogTest(t *testing.T) logTest {
	t.Helper()
	users := store.NewMemoryUserStore()
	seedUser(t, users, coachUser)
	seedUser(t, users, otherCoach)
	linked := traineeUser
	linked.CoachID = coachUser.UID
	seedUser(t, users, linked)
	seedUser(t, users, otherTrainee)

	workouts := store.NewMemoryWorkoutStore()
	addBlock(t, workouts, models.WorkoutBlock{
		ID: "block-1", TraineeID: traineeUser.UID, CoachID: coachUser.UID, Title: "Strength",
		Weeks: 3, DaysPerWeek: 4, StartDate: time.Now().AddDate(0, 0, -10), // so we're in week 2
	})
	addBlock(t, workouts, models.WorkoutBlock{
		ID: "other-block", TraineeID: otherTrainee.UID, Title: "Not yours", Weeks: 2, StartDate: time.Now(),
	})
	return logTest{h: NewTrainingLogHandler(users, workouts), users: users, workouts: workouts}
}

// logContext builds a request context with URL parameters, e.g.
// logContext(http.MethodGet, "", traineeAuth, "blockId", "block-1", "week", "2").
func logContext(method, body string, user *auth.User, params ...string) (echo.Context, *httptest.ResponseRecorder) {
	c, rec := newContext(method, body, user)
	var names, values []string
	for i := 0; i+1 < len(params); i += 2 {
		names = append(names, params[i])
		values = append(values, params[i+1])
	}
	c.SetParamNames(names...)
	c.SetParamValues(values...)
	return c, rec
}

// dayParams returns the URL parameters for a day of block-1.
func dayParams(week, day string) []string {
	return []string{"blockId", "block-1", "week", week, "day", day}
}

func (lt logTest) addVideo(t *testing.T, week, day int, title string) models.WorkoutVideo {
	t.Helper()
	v := models.WorkoutVideo{
		BlockID: "block-1", TraineeID: traineeUser.UID, Week: week, Day: day, Title: title,
		VideoURL: testVideoURL, StoragePath: testVideoPath, CreatedAt: time.Now(),
	}
	if err := lt.workouts.CreateVideo(context.Background(), &v); err != nil {
		t.Fatal(err)
	}
	return v
}

func (lt logTest) addSummary(t *testing.T, week, day int, summary string) {
	t.Helper()
	log := models.DayLog{ID: models.DayLogID("block-1", week, day), BlockID: "block-1", Week: week, Day: day, Summary: summary}
	if err := lt.workouts.SaveDayLog(context.Background(), &log); err != nil {
		t.Fatal(err)
	}
}

func decode[T any](t *testing.T, rec *httptest.ResponseRecorder) T {
	t.Helper()
	var v T
	if err := json.Unmarshal(rec.Body.Bytes(), &v); err != nil {
		t.Fatalf("decode %s: %v", rec.Body, err)
	}
	return v
}

// ---- Block, week and day pages ----

func TestGetBlock(t *testing.T) {
	lt := newLogTest(t)
	lt.addVideo(t, 1, 1, "a")
	lt.addVideo(t, 1, 2, "b")
	lt.addVideo(t, 2, 1, "c")
	lt.addSummary(t, 1, 1, "felt great")
	lt.addSummary(t, 1, 2, "   ") // blank notes don't count

	c, rec := logContext(http.MethodGet, "", traineeAuth, "blockId", "block-1")
	if err := lt.h.GetBlock(c); err != nil {
		t.Fatal(err)
	}
	got := decode[models.BlockDetail](t, rec)

	if got.Block.Title != "Strength" || got.Block.Status != models.StatusActive {
		t.Errorf("block = %+v", got.Block)
	}
	if len(got.Weeks) != 3 {
		t.Fatalf("got %d weeks, want 3", len(got.Weeks))
	}
	w1, w2 := got.Weeks[0], got.Weeks[1]
	if w1.VideoCount != 2 || w1.DaysLogged != 1 || w1.IsCurrent {
		t.Errorf("week 1 = %+v", w1)
	}
	if w2.VideoCount != 1 || !w2.IsCurrent {
		t.Errorf("week 2 = %+v", w2)
	}
	if days := w2.EndDate.Sub(w2.StartDate).Hours() / 24; days != 6 {
		t.Errorf("week 2 spans %v days, want 6", days)
	}
}

func TestGetWeek(t *testing.T) {
	lt := newLogTest(t)
	lt.addVideo(t, 2, 3, "a")
	lt.addVideo(t, 2, 3, "b")
	lt.addVideo(t, 1, 3, "other week")
	lt.addSummary(t, 2, 1, "tired")

	c, rec := logContext(http.MethodGet, "", traineeAuth, "blockId", "block-1", "week", "2")
	if err := lt.h.GetWeek(c); err != nil {
		t.Fatal(err)
	}
	got := decode[models.WeekDetail](t, rec)

	if got.Week != 2 || len(got.Days) != 4 {
		t.Fatalf("got week %d with %d days, want week 2 with 4", got.Week, len(got.Days))
	}
	if !got.Days[0].HasSummary || got.Days[0].VideoCount != 0 {
		t.Errorf("day 1 = %+v", got.Days[0])
	}
	if got.Days[2].VideoCount != 2 || got.Days[2].HasSummary {
		t.Errorf("day 3 = %+v", got.Days[2])
	}
}

func TestGetDay(t *testing.T) {
	lt := newLogTest(t)
	lt.addVideo(t, 2, 1, "Squat top set")
	lt.addVideo(t, 2, 2, "Other day")
	lt.addSummary(t, 2, 1, "Heavy but good")

	c, rec := logContext(http.MethodGet, "", traineeAuth, dayParams("2", "1")...)
	if err := lt.h.GetDay(c); err != nil {
		t.Fatal(err)
	}
	got := decode[models.DayDetail](t, rec)

	if len(got.Videos) != 1 || got.Videos[0].Title != "Squat top set" {
		t.Errorf("videos = %+v", got.Videos)
	}
	if got.Summary != "Heavy but good" {
		t.Errorf("summary = %q", got.Summary)
	}
}

func TestGetDayEmptyListsAreNotNull(t *testing.T) {
	lt := newLogTest(t)
	c, rec := logContext(http.MethodGet, "", traineeAuth, dayParams("1", "1")...)
	if err := lt.h.GetDay(c); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(rec.Body.String(), `"videos":[]`) {
		t.Errorf("body = %s, want an empty videos list", rec.Body)
	}
}

func TestPagesNotFound(t *testing.T) {
	tests := []struct {
		name   string
		params []string
	}{
		{"unknown block", []string{"blockId", "nope", "week", "1", "day", "1"}},
		{"someone else's block", []string{"blockId", "other-block", "week", "1", "day", "1"}},
		{"week 0", dayParams("0", "1")},
		{"week past the end", dayParams("4", "1")},
		{"week not a number", dayParams("two", "1")},
		{"day past the end", dayParams("1", "5")},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			lt := newLogTest(t)
			c, _ := logContext(http.MethodGet, "", traineeAuth, tt.params...)
			expectHTTPError(t, lt.h.GetDay(c), http.StatusNotFound)
		})
	}
}

func TestCoachCanViewTheirTraineesPages(t *testing.T) {
	lt := newLogTest(t)
	lt.addVideo(t, 1, 1, "Squat")

	c, rec := logContext(http.MethodGet, "", coachAuth, "blockId", "block-1")
	if err := lt.h.GetBlock(c); err != nil {
		t.Fatal(err)
	}
	block := decode[models.BlockDetail](t, rec)
	if block.Trainee.UID != traineeUser.UID || block.Trainee.DisplayName != traineeUser.DisplayName {
		t.Errorf("trainee = %+v", block.Trainee)
	}

	c, rec = logContext(http.MethodGet, "", coachAuth, dayParams("1", "1")...)
	if err := lt.h.GetDay(c); err != nil {
		t.Fatal(err)
	}
	if day := decode[models.DayDetail](t, rec); len(day.Videos) != 1 {
		t.Errorf("coach sees %d videos, want 1", len(day.Videos))
	}
}

func TestPagesHiddenFromOthers(t *testing.T) {
	tests := []struct {
		name string
		user *auth.User
	}{
		{"another coach", &auth.User{UID: otherCoach.UID}},
		{"another trainee", &auth.User{UID: otherTrainee.UID}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			lt := newLogTest(t)
			c, _ := logContext(http.MethodGet, "", tt.user, "blockId", "block-1")
			expectHTTPError(t, lt.h.GetBlock(c), http.StatusNotFound)
		})
	}
}

func TestCoachLosesAccessWhenUnlinked(t *testing.T) {
	lt := newLogTest(t)
	trainee, _ := lt.users.GetUser(context.Background(), traineeUser.UID)
	trainee.CoachID = ""
	if err := lt.users.UpdateUser(context.Background(), trainee); err != nil {
		t.Fatal(err)
	}

	c, _ := logContext(http.MethodGet, "", coachAuth, "blockId", "block-1")
	expectHTTPError(t, lt.h.GetBlock(c), http.StatusNotFound)
}

func TestCoachCannotUploadOrWriteNotes(t *testing.T) {
	lt := newLogTest(t)
	c, _ := logContext(http.MethodPut, `{"summary":"hi"}`, coachAuth, dayParams("1", "1")...)
	expectHTTPError(t, lt.h.SaveSummary(c), http.StatusForbidden)
}

// ---- Videos ----

func TestAddVideo(t *testing.T) {
	lt := newLogTest(t)
	body := `{"title":" Squat 3x5 ","note":"Felt fast","videoUrl":"` + testVideoURL + `","storagePath":"` + testVideoPath + `"}`

	c, rec := logContext(http.MethodPost, body, traineeAuth, dayParams("2", "3")...)
	if err := lt.h.AddVideo(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201", rec.Code)
	}

	got := decode[models.WorkoutVideo](t, rec)
	if got.ID == "" || got.Title != "Squat 3x5" || got.Week != 2 || got.Day != 3 || got.TraineeID != traineeUser.UID {
		t.Errorf("video = %+v", got)
	}
	saved, _ := lt.workouts.ListVideosForBlock(context.Background(), "block-1")
	if len(saved) != 1 {
		t.Errorf("saved %d videos, want 1", len(saved))
	}
}

func TestAddVideoValidation(t *testing.T) {
	tests := []struct {
		name, title, note, url, path string
	}{
		{"missing title", "  ", "", testVideoURL, testVideoPath},
		{"title too long", strings.Repeat("a", 101), "", testVideoURL, testVideoPath},
		{"note too long", "Squat", strings.Repeat("a", 1001), testVideoURL, testVideoPath},
		{"url from another website", "Squat", "", "https://evil.example.com/v.mp4", testVideoPath},
		{"file in someone else's folder", "Squat", "", testVideoURL, "workout-videos/trainee-2/block-1/v.mp4"},
		{"path climbing out of your folder", "Squat", "", testVideoURL, "workout-videos/trainee-1/../trainee-2/v.mp4"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			lt := newLogTest(t)
			body, _ := json.Marshal(models.CreateVideoRequest{Title: tt.title, Note: tt.note, VideoURL: tt.url, StoragePath: tt.path})
			c, _ := logContext(http.MethodPost, string(body), traineeAuth, dayParams("1", "1")...)
			expectHTTPError(t, lt.h.AddVideo(c), http.StatusBadRequest)
		})
	}
}

func TestUpdateVideo(t *testing.T) {
	lt := newLogTest(t)
	v := lt.addVideo(t, 1, 1, "Old title")

	c, rec := logContext(http.MethodPut, `{"title":"New title","note":"New note"}`, traineeAuth, "videoId", v.ID)
	if err := lt.h.UpdateVideo(c); err != nil {
		t.Fatal(err)
	}
	got := decode[models.WorkoutVideo](t, rec)
	if got.Title != "New title" || got.Note != "New note" || got.VideoURL != testVideoURL {
		t.Errorf("video = %+v", got)
	}
}

func TestUpdateVideoErrors(t *testing.T) {
	lt := newLogTest(t)
	v := lt.addVideo(t, 1, 1, "Mine")

	// Another trainee can't edit it, and unknown IDs are 404 too.
	otherAuth := &auth.User{UID: otherTrainee.UID}
	c, _ := logContext(http.MethodPut, `{"title":"Hacked"}`, otherAuth, "videoId", v.ID)
	expectHTTPError(t, lt.h.UpdateVideo(c), http.StatusNotFound)

	c, _ = logContext(http.MethodPut, `{"title":"x"}`, traineeAuth, "videoId", "nope")
	expectHTTPError(t, lt.h.UpdateVideo(c), http.StatusNotFound)

	c, _ = logContext(http.MethodPut, `{"title":""}`, traineeAuth, "videoId", v.ID)
	expectHTTPError(t, lt.h.UpdateVideo(c), http.StatusBadRequest)
}

func TestDeleteVideo(t *testing.T) {
	lt := newLogTest(t)
	v := lt.addVideo(t, 1, 1, "Delete me")

	otherAuth := &auth.User{UID: otherTrainee.UID}
	c, _ := logContext(http.MethodDelete, "", otherAuth, "videoId", v.ID)
	expectHTTPError(t, lt.h.DeleteVideo(c), http.StatusNotFound)

	c, rec := logContext(http.MethodDelete, "", traineeAuth, "videoId", v.ID)
	if err := lt.h.DeleteVideo(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusNoContent {
		t.Errorf("status = %d, want 204", rec.Code)
	}
	if _, err := lt.workouts.GetVideo(context.Background(), v.ID); err != store.ErrVideoNotFound {
		t.Errorf("video still exists (err = %v)", err)
	}
}

// ---- Day notes ----

func TestSaveSummary(t *testing.T) {
	lt := newLogTest(t)

	for _, text := range []string{"First try", "Changed my mind"} {
		c, _ := logContext(http.MethodPut, `{"summary":"`+text+`"}`, traineeAuth, dayParams("1", "2")...)
		if err := lt.h.SaveSummary(c); err != nil {
			t.Fatal(err)
		}
	}

	logs, _ := lt.workouts.ListDayLogsForBlock(context.Background(), "block-1")
	if len(logs) != 1 || logs[0].Summary != "Changed my mind" {
		t.Errorf("logs = %+v, want one log with the latest text", logs)
	}
}

func TestSaveSummaryTooLong(t *testing.T) {
	lt := newLogTest(t)
	c, _ := logContext(http.MethodPut, `{"summary":"`+strings.Repeat("a", 2001)+`"}`, traineeAuth, dayParams("1", "1")...)
	expectHTTPError(t, lt.h.SaveSummary(c), http.StatusBadRequest)
}
