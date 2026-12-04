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
