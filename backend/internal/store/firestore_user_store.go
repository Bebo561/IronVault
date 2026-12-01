package store

import (
	"context"

	"cloud.google.com/go/firestore"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"github.com/bebo561/ironvault/backend/internal/models"
)

// usersCollection is the Firestore collection where user profiles live.
// Each document's ID is the user's Firebase UID.
const usersCollection = "users"

// FirestoreUserStore saves users in Cloud Firestore.
type FirestoreUserStore struct {
	client *firestore.Client
}

// NewFirestoreUserStore creates a store that uses the given Firestore client.
func NewFirestoreUserStore(client *firestore.Client) *FirestoreUserStore {
	return &FirestoreUserStore{client: client}
}

// GetUser loads the document users/{uid}.
func (s *FirestoreUserStore) GetUser(ctx context.Context, uid string) (*models.User, error) {
	doc, err := s.client.Collection(usersCollection).Doc(uid).Get(ctx)
	if status.Code(err) == codes.NotFound {
		return nil, ErrUserNotFound
	}
	if err != nil {
		return nil, err
	}

	var user models.User
	if err := doc.DataTo(&user); err != nil {
		return nil, err
	}
	return &user, nil
}

// CreateUser writes the document users/{uid}. It fails if it already exists.
func (s *FirestoreUserStore) CreateUser(ctx context.Context, user *models.User) error {
	_, err := s.client.Collection(usersCollection).Doc(user.UID).Create(ctx, user)
	if status.Code(err) == codes.AlreadyExists {
		return ErrUserExists
	}
	return err
}
