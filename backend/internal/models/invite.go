package models

import "time"

// InviteLifetime is how long an invite link works.
const InviteLifetime = 7 * 24 * time.Hour

// The possible values of InviteInfo.Status.
const (
	InviteValid   = "valid"
	InviteExpired = "expired"
	InviteUsed    = "used"
)

// Invite is a one-time link a coach shares with a lifter who may not have an
// account yet, e.g. https://ironvault.app/invite/{Code}. Opening it and
// signing in links the lifter to the coach.
type Invite struct {
	Code      string    `json:"code" firestore:"code"` // random and hard to guess; also the document ID
	CoachID   string    `json:"coachId" firestore:"coachId"`
	CreatedAt time.Time `json:"createdAt" firestore:"createdAt"`
	ExpiresAt time.Time `json:"expiresAt" firestore:"expiresAt"`
	UsedBy    string    `json:"usedBy,omitempty" firestore:"usedBy"` // the lifter who accepted it ("" = not used yet)
	UsedAt    time.Time `json:"usedAt,omitzero" firestore:"usedAt"`
}

// StatusAt says whether the invite can still be used at the given time.
func (i Invite) StatusAt(now time.Time) string {
	switch {
	case i.UsedBy != "":
		return InviteUsed
	case !now.Before(i.ExpiresAt):
		return InviteExpired
	default:
		return InviteValid
	}
}

// InviteInfo is what anyone with the link can see, even before signing in.
type InviteInfo struct {
	Coach     UserSummary `json:"coach"`
	Status    string      `json:"status"` // InviteValid, InviteExpired or InviteUsed
	ExpiresAt time.Time   `json:"expiresAt"`
}
