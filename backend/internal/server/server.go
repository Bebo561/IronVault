// Package server assembles the Echo application and its routes.
package server

import (
	"net/http"

	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/config"
	"github.com/bebo561/ironvault/backend/internal/files"
	"github.com/bebo561/ironvault/backend/internal/handlers"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// Deps are the things the server needs to talk to the outside world.
// main.go passes the real Firebase versions; tests pass in-memory fakes.
type Deps struct {
	Verifier auth.TokenVerifier  // checks sign-in tokens
	Accounts auth.AccountDeleter // deletes Firebase logins
	Users    store.UserStore
	Workouts store.WorkoutStore
	Invites  store.InviteStore
	Files    files.Deleter // deletes files in Firebase Storage
}

// New builds the Echo instance with middleware and routes registered.
func New(cfg config.Config, deps Deps) *echo.Echo {
	verifier, users, workouts, fileDeleter := deps.Verifier, deps.Users, deps.Workouts, deps.Files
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

	// Invite links: anyone can look one up (even before signing up).
	inviteHandler := handlers.NewInviteHandler(users, deps.Invites)
	api.GET("/invites/:code", inviteHandler.GetInvite)

	// Routes below require a valid Firebase ID token.
	protected := api.Group("", auth.Middleware(verifier))
	userHandler := handlers.NewUserHandler(users)
	protected.POST("/users", userHandler.CreateUser)
	protected.GET("/users/me", userHandler.GetMe)
	protected.PUT("/users/me", userHandler.UpdateMe)
	protected.PUT("/users/me/role", userHandler.SetRole)
	protected.GET("/users/:uid", userHandler.GetUser) // coaches and their trainees only

	// Deleting your own account (all your data and your login).
	accountHandler := handlers.NewAccountHandler(users, workouts, deps.Invites, fileDeleter, deps.Accounts)
	protected.DELETE("/users/me", accountHandler.DeleteMe)

	// Invite links: coaches make them, signed-in users accept them.
	protected.POST("/coach/invites", inviteHandler.CreateInvite)
	protected.POST("/invites/:code/accept", inviteHandler.AcceptInvite)

	coachHandler := handlers.NewCoachHandler(users)
	protected.GET("/coach/trainees", coachHandler.ListTrainees)
	protected.POST("/coach/trainees", coachHandler.AddTrainee)
	protected.DELETE("/coach/trainees/:uid", coachHandler.RemoveTrainee)

	traineeHandler := handlers.NewTraineeHandler(users)
	protected.GET("/trainee/coach", traineeHandler.GetCoach)

	workoutHandler := handlers.NewWorkoutHandler(users, workouts)
	protected.GET("/trainee/workout-blocks", workoutHandler.ListMyWorkoutBlocks)

	// The training log: block → week → day, with videos, notes and comments.
	logHandler := handlers.NewTrainingLogHandler(users, workouts)

	// Viewing pages and commenting: the trainee and their coach.
	block := "/workout-blocks/:blockId"
	day := block + "/weeks/:week/days/:day"
	protected.GET(block, logHandler.GetBlock)
	protected.GET(block+"/weeks/:week", logHandler.GetWeek)
	protected.GET(day, logHandler.GetDay)
	protected.POST(day+"/comments", logHandler.AddComment)
	protected.DELETE("/comments/:commentId", logHandler.DeleteComment)

	// Uploading videos and writing day notes: the trainee only.
	traineeDay := "/trainee/workout-blocks/:blockId/weeks/:week/days/:day"
	protected.POST(traineeDay+"/videos", logHandler.AddVideo)
	protected.PUT(traineeDay+"/summary", logHandler.SaveSummary)
	protected.PUT("/trainee/videos/:videoId", logHandler.UpdateVideo)
	protected.DELETE("/trainee/videos/:videoId", logHandler.DeleteVideo)

	// Coaches managing their trainees' workout blocks.
	coachBlocks := handlers.NewCoachBlockHandler(users, workouts, fileDeleter)
	protected.GET("/coach/trainees/:uid", coachBlocks.GetTrainee)
	protected.POST("/coach/trainees/:uid/workout-blocks", coachBlocks.CreateBlock)
	protected.PUT("/coach/workout-blocks/:blockId", coachBlocks.UpdateBlock)
	protected.DELETE("/coach/workout-blocks/:blockId", coachBlocks.DeleteBlock)

	// The day-by-day program: coaches plan exercises, lifters log their sets.
	exercises := handlers.NewExerciseHandler(users, workouts)
	coachBlock := "/coach/workout-blocks/:blockId"
	protected.POST(coachBlock+"/weeks/:week/days/:day/exercises", exercises.CreateExercise)
	protected.POST(coachBlock+"/weeks/:week/copy", exercises.CopyWeek)
	protected.PUT("/coach/exercises/:exerciseId", exercises.UpdateExercise)
	protected.PUT("/coach/exercises/:exerciseId/move", exercises.MoveExercise)
	protected.DELETE("/coach/exercises/:exerciseId", exercises.DeleteExercise)
	protected.PUT("/trainee/exercises/:exerciseId/log", exercises.LogSets)

	// Progress charts and best lifts: the lifter and their coach.
	progressHandler := handlers.NewProgressHandler(users, workouts)
	protected.GET("/users/:uid/progress", progressHandler.GetProgress)

	return e
}
