package store

import (
	"context"

	"cloud.google.com/go/firestore"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"github.com/bebo561/ironvault/backend/internal/models"
)

// The Firestore collections used by FirestoreWorkoutStore.
const (
	workoutBlocksCollection = "workoutBlocks"
	workoutVideosCollection = "workoutVideos"
	dayLogsCollection       = "dayLogs"
	commentsCollection      = "comments"
	exercisesCollection     = "exercises"
)

// FirestoreWorkoutStore saves workout blocks, videos and day logs in Cloud Firestore.
type FirestoreWorkoutStore struct {
	client *firestore.Client
}

// NewFirestoreWorkoutStore creates a store that uses the given Firestore client.
func NewFirestoreWorkoutStore(client *firestore.Client) *FirestoreWorkoutStore {
	return &FirestoreWorkoutStore{client: client}
}

// ---- Workout blocks ----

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

// GetWorkoutBlock loads the document workoutBlocks/{id}.
func (s *FirestoreWorkoutStore) GetWorkoutBlock(ctx context.Context, id string) (*models.WorkoutBlock, error) {
	doc, err := s.client.Collection(workoutBlocksCollection).Doc(id).Get(ctx)
	if status.Code(err) == codes.NotFound {
		return nil, ErrWorkoutBlockNotFound
	}
	if err != nil {
		return nil, err
	}

	var block models.WorkoutBlock
	if err := doc.DataTo(&block); err != nil {
		return nil, err
	}
	block.ID = doc.Ref.ID
	return &block, nil
}

// CreateWorkoutBlock adds a new document to the workoutBlocks collection.
func (s *FirestoreWorkoutStore) CreateWorkoutBlock(ctx context.Context, block *models.WorkoutBlock) error {
	doc := newDoc(s.client.Collection(workoutBlocksCollection), &block.ID)
	_, err := doc.Create(ctx, block)
	return err
}

// UpdateWorkoutBlock overwrites the document workoutBlocks/{id}.
func (s *FirestoreWorkoutStore) UpdateWorkoutBlock(ctx context.Context, block *models.WorkoutBlock) error {
	_, err := s.client.Collection(workoutBlocksCollection).Doc(block.ID).Set(ctx, block)
	return err
}

// DeleteWorkoutBlock removes the document workoutBlocks/{id}.
func (s *FirestoreWorkoutStore) DeleteWorkoutBlock(ctx context.Context, id string) error {
	_, err := s.client.Collection(workoutBlocksCollection).Doc(id).Delete(ctx)
	return err
}

// ---- Videos ----

// ListVideosForBlock finds every video whose "blockId" matches.
func (s *FirestoreWorkoutStore) ListVideosForBlock(ctx context.Context, blockID string) ([]models.WorkoutVideo, error) {
	docs, err := s.client.Collection(workoutVideosCollection).Where("blockId", "==", blockID).Documents(ctx).GetAll()
	if err != nil {
		return nil, err
	}

	videos := make([]models.WorkoutVideo, 0, len(docs))
	for _, doc := range docs {
		var video models.WorkoutVideo
		if err := doc.DataTo(&video); err != nil {
			return nil, err
		}
		videos = append(videos, video)
	}

	sortVideosOldestFirst(videos)
	return videos, nil
}

// GetVideo loads the document workoutVideos/{id}.
func (s *FirestoreWorkoutStore) GetVideo(ctx context.Context, id string) (*models.WorkoutVideo, error) {
	doc, err := s.client.Collection(workoutVideosCollection).Doc(id).Get(ctx)
	if status.Code(err) == codes.NotFound {
		return nil, ErrVideoNotFound
	}
	if err != nil {
		return nil, err
	}

	var video models.WorkoutVideo
	if err := doc.DataTo(&video); err != nil {
		return nil, err
	}
	return &video, nil
}

// CreateVideo adds a new document to the workoutVideos collection.
func (s *FirestoreWorkoutStore) CreateVideo(ctx context.Context, video *models.WorkoutVideo) error {
	doc := newDoc(s.client.Collection(workoutVideosCollection), &video.ID)
	_, err := doc.Create(ctx, video)
	return err
}

// UpdateVideo overwrites the document workoutVideos/{id}.
func (s *FirestoreWorkoutStore) UpdateVideo(ctx context.Context, video *models.WorkoutVideo) error {
	_, err := s.client.Collection(workoutVideosCollection).Doc(video.ID).Set(ctx, video)
	return err
}

// DeleteVideo removes the document workoutVideos/{id}.
func (s *FirestoreWorkoutStore) DeleteVideo(ctx context.Context, id string) error {
	_, err := s.client.Collection(workoutVideosCollection).Doc(id).Delete(ctx)
	return err
}

// ---- Day logs ----

// ListDayLogsForBlock finds every day log whose "blockId" matches.
func (s *FirestoreWorkoutStore) ListDayLogsForBlock(ctx context.Context, blockID string) ([]models.DayLog, error) {
	docs, err := s.client.Collection(dayLogsCollection).Where("blockId", "==", blockID).Documents(ctx).GetAll()
	if err != nil {
		return nil, err
	}

	logs := make([]models.DayLog, 0, len(docs))
	for _, doc := range docs {
		var log models.DayLog
		if err := doc.DataTo(&log); err != nil {
			return nil, err
		}
		logs = append(logs, log)
	}
	return logs, nil
}

// SaveDayLog writes dayLogs/{id}, replacing it if it already exists.
func (s *FirestoreWorkoutStore) SaveDayLog(ctx context.Context, log *models.DayLog) error {
	_, err := s.client.Collection(dayLogsCollection).Doc(log.ID).Set(ctx, log)
	return err
}

