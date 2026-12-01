package handlers

import (
	"net/http"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/auth"
)

// MeResponse describes the authenticated user.
type MeResponse struct {
	UID   string `json:"uid"`
	Email string `json:"email"`
}

// Me returns the identity of the caller. Requires auth.Middleware.
func Me(c echo.Context) error {
	u, ok := auth.UserFromContext(c)
	if !ok {
		return echo.NewHTTPError(http.StatusUnauthorized, "not authenticated")
	}
	return c.JSON(http.StatusOK, MeResponse{UID: u.UID, Email: u.Email})
}
