package handlers

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// Limits for profile fields.
const (
	maxDisplayNameLength    = 50
	maxBioLength            = 500
	maxLocationLength       = 100
	maxCertificationsLength = 300
	maxWeightClassLength    = 20
	maxHeight               = 300  // cm (or inches)
	maxWeight               = 1500 // kg (or lb), for body weight and lifts
)

// firebaseStoragePrefix is how every Firebase Storage download URL starts.
// We only accept profile photos from there, so users can't point their
// photo at some random website.
const firebaseStoragePrefix = "https://firebasestorage.googleapis.com/"

// validateDisplayName returns an error message, or "" if the name is OK.
func validateDisplayName(name string) string {
	if name == "" {
		return "displayName is required"
	}
	if len(name) > maxDisplayNameLength {
		return "displayName must be 50 characters or fewer"
	}
	return ""
}

// UserHandler handles the /users routes.
type UserHandler struct {
	Store store.UserStore
}

// NewUserHandler creates a UserHandler that uses the given store.
func NewUserHandler(s store.UserStore) *UserHandler {
	return &UserHandler{Store: s}
}

// CreateUser handles POST /api/v1/users.
//
// The frontend calls this right after a user signs up (or signs in with
// Google) to save their profile. If the profile already exists, we return it
// instead of failing, so it's safe to call more than once.
func (h *UserHandler) CreateUser(c echo.Context) error {
	// 1. Get the logged-in user. auth.Middleware already checked their token.
	authUser, ok := auth.UserFromContext(c)
	if !ok {
		return echo.NewHTTPError(http.StatusUnauthorized, "not authenticated")
	}

	// 2. Read the JSON body.
	var req models.CreateUserRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "invalid request body")
	}

	// 3. Validate the display name. Google sign-ins may not send one,
	//    so fall back to the name on their Google account.
	displayName := strings.TrimSpace(req.DisplayName)
	if displayName == "" {
		displayName = authUser.Name
	}
	if msg := validateDisplayName(displayName); msg != "" {
		return echo.NewHTTPError(http.StatusBadRequest, msg)
	}

	// 4. Build the user and save it.
	user := &models.User{
		UID:         authUser.UID,
		Email:       strings.ToLower(authUser.Email), // lowercase so coaches can find users by email
		DisplayName: displayName,
		CreatedAt:   time.Now().UTC(),
	}

	err := h.Store.CreateUser(c.Request().Context(), user)
	if errors.Is(err, store.ErrUserExists) {
		// They already have a profile, so return the saved one.
		existing, getErr := h.Store.GetUser(c.Request().Context(), authUser.UID)
		if getErr != nil {
			return getErr
		}
		return c.JSON(http.StatusOK, existing)
	}
	if err != nil {
		return err // Echo turns this into a 500 error
	}

	return c.JSON(http.StatusCreated, user)
}

// GetMe handles GET /api/v1/users/me and returns the logged-in user's profile.
func (h *UserHandler) GetMe(c echo.Context) error {
	user, err := currentProfile(c, h.Store)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, user)
}

// SetRole handles PUT /api/v1/users/me/role.
//
// New users call this once, on the "choose role" screen. The role can't be
// changed afterwards.
func (h *UserHandler) SetRole(c echo.Context) error {
	user, err := currentProfile(c, h.Store)
	if err != nil {
		return err
	}

	var req models.SetRoleRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "invalid request body")
	}
	if req.Role != models.RoleCoach && req.Role != models.RoleTrainee {
		return echo.NewHTTPError(http.StatusBadRequest, `role must be "coach" or "trainee"`)
	}
	if user.Role != "" {
		return echo.NewHTTPError(http.StatusConflict, "role has already been chosen")
	}

	user.Role = req.Role
	if err := h.Store.UpdateUser(c.Request().Context(), user); err != nil {
		return err
	}
	return c.JSON(http.StatusOK, user)
}