// DeleteDayLog removes the document dayLogs/{id}.
func (s *FirestoreWorkoutStore) DeleteDayLog(ctx context.Context, id string) error {
	_, err := s.client.Collection(dayLogsCollection).Doc(id).Delete(ctx)
	return err
}

// ---- Comments ----

// ListCommentsForBlock finds every comment whose "blockId" matches.
func (s *FirestoreWorkoutStore) ListCommentsForBlock(ctx context.Context, blockID string) ([]models.Comment, error) {
	docs, err := s.client.Collection(commentsCollection).Where("blockId", "==", blockID).Documents(ctx).GetAll()
	if err != nil {
		return nil, err
	}

	comments := make([]models.Comment, 0, len(docs))
	for _, doc := range docs {
		var comment models.Comment
		if err := doc.DataTo(&comment); err != nil {
			return nil, err
		}
		comments = append(comments, comment)
	}

	sortCommentsOldestFirst(comments)
	return comments, nil
}

// ListCommentsByAuthor finds every comment whose "authorId" matches.
func (s *FirestoreWorkoutStore) ListCommentsByAuthor(ctx context.Context, authorID string) ([]models.Comment, error) {
	docs, err := s.client.Collection(commentsCollection).Where("authorId", "==", authorID).Documents(ctx).GetAll()
	if err != nil {
		return nil, err
	}

	comments := make([]models.Comment, 0, len(docs))
	for _, doc := range docs {
		var comment models.Comment
		if err := doc.DataTo(&comment); err != nil {
			return nil, err
		}
		comments = append(comments, comment)
	}
	return comments, nil
}

// GetComment loads the document comments/{id}.
func (s *FirestoreWorkoutStore) GetComment(ctx context.Context, id string) (*models.Comment, error) {
	doc, err := s.client.Collection(commentsCollection).Doc(id).Get(ctx)
	if status.Code(err) == codes.NotFound {
		return nil, ErrCommentNotFound
	}
	if err != nil {
		return nil, err
	}

	var comment models.Comment
	if err := doc.DataTo(&comment); err != nil {
		return nil, err
	}
	return &comment, nil
}

// CreateComment adds a new document to the comments collection.
func (s *FirestoreWorkoutStore) CreateComment(ctx context.Context, comment *models.Comment) error {
	doc := newDoc(s.client.Collection(commentsCollection), &comment.ID)
	_, err := doc.Create(ctx, comment)
	return err
}

// DeleteComment removes the document comments/{id}.
func (s *FirestoreWorkoutStore) DeleteComment(ctx context.Context, id string) error {
	_, err := s.client.Collection(commentsCollection).Doc(id).Delete(ctx)
	return err
}

// ---- Exercises ----

// ListExercisesForBlock finds every exercise whose "blockId" matches.
func (s *FirestoreWorkoutStore) ListExercisesForBlock(ctx context.Context, blockID string) ([]models.Exercise, error) {
	return s.listExercises(ctx, "blockId", blockID)
}

// ListExercisesForTrainee finds every exercise whose "traineeId" matches.
func (s *FirestoreWorkoutStore) ListExercisesForTrainee(ctx context.Context, traineeID string) ([]models.Exercise, error) {
	return s.listExercises(ctx, "traineeId", traineeID)
}

// listExercises finds every exercise where field == value. (One condition
// only, so Firestore doesn't need an extra index. We sort in Go.)
func (s *FirestoreWorkoutStore) listExercises(ctx context.Context, field, value string) ([]models.Exercise, error) {
	docs, err := s.client.Collection(exercisesCollection).Where(field, "==", value).Documents(ctx).GetAll()
	if err != nil {
		return nil, err
	}

	exercises := make([]models.Exercise, 0, len(docs))
	for _, doc := range docs {
		var exercise models.Exercise
		if err := doc.DataTo(&exercise); err != nil {
			return nil, err
		}
		exercises = append(exercises, exercise)
	}

	sortExercises(exercises)
	return exercises, nil
}

// GetExercise loads the document exercises/{id}.
func (s *FirestoreWorkoutStore) GetExercise(ctx context.Context, id string) (*models.Exercise, error) {
	doc, err := s.client.Collection(exercisesCollection).Doc(id).Get(ctx)
	if status.Code(err) == codes.NotFound {
		return nil, ErrExerciseNotFound
	}
	if err != nil {
		return nil, err
	}

	var exercise models.Exercise
	if err := doc.DataTo(&exercise); err != nil {
		return nil, err
	}
	return &exercise, nil
}

// CreateExercise adds a new document to the exercises collection.
func (s *FirestoreWorkoutStore) CreateExercise(ctx context.Context, exercise *models.Exercise) error {
	doc := newDoc(s.client.Collection(exercisesCollection), &exercise.ID)
	_, err := doc.Create(ctx, exercise)
	return err
}

// UpdateExercise overwrites the document exercises/{id}.
func (s *FirestoreWorkoutStore) UpdateExercise(ctx context.Context, exercise *models.Exercise) error {
	_, err := s.client.Collection(exercisesCollection).Doc(exercise.ID).Set(ctx, exercise)
	return err
}

// DeleteExercise removes the document exercises/{id}.
func (s *FirestoreWorkoutStore) DeleteExercise(ctx context.Context, id string) error {
	_, err := s.client.Collection(exercisesCollection).Doc(id).Delete(ctx)
	return err
}

// newDoc returns a document reference for a new record. If *id is empty,
// Firestore makes up a unique ID and we store it in *id.
func newDoc(collection *firestore.CollectionRef, id *string) *firestore.DocumentRef {
	if *id == "" {
		doc := collection.NewDoc()
		*id = doc.ID
		return doc
	}
	return collection.Doc(*id)
}
