package handlers

import (
	"errors"
	"net/http"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// TraineeHandler handles the /trainee routes. Only trainees can use them.
type TraineeHandler struct {
	Store store.UserStore
}

// NewTraineeHandler creates a TraineeHandler that uses the given store.
func NewTraineeHandler(s store.UserStore) *TraineeHandler {
	return &TraineeHandler{Store: s}
}

// GetCoach handles GET /api/v1/trainee/coach and returns the trainee's coach.
func (h *TraineeHandler) GetCoach(c echo.Context) error {
	trainee, err := requireRole(c, h.Store, models.RoleTrainee)
	if err != nil {
		return err
	}
	if trainee.CoachID == "" {
		return echo.NewHTTPError(http.StatusNotFound, "no coach yet")
	}

	coach, err := h.Store.GetUser(c.Request().Context(), trainee.CoachID)
	if errors.Is(err, store.ErrUserNotFound) {
		return echo.NewHTTPError(http.StatusNotFound, "no coach yet")
	}
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, coach)
}

// loadCoachRequest returns the coach who asked to add this trainee, or 404
// if there's no request (or that coach no longer exists).
func (h *TraineeHandler) loadCoachRequest(c echo.Context, trainee *models.User) (*models.User, error) {
	notFound := echo.NewHTTPError(http.StatusNotFound, "no coach request")
	if trainee.PendingCoachID == "" {
		return nil, notFound
	}
	coach, err := h.Store.GetUser(c.Request().Context(), trainee.PendingCoachID)
	if errors.Is(err, store.ErrUserNotFound) || (err == nil && coach.Role != models.RoleCoach) {
		return nil, notFound
	}
	if err != nil {
		return nil, err
	}
	return coach, nil
}

// GetCoachRequest handles GET /api/v1/trainee/coach-request.
// It returns the name and photo of the coach who asked to add this trainee.
func (h *TraineeHandler) GetCoachRequest(c echo.Context) error {
	trainee, err := requireRole(c, h.Store, models.RoleTrainee)
	if err != nil {
		return err
	}
	coach, err := h.loadCoachRequest(c, trainee)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, models.SummaryOf(*coach))
}

// AcceptCoachRequest handles POST /api/v1/trainee/coach-request/accept.
// The trainee agrees, so the coach becomes their coach. Returns the coach.
func (h *TraineeHandler) AcceptCoachRequest(c echo.Context) error {
	trainee, err := requireRole(c, h.Store, models.RoleTrainee)
	if err != nil {
		return err
	}
	if trainee.CoachID != "" {
		return echo.NewHTTPError(http.StatusConflict, "you already have a coach")
	}
	coach, err := h.loadCoachRequest(c, trainee)
	if err != nil {
		return err
	}

	trainee.CoachID = coach.UID
	trainee.PendingCoachID = ""
	if err := h.Store.UpdateUser(c.Request().Context(), trainee); err != nil {
		return err
	}
	return c.JSON(http.StatusOK, coach)
}

// DeclineCoachRequest handles DELETE /api/v1/trainee/coach-request.
// It throws the request away. Declining when there's none is fine.
func (h *TraineeHandler) DeclineCoachRequest(c echo.Context) error {
	trainee, err := requireRole(c, h.Store, models.RoleTrainee)
	if err != nil {
		return err
	}
	if trainee.PendingCoachID != "" {
		trainee.PendingCoachID = ""
		if err := h.Store.UpdateUser(c.Request().Context(), trainee); err != nil {
			return err
		}
	}
	return c.NoContent(http.StatusNoContent)
}
