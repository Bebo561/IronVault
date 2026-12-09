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
	// GetUserByEmail returns the user with the given (lowercase) email, or ErrUserNotFound.
	GetUserByEmail(ctx context.Context, email string) (*models.User, error)
	// ListTrainees returns every trainee whose coach is coachID, sorted by display name.
	ListTrainees(ctx context.Context, coachID string) ([]models.User, error)
	// CreateUser saves a new user, or returns ErrUserExists if the UID is taken.
	CreateUser(ctx context.Context, user *models.User) error
	// UpdateUser saves changes to an existing user (it overwrites the whole profile).
	UpdateUser(ctx context.Context, user *models.User) error
	// DeleteUser removes a user's profile. Deleting a user that doesn't exist is fine.
	DeleteUser(ctx context.Context, uid string) error
}
