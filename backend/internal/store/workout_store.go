package store

import (
	"context"
	"sort"

	"github.com/bebo561/ironvault/backend/internal/models"
)

// WorkoutStore describes what we can do with workout blocks.
// The real app uses FirestoreWorkoutStore, and tests use MemoryWorkoutStore.
type WorkoutStore interface {
	// ListWorkoutBlocksForTrainee returns a trainee's blocks, newest start date first.
	ListWorkoutBlocksForTrainee(ctx context.Context, traineeID string) ([]models.WorkoutBlock, error)
	// CreateWorkoutBlock saves a new block. If block.ID is empty, an ID is generated.
	CreateWorkoutBlock(ctx context.Context, block *models.WorkoutBlock) error
}

// sortNewestFirst sorts blocks so the latest start date comes first.
// We sort in Go instead of in Firestore so we don't need a Firestore index.
func sortNewestFirst(blocks []models.WorkoutBlock) {
	sort.Slice(blocks, func(i, j int) bool {
		return blocks[i].StartDate.After(blocks[j].StartDate)
	})
}
