package handlers

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/files"
	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// Limits for workout blocks.
const (
	maxBlockTitleLength       = 100
	maxBlockDescriptionLength = 1000
	maxBlockWeeks             = 52
	maxDaysPerWeek            = 7
)

// CoachBlockHandler lets a coach look at a trainee's blocks and create, edit
// and delete them.
type CoachBlockHandler struct {
	Users    store.UserStore
	Workouts store.WorkoutStore
	Files    files.Deleter // deletes video files when a block is deleted
}

// NewCoachBlockHandler creates a CoachBlockHandler.
func NewCoachBlockHandler(users store.UserStore, workouts store.WorkoutStore, fileDeleter files.Deleter) *CoachBlockHandler {
	return &CoachBlockHandler{Users: users, Workouts: workouts, Files: fileDeleter}
}

// ---- Helpers ----

// loadMyTrainee checks the caller is a coach and loads the trainee from the
// :uid URL parameter. It returns 404 unless the trainee is this coach's.
func (h *CoachBlockHandler) loadMyTrainee(c echo.Context) (*models.User, *models.User, error) {
	coach, err := requireRole(c, h.Users, models.RoleCoach)
	if err != nil {
		return nil, nil, err
	}

	trainee, err := h.Users.GetUser(c.Request().Context(), c.Param("uid"))
	if errors.Is(err, store.ErrUserNotFound) || (err == nil && trainee.CoachID != coach.UID) {
		return nil, nil, echo.NewHTTPError(http.StatusNotFound, "trainee not found")
	}
	if err != nil {
		return nil, nil, err
	}
	return coach, trainee, nil
}

// loadCoachBlock checks the caller is a coach and loads the block from the
// :blockId URL parameter. It returns 404 unless the block belongs to one of
// this coach's trainees.
func (h *CoachBlockHandler) loadCoachBlock(c echo.Context) (*models.WorkoutBlock, error) {
	if _, err := requireRole(c, h.Users, models.RoleCoach); err != nil {
		return nil, err
	}
	// The coach passed requireRole, so loadViewableBlock only lets them
	// through if the block's trainee is linked to them.
	access, err := loadViewableBlock(c, h.Users, h.Workouts)
	if err != nil {
		return nil, err
	}
	return access.Block, nil
}

// readBlockRequest reads and checks the body for creating or editing a block.
// It returns the cleaned-up values and the parsed start date.
func readBlockRequest(c echo.Context) (models.BlockRequest, time.Time, error) {
	var req models.BlockRequest
	if err := c.Bind(&req); err != nil {
		return req, time.Time{}, echo.NewHTTPError(http.StatusBadRequest, "invalid request body")
	}
	req.Title = strings.TrimSpace(req.Title)
	req.Description = strings.TrimSpace(req.Description)

	bad := func(msg string) (models.BlockRequest, time.Time, error) {
		return req, time.Time{}, echo.NewHTTPError(http.StatusBadRequest, msg)
	}
	switch {
	case req.Title == "":
		return bad("title is required")
	case tooLong(req.Title, maxBlockTitleLength):
		return bad("title must be 100 characters or fewer")
	case tooLong(req.Description, maxBlockDescriptionLength):
		return bad("description must be 1000 characters or fewer")
	case req.Weeks < 1 || req.Weeks > maxBlockWeeks:
		return bad("weeks must be between 1 and 52")
	case req.DaysPerWeek < 1 || req.DaysPerWeek > maxDaysPerWeek:
		return bad("days per week must be between 1 and 7")
	}

	// "2006-01-02" is Go's way of saying "a date like YYYY-MM-DD".
	// time.Parse gives midnight UTC on that date.
	start, err := time.Parse("2006-01-02", req.StartDate)
	if err != nil {
		return bad("start date must look like 2027-01-04")
	}
	return req, start, nil
}

// ---- Handlers ----

