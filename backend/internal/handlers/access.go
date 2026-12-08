package handlers

import (
	"errors"
	"net/http"
	"time"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// blockAccess is what loadViewableBlock returns: who is calling, whose block
// it is, and the block itself.
type blockAccess struct {
	Viewer  *models.User // the logged-in user (the trainee or their coach)
	Trainee *models.User // the trainee the block belongs to
	Block   *models.WorkoutBlock
}

// loadViewableBlock loads the block from the :blockId URL parameter and checks
// the caller may see it. Two people can:
//   - the trainee the block belongs to
//   - the coach that trainee is linked to right now
//
// Everyone else gets 404, so nobody can find out about other people's blocks.
func loadViewableBlock(c echo.Context, users store.UserStore, workouts store.WorkoutStore) (*blockAccess, error) {
	return loadViewableBlockByID(c, users, workouts, c.Param("blockId"))
}

// loadViewableBlockByID is loadViewableBlock for when the block ID doesn't
// come from the URL (for example, it comes from an exercise we loaded).
func loadViewableBlockByID(c echo.Context, users store.UserStore, workouts store.WorkoutStore, blockID string) (*blockAccess, error) {
	viewer, err := currentProfile(c, users)
	if err != nil {
		return nil, err
	}

	ctx := c.Request().Context()
	notFound := echo.NewHTTPError(http.StatusNotFound, "workout block not found")

	block, err := workouts.GetWorkoutBlock(ctx, blockID)
	if errors.Is(err, store.ErrWorkoutBlockNotFound) {
		return nil, notFound
	}
	if err != nil {
		return nil, err
	}

	trainee, err := users.GetUser(ctx, block.TraineeID)
	if errors.Is(err, store.ErrUserNotFound) {
		return nil, notFound
	}
	if err != nil {
		return nil, err
	}

	isOwner := viewer.Role == models.RoleTrainee && viewer.UID == trainee.UID
	isCoach := viewer.Role == models.RoleCoach && trainee.CoachID == viewer.UID
	if !isOwner && !isCoach {
		return nil, notFound
	}

	block.Status = block.StatusAt(time.Now())
	return &blockAccess{Viewer: viewer, Trainee: trainee, Block: block}, nil
}
