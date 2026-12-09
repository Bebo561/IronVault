package store

import (
	"context"
	"fmt"
	"sync"

	"github.com/bebo561/ironvault/backend/internal/models"
)

// MemoryWorkoutStore keeps workout data in memory. It's only meant for tests.
type MemoryWorkoutStore struct {
	mu        sync.Mutex
	blocks    []models.WorkoutBlock
	videos    map[string]models.WorkoutVideo // by video ID
	dayLogs   map[string]models.DayLog       // by day log ID
	comments  map[string]models.Comment      // by comment ID
	exercises map[string]models.Exercise     // by exercise ID
	nextID    int                            // used to make up IDs
}

// NewMemoryWorkoutStore creates an empty in-memory store.
func NewMemoryWorkoutStore() *MemoryWorkoutStore {
	return &MemoryWorkoutStore{
		videos:    make(map[string]models.WorkoutVideo),
		dayLogs:   make(map[string]models.DayLog),
		comments:  make(map[string]models.Comment),
		exercises: make(map[string]models.Exercise),
	}
}

// makeID returns a new unique ID like "video-3". Call it with s.mu locked.
func (s *MemoryWorkoutStore) makeID(prefix string) string {
	s.nextID++
	return fmt.Sprintf("%s-%d", prefix, s.nextID)
}

// ---- Workout blocks ----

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

func (s *MemoryWorkoutStore) GetWorkoutBlock(_ context.Context, id string) (*models.WorkoutBlock, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	for _, block := range s.blocks {
		if block.ID == id {
			return &block, nil
		}
	}
	return nil, ErrWorkoutBlockNotFound
}

func (s *MemoryWorkoutStore) CreateWorkoutBlock(_ context.Context, block *models.WorkoutBlock) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if block.ID == "" {
		block.ID = s.makeID("block")
	}
	s.blocks = append(s.blocks, *block)
	return nil
}

func (s *MemoryWorkoutStore) UpdateWorkoutBlock(_ context.Context, block *models.WorkoutBlock) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	for i := range s.blocks {
		if s.blocks[i].ID == block.ID {
			s.blocks[i] = *block
			return nil
		}
	}
	return ErrWorkoutBlockNotFound
}

func (s *MemoryWorkoutStore) DeleteWorkoutBlock(_ context.Context, id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	kept := s.blocks[:0]
	for _, block := range s.blocks {
		if block.ID != id {
			kept = append(kept, block)
		}
	}
	s.blocks = kept
	return nil
}

// ---- Videos ----

func (s *MemoryWorkoutStore) ListVideosForBlock(_ context.Context, blockID string) ([]models.WorkoutVideo, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	result := []models.WorkoutVideo{}
	for _, video := range s.videos {
		if video.BlockID == blockID {
			result = append(result, video)
		}
	}

	sortVideosOldestFirst(result)
	return result, nil
}

func (s *MemoryWorkoutStore) GetVideo(_ context.Context, id string) (*models.WorkoutVideo, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	video, ok := s.videos[id]
	if !ok {
		return nil, ErrVideoNotFound
	}
	return &video, nil
}

func (s *MemoryWorkoutStore) CreateVideo(_ context.Context, video *models.WorkoutVideo) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if video.ID == "" {
		video.ID = s.makeID("video")
	}
	s.videos[video.ID] = *video
	return nil
}

func (s *MemoryWorkoutStore) UpdateVideo(_ context.Context, video *models.WorkoutVideo) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, ok := s.videos[video.ID]; !ok {
		return ErrVideoNotFound
	}
	s.videos[video.ID] = *video
	return nil
}

func (s *MemoryWorkoutStore) DeleteVideo(_ context.Context, id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	delete(s.videos, id)
	return nil
}

// ---- Day logs ----

func (s *MemoryWorkoutStore) ListDayLogsForBlock(_ context.Context, blockID string) ([]models.DayLog, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	result := []models.DayLog{}
	for _, log := range s.dayLogs {
		if log.BlockID == blockID {
			result = append(result, log)
		}
	}
	return result, nil
}

func (s *MemoryWorkoutStore) SaveDayLog(_ context.Context, log *models.DayLog) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.dayLogs[log.ID] = *log
	return nil
}

func (s *MemoryWorkoutStore) DeleteDayLog(_ context.Context, id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	delete(s.dayLogs, id)
	return nil
}

// ---- Comments ----

func (s *MemoryWorkoutStore) ListCommentsForBlock(_ context.Context, blockID string) ([]models.Comment, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	result := []models.Comment{}
	for _, comment := range s.comments {
		if comment.BlockID == blockID {
			result = append(result, comment)
		}
	}

	sortCommentsOldestFirst(result)
	return result, nil
}

func (s *MemoryWorkoutStore) ListCommentsByAuthor(_ context.Context, authorID string) ([]models.Comment, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	result := []models.Comment{}
	for _, comment := range s.comments {
		if comment.AuthorID == authorID {
			result = append(result, comment)
		}
	}
	return result, nil
}

func (s *MemoryWorkoutStore) GetComment(_ context.Context, id string) (*models.Comment, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	comment, ok := s.comments[id]
	if !ok {
		return nil, ErrCommentNotFound
	}
	return &comment, nil
}

func (s *MemoryWorkoutStore) CreateComment(_ context.Context, comment *models.Comment) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if comment.ID == "" {
		comment.ID = s.makeID("comment")
	}
	s.comments[comment.ID] = *comment
	return nil
}

func (s *MemoryWorkoutStore) DeleteComment(_ context.Context, id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	delete(s.comments, id)
	return nil
}

// ---- Exercises ----

func (s *MemoryWorkoutStore) ListExercisesForBlock(_ context.Context, blockID string) ([]models.Exercise, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	result := []models.Exercise{}
	for _, exercise := range s.exercises {
		if exercise.BlockID == blockID {
			result = append(result, copyExercise(exercise))
		}
	}

	sortExercises(result)
	return result, nil
}

func (s *MemoryWorkoutStore) ListExercisesForTrainee(_ context.Context, traineeID string) ([]models.Exercise, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	result := []models.Exercise{}
	for _, exercise := range s.exercises {
		if exercise.TraineeID == traineeID {
			result = append(result, copyExercise(exercise))
		}
	}

	sortExercises(result)
	return result, nil
}

func (s *MemoryWorkoutStore) GetExercise(_ context.Context, id string) (*models.Exercise, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	exercise, ok := s.exercises[id]
	if !ok {
		return nil, ErrExerciseNotFound
	}
	exercise = copyExercise(exercise)
	return &exercise, nil
}

func (s *MemoryWorkoutStore) CreateExercise(_ context.Context, exercise *models.Exercise) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if exercise.ID == "" {
		exercise.ID = s.makeID("exercise")
	}
	s.exercises[exercise.ID] = copyExercise(*exercise)
	return nil
}

func (s *MemoryWorkoutStore) UpdateExercise(_ context.Context, exercise *models.Exercise) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, ok := s.exercises[exercise.ID]; !ok {
		return ErrExerciseNotFound
	}
	s.exercises[exercise.ID] = copyExercise(*exercise)
	return nil
}

func (s *MemoryWorkoutStore) DeleteExercise(_ context.Context, id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	delete(s.exercises, id)
	return nil
}

// copyExercise makes a copy with its own Logged slice, so changing a copy
// never changes what's saved (like a real database would behave).
func copyExercise(e models.Exercise) models.Exercise {
	e.Logged = append([]models.SetLog(nil), e.Logged...)
	return e
}
