// Package models holds the data types that IronVault stores and returns.
package models

import "time"

// User is a person who has signed up for IronVault.
//
// Firebase Auth handles the password and login. This model holds the extra
// profile information we keep in our own database (Firestore).
//
// The `json` tags control the field names in API responses.
// The `firestore` tags control the field names saved in Firestore.
type User struct {
	UID         string    `json:"uid" firestore:"uid"`                 // Firebase user ID (unique per user)
	Email       string    `json:"email" firestore:"email"`             // email address from Firebase Auth
	DisplayName string    `json:"displayName" firestore:"displayName"` // name shown in the app
	CreatedAt   time.Time `json:"createdAt" firestore:"createdAt"`     // when the profile was created
}

// CreateUserRequest is the JSON body the frontend sends after signing up.
//
// We don't accept the UID or email from the body. Those come from the
// verified Firebase token, so a user can't pretend to be someone else.
type CreateUserRequest struct {
	DisplayName string `json:"displayName"`
}
