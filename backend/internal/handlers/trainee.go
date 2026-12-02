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
