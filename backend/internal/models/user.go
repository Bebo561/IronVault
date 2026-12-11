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

	// Trainees only: a coach who asked to add them by email and is waiting
	// for them to accept ("" = no request). Only the trainee can accept it.
	PendingCoachID string `json:"pendingCoachId,omitempty" firestore:"pendingCoachId"`

	// ---- Profile details (all optional: "" or 0 means "not filled in") ----

	Bio string `json:"bio,omitempty" firestore:"bio"` // a short description, everyone

	// Coaches only.
	Location       string `json:"location,omitempty" firestore:"location"`             // e.g. "Austin, TX" or "Online"
	Certifications string `json:"certifications,omitempty" firestore:"certifications"` // e.g. "NSCA-CSCS, USAPL coach"

	// Trainees only. Numbers are in the trainee's own units, so nothing is
	// ever converted on the server: kg and cm, or lb and inches.
	ProfileStats
}

// The two choices for ProfileStats.Units.
const (
	UnitsKg = "kg" // kilograms and centimeters (the default)
	UnitsLb = "lb" // pounds and inches
)

// ProfileStats are a trainee's body stats and best lifts.
// Go "embeds" this struct in User, so its fields appear directly on User
// (user.BestSquat) and in the JSON, as if they were written there.
type ProfileStats struct {
	Units        string  `json:"units,omitempty" firestore:"units"`               // UnitsKg or UnitsLb ("" = kg)
	Height       float64 `json:"height,omitempty" firestore:"height"`             // cm or inches
	BodyWeight   float64 `json:"bodyWeight,omitempty" firestore:"bodyWeight"`     // kg or lb
	WeightClass  string  `json:"weightClass,omitempty" firestore:"weightClass"`   // e.g. "83 kg"
	BestSquat    float64 `json:"bestSquat,omitempty" firestore:"bestSquat"`       // kg or lb
	BestBench    float64 `json:"bestBench,omitempty" firestore:"bestBench"`       // kg or lb
	BestDeadlift float64 `json:"bestDeadlift,omitempty" firestore:"bestDeadlift"` // kg or lb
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

// AddTraineeResponse is what a coach gets back after asking to add a trainee.
// It's the same whether or not the email belongs to anyone, so coaches can't
// use the form to find out who has an account.
type AddTraineeResponse struct {
	Message string `json:"message"`
}

// AddTraineeRequest is the JSON body a coach sends to add a trainee.
type AddTraineeRequest struct {
	Email string `json:"email"`
}

// UpdateProfileRequest is the JSON body for editing your own profile.
// Send every field every time: an empty photoUrl removes the photo, and an
// empty bio clears the bio. Fields for the other role are ignored.
type UpdateProfileRequest struct {
	DisplayName    string `json:"displayName"`
	PhotoURL       string `json:"photoUrl"`
	Bio            string `json:"bio"`
	Location       string `json:"location"`
	Certifications string `json:"certifications"`
	ProfileStats
}

// TraineeOverview is what a coach sees on a lifter's page:
// the lifter's profile and their workout blocks.
type TraineeOverview struct {
	Trainee User           `json:"trainee"`
	Blocks  []WorkoutBlock `json:"blocks"`
}
