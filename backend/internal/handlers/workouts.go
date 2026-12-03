package handlers

import (
	"net/http"
	"time"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// WorkoutHandler handles the workout block routes.
type WorkoutHandler struct {
	Users    store.UserStore    // to check who is calling and their role
	Workouts store.WorkoutStore // where workout blocks are saved
}

// NewWorkoutHandler creates a WorkoutHandler.
func NewWorkoutHandler(users store.UserStore, workouts store.WorkoutStore) *WorkoutHandler {
	return &WorkoutHandler{Users: users, Workouts: workouts}
}

// ListMyWorkoutBlocks handles GET /api/v1/trainee/workout-blocks.
// It returns the logged-in trainee's workout blocks, newest first.
func (h *WorkoutHandler) ListMyWorkoutBlocks(c echo.Context) error {
	trainee, err := requireRole(c, h.Users, models.RoleTrainee)
	if err != nil {
		return err
	}

	blocks, err := h.Workouts.ListWorkoutBlocksForTrainee(c.Request().Context(), trainee.UID)
	if err != nil {
		return err
	}

	// Work out each block's status (upcoming / active / completed) for today.
	now := time.Now()
	for i := range blocks {
		blocks[i].Status = blocks[i].StatusAt(now)
	}

	return c.JSON(http.StatusOK, blocks)
}