// GetTrainee handles GET /api/v1/coach/trainees/:uid.
// It returns the trainee's profile and their workout blocks.
func (h *CoachBlockHandler) GetTrainee(c echo.Context) error {
	_, trainee, err := h.loadMyTrainee(c)
	if err != nil {
		return err
	}

	blocks, err := h.Workouts.ListWorkoutBlocksForTrainee(c.Request().Context(), trainee.UID)
	if err != nil {
		return err
	}
	now := time.Now()
	for i := range blocks {
		blocks[i].Status = blocks[i].StatusAt(now)
	}
	return c.JSON(http.StatusOK, models.TraineeOverview{Trainee: *trainee, Blocks: blocks})
}

// CreateBlock handles POST /api/v1/coach/trainees/:uid/workout-blocks.
func (h *CoachBlockHandler) CreateBlock(c echo.Context) error {
	coach, trainee, err := h.loadMyTrainee(c)
	if err != nil {
		return err
	}
	req, start, err := readBlockRequest(c)
	if err != nil {
		return err
	}

	block := &models.WorkoutBlock{
		TraineeID:   trainee.UID,
		CoachID:     coach.UID,
		Title:       req.Title,
		Description: req.Description,
		Weeks:       req.Weeks,
		DaysPerWeek: req.DaysPerWeek,
		StartDate:   start,
		CreatedAt:   time.Now().UTC(),
	}
	if err := h.Workouts.CreateWorkoutBlock(c.Request().Context(), block); err != nil {
		return err
	}
	block.Status = block.StatusAt(time.Now())
	return c.JSON(http.StatusCreated, block)
}

// UpdateBlock handles PUT /api/v1/coach/workout-blocks/:blockId.
//
// If the block gets shorter, videos and notes outside the new weeks or days
// are kept, just hidden. They show up again if the block gets longer.
func (h *CoachBlockHandler) UpdateBlock(c echo.Context) error {
	block, err := h.loadCoachBlock(c)
	if err != nil {
		return err
	}
	req, start, err := readBlockRequest(c)
	if err != nil {
		return err
	}

	block.Title = req.Title
	block.Description = req.Description
	block.Weeks = req.Weeks
	block.DaysPerWeek = req.DaysPerWeek
	block.StartDate = start
	if err := h.Workouts.UpdateWorkoutBlock(c.Request().Context(), block); err != nil {
		return err
	}
	block.Status = block.StatusAt(time.Now())
	return c.JSON(http.StatusOK, block)
}

// DeleteBlock handles DELETE /api/v1/coach/workout-blocks/:blockId.
//
// It deletes everything in the block: videos (records and files), day notes,
// comments and exercises, and finally the block itself. The block goes last, so if
// something fails halfway the coach can simply press Delete again.
func (h *CoachBlockHandler) DeleteBlock(c echo.Context) error {
	block, err := h.loadCoachBlock(c)
	if err != nil {
		return err
	}
	ctx := c.Request().Context()

	// 1. Videos: delete the record, then try to delete the file.
	videos, err := h.Workouts.ListVideosForBlock(ctx, block.ID)
	if err != nil {
		return err
	}
	for _, v := range videos {
		if err := h.Workouts.DeleteVideo(ctx, v.ID); err != nil {
			return err
		}
		// A file we couldn't delete isn't worth failing the request over.
		if err := h.Files.Delete(ctx, v.StoragePath); err != nil {
			c.Logger().Warnf("could not delete video file %q: %v", v.StoragePath, err)
		}
	}

	// 2. Day notes.
	logs, err := h.Workouts.ListDayLogsForBlock(ctx, block.ID)
	if err != nil {
		return err
	}
	for _, l := range logs {
		if err := h.Workouts.DeleteDayLog(ctx, l.ID); err != nil {
			return err
		}
	}

	// 3. Comments.
	comments, err := h.Workouts.ListCommentsForBlock(ctx, block.ID)
	if err != nil {
		return err
	}
	for _, cm := range comments {
		if err := h.Workouts.DeleteComment(ctx, cm.ID); err != nil {
			return err
		}
	}

	// 4. Exercises (the program and the lifter's logged sets).
	exercises, err := h.Workouts.ListExercisesForBlock(ctx, block.ID)
	if err != nil {
		return err
	}
	for _, ex := range exercises {
		if err := h.Workouts.DeleteExercise(ctx, ex.ID); err != nil {
			return err
		}
	}

	// 5. The block itself.
	if err := h.Workouts.DeleteWorkoutBlock(ctx, block.ID); err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}
