// Package server assembles the Echo application and its routes.
package server

import (
	"net/http"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
	"golang.org/x/time/rate"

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
	Limits   Limits        // rate limits; leave empty for DefaultLimits
}

// Limits says how many requests one IP address may make.
// Burst is how many can come at once before the per-second rate kicks in.
//
// The counts live in memory, so each running copy of the server (each Cloud
// Run instance) counts separately. That's fine for a small app; a big one
// would keep the counts in something shared like Redis.
type Limits struct {
	PerSecond float64 // all API requests
	Burst     int

	InvitePerSecond float64 // the public invite lookup, which needs no sign-in
	InviteBurst     int
}

// DefaultLimits are generous for a real person clicking around, but stop
// scripts from hammering the API or guessing invite codes.
var DefaultLimits = Limits{PerSecond: 20, Burst: 40, InvitePerSecond: 1, InviteBurst: 5}

// MaxBodySize is the biggest request body the API accepts. Videos and photos
// go straight to Firebase Storage, so the API only ever gets small JSON.
const MaxBodySize = "1M"

// rateLimit builds Echo's rate limiting middleware, keyed by IP address.
func rateLimit(perSecond float64, burst int) echo.MiddlewareFunc {
	return middleware.RateLimiterWithConfig(middleware.RateLimiterConfig{
		Store: middleware.NewRateLimiterMemoryStoreWithConfig(middleware.RateLimiterMemoryStoreConfig{
			Rate:      rate.Limit(perSecond),
			Burst:     burst,
			ExpiresIn: 3 * time.Minute, // forget IPs we haven't seen for a while
		}),
		DenyHandler: func(c echo.Context, _ string, _ error) error {
			return echo.NewHTTPError(http.StatusTooManyRequests, "too many requests, please slow down and try again")
		},
	})
}

// New builds the Echo instance with middleware and routes registered.
func New(cfg config.Config, deps Deps) *echo.Echo {
	verifier, users, workouts, fileDeleter := deps.Verifier, deps.Users, deps.Workouts, deps.Files
	limits := deps.Limits
	if limits == (Limits{}) {
		limits = DefaultLimits
	}

	e := echo.New()
	e.HideBanner = true
	// In production requests reach us through Firebase Hosting and Cloud Run,
	// which put the visitor's real IP in the X-Forwarded-For header. The rate
	// limits need the real IP, not the proxy's.
	e.IPExtractor = echo.ExtractIPFromXFFHeader()

	e.Use(middleware.RequestID())
	e.Use(middleware.Logger())
	e.Use(middleware.Recover())
	e.Use(middleware.Secure())
	e.Use(middleware.BodyLimit(MaxBodySize)) // bigger bodies get 413
	e.Use(middleware.CORSWithConfig(middleware.CORSConfig{
		AllowOrigins: cfg.AllowedOrigins,
		AllowMethods: []string{http.MethodGet, http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete, http.MethodOptions},
		AllowHeaders: []string{echo.HeaderOrigin, echo.HeaderContentType, echo.HeaderAccept, echo.HeaderAuthorization},
	}))

	e.GET("/healthz", handlers.Health)

	api := e.Group("/api/v1", rateLimit(limits.PerSecond, limits.Burst))
	api.GET("/health", handlers.Health)

	// Invite links: anyone can look one up (even before signing up).
	inviteHandler := handlers.NewInviteHandler(users, deps.Invites)
	api.GET("/invites/:code", inviteHandler.GetInvite, rateLimit(limits.InvitePerSecond, limits.InviteBurst))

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
	// A coach asked to add this lifter by email; the lifter decides.
	protected.GET("/trainee/coach-request", traineeHandler.GetCoachRequest)
	protected.POST("/trainee/coach-request/accept", traineeHandler.AcceptCoachRequest)
	protected.DELETE("/trainee/coach-request", traineeHandler.DeclineCoachRequest)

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
