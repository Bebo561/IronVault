// Command server runs the IronVault API.
package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/config"
	"github.com/bebo561/ironvault/backend/internal/files"
	"github.com/bebo561/ironvault/backend/internal/server"
	"github.com/bebo561/ironvault/backend/internal/store"
)

func main() {
	cfg := config.Load()
	ctx := context.Background()

	app, err := auth.NewFirebaseApp(ctx, cfg)
	if err != nil {
		log.Fatal(err)
	}
	authClient, err := auth.NewAuthClient(ctx, app)
	if err != nil {
		log.Fatal(err)
	}

	firestoreClient, err := auth.NewFirestoreClient(ctx, app)
	if err != nil {
		log.Fatal(err)
	}
	defer firestoreClient.Close()

	// Used to delete video files and profile photos when blocks or accounts are deleted.
	var fileDeleter files.Deleter = files.NoopDeleter{}
	if cfg.FirebaseStorageBucket != "" {
		fileDeleter, err = files.NewStorageDeleter(ctx, app, cfg.FirebaseStorageBucket)
		if err != nil {
			log.Fatal(err)
		}
	} else {
		log.Println("FIREBASE_STORAGE_BUCKET is not set: video files won't be deleted when a block is deleted")
	}

	userStore := store.NewFirestoreUserStore(firestoreClient)
	e := server.New(cfg, server.Deps{
		Verifier: authClient,
		Accounts: auth.FirebaseAccountDeleter{Client: authClient},
		Users:    userStore,
		Workouts: store.NewFirestoreWorkoutStore(firestoreClient),
		Invites:  store.NewFirestoreInviteStore(firestoreClient),
		Files:    fileDeleter,
	})

	// Timeouts, so slow or stuck connections can't tie the server up forever.
	e.Server.ReadHeaderTimeout = 5 * time.Second
	e.Server.ReadTimeout = 15 * time.Second
	e.Server.WriteTimeout = 30 * time.Second
	e.Server.IdleTimeout = 60 * time.Second

	go func() {
		if err := e.Start(":" + cfg.Port); err != nil && !errors.Is(err, http.ErrServerClosed) {
			e.Logger.Fatalf("server error: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, os.Interrupt, syscall.SIGTERM)
	<-quit

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := e.Shutdown(shutdownCtx); err != nil {
		e.Logger.Fatal(err)
	}
}
