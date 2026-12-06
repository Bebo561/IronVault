// Package config loads runtime configuration from environment variables.
package config

import (
	"os"
	"strings"
)

// Config holds the backend's runtime settings.
type Config struct {
	// Port the HTTP server listens on.
	Port string
	// FirebaseProjectID is the Firebase/GCP project whose ID tokens are accepted.
	FirebaseProjectID string
	// FirebaseCredentialsFile is an optional path to a service account JSON key.
	// When empty, Application Default Credentials are used.
	FirebaseCredentialsFile string
	// FirebaseStorageBucket is the Storage bucket name, e.g. "my-app.appspot.com".
	// It's needed to delete video files when a coach deletes a block.
	// When empty, those files are left in Storage.
	FirebaseStorageBucket string
	// AllowedOrigins lists the origins permitted by CORS.
	AllowedOrigins []string
}

// Load reads configuration from the environment, applying defaults.
func Load() Config {
	return Config{
		Port:                    getEnv("PORT", "8080"),
		FirebaseProjectID:       os.Getenv("FIREBASE_PROJECT_ID"),
		FirebaseCredentialsFile: os.Getenv("GOOGLE_APPLICATION_CREDENTIALS"),
		FirebaseStorageBucket:   os.Getenv("FIREBASE_STORAGE_BUCKET"),
		AllowedOrigins:          splitList(getEnv("ALLOWED_ORIGINS", "http://localhost:5173")),
	}
}

func getEnv(key, fallback string) string {
	if v, ok := os.LookupEnv(key); ok && v != "" {
		return v
	}
	return fallback
}

func splitList(s string) []string {
	parts := strings.Split(s, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}
