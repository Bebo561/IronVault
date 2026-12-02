package handlers

import (
	"errors"
	"net/http"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// currentProfile loads the profile of the logged-in user.
//
// Every handler that needs to know "who is calling and what's their role?"
// starts with this. It returns an echo.HTTPError (401 or 404) when it fails,
// so handlers can simply `return err`.
func currentProfile(c echo.Context, s store.UserStore) (*models.User, error) {
	authUser, ok := auth.UserFromContext(c)
	if !ok {
		return nil, echo.NewHTTPError(http.StatusUnauthorized, "not authenticated")
	}

	user, err := s.GetUser(c.Request().Context(), authUser.UID)
	if errors.Is(err, store.ErrUserNotFound) {
		return nil, echo.NewHTTPError(http.StatusNotFound, "user profile not found")
	}
	if err != nil {
		return nil, err
	}
	return user, nil
}

// requireRole is like currentProfile, but also returns 403 Forbidden if the
// user doesn't have the given role.
func requireRole(c echo.Context, s store.UserStore, role string) (*models.User, error) {
	user, err := currentProfile(c, s)
	if err != nil {
		return nil, err
	}
	if user.Role != role {
		return nil, echo.NewHTTPError(http.StatusForbidden, "only a "+role+" can do this")
	}
	return user, nil
}
