package auth

import (
	"context"
	"sync"

	fbauth "firebase.google.com/go/v4/auth"
)

// AccountDeleter deletes someone's Firebase login (their email/password or
// Google sign-in), so they can't sign in any more. It's an interface so tests
// can use MemoryAccountDeleter instead of the real Firebase.
type AccountDeleter interface {
	DeleteUser(ctx context.Context, uid string) error
}

// FirebaseAccountDeleter deletes logins with the Firebase Admin SDK.
type FirebaseAccountDeleter struct {
	Client *fbauth.Client
}

// DeleteUser deletes the Firebase login. A login that's already gone counts
// as success, so deleting an account can be retried safely.
func (d FirebaseAccountDeleter) DeleteUser(ctx context.Context, uid string) error {
	err := d.Client.DeleteUser(ctx, uid)
	if fbauth.IsUserNotFound(err) {
		return nil
	}
	return err
}

// MemoryAccountDeleter remembers which logins it was asked to delete (for tests).
type MemoryAccountDeleter struct {
	mu      sync.Mutex
	deleted []string
}

// DeleteUser records the UID.
func (d *MemoryAccountDeleter) DeleteUser(_ context.Context, uid string) error {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.deleted = append(d.deleted, uid)
	return nil
}

// UIDs returns a copy of the deleted UIDs.
func (d *MemoryAccountDeleter) UIDs() []string {
	d.mu.Lock()
	defer d.mu.Unlock()
	return append([]string(nil), d.deleted...)
}
