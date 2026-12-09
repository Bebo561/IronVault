package handlers

import (
	"errors"
	"net/http"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/files"
	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// AccountHandler deletes a user's whole account.
type AccountHandler struct {
	Users    store.UserStore
	Workouts store.WorkoutStore
	Invites  store.InviteStore
	Files    files.Deleter       // deletes videos and the profile photo
	Accounts auth.AccountDeleter // deletes the Firebase login
}

// NewAccountHandler creates an AccountHandler.
func NewAccountHandler(users store.UserStore, workouts store.WorkoutStore, invites store.InviteStore,
	fileDeleter files.Deleter, accounts auth.AccountDeleter) *AccountHandler {
	return &AccountHandler{Users: users, Workouts: workouts, Invites: invites, Files: fileDeleter, Accounts: accounts}
}

// profilePhotoPath is where a user's photo lives in Firebase Storage
// (the frontend uploads it there, see frontend/src/lib/photos.ts).
func profilePhotoPath(uid string) string {
	return "profile-photos/" + uid
}

// DeleteMe handles DELETE /api/v1/users/me. It deletes, in this order:
//
//  1. a trainee's workout blocks and everything in them
//  2. a coach's links to their lifters (the lifters keep their accounts
//     and training logs) and the coach's invite links
//  3. every comment the user wrote
//  4. their profile photo
//  5. their Firebase login, so they can't sign in any more
//  6. their profile
//
// The profile goes last, so if anything fails halfway the user can simply
// press Delete again.
func (h *AccountHandler) DeleteMe(c echo.Context) error {
	authUser, ok := auth.UserFromContext(c)
	if !ok {
		return echo.NewHTTPError(http.StatusUnauthorized, "not authenticated")
	}
	ctx := c.Request().Context()
	uid := authUser.UID

	// A missing profile is fine: we still delete the login below.
	me, err := h.Users.GetUser(ctx, uid)
	if errors.Is(err, store.ErrUserNotFound) {
		me = &models.User{UID: uid}
	} else if err != nil {
		return err
	}

	// 1. Trainees: their workout blocks.
	if me.Role == models.RoleTrainee {
		blocks, err := h.Workouts.ListWorkoutBlocksForTrainee(ctx, uid)
		if err != nil {
			return err
		}
		for _, b := range blocks {
			if err := deleteBlockAndContents(c, h.Workouts, h.Files, b.ID); err != nil {
				return err
			}
		}
	}

	// 2. Coaches: unlink their lifters and delete their invite links.
	if me.Role == models.RoleCoach {
		lifters, err := h.Users.ListTrainees(ctx, uid)
		if err != nil {
			return err
		}
		for i := range lifters {
			lifters[i].CoachID = ""
			if err := h.Users.UpdateUser(ctx, &lifters[i]); err != nil {
				return err
			}
		}
		if err := h.Invites.DeleteInvitesForCoach(ctx, uid); err != nil {
			return err
		}
	}

	// 3. Every comment they wrote (a coach's are on their lifters' blocks).
	comments, err := h.Workouts.ListCommentsByAuthor(ctx, uid)
	if err != nil {
		return err
	}
	for _, cm := range comments {
		if err := h.Workouts.DeleteComment(ctx, cm.ID); err != nil {
			return err
		}
	}

	// 4. The profile photo. (Deleting a photo that doesn't exist is fine.)
	if err := h.Files.Delete(ctx, profilePhotoPath(uid)); err != nil {
		c.Logger().Warnf("could not delete profile photo for %s: %v", uid, err)
	}

	// 5. The Firebase login.
	if err := h.Accounts.DeleteUser(ctx, uid); err != nil {
		return err
	}

	// 6. The profile itself.
	if err := h.Users.DeleteUser(ctx, uid); err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}
