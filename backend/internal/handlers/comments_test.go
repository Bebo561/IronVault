package handlers

import (
	"context"
	"net/http"
	"strings"
	"testing"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/models"
)

func (lt logTest) comment(t *testing.T, user *auth.User, week, day string, body string) models.Comment {
	t.Helper()
	c, rec := logContext(http.MethodPost, body, user, dayParams(week, day)...)
	if err := lt.h.AddComment(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201", rec.Code)
	}
	return decode[models.Comment](t, rec)
}

func TestTraineeAndCoachCanComment(t *testing.T) {
	lt := newLogTest(t)
	v := lt.addVideo(t, 1, 2, "Bench")

	// The coach replies to the video, the trainee replies back on the day note.
	fromCoach := lt.comment(t, coachAuth, "1", "2", `{"videoId":"`+v.ID+`","text":" Elbows in! "}`)
	fromTrainee := lt.comment(t, traineeAuth, "1", "2", `{"text":"Thanks coach"}`)

	if fromCoach.Text != "Elbows in!" || fromCoach.AuthorRole != models.RoleCoach ||
		fromCoach.AuthorName != coachUser.DisplayName || fromCoach.VideoID != v.ID || fromCoach.TraineeID != traineeUser.UID {
		t.Errorf("coach comment = %+v", fromCoach)
	}
	if fromTrainee.AuthorRole != models.RoleTrainee || fromTrainee.VideoID != "" {
		t.Errorf("trainee comment = %+v", fromTrainee)
	}

	// Both show up on the day page, oldest first. Other days' comments don't.
	lt.comment(t, traineeAuth, "1", "3", `{"text":"Another day"}`)
	c, rec := logContext(http.MethodGet, "", traineeAuth, dayParams("1", "2")...)
	if err := lt.h.GetDay(c); err != nil {
		t.Fatal(err)
	}
	day := decode[models.DayDetail](t, rec)
	if len(day.Comments) != 2 || day.Comments[0].ID != fromCoach.ID || day.Comments[1].ID != fromTrainee.ID {
		t.Errorf("comments = %+v", day.Comments)
	}
}

func TestAddCommentValidation(t *testing.T) {
	tests := []struct {
		name, body string
	}{
		{"empty text", `{"text":"   "}`},
		{"text too long", `{"text":"` + strings.Repeat("a", 1001) + `"}`},
		{"unknown video", `{"videoId":"nope","text":"hi"}`},
		{"video from another day", `{"videoId":"VIDEO","text":"hi"}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			lt := newLogTest(t)
			v := lt.addVideo(t, 1, 1, "Day one video")
			body := strings.Replace(tt.body, "VIDEO", v.ID, 1)
			c, _ := logContext(http.MethodPost, body, coachAuth, dayParams("1", "2")...)
			expectHTTPError(t, lt.h.AddComment(c), http.StatusBadRequest)
		})
	}
}

func TestAddCommentHiddenFromOthers(t *testing.T) {
	lt := newLogTest(t)
	c, _ := logContext(http.MethodPost, `{"text":"hi"}`, &auth.User{UID: otherCoach.UID}, dayParams("1", "1")...)
	expectHTTPError(t, lt.h.AddComment(c), http.StatusNotFound)
}

func TestDeleteComment(t *testing.T) {
	lt := newLogTest(t)
	cm := lt.comment(t, coachAuth, "1", "1", `{"text":"Nice"}`)

	// The trainee didn't write it, so they can't delete it.
	c, _ := logContext(http.MethodDelete, "", traineeAuth, "commentId", cm.ID)
	expectHTTPError(t, lt.h.DeleteComment(c), http.StatusNotFound)

	c, rec := logContext(http.MethodDelete, "", coachAuth, "commentId", cm.ID)
	if err := lt.h.DeleteComment(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusNoContent {
		t.Errorf("status = %d, want 204", rec.Code)
	}
	left, _ := lt.workouts.ListCommentsForBlock(context.Background(), "block-1")
	if len(left) != 0 {
		t.Errorf("%d comments left, want 0", len(left))
	}
}

func TestDeleteVideoDeletesItsComments(t *testing.T) {
	lt := newLogTest(t)
	v := lt.addVideo(t, 1, 1, "Squat")
	lt.comment(t, coachAuth, "1", "1", `{"videoId":"`+v.ID+`","text":"Deeper"}`)
	keep := lt.comment(t, coachAuth, "1", "1", `{"text":"Good day"}`)

	c, _ := logContext(http.MethodDelete, "", traineeAuth, "videoId", v.ID)
	if err := lt.h.DeleteVideo(c); err != nil {
		t.Fatal(err)
	}
	left, _ := lt.workouts.ListCommentsForBlock(context.Background(), "block-1")
	if len(left) != 1 || left[0].ID != keep.ID {
		t.Errorf("comments left = %+v, want only the day comment", left)
	}
}
