package auth

import (
	"context"
	"net/http"
	"strings"

	fbauth "firebase.google.com/go/v4/auth"
	"github.com/labstack/echo/v4"
)

// TokenVerifier verifies Firebase ID tokens. *fbauth.Client satisfies it;
// tests can supply a fake.
type TokenVerifier interface {
	VerifyIDToken(ctx context.Context, idToken string) (*fbauth.Token, error)
}

const userContextKey = "firebaseUser"

// User is the authenticated caller, derived from a verified ID token.
type User struct {
	UID    string
	Email  string
	Name   string // display name from the sign-in provider (e.g. Google), may be empty
	Claims map[string]any
}

// Middleware rejects requests without a valid "Authorization: Bearer <ID token>"
// header and stores the verified user in the Echo context.
func Middleware(verifier TokenVerifier) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			header := c.Request().Header.Get(echo.HeaderAuthorization)
			scheme, token, ok := strings.Cut(header, " ")
			if !ok || !strings.EqualFold(scheme, "Bearer") || strings.TrimSpace(token) == "" {
				return echo.NewHTTPError(http.StatusUnauthorized, "missing or malformed bearer token")
			}

			decoded, err := verifier.VerifyIDToken(c.Request().Context(), strings.TrimSpace(token))
			if err != nil {
				c.Logger().Debugf("id token verification failed: %v", err)
				return echo.NewHTTPError(http.StatusUnauthorized, "invalid or expired token")
			}

			email, _ := decoded.Claims["email"].(string)
			name, _ := decoded.Claims["name"].(string)
			SetUser(c, &User{
				UID:    decoded.UID,
				Email:  email,
				Name:   name,
				Claims: decoded.Claims,
			})
			return next(c)
		}
	}
}

// SetUser stores the authenticated user in the Echo context.
func SetUser(c echo.Context, u *User) {
	c.Set(userContextKey, u)
}

// UserFromContext returns the authenticated user set by Middleware, if any.
func UserFromContext(c echo.Context) (*User, bool) {
	u, ok := c.Get(userContextKey).(*User)
	return u, ok
}
