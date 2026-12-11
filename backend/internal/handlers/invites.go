package handlers

import (
	"crypto/rand"
	"encoding/base64"
	"errors"
	"net/http"
	"time"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// InviteHandler handles invite links: a coach makes a link, sends it to a
// lifter (by text, email, ...), and the lifter opens it to join that coach,
// even if they didn't have an account yet.
type InviteHandler struct {
	Users   store.UserStore
	Invites store.InviteStore
}

// NewInviteHandler creates an InviteHandler.
func NewInviteHandler(users store.UserStore, invites store.InviteStore) *InviteHandler {
	return &InviteHandler{Users: users, Invites: invites}
}

// newInviteCode makes a random code like "q3V9xk2Lm0aZ8rT1bY4wNg".
// 16 random bytes means nobody can guess someone else's link.
func newInviteCode() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

// loadInvite loads the invite from the :code URL parameter and its coach.
// Both must exist, or it returns 404.
func (h *InviteHandler) loadInvite(c echo.Context) (*models.Invite, *models.User, error) {
	ctx := c.Request().Context()
	notFound := echo.NewHTTPError(http.StatusNotFound, "this invite link isn't valid")

	invite, err := h.Invites.GetInvite(ctx, c.Param("code"))
	if errors.Is(err, store.ErrInviteNotFound) {
		return nil, nil, notFound
	}
	if err != nil {
		return nil, nil, err
	}

	coach, err := h.Users.GetUser(ctx, invite.CoachID)
	if errors.Is(err, store.ErrUserNotFound) || (err == nil && coach.Role != models.RoleCoach) {
		return nil, nil, notFound
	}
	if err != nil {
		return nil, nil, err
	}
	return invite, coach, nil
}

// CreateInvite handles POST /api/v1/coach/invites.
// It returns a new invite; the frontend turns its code into a link.
func (h *InviteHandler) CreateInvite(c echo.Context) error {
	coach, err := requireRole(c, h.Users, models.RoleCoach)
	if err != nil {
		return err
	}

	code, err := newInviteCode()
	if err != nil {
		return err
	}
	now := time.Now().UTC()
	invite := &models.Invite{
		Code:      code,
		CoachID:   coach.UID,
		CreatedAt: now,
		ExpiresAt: now.Add(models.InviteLifetime),
	}
	if err := h.Invites.CreateInvite(c.Request().Context(), invite); err != nil {
		return err
	}
	return c.JSON(http.StatusCreated, invite)
}

// GetInvite handles GET /api/v1/invites/:code.
//
// Anyone can call this, even without signing in, so the invite page can say
// "Coach Carter invited you" before the lifter makes an account. It only
// shows the coach's name and photo.
func (h *InviteHandler) GetInvite(c echo.Context) error {
	invite, coach, err := h.loadInvite(c)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, models.InviteInfo{
		Coach:     models.SummaryOf(*coach),
		Status:    invite.StatusAt(time.Now()),
		ExpiresAt: invite.ExpiresAt,
	})
}

// AcceptInvite handles POST /api/v1/invites/:code/accept.
//
// It links the signed-in user to the invite's coach. Someone who hasn't
// chosen a role yet becomes a trainee. Each invite works once.
//
// Known limitation (the same as adding a trainee by email): if two people
// accept the same invite at the exact same moment, both could get in.
func (h *InviteHandler) AcceptInvite(c echo.Context) error {
	me, err := currentProfile(c, h.Users)
	if err != nil {
		return err
	}
	invite, coach, err := h.loadInvite(c)
	if err != nil {
		return err
	}

	// Already this coach's lifter? Nothing to do (and the invite stays unused).
	if me.Role == models.RoleTrainee && me.CoachID == coach.UID {
		return c.JSON(http.StatusOK, me)
	}

	switch invite.StatusAt(time.Now()) {
	case models.InviteUsed:
		return echo.NewHTTPError(http.StatusGone, "this invite link has already been used")
	case models.InviteExpired:
		return echo.NewHTTPError(http.StatusGone, "this invite link has expired")
	}
	if me.Role == models.RoleCoach {
		return echo.NewHTTPError(http.StatusConflict, "coach accounts can't join another coach")
	}
	if me.CoachID != "" {
		return echo.NewHTTPError(http.StatusConflict, "you already have a coach")
	}

	ctx := c.Request().Context()
	me.Role = models.RoleTrainee
	me.CoachID = coach.UID
	me.PendingCoachID = "" // an invite link answers any request waiting by email
	if err := h.Users.UpdateUser(ctx, me); err != nil {
		return err
	}

	invite.UsedBy = me.UID
	invite.UsedAt = time.Now().UTC()
	if err := h.Invites.UpdateInvite(ctx, invite); err != nil {
		return err
	}
	return c.JSON(http.StatusOK, me)
}
