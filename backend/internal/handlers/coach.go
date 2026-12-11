package handlers

import (
	"errors"
	"net/http"
	"strings"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// CoachHandler handles the /coach routes. Only coaches can use them.
type CoachHandler struct {
	Store store.UserStore
}

// NewCoachHandler creates a CoachHandler that uses the given store.
func NewCoachHandler(s store.UserStore) *CoachHandler {
	return &CoachHandler{Store: s}
}

// ListTrainees handles GET /api/v1/coach/trainees.
func (h *CoachHandler) ListTrainees(c echo.Context) error {
	coach, err := requireRole(c, h.Store, models.RoleCoach)
	if err != nil {
		return err
	}

	trainees, err := h.Store.ListTrainees(c.Request().Context(), coach.UID)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, trainees)
}

// AddTrainee handles POST /api/v1/coach/trainees.
//
// It doesn't link the trainee straight away: it sends them a request, which
// they accept or decline on their home page. Otherwise any coach could add
// any lifter (and see their profile and training) just by knowing their email.
//
// The answer is the same whether the email exists, belongs to a coach, or
// belongs to a lifter who already has a coach, so this form can't be used to
// find out who uses IronVault. The one exception is the coach's own lifters.
func (h *CoachHandler) AddTrainee(c echo.Context) error {
	coach, err := requireRole(c, h.Store, models.RoleCoach)
	if err != nil {
		return err
	}

	var req models.AddTraineeRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "invalid request body")
	}
	email := strings.ToLower(strings.TrimSpace(req.Email))
	if email == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "email is required")
	}

	sent := models.AddTraineeResponse{
		Message: "If " + email + " has a lifter account without a coach, they'll see your request on their home page.",
	}

	trainee, err := h.Store.GetUserByEmail(c.Request().Context(), email)
	if errors.Is(err, store.ErrUserNotFound) {
		return c.JSON(http.StatusAccepted, sent)
	}
	if err != nil {
		return err
	}
	if trainee.Role == models.RoleTrainee && trainee.CoachID == coach.UID {
		return echo.NewHTTPError(http.StatusConflict, "that lifter is already on your list")
	}
	if trainee.Role != models.RoleTrainee || trainee.CoachID != "" {
		return c.JSON(http.StatusAccepted, sent) // nothing to do, but don't say why
	}

	// Save the request. A newer request replaces an older one.
	trainee.PendingCoachID = coach.UID
	if err := h.Store.UpdateUser(c.Request().Context(), trainee); err != nil {
		return err
	}
	return c.JSON(http.StatusAccepted, sent)
}

// RemoveTrainee handles DELETE /api/v1/coach/trainees/:uid.
//
// It only unlinks the trainee from this coach. Their account stays.
func (h *CoachHandler) RemoveTrainee(c echo.Context) error {
	coach, err := requireRole(c, h.Store, models.RoleCoach)
	if err != nil {
		return err
	}

	trainee, err := h.Store.GetUser(c.Request().Context(), c.Param("uid"))
	// Use the same 404 whether the user doesn't exist or belongs to another
	// coach, so coaches can't learn anything about other coaches' trainees.
	if errors.Is(err, store.ErrUserNotFound) || (err == nil && trainee.CoachID != coach.UID) {
		return echo.NewHTTPError(http.StatusNotFound, "trainee not found")
	}
	if err != nil {
		return err
	}

	trainee.CoachID = ""
	if err := h.Store.UpdateUser(c.Request().Context(), trainee); err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}
