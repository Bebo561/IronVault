package models

import (
	"testing"
	"time"
)

func TestWorkoutBlockStatusAt(t *testing.T) {
	start := time.Date(2027, 1, 4, 0, 0, 0, 0, time.UTC) // a Monday
	block := WorkoutBlock{StartDate: start, Weeks: 2}    // ends Jan 18

	tests := []struct {
		name string
		now  time.Time
		want string
	}{
		{"the day before", start.AddDate(0, 0, -1), StatusUpcoming},
		{"the first moment", start, StatusActive},
		{"in the middle", start.AddDate(0, 0, 5), StatusActive},
		{"the last day", time.Date(2027, 1, 17, 23, 0, 0, 0, time.UTC), StatusActive},
		{"right when it ends", time.Date(2027, 1, 18, 0, 0, 0, 0, time.UTC), StatusCompleted},
		{"long after", start.AddDate(1, 0, 0), StatusCompleted},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := block.StatusAt(tt.now); got != tt.want {
				t.Errorf("StatusAt(%v) = %q, want %q", tt.now, got, tt.want)
			}
		})
	}
}
