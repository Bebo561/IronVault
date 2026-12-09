package store

import (
	"context"
	"errors"
	"sync"

	"cloud.google.com/go/firestore"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"github.com/bebo561/ironvault/backend/internal/models"
)

// ErrInviteNotFound means there's no invite with that code.
var ErrInviteNotFound = errors.New("invite not found")

// InviteStore saves the invite links coaches share with new lifters.
type InviteStore interface {
	// CreateInvite saves a new invite. invite.Code must already be set.
	CreateInvite(ctx context.Context, invite *models.Invite) error
	// GetInvite returns the invite with this code, or ErrInviteNotFound.
	GetInvite(ctx context.Context, code string) (*models.Invite, error)
	// UpdateInvite saves changes to an invite (e.g. marking it used).
	UpdateInvite(ctx context.Context, invite *models.Invite) error
	// DeleteInvitesForCoach removes every invite a coach made.
	DeleteInvitesForCoach(ctx context.Context, coachID string) error
}

// ---- Firestore ----

const invitesCollection = "invites"

// FirestoreInviteStore keeps invites in the "invites" collection, using
// each invite's code as its document ID.
type FirestoreInviteStore struct {
	client *firestore.Client
}

// NewFirestoreInviteStore creates a FirestoreInviteStore.
func NewFirestoreInviteStore(client *firestore.Client) *FirestoreInviteStore {
	return &FirestoreInviteStore{client: client}
}

// CreateInvite adds the document invites/{code}.
func (s *FirestoreInviteStore) CreateInvite(ctx context.Context, invite *models.Invite) error {
	_, err := s.client.Collection(invitesCollection).Doc(invite.Code).Create(ctx, invite)
	return err
}

// GetInvite loads the document invites/{code}.
func (s *FirestoreInviteStore) GetInvite(ctx context.Context, code string) (*models.Invite, error) {
	doc, err := s.client.Collection(invitesCollection).Doc(code).Get(ctx)
	if status.Code(err) == codes.NotFound {
		return nil, ErrInviteNotFound
	}
	if err != nil {
		return nil, err
	}

	var invite models.Invite
	if err := doc.DataTo(&invite); err != nil {
		return nil, err
	}
	return &invite, nil
}

// UpdateInvite overwrites the document invites/{code}.
func (s *FirestoreInviteStore) UpdateInvite(ctx context.Context, invite *models.Invite) error {
	_, err := s.client.Collection(invitesCollection).Doc(invite.Code).Set(ctx, invite)
	return err
}

// DeleteInvitesForCoach deletes every invite whose "coachId" matches.
func (s *FirestoreInviteStore) DeleteInvitesForCoach(ctx context.Context, coachID string) error {
	docs, err := s.client.Collection(invitesCollection).Where("coachId", "==", coachID).Documents(ctx).GetAll()
	if err != nil {
		return err
	}
	for _, doc := range docs {
		if _, err := doc.Ref.Delete(ctx); err != nil {
			return err
		}
	}
	return nil
}

// ---- In memory (for tests) ----

// MemoryInviteStore keeps invites in a map. It's only meant for tests.
type MemoryInviteStore struct {
	mu      sync.Mutex
	invites map[string]models.Invite // by code
}

// NewMemoryInviteStore creates an empty in-memory store.
func NewMemoryInviteStore() *MemoryInviteStore {
	return &MemoryInviteStore{invites: make(map[string]models.Invite)}
}

func (s *MemoryInviteStore) CreateInvite(_ context.Context, invite *models.Invite) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.invites[invite.Code] = *invite
	return nil
}

func (s *MemoryInviteStore) GetInvite(_ context.Context, code string) (*models.Invite, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	invite, ok := s.invites[code]
	if !ok {
		return nil, ErrInviteNotFound
	}
	return &invite, nil
}

func (s *MemoryInviteStore) UpdateInvite(_ context.Context, invite *models.Invite) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.invites[invite.Code] = *invite
	return nil
}

func (s *MemoryInviteStore) DeleteInvitesForCoach(_ context.Context, coachID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	for code, invite := range s.invites {
		if invite.CoachID == coachID {
			delete(s.invites, code)
		}
	}
	return nil
}
