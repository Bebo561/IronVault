package store

import (
	"context"
	"sync"

	"github.com/bebo561/ironvault/backend/internal/models"
)

// MemoryUserStore keeps users in a map. Data is lost when the program stops,
// so it's only meant for tests.
type MemoryUserStore struct {
	mu    sync.Mutex // protects users when several requests run at once
	users map[string]models.User
}

// NewMemoryUserStore creates an empty in-memory store.
func NewMemoryUserStore() *MemoryUserStore {
	return &MemoryUserStore{users: make(map[string]models.User)}
}

func (s *MemoryUserStore) GetUser(_ context.Context, uid string) (*models.User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	user, ok := s.users[uid]
	if !ok {
		return nil, ErrUserNotFound
	}
	return &user, nil
}

func (s *MemoryUserStore) GetUserByEmail(_ context.Context, email string) (*models.User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	for _, user := range s.users {
		if user.Email == email {
			return &user, nil
		}
	}
	return nil, ErrUserNotFound
}

func (s *MemoryUserStore) ListTrainees(_ context.Context, coachID string) ([]models.User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	trainees := []models.User{}
	for _, user := range s.users {
		if user.CoachID == coachID {
			trainees = append(trainees, user)
		}
	}

	sortByDisplayName(trainees)
	return trainees, nil
}

func (s *MemoryUserStore) CreateUser(_ context.Context, user *models.User) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, exists := s.users[user.UID]; exists {
		return ErrUserExists
	}
	s.users[user.UID] = *user
	return nil
}

func (s *MemoryUserStore) UpdateUser(_ context.Context, user *models.User) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, exists := s.users[user.UID]; !exists {
		return ErrUserNotFound
	}
	s.users[user.UID] = *user
	return nil
}

func (s *MemoryUserStore) DeleteUser(_ context.Context, uid string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	delete(s.users, uid)
	return nil
}
