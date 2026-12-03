package store

import (
	"context"
	"fmt"
	"sync"

	"github.com/bebo561/ironvault/backend/internal/models"
)

// MemoryWorkoutStore keeps workout blocks in a slice. It's only meant for tests.
type MemoryWorkoutStore struct {
	mu     sync.Mutex
	blocks []models.WorkoutBlock
}

// NewMemoryWorkoutStore creates an empty in-memory store.
func NewMemoryWorkoutStore() *MemoryWorkoutStore {
	return &MemoryWorkoutStore{}
}

func (s *MemoryWorkoutStore) ListWorkoutBlocksForTrainee(_ context.Context, traineeID string) ([]models.WorkoutBlock, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	result := []models.WorkoutBlock{}
	for _, block := range s.blocks {
		if block.TraineeID == traineeID {
			result = append(result, block)
		}
	}

	sortNewestFirst(result)
	return result, nil
}

func (s *MemoryWorkoutStore) CreateWorkoutBlock(_ context.Context, block *models.WorkoutBlock) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if block.ID == "" {
		block.ID = fmt.Sprintf("block-%d", len(s.blocks)+1)
	}
	s.blocks = append(s.blocks, *block)
	return nil
}
