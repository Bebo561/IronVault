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

func (s *MemoryUserStore) CreateUser(_ context.Context, user *models.User) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, exists := s.users[user.UID]; exists {
		return ErrUserExists
	}
	s.users[user.UID] = *user
	return nil
}
