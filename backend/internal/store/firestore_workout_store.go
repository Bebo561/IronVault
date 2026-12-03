package store

import (
	"context"

	"cloud.google.com/go/firestore"

	"github.com/bebo561/ironvault/backend/internal/models"
)

// workoutBlocksCollection is the Firestore collection for workout blocks.
const workoutBlocksCollection = "workoutBlocks"

// FirestoreWorkoutStore saves workout blocks in Cloud Firestore.
type FirestoreWorkoutStore struct {
	client *firestore.Client
}

// NewFirestoreWorkoutStore creates a store that uses the given Firestore client.
func NewFirestoreWorkoutStore(client *firestore.Client) *FirestoreWorkoutStore {
	return &FirestoreWorkoutStore{client: client}
}

// ListWorkoutBlocksForTrainee finds every block whose "traineeId" matches.
func (s *FirestoreWorkoutStore) ListWorkoutBlocksForTrainee(ctx context.Context, traineeID string) ([]models.WorkoutBlock, error) {
	docs, err := s.client.Collection(workoutBlocksCollection).Where("traineeId", "==", traineeID).Documents(ctx).GetAll()
	if err != nil {
		return nil, err
	}

	blocks := make([]models.WorkoutBlock, 0, len(docs))
	for _, doc := range docs {
		var block models.WorkoutBlock
		if err := doc.DataTo(&block); err != nil {
			return nil, err
		}
		block.ID = doc.Ref.ID // use the document ID, in case the "id" field is missing
		blocks = append(blocks, block)
	}

	sortNewestFirst(blocks)
	return blocks, nil
}

// CreateWorkoutBlock adds a new document to the workoutBlocks collection.
func (s *FirestoreWorkoutStore) CreateWorkoutBlock(ctx context.Context, block *models.WorkoutBlock) error {
	collection := s.client.Collection(workoutBlocksCollection)

	var doc *firestore.DocumentRef
	if block.ID == "" {
		doc = collection.NewDoc() // Firestore makes up a unique ID
		block.ID = doc.ID
	} else {
		doc = collection.Doc(block.ID)
	}

	_, err := doc.Create(ctx, block)
	return err
}
