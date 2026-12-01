// Package handlers contains the HTTP handlers for the IronVault API.
package handlers

import (
	"net/http"

	"github.com/labstack/echo/v4"
)

// Health reports that the service is up.
func Health(c echo.Context) error {
	return c.JSON(http.StatusOK, map[string]string{"status": "ok"})
}
