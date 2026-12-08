package handlers

import (
	"errors"
	"net/http"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/progress"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// ProgressHandler serves the progress page: estimated 1-rep maxes, best
// lifts, weekly volume and planned vs done.
type ProgressHandler struct {
	Users    store.UserStore
	Workouts store.WorkoutStore
}

// NewProgressHandler creates a ProgressHandler.
func NewProgressHandler(users store.UserStore, workouts store.WorkoutStore) *ProgressHandler {
	return &ProgressHandler{Users: users, Workouts: workouts}
}

// GetProgress handles GET /api/v1/users/:uid/progress.
//
// Two people can see a trainee's progress: the trainee, and the coach they're
// linked to. Everyone else (and anyone asking about a coach) gets 404.
func (h *ProgressHandler) GetProgress(c echo.Context) error {
	me, err := currentProfile(c, h.Users)
	if err != nil {
		return err
	}

	ctx := c.Request().Context()
	notFound := echo.NewHTTPError(http.StatusNotFound, "progress not found")

	trainee, err := h.Users.GetUser(ctx, c.Param("uid"))
	if errors.Is(err, store.ErrUserNotFound) {
		return notFound
	}
	if err != nil {
		return err
	}

	isMe := trainee.UID == me.UID
	isMyTrainee := me.Role == models.RoleCoach && trainee.CoachID == me.UID
	if trainee.Role != models.RoleTrainee || (!isMe && !isMyTrainee) {
		return notFound
	}

	blocks, err := h.Workouts.ListWorkoutBlocksForTrainee(ctx, trainee.UID)
	if err != nil {
		return err
	}
	exercises, err := h.Workouts.ListExercisesForTrainee(ctx, trainee.UID)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, progress.Build(*trainee, blocks, exercises))
}
