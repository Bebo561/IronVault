package auth

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	fbauth "firebase.google.com/go/v4/auth"
	"github.com/labstack/echo/v4"
)

type fakeVerifier struct {
	validToken string
}

func (f fakeVerifier) VerifyIDToken(_ context.Context, token string) (*fbauth.Token, error) {
	if token != f.validToken {
		return nil, errors.New("bad token")
	}
	return &fbauth.Token{UID: "user-123", Claims: map[string]any{"email": "test@ironvault.dev"}}, nil
}

func TestMiddleware(t *testing.T) {
	tests := []struct {
		name       string
		header     string
		wantStatus int
	}{
		{"missing header", "", http.StatusUnauthorized},
		{"wrong scheme", "Basic abc", http.StatusUnauthorized},
		{"empty token", "Bearer ", http.StatusUnauthorized},
		{"invalid token", "Bearer nope", http.StatusUnauthorized},
		{"valid token", "Bearer good-token", http.StatusOK},
		{"case-insensitive scheme", "bearer good-token", http.StatusOK},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			e := echo.New()
			e.GET("/protected", func(c echo.Context) error {
				u, ok := UserFromContext(c)
				if !ok {
					t.Fatal("user missing from context")
				}
				if u.UID != "user-123" || u.Email != "test@ironvault.dev" {
					t.Fatalf("unexpected user: %+v", u)
				}
				return c.NoContent(http.StatusOK)
			}, Middleware(fakeVerifier{validToken: "good-token"}))

			req := httptest.NewRequest(http.MethodGet, "/protected", nil)
			if tt.header != "" {
				req.Header.Set(echo.HeaderAuthorization, tt.header)
			}
			rec := httptest.NewRecorder()
			e.ServeHTTP(rec, req)

			if rec.Code != tt.wantStatus {
				t.Errorf("status = %d, want %d", rec.Code, tt.wantStatus)
			}
		})
	}
}
