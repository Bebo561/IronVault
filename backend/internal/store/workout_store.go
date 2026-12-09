package store

import (
	"context"
	"errors"
	"sort"

	"github.com/bebo561/ironvault/backend/internal/models"
)

// These errors let handlers tell "not found" apart from real failures.
var (
	ErrWorkoutBlockNotFound = errors.New("workout block not found")
	ErrVideoNotFound        = errors.New("video not found")
	ErrCommentNotFound      = errors.New("comment not found")
	ErrExerciseNotFound     = errors.New("exercise not found")
)

// WorkoutStore describes what we can do with workout blocks, their videos and
// their day logs. The real app uses FirestoreWorkoutStore, and tests use
// MemoryWorkoutStore.
type WorkoutStore interface {
	// ---- Workout blocks ----

	// ListWorkoutBlocksForTrainee returns a trainee's blocks, newest start date first.
	ListWorkoutBlocksForTrainee(ctx context.Context, traineeID string) ([]models.WorkoutBlock, error)
	// GetWorkoutBlock returns one block, or ErrWorkoutBlockNotFound.
	GetWorkoutBlock(ctx context.Context, id string) (*models.WorkoutBlock, error)
	// CreateWorkoutBlock saves a new block. If block.ID is empty, an ID is generated.
	CreateWorkoutBlock(ctx context.Context, block *models.WorkoutBlock) error
	// UpdateWorkoutBlock saves changes to an existing block.
	UpdateWorkoutBlock(ctx context.Context, block *models.WorkoutBlock) error
	// DeleteWorkoutBlock removes a block's record (not its videos, logs or comments).
	DeleteWorkoutBlock(ctx context.Context, id string) error

	// ---- Videos ----

	// ListVideosForBlock returns every video in a block, oldest first.
	ListVideosForBlock(ctx context.Context, blockID string) ([]models.WorkoutVideo, error)
	// GetVideo returns one video, or ErrVideoNotFound.
	GetVideo(ctx context.Context, id string) (*models.WorkoutVideo, error)
	// CreateVideo saves a new video. An ID is generated if video.ID is empty.
	CreateVideo(ctx context.Context, video *models.WorkoutVideo) error
	// UpdateVideo saves changes to an existing video.
	UpdateVideo(ctx context.Context, video *models.WorkoutVideo) error
	// DeleteVideo removes a video's record (not the file in Firebase Storage).
	DeleteVideo(ctx context.Context, id string) error

	// ---- Day logs ("how did the workout feel?") ----

	// ListDayLogsForBlock returns every day log in a block.
	ListDayLogsForBlock(ctx context.Context, blockID string) ([]models.DayLog, error)
	// SaveDayLog creates the log, or overwrites it if it already exists.
	SaveDayLog(ctx context.Context, log *models.DayLog) error
	// DeleteDayLog removes a day log.
	DeleteDayLog(ctx context.Context, id string) error

	// ---- Comments ----

	// ListCommentsForBlock returns every comment in a block, oldest first.
	ListCommentsForBlock(ctx context.Context, blockID string) ([]models.Comment, error)
	// ListCommentsByAuthor returns every comment someone wrote, on any block.
	ListCommentsByAuthor(ctx context.Context, authorID string) ([]models.Comment, error)
	// GetComment returns one comment, or ErrCommentNotFound.
	GetComment(ctx context.Context, id string) (*models.Comment, error)
	// CreateComment saves a new comment. An ID is generated if comment.ID is empty.
	CreateComment(ctx context.Context, comment *models.Comment) error
	// DeleteComment removes a comment.
	DeleteComment(ctx context.Context, id string) error

	// ---- Exercises (the day-by-day program) ----

	// ListExercisesForBlock returns every exercise in a block, sorted by
	// week, then day, then order.
	ListExercisesForBlock(ctx context.Context, blockID string) ([]models.Exercise, error)
	// ListExercisesForTrainee returns every exercise in all of a trainee's
	// blocks (used for the progress page), sorted by week, day and order.
	ListExercisesForTrainee(ctx context.Context, traineeID string) ([]models.Exercise, error)
	// GetExercise returns one exercise, or ErrExerciseNotFound.
	GetExercise(ctx context.Context, id string) (*models.Exercise, error)
	// CreateExercise saves a new exercise. An ID is generated if exercise.ID is empty.
	CreateExercise(ctx context.Context, exercise *models.Exercise) error
	// UpdateExercise saves changes to an existing exercise.
	UpdateExercise(ctx context.Context, exercise *models.Exercise) error
	// DeleteExercise removes an exercise.
	DeleteExercise(ctx context.Context, id string) error
}

// sortNewestFirst sorts blocks so the latest start date comes first.
// We sort in Go instead of in Firestore so we don't need a Firestore index.
func sortNewestFirst(blocks []models.WorkoutBlock) {
	sort.Slice(blocks, func(i, j int) bool {
		return blocks[i].StartDate.After(blocks[j].StartDate)
	})
}

// sortVideosOldestFirst sorts videos in the order they were uploaded.
func sortVideosOldestFirst(videos []models.WorkoutVideo) {
	sort.Slice(videos, func(i, j int) bool {
		return videos[i].CreatedAt.Before(videos[j].CreatedAt)
	})
}

// sortCommentsOldestFirst sorts comments in the order they were written.
func sortCommentsOldestFirst(comments []models.Comment) {
	sort.Slice(comments, func(i, j int) bool {
		return comments[i].CreatedAt.Before(comments[j].CreatedAt)
	})
}

// sortExercises sorts exercises by week, then day, then their order on the day.
func sortExercises(exercises []models.Exercise) {
	sort.Slice(exercises, func(i, j int) bool {
		a, b := exercises[i], exercises[j]
		if a.Week != b.Week {
			return a.Week < b.Week
		}
		if a.Day != b.Day {
			return a.Day < b.Day
		}
		return a.Order < b.Order
	})
}
