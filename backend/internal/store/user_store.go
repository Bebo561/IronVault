// Package store saves and loads data.
package store

import (
	"context"
	"errors"

	"github.com/bebo561/ironvault/backend/internal/models"
)

// These errors let handlers tell the difference between "not found" and a real failure.
var (
	ErrUserNotFound = errors.New("user not found")
	ErrUserExists   = errors.New("user already exists")
)

// UserStore describes what we can do with users.
//
// It's an interface so the handlers don't care where users are saved.
// The real app uses FirestoreUserStore, and tests use MemoryUserStore.
type UserStore interface {
	// GetUser returns the user with the given UID, or ErrUserNotFound.
	GetUser(ctx context.Context, uid string) (*models.User, error)
	// CreateUser saves a new user, or returns ErrUserExists if the UID is taken.
	CreateUser(ctx context.Context, user *models.User) error
}
