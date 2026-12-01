// Package server assembles the Echo application and its routes.
package server

import (
	"net/http"

	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/config"
	"github.com/bebo561/ironvault/backend/internal/handlers"
)

// New builds the Echo instance with middleware and routes registered.
func New(cfg config.Config, verifier auth.TokenVerifier) *echo.Echo {
	e := echo.New()
	e.HideBanner = true

	e.Use(middleware.RequestID())
	e.Use(middleware.Logger())
	e.Use(middleware.Recover())
	e.Use(middleware.Secure())
	e.Use(middleware.CORSWithConfig(middleware.CORSConfig{
		AllowOrigins: cfg.AllowedOrigins,
		AllowMethods: []string{http.MethodGet, http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete, http.MethodOptions},
		AllowHeaders: []string{echo.HeaderOrigin, echo.HeaderContentType, echo.HeaderAccept, echo.HeaderAuthorization},
	}))

	e.GET("/healthz", handlers.Health)

	api := e.Group("/api/v1")
	api.GET("/health", handlers.Health)

	// Routes below require a valid Firebase ID token.
	protected := api.Group("", auth.Middleware(verifier))
	protected.GET("/me", handlers.Me)

	return e
}
