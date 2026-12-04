// Package server assembles the Echo application and its routes.
package server

import (
	"net/http"

	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/config"
	"github.com/bebo561/ironvault/backend/internal/handlers"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// New builds the Echo instance with middleware and routes registered.
func New(cfg config.Config, verifier auth.TokenVerifier, users store.UserStore, workouts store.WorkoutStore) *echo.Echo {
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
	userHandler := handlers.NewUserHandler(users)
	protected.POST("/users", userHandler.CreateUser)
	protected.GET("/users/me", userHandler.GetMe)
	protected.PUT("/users/me", userHandler.UpdateMe)
	protected.PUT("/users/me/role", userHandler.SetRole)

	coachHandler := handlers.NewCoachHandler(users)
	protected.GET("/coach/trainees", coachHandler.ListTrainees)
	protected.POST("/coach/trainees", coachHandler.AddTrainee)
	protected.DELETE("/coach/trainees/:uid", coachHandler.RemoveTrainee)

	traineeHandler := handlers.NewTraineeHandler(users)
	protected.GET("/trainee/coach", traineeHandler.GetCoach)

	workoutHandler := handlers.NewWorkoutHandler(users, workouts)
	protected.GET("/trainee/workout-blocks", workoutHandler.ListMyWorkoutBlocks)

	// A trainee's training log: block → week → day, with videos and notes.
	logHandler := handlers.NewTrainingLogHandler(users, workouts)
	block := "/trainee/workout-blocks/:blockId"
	day := block + "/weeks/:week/days/:day"
	protected.GET(block, logHandler.GetBlock)
	protected.GET(block+"/weeks/:week", logHandler.GetWeek)
	protected.GET(day, logHandler.GetDay)
	protected.POST(day+"/videos", logHandler.AddVideo)
	protected.PUT(day+"/summary", logHandler.SaveSummary)
	protected.PUT("/trainee/videos/:videoId", logHandler.UpdateVideo)
	protected.DELETE("/trainee/videos/:videoId", logHandler.DeleteVideo)

	return e
}
