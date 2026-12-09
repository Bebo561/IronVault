package store

import (
	"context"
	"errors"

	"cloud.google.com/go/firestore"
	"google.golang.org/api/iterator"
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

// GetUserByEmail finds the first user whose "email" field matches.
func (s *FirestoreUserStore) GetUserByEmail(ctx context.Context, email string) (*models.User, error) {
	iter := s.client.Collection(usersCollection).Where("email", "==", email).Limit(1).Documents(ctx)
	defer iter.Stop()

	doc, err := iter.Next()
	if errors.Is(err, iterator.Done) {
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

// ListTrainees finds every user whose "coachId" field is coachID.
func (s *FirestoreUserStore) ListTrainees(ctx context.Context, coachID string) ([]models.User, error) {
	docs, err := s.client.Collection(usersCollection).Where("coachId", "==", coachID).Documents(ctx).GetAll()
	if err != nil {
		return nil, err
	}

	trainees := make([]models.User, 0, len(docs))
	for _, doc := range docs {
		var user models.User
		if err := doc.DataTo(&user); err != nil {
			return nil, err
		}
		trainees = append(trainees, user)
	}

	sortByDisplayName(trainees)
	return trainees, nil
}

// CreateUser writes the document users/{uid}. It fails if it already exists.
func (s *FirestoreUserStore) CreateUser(ctx context.Context, user *models.User) error {
	_, err := s.client.Collection(usersCollection).Doc(user.UID).Create(ctx, user)
	if status.Code(err) == codes.AlreadyExists {
		return ErrUserExists
	}
	return err
}

// UpdateUser overwrites the document users/{uid} with the new values.
func (s *FirestoreUserStore) UpdateUser(ctx context.Context, user *models.User) error {
	_, err := s.client.Collection(usersCollection).Doc(user.UID).Set(ctx, user)
	return err
}

// DeleteUser removes the document users/{uid}.
func (s *FirestoreUserStore) DeleteUser(ctx context.Context, uid string) error {
	_, err := s.client.Collection(usersCollection).Doc(uid).Delete(ctx)
	return err
}
