// Package models holds the data types that IronVault stores and returns.
package models

import "time"

// The two kinds of users. A user with an empty Role hasn't picked one yet
// (that's what the "choose role" screen is for).
const (
	RoleCoach   = "coach"
	RoleTrainee = "trainee"
)

// User is a person who has signed up for IronVault.
//
// Firebase Auth handles the password and login. This model holds the extra
// profile information we keep in our own database (Firestore).
//
// The `json` tags control the field names in API responses.
// The `firestore` tags control the field names saved in Firestore.
type User struct {
	UID         string    `json:"uid" firestore:"uid"`                     // Firebase user ID (unique per user)
	Email       string    `json:"email" firestore:"email"`                 // email address, always lowercase
	DisplayName string    `json:"displayName" firestore:"displayName"`     // name shown in the app
	Role        string    `json:"role" firestore:"role"`                   // RoleCoach, RoleTrainee, or "" if not chosen yet
	CoachID     string    `json:"coachId,omitempty" firestore:"coachId"`   // trainees only: UID of their coach ("" = no coach)
	PhotoURL    string    `json:"photoUrl,omitempty" firestore:"photoUrl"` // profile picture in Firebase Storage ("" = none)
	CreatedAt   time.Time `json:"createdAt" firestore:"createdAt"`         // when the profile was created
}

// CreateUserRequest is the JSON body the frontend sends after signing up.
//
// We don't accept the UID or email from the body. Those come from the
// verified Firebase token, so a user can't pretend to be someone else.
type CreateUserRequest struct {
	DisplayName string `json:"displayName"`
}

// SetRoleRequest is the JSON body for choosing a role on first login.
type SetRoleRequest struct {
	Role string `json:"role"`
}

// AddTraineeRequest is the JSON body a coach sends to add a trainee.
type AddTraineeRequest struct {
	Email string `json:"email"`
}

// UpdateProfileRequest is the JSON body for editing your own profile.
// Send both fields every time; an empty photoUrl removes the photo.
type UpdateProfileRequest struct {
	DisplayName string `json:"displayName"`
	PhotoURL    string `json:"photoUrl"`
}

// TraineeOverview is what a coach sees on a lifter's page:
// the lifter's profile and their workout blocks.
type TraineeOverview struct {
	Trainee User           `json:"trainee"`
	Blocks  []WorkoutBlock `json:"blocks"`
}
