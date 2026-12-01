// Package auth wires Firebase Authentication into Echo.
package auth

import (
	"context"
	"fmt"

	"cloud.google.com/go/firestore"
	firebase "firebase.google.com/go/v4"
	fbauth "firebase.google.com/go/v4/auth"
	"google.golang.org/api/option"

	"github.com/bebo561/ironvault/backend/internal/config"
)

// NewFirebaseApp initializes the Firebase Admin SDK.
//
// If cfg.FirebaseCredentialsFile is set, that service account key is used;
// otherwise Application Default Credentials are used (e.g. on Cloud Run).
func NewFirebaseApp(ctx context.Context, cfg config.Config) (*firebase.App, error) {
	var fbCfg *firebase.Config
	if cfg.FirebaseProjectID != "" {
		fbCfg = &firebase.Config{ProjectID: cfg.FirebaseProjectID}
	}

	var opts []option.ClientOption
	if cfg.FirebaseCredentialsFile != "" {
		opts = append(opts, option.WithCredentialsFile(cfg.FirebaseCredentialsFile))
	}

	app, err := firebase.NewApp(ctx, fbCfg, opts...)
	if err != nil {
		return nil, fmt.Errorf("init firebase app: %w", err)
	}
	return app, nil
}

// NewAuthClient returns a Firebase Auth client for the given app.
func NewAuthClient(ctx context.Context, app *firebase.App) (*fbauth.Client, error) {
	client, err := app.Auth(ctx)
	if err != nil {
		return nil, fmt.Errorf("init firebase auth client: %w", err)
	}
	return client, nil
}

// NewFirestoreClient returns a Firestore client for the given app.
// Remember to call Close() on it when the server shuts down.
func NewFirestoreClient(ctx context.Context, app *firebase.App) (*firestore.Client, error) {
	client, err := app.Firestore(ctx)
	if err != nil {
		return nil, fmt.Errorf("init firestore client: %w", err)
	}
	return client, nil
}
