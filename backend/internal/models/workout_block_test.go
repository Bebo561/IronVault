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

func TestWorkoutBlockDays(t *testing.T) {
	if got := (WorkoutBlock{}).Days(); got != 7 {
		t.Errorf("default Days() = %d, want 7", got)
	}
	if got := (WorkoutBlock{DaysPerWeek: 4}).Days(); got != 4 {
		t.Errorf("Days() = %d, want 4", got)
	}
}

func TestWorkoutBlockWeekStart(t *testing.T) {
	start := time.Date(2027, 1, 4, 0, 0, 0, 0, time.UTC)
	block := WorkoutBlock{StartDate: start, Weeks: 3}

	if got := block.WeekStart(1); !got.Equal(start) {
		t.Errorf("WeekStart(1) = %v, want %v", got, start)
	}
	if want := time.Date(2027, 1, 18, 0, 0, 0, 0, time.UTC); !block.WeekStart(3).Equal(want) {
		t.Errorf("WeekStart(3) = %v, want %v", block.WeekStart(3), want)
	}
}

func TestWorkoutBlockHasWeekDay(t *testing.T) {
	block := WorkoutBlock{Weeks: 3, DaysPerWeek: 4}

	tests := []struct {
		week, day int
		want      bool
	}{
		{1, 1, true},
		{3, 4, true}, // last week, last day
		{0, 1, false},
		{4, 1, false}, // past the last week
		{1, 0, false},
		{1, 5, false}, // past the last day
	}
	for _, tt := range tests {
		if got := block.HasWeekDay(tt.week, tt.day); got != tt.want {
			t.Errorf("HasWeekDay(%d, %d) = %v, want %v", tt.week, tt.day, got, tt.want)
		}
	}
}
