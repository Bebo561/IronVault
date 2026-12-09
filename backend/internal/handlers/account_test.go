package handlers

import (
	"context"
	"errors"
	"net/http"
	"slices"
	"testing"
	"time"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/files"
	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

type accountTest struct {
	logTest
	h        *AccountHandler
	invites  *store.MemoryInviteStore
	files    *files.MemoryDeleter
	accounts *auth.MemoryAccountDeleter
}

// newAccountTest starts from the training log test data: coach-1 coaches
// trainee-1, who has "block-1". It adds a video, two comments and an invite.
func newAccountTest(t *testing.T) accountTest {
	t.Helper()
	lt := newLogTest(t)
	at := accountTest{
		logTest:  lt,
		invites:  store.NewMemoryInviteStore(),
		files:    &files.MemoryDeleter{},
		accounts: &auth.MemoryAccountDeleter{},
	}
	at.h = NewAccountHandler(lt.users, lt.workouts, at.invites, at.files, at.accounts)

	ctx := context.Background()
	lt.addVideo(t, 1, 1, "Squat")
	for _, author := range []models.User{coachUser, traineeUser} {
		cm := models.Comment{BlockID: "block-1", TraineeID: traineeUser.UID, Week: 1, Day: 1,
			AuthorID: author.UID, AuthorName: author.DisplayName, AuthorRole: author.Role, Text: "hi", CreatedAt: time.Now()}
		if err := lt.workouts.CreateComment(ctx, &cm); err != nil {
			t.Fatal(err)
		}
	}
	now := time.Now()
	_ = at.invites.CreateInvite(ctx, &models.Invite{Code: "inv", CoachID: coachUser.UID, CreatedAt: now, ExpiresAt: now.Add(time.Hour)})
	return at
}

func (at accountTest) deleteMe(t *testing.T, user *auth.User) {
	t.Helper()
	c, rec := logContext(http.MethodDelete, "", user)
	if err := at.h.DeleteMe(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204", rec.Code)
	}
}

func TestDeleteMeTrainee(t *testing.T) {
	at := newAccountTest(t)
	ctx := context.Background()
	at.deleteMe(t, traineeAuth)

	if _, err := at.users.GetUser(ctx, traineeUser.UID); !errors.Is(err, store.ErrUserNotFound) {
		t.Errorf("profile still there: %v", err)
	}
	if got := at.accounts.UIDs(); !slices.Equal(got, []string{traineeUser.UID}) {
		t.Errorf("logins deleted = %v", got)
	}
	if _, err := at.workouts.GetWorkoutBlock(ctx, "block-1"); !errors.Is(err, store.ErrWorkoutBlockNotFound) {
		t.Errorf("block still there: %v", err)
	}
	if videos, _ := at.workouts.ListVideosForBlock(ctx, "block-1"); len(videos) != 0 {
		t.Errorf("videos left: %d", len(videos))
	}
	// Every comment on the block goes with it, even the coach's.
	if comments, _ := at.workouts.ListCommentsForBlock(ctx, "block-1"); len(comments) != 0 {
		t.Errorf("comments left: %d", len(comments))
	}
	paths := at.files.Paths()
	if !slices.Contains(paths, testVideoPath) || !slices.Contains(paths, "profile-photos/"+traineeUser.UID) {
		t.Errorf("files deleted = %v", paths)
	}
	// Someone else's block is untouched.
	if _, err := at.workouts.GetWorkoutBlock(ctx, "other-block"); err != nil {
		t.Errorf("other block deleted: %v", err)
	}
}

func TestDeleteMeCoach(t *testing.T) {
	at := newAccountTest(t)
	ctx := context.Background()
	at.deleteMe(t, coachAuth)

	if _, err := at.users.GetUser(ctx, coachUser.UID); !errors.Is(err, store.ErrUserNotFound) {
		t.Errorf("profile still there: %v", err)
	}
	if got := at.accounts.UIDs(); !slices.Equal(got, []string{coachUser.UID}) {
		t.Errorf("logins deleted = %v", got)
	}

	// The lifter keeps their account and training, without a coach.
	lifter, err := at.users.GetUser(ctx, traineeUser.UID)
	if err != nil || lifter.CoachID != "" {
		t.Errorf("lifter = %+v, %v", lifter, err)
	}
	if _, err := at.workouts.GetWorkoutBlock(ctx, "block-1"); err != nil {
		t.Errorf("lifter's block deleted: %v", err)
	}

	// Only the coach's comment is gone.
	comments, _ := at.workouts.ListCommentsForBlock(ctx, "block-1")
	if len(comments) != 1 || comments[0].AuthorID != traineeUser.UID {
		t.Errorf("comments left = %+v", comments)
	}
	if _, err := at.invites.GetInvite(ctx, "inv"); !errors.Is(err, store.ErrInviteNotFound) {
		t.Errorf("invite still there: %v", err)
	}
	// Other coaches' lifters keep theirs (otherTrainee had none to begin with).
	if other, _ := at.users.GetUser(ctx, otherCoach.UID); other == nil {
		t.Error("other coach deleted")
	}
}

func TestDeleteMeWithoutProfile(t *testing.T) {
	// Someone who signed in but never finished making a profile can still
	// delete their login.
	at := newAccountTest(t)
	ghost := &auth.User{UID: "ghost", Email: "ghost@ironvault.dev"}
	at.deleteMe(t, ghost)
	if got := at.accounts.UIDs(); !slices.Equal(got, []string{"ghost"}) {
		t.Errorf("logins deleted = %v", got)
	}
}

func TestDeleteMeCanBeRetried(t *testing.T) {
	at := newAccountTest(t)
	at.deleteMe(t, traineeAuth)
	at.deleteMe(t, traineeAuth)
}

func TestDeleteMeNotSignedIn(t *testing.T) {
	at := newAccountTest(t)
	c, _ := logContext(http.MethodDelete, "", nil)
	expectHTTPError(t, at.h.DeleteMe(c), http.StatusUnauthorized)
}
