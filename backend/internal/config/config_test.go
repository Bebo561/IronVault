package config

import (
	"reflect"
	"testing"
)

func TestLoadDefaults(t *testing.T) {
	t.Setenv("PORT", "")
	t.Setenv("ALLOWED_ORIGINS", "")

	cfg := Load()
	if cfg.Port != "8080" {
		t.Errorf("Port = %q, want 8080", cfg.Port)
	}
	if want := []string{"http://localhost:5173"}; !reflect.DeepEqual(cfg.AllowedOrigins, want) {
		t.Errorf("AllowedOrigins = %v, want %v", cfg.AllowedOrigins, want)
	}
}

func TestLoadFromEnv(t *testing.T) {
	t.Setenv("PORT", "9000")
	t.Setenv("FIREBASE_PROJECT_ID", "ironvault-test")
	t.Setenv("ALLOWED_ORIGINS", "https://a.com, https://b.com ,")
	t.Setenv("FIREBASE_STORAGE_BUCKET", "ironvault-test.appspot.com")

	cfg := Load()
	if cfg.Port != "9000" {
		t.Errorf("Port = %q, want 9000", cfg.Port)
	}
	if cfg.FirebaseProjectID != "ironvault-test" {
		t.Errorf("FirebaseProjectID = %q", cfg.FirebaseProjectID)
	}
	if cfg.FirebaseStorageBucket != "ironvault-test.appspot.com" {
		t.Errorf("FirebaseStorageBucket = %q", cfg.FirebaseStorageBucket)
	}
	if want := []string{"https://a.com", "https://b.com"}; !reflect.DeepEqual(cfg.AllowedOrigins, want) {
		t.Errorf("AllowedOrigins = %v, want %v", cfg.AllowedOrigins, want)
	}
}
