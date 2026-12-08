package handlers

import (
	"errors"
	"math"
	"net/http"
	"sort"
	"strings"
	"time"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/progress"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// Limits for exercises and logged sets. (maxWeight, 1500 kg or lb, is in users.go.)
const (
	maxExerciseNameLength  = 100
	maxExerciseNotesLength = 300
	maxSets                = 20
	maxReps                = 100
	maxPercent             = 100 // for loads written as "% of 1-rep max"
)

// ExerciseHandler handles the day-by-day program: coaches add, edit, move,
// delete and copy exercises, and lifters log the sets they did.
type ExerciseHandler struct {
	Users    store.UserStore
	Workouts store.WorkoutStore
}

// NewExerciseHandler creates an ExerciseHandler.
func NewExerciseHandler(users store.UserStore, workouts store.WorkoutStore) *ExerciseHandler {
	return &ExerciseHandler{Users: users, Workouts: workouts}
}

// ---- Helpers ----

// validRPE reports whether rpe is 0 ("not given") or between 5 and 10 in
// half steps (5, 5.5, 6, ... 10).
func validRPE(rpe float64) bool {
	if rpe == 0 {
		return true
	}
	return rpe >= 5 && rpe <= 10 && math.Mod(rpe*2, 1) == 0
}

// readExerciseRequest reads and checks the body for adding or editing an
// exercise. It returns the cleaned-up request.
func readExerciseRequest(c echo.Context) (models.ExerciseRequest, error) {
	var req models.ExerciseRequest
	if err := c.Bind(&req); err != nil {
		return req, echo.NewHTTPError(http.StatusBadRequest, "invalid request body")
	}
	req.Name = strings.TrimSpace(req.Name)
	req.Notes = strings.TrimSpace(req.Notes)

	bad := func(msg string) (models.ExerciseRequest, error) {
		return req, echo.NewHTTPError(http.StatusBadRequest, msg)
	}
	switch {
	case req.Name == "":
		return bad("name is required")
	case tooLong(req.Name, maxExerciseNameLength):
		return bad("name must be 100 characters or fewer")
	case req.Sets < 1 || req.Sets > maxSets:
		return bad("sets must be between 1 and 20")
	case req.Reps < 1 || req.Reps > maxReps:
		return bad("reps must be between 1 and 100")
	case req.LoadUnit != models.LoadUnitKg && req.LoadUnit != models.LoadUnitLb && req.LoadUnit != models.LoadUnitPercent:
		return bad(`loadUnit must be "kg", "lb" or "%"`)
	case req.LoadUnit == models.LoadUnitPercent && (req.Load < 0 || req.Load > maxPercent):
		return bad("a percentage load must be between 0 and 100")
	case req.Load < 0 || req.Load > maxWeight:
		return bad("load must be between 0 and 1500")
	case !validRPE(req.TargetRPE):
		return bad("target RPE must be between 5 and 10, in steps of 0.5")
	case tooLong(req.Notes, maxExerciseNotesLength):
		return bad("notes must be 300 characters or fewer")
	}
	return req, nil
}

// applyExerciseRequest copies the coach's planned values onto an exercise.
func applyExerciseRequest(ex *models.Exercise, req models.ExerciseRequest) {
	ex.Name = req.Name
	ex.Sets = req.Sets
	ex.Reps = req.Reps
	ex.Load = req.Load
	ex.LoadUnit = req.LoadUnit
	ex.TargetRPE = req.TargetRPE
	ex.Notes = req.Notes
}

// loadExercise loads the exercise from the :exerciseId URL parameter and
// checks the caller has the given role and may see the exercise's block.
// Everyone else gets 404, the same as for blocks.
func (h *ExerciseHandler) loadExercise(c echo.Context, role string) (*blockAccess, *models.Exercise, error) {
	if _, err := requireRole(c, h.Users, role); err != nil {
		return nil, nil, err
	}

	notFound := echo.NewHTTPError(http.StatusNotFound, "exercise not found")
	ex, err := h.Workouts.GetExercise(c.Request().Context(), c.Param("exerciseId"))
	if errors.Is(err, store.ErrExerciseNotFound) {
		return nil, nil, notFound
	}
	if err != nil {
		return nil, nil, err
	}

	access, err := loadViewableBlockByID(c, h.Users, h.Workouts, ex.BlockID)
	var httpErr *echo.HTTPError
	if errors.As(err, &httpErr) && httpErr.Code == http.StatusNotFound {
		return nil, nil, notFound // say "exercise", not "block", not found
	}
	if err != nil {
		return nil, nil, err
	}
	// If the coach shortened the block, exercises in removed weeks or days
	// are hidden, so they can't be changed either.
	if !access.Block.HasWeekDay(ex.Week, ex.Day) {
		return nil, nil, notFound
	}
	return access, ex, nil
}

// loadCoachBlock checks the caller is a coach and loads the :blockId block,
// returning 404 unless it belongs to one of their trainees.
func (h *ExerciseHandler) loadCoachBlock(c echo.Context) (*models.WorkoutBlock, error) {
	if _, err := requireRole(c, h.Users, models.RoleCoach); err != nil {
		return nil, err
	}
	access, err := loadViewableBlock(c, h.Users, h.Workouts)
	if err != nil {
		return nil, err
	}
	return access.Block, nil
}

// dayExercises returns the exercises on one day of a block, in order.
func (h *ExerciseHandler) dayExercises(c echo.Context, blockID string, week, day int) ([]models.Exercise, error) {
	all, err := h.Workouts.ListExercisesForBlock(c.Request().Context(), blockID)
	if err != nil {
		return nil, err
	}
	return filterDay(all, week, day), nil
}

// filterDay keeps only the exercises on the given week and day.
// The store already sorts them, so the result is in order.
func filterDay(all []models.Exercise, week, day int) []models.Exercise {
	result := []models.Exercise{}
	for _, ex := range all {
		if ex.Week == week && ex.Day == day {
			result = append(result, ex)
		}
	}
	return result
}

// ---- Coach: planning the program ----

// CreateExercise handles
// POST /api/v1/coach/workout-blocks/:blockId/weeks/:week/days/:day/exercises.
// The new exercise goes at the end of the day's list.
func (h *ExerciseHandler) CreateExercise(c echo.Context) error {
	block, err := h.loadCoachBlock(c)
	if err != nil {
		return err
	}
	week, day, err := parseWeekDay(c, block)
	if err != nil {
		return err
	}
	req, err := readExerciseRequest(c)
	if err != nil {
		return err
	}

	existing, err := h.dayExercises(c, block.ID, week, day)
	if err != nil {
		return err
	}
	order := 1
	for _, ex := range existing {
		if ex.Order >= order {
			order = ex.Order + 1
		}
	}

	ex := &models.Exercise{
		BlockID:   block.ID,
		TraineeID: block.TraineeID,
		Week:      week,
		Day:       day,
		Order:     order,
		CreatedAt: time.Now().UTC(),
	}
	applyExerciseRequest(ex, req)
	if err := h.Workouts.CreateExercise(c.Request().Context(), ex); err != nil {
		return err
	}
	return c.JSON(http.StatusCreated, ex)
}

// UpdateExercise handles PUT /api/v1/coach/exercises/:exerciseId.
// The lifter's logged sets are kept, except sets past the new number of sets.
func (h *ExerciseHandler) UpdateExercise(c echo.Context) error {
	_, ex, err := h.loadExercise(c, models.RoleCoach)
	if err != nil {
		return err
	}
	req, err := readExerciseRequest(c)
	if err != nil {
		return err
	}

	applyExerciseRequest(ex, req)
	kept := []models.SetLog{}
	for _, s := range ex.Logged {
		if s.Set <= ex.Sets {
			kept = append(kept, s)
		}
	}
	ex.Logged = kept

	if err := h.Workouts.UpdateExercise(c.Request().Context(), ex); err != nil {
		return err
	}
	return c.JSON(http.StatusOK, ex)
}

// DeleteExercise handles DELETE /api/v1/coach/exercises/:exerciseId.
func (h *ExerciseHandler) DeleteExercise(c echo.Context) error {
	_, ex, err := h.loadExercise(c, models.RoleCoach)
	if err != nil {
		return err
	}
	if err := h.Workouts.DeleteExercise(c.Request().Context(), ex.ID); err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}

// MoveExercise handles PUT /api/v1/coach/exercises/:exerciseId/move with a
// body like {"direction": "up"}. It swaps the exercise with its neighbour
// and returns the day's exercises in their new order.
func (h *ExerciseHandler) MoveExercise(c echo.Context) error {
	_, ex, err := h.loadExercise(c, models.RoleCoach)
	if err != nil {
		return err
	}
	var req models.MoveExerciseRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "invalid request body")
	}
	if req.Direction != "up" && req.Direction != "down" {
		return echo.NewHTTPError(http.StatusBadRequest, `direction must be "up" or "down"`)
	}

	list, err := h.dayExercises(c, ex.BlockID, ex.Week, ex.Day)
	if err != nil {
		return err
	}

	// Find the exercise in the list, and the neighbour to swap with.
	index := -1
	for i := range list {
		if list[i].ID == ex.ID {
			index = i
		}
	}
	other := index - 1
	if req.Direction == "down" {
		other = index + 1
	}

	// Already at the top (or bottom)? Nothing to do.
	if index < 0 || other < 0 || other >= len(list) {
		return c.JSON(http.StatusOK, list)
	}

	// Swap the two, then number the whole day 1, 2, 3, ... so the orders
	// stay tidy even after exercises were deleted.
	list[index], list[other] = list[other], list[index]
	ctx := c.Request().Context()
	for i := range list {
		if list[i].Order == i+1 {
			continue // already in the right place
		}
		list[i].Order = i + 1
		if err := h.Workouts.UpdateExercise(ctx, &list[i]); err != nil {
			return err
		}
	}
	return c.JSON(http.StatusOK, list)
}

