package handlers

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// maxDisplayNameLength is the longest display name we allow.
const maxDisplayNameLength = 50

// UserHandler handles the /users routes.
type UserHandler struct {
	Store store.UserStore
}

// NewUserHandler creates a UserHandler that uses the given store.
func NewUserHandler(s store.UserStore) *UserHandler {
	return &UserHandler{Store: s}
}

// CreateUser handles POST /api/v1/users.
//
// The frontend calls this right after a user signs up (or signs in with
// Google) to save their profile. If the profile already exists, we return it
// instead of failing, so it's safe to call more than once.
func (h *UserHandler) CreateUser(c echo.Context) error {
	// 1. Get the logged-in user. auth.Middleware already checked their token.
	authUser, ok := auth.UserFromContext(c)
	if !ok {
		return echo.NewHTTPError(http.StatusUnauthorized, "not authenticated")
	}

	// 2. Read the JSON body.
	var req models.CreateUserRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "invalid request body")
	}

	// 3. Validate the display name. Google sign-ins may not send one,
	//    so fall back to the name on their Google account.
	displayName := strings.TrimSpace(req.DisplayName)
	if displayName == "" {
		displayName = authUser.Name
	}
	if displayName == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "displayName is required")
	}
	if len(displayName) > maxDisplayNameLength {
		return echo.NewHTTPError(http.StatusBadRequest, "displayName must be 50 characters or fewer")
	}

	// 4. Build the user and save it.
	user := &models.User{
		UID:         authUser.UID,
		Email:       authUser.Email,
		DisplayName: displayName,
		CreatedAt:   time.Now().UTC(),
	}

	err := h.Store.CreateUser(c.Request().Context(), user)
	if errors.Is(err, store.ErrUserExists) {
		// They already have a profile, so return the saved one.
		existing, getErr := h.Store.GetUser(c.Request().Context(), authUser.UID)
		if getErr != nil {
			return getErr
		}
		return c.JSON(http.StatusOK, existing)
	}
	if err != nil {
		return err // Echo turns this into a 500 error
	}

	return c.JSON(http.StatusCreated, user)
}

// GetMe handles GET /api/v1/users/me and returns the logged-in user's profile.
func (h *UserHandler) GetMe(c echo.Context) error {
	authUser, ok := auth.UserFromContext(c)
	if !ok {
		return echo.NewHTTPError(http.StatusUnauthorized, "not authenticated")
	}

	user, err := h.Store.GetUser(c.Request().Context(), authUser.UID)
	if errors.Is(err, store.ErrUserNotFound) {
		return echo.NewHTTPError(http.StatusNotFound, "user profile not found")
	}
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, user)
}
