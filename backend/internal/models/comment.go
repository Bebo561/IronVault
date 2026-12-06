package models

import "time"

// Comment is a message on a training day, written by the trainee or their
// coach. Comments are shown as a thread under a video, or under the day's
// "how did the workout feel?" note.
type Comment struct {
	ID        string `json:"id" firestore:"id"`
	BlockID   string `json:"blockId" firestore:"blockId"`
	TraineeID string `json:"traineeId" firestore:"traineeId"` // whose training log this is
	Week      int    `json:"week" firestore:"week"`
	Day       int    `json:"day" firestore:"day"`

	// VideoID is the video this comment replies to.
	// An empty VideoID means it replies to the day's "how it felt" note.
	VideoID string `json:"videoId" firestore:"videoId"`

	// We copy the author's name and role into the comment when it's written,
	// so showing the "Coach" label doesn't need another database lookup.
	AuthorID   string `json:"authorId" firestore:"authorId"`
	AuthorName string `json:"authorName" firestore:"authorName"`
	AuthorRole string `json:"authorRole" firestore:"authorRole"` // RoleCoach or RoleTrainee

	Text      string    `json:"text" firestore:"text"`
	CreatedAt time.Time `json:"createdAt" firestore:"createdAt"`
}

// CreateCommentRequest is the JSON body for writing a comment.
// Leave videoId empty to reply to the day's note.
type CreateCommentRequest struct {
	VideoID string `json:"videoId"`
	Text    string `json:"text"`
}
