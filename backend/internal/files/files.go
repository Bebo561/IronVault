// Package files deletes uploaded files (workout videos) from Firebase Storage.
//
// The frontend uploads and deletes a trainee's own files. But when a coach
// deletes a whole workout block, the backend has to clean up the trainee's
// video files, because Storage rules don't let the coach touch them.
package files

import (
	"context"
	"errors"
	"fmt"
	"log"
	"sync"

	gcs "cloud.google.com/go/storage"
	firebase "firebase.google.com/go/v4"
)

// Deleter deletes a file by its path in Firebase Storage,
// e.g. "workout-videos/{uid}/{blockId}/123-squat.mp4".
type Deleter interface {
	Delete(ctx context.Context, path string) error
}

// ---- The real one ----

// StorageDeleter deletes files from a Firebase Storage bucket.
type StorageDeleter struct {
	bucket *gcs.BucketHandle
}

// NewStorageDeleter connects to the given bucket, e.g. "my-app.appspot.com".
func NewStorageDeleter(ctx context.Context, app *firebase.App, bucketName string) (*StorageDeleter, error) {
	client, err := app.Storage(ctx)
	if err != nil {
		return nil, fmt.Errorf("init firebase storage client: %w", err)
	}
	bucket, err := client.Bucket(bucketName)
	if err != nil {
		return nil, fmt.Errorf("open storage bucket: %w", err)
	}
	return &StorageDeleter{bucket: bucket}, nil
}

// Delete removes the file. A file that is already gone counts as deleted.
func (d *StorageDeleter) Delete(ctx context.Context, path string) error {
	err := d.bucket.Object(path).Delete(ctx)
	if errors.Is(err, gcs.ErrObjectNotExist) {
		return nil
	}
	return err
}

// ---- When no bucket is configured ----

// NoopDeleter doesn't delete anything. It's used when FIREBASE_STORAGE_BUCKET
// isn't set, so the app still works (the files are just left behind).
type NoopDeleter struct{}

// Delete only logs a warning.
func (NoopDeleter) Delete(_ context.Context, path string) error {
	log.Printf("FIREBASE_STORAGE_BUCKET is not set, so %q was not deleted from Storage", path)
	return nil
}

// ---- For tests ----

// MemoryDeleter remembers which paths it was asked to delete.
type MemoryDeleter struct {
	mu      sync.Mutex
	Deleted []string
}

// Delete records the path.
func (d *MemoryDeleter) Delete(_ context.Context, path string) error {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.Deleted = append(d.Deleted, path)
	return nil
}

// Paths returns a copy of the deleted paths.
func (d *MemoryDeleter) Paths() []string {
	d.mu.Lock()
	defer d.mu.Unlock()
	return append([]string(nil), d.Deleted...)
}