// CopyWeek handles POST /api/v1/coach/workout-blocks/:blockId/weeks/:week/copy
// with a body like {"toWeeks": [2, 3, 4]}.
//
// It REPLACES the program of each target week with a copy of this week's
// (without the lifter's logged sets). The frontend asks the coach to confirm.
func (h *ExerciseHandler) CopyWeek(c echo.Context) error {
	block, err := h.loadCoachBlock(c)
	if err != nil {
		return err
	}
	fromWeek, err := parseWeek(c, block)
	if err != nil {
		return err
	}

	var req models.CopyWeekRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "invalid request body")
	}
	if len(req.ToWeeks) == 0 {
		return echo.NewHTTPError(http.StatusBadRequest, "choose at least one week to copy to")
	}
	targets := map[int]bool{}
	for _, w := range req.ToWeeks {
		if !block.HasWeek(w) || w == fromWeek {
			return echo.NewHTTPError(http.StatusBadRequest, "toWeeks must be other weeks of this block")
		}
		targets[w] = true
	}

	ctx := c.Request().Context()
	all, err := h.Workouts.ListExercisesForBlock(ctx, block.ID)
	if err != nil {
		return err
	}

	// 1. Remove what's already planned in the target weeks.
	for _, ex := range all {
		if targets[ex.Week] {
			if err := h.Workouts.DeleteExercise(ctx, ex.ID); err != nil {
				return err
			}
		}
	}

	// 2. Copy this week's exercises into each target week.
	now := time.Now().UTC()
	copied := 0
	for _, ex := range all {
		if ex.Week != fromWeek || !block.HasWeekDay(ex.Week, ex.Day) {
			continue
		}
		for w := range targets {
			copyOf := models.Exercise{
				BlockID:   ex.BlockID,
				TraineeID: ex.TraineeID,
				Week:      w,
				Day:       ex.Day,
				Order:     ex.Order,
				Name:      ex.Name,
				Sets:      ex.Sets,
				Reps:      ex.Reps,
				Load:      ex.Load,
				LoadUnit:  ex.LoadUnit,
				TargetRPE: ex.TargetRPE,
				Notes:     ex.Notes,
				CreatedAt: now,
			}
			if err := h.Workouts.CreateExercise(ctx, &copyOf); err != nil {
				return err
			}
			copied++
		}
	}

	return c.JSON(http.StatusOK, map[string]int{"copied": copied})
}