// UpdateMe handles PUT /api/v1/users/me.
//
// It lets users change their profile: name, photo, bio, plus the coach or
// trainee details. The photo itself is uploaded by the frontend straight to
// Firebase Storage; here we only save its URL.
func (h *UserHandler) UpdateMe(c echo.Context) error {
	user, err := currentProfile(c, h.Store)
	if err != nil {
		return err
	}

	var req models.UpdateProfileRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "invalid request body")
	}

	displayName := strings.TrimSpace(req.DisplayName)
	if msg := validateDisplayName(displayName); msg != "" {
		return echo.NewHTTPError(http.StatusBadRequest, msg)
	}
	if req.PhotoURL != "" && !strings.HasPrefix(req.PhotoURL, firebaseStoragePrefix) {
		return echo.NewHTTPError(http.StatusBadRequest, "photoUrl must be a Firebase Storage URL")
	}
	bio := strings.TrimSpace(req.Bio)
	if tooLong(bio, maxBioLength) {
		return echo.NewHTTPError(http.StatusBadRequest, "bio must be 500 characters or fewer")
	}

	user.DisplayName = displayName
	user.PhotoURL = req.PhotoURL
	user.Bio = bio

	// Each role only keeps its own details. The other role's are cleared.
	user.Location, user.Certifications = "", ""
	user.ProfileStats = models.ProfileStats{}
	switch user.Role {
	case models.RoleCoach:
		if err := setCoachDetails(user, req); err != nil {
			return err
		}
	case models.RoleTrainee:
		if err := setTraineeStats(user, req.ProfileStats); err != nil {
			return err
		}
	}

	if err := h.Store.UpdateUser(c.Request().Context(), user); err != nil {
		return err
	}
	return c.JSON(http.StatusOK, user)
}

// setCoachDetails checks and copies a coach's location and certifications.
func setCoachDetails(user *models.User, req models.UpdateProfileRequest) error {
	location := strings.TrimSpace(req.Location)
	certifications := strings.TrimSpace(req.Certifications)
	if tooLong(location, maxLocationLength) {
		return echo.NewHTTPError(http.StatusBadRequest, "location must be 100 characters or fewer")
	}
	if tooLong(certifications, maxCertificationsLength) {
		return echo.NewHTTPError(http.StatusBadRequest, "certifications must be 300 characters or fewer")
	}
	user.Location = location
	user.Certifications = certifications
	return nil
}

// setTraineeStats checks and copies a trainee's body stats and best lifts.
func setTraineeStats(user *models.User, stats models.ProfileStats) error {
	bad := func(msg string) error { return echo.NewHTTPError(http.StatusBadRequest, msg) }

	if stats.Units != "" && stats.Units != models.UnitsKg && stats.Units != models.UnitsLb {
		return bad(`units must be "kg" or "lb"`)
	}
	stats.WeightClass = strings.TrimSpace(stats.WeightClass)
	if tooLong(stats.WeightClass, maxWeightClassLength) {
		return bad("weight class must be 20 characters or fewer")
	}
	if stats.Height < 0 || stats.Height > maxHeight {
		return bad("height must be between 0 and 300")
	}

	// Body weight and the three lifts share the same limits.
	weights := []struct {
		name  string
		value float64
	}{
		{"body weight", stats.BodyWeight},
		{"best squat", stats.BestSquat},
		{"best bench", stats.BestBench},
		{"best deadlift", stats.BestDeadlift},
	}
	for _, w := range weights {
		if w.value < 0 || w.value > maxWeight {
			return bad(w.name + " must be between 0 and 1500")
		}
	}

	user.ProfileStats = stats
	return nil
}

// GetUser handles GET /api/v1/users/:uid.
//
// Coaches and their trainees can see each other's profiles. Anyone else gets
// 404, so nobody can find out who else uses the app.
func (h *UserHandler) GetUser(c echo.Context) error {
	me, err := currentProfile(c, h.Store)
	if err != nil {
		return err
	}

	other, err := h.Store.GetUser(c.Request().Context(), c.Param("uid"))
	if errors.Is(err, store.ErrUserNotFound) {
		return echo.NewHTTPError(http.StatusNotFound, "profile not found")
	}
	if err != nil {
		return err
	}

	isMe := other.UID == me.UID
	isMyTrainee := me.Role == models.RoleCoach && other.CoachID == me.UID
	isMyCoach := me.Role == models.RoleTrainee && me.CoachID != "" && me.CoachID == other.UID
	if !isMe && !isMyTrainee && !isMyCoach {
		return echo.NewHTTPError(http.StatusNotFound, "profile not found")
	}
	return c.JSON(http.StatusOK, other)
}