// ---- Lifter: logging what they did ----

// LogSets handles PUT /api/v1/trainee/exercises/:exerciseId/log.
// It replaces the lifter's logged sets for the exercise. If a squat, bench
// or deadlift set beats the best lift on their profile, the profile is
// updated and the response lists the new personal records.
func (h *ExerciseHandler) LogSets(c echo.Context) error {
	// A trainee only gets past loadExercise for their own exercises.
	access, ex, err := h.loadExercise(c, models.RoleTrainee)
	if err != nil {
		return err
	}

	var req models.LogSetsRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "invalid request body")
	}
	if req.Unit != models.UnitsKg && req.Unit != models.UnitsLb {
		return echo.NewHTTPError(http.StatusBadRequest, `unit must be "kg" or "lb"`)
	}

	seen := map[int]bool{}
	for _, s := range req.Sets {
		switch {
		case s.Set < 1 || s.Set > ex.Sets:
			return echo.NewHTTPError(http.StatusBadRequest, "set numbers must match the planned sets")
		case seen[s.Set]:
			return echo.NewHTTPError(http.StatusBadRequest, "each set can only be logged once")
		case s.Weight < 0 || s.Weight > maxWeight:
			return echo.NewHTTPError(http.StatusBadRequest, "weight must be between 0 and 1500")
		case s.Reps < 0 || s.Reps > maxReps:
			return echo.NewHTTPError(http.StatusBadRequest, "reps must be between 0 and 100")
		case !validRPE(s.RPE):
			return echo.NewHTTPError(http.StatusBadRequest, "RPE must be between 5 and 10, in steps of 0.5")
		}
		seen[s.Set] = true
	}

	sets := append([]models.SetLog{}, req.Sets...)
	sort.Slice(sets, func(i, j int) bool { return sets[i].Set < sets[j].Set })

	ex.Logged = sets
	ex.LoggedUnit = req.Unit
	ex.LoggedAt = time.Now().UTC()
	ctx := c.Request().Context()
	if err := h.Workouts.UpdateExercise(ctx, ex); err != nil {
		return err
	}

	// New best lift? Raise it on the lifter's profile.
	lifter := access.Viewer
	newPRs := progress.NewPRs(*lifter, *ex)
	for _, pr := range newPRs {
		progress.SetBest(lifter, pr.Lift, pr.Weight)
	}
	if len(newPRs) > 0 {
		if err := h.Users.UpdateUser(ctx, lifter); err != nil {
			return err
		}
	} else {
		newPRs = []models.PersonalRecord{} // send [] rather than null
	}

	return c.JSON(http.StatusOK, models.LogSetsResponse{Exercise: *ex, NewPRs: newPRs})
}
