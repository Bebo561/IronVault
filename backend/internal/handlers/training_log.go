package handlers

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// Limits for what trainees can type.
const (
	maxVideoTitleLength = 100
	maxVideoNoteLength  = 1000
	maxSummaryLength    = 2000
	maxCommentLength    = 1000
)

// TrainingLogHandler handles the block → week → day pages: viewing progress
// (trainee and coach), uploading workout videos and writing day notes
// (trainee only), and comments (trainee and coach).
type TrainingLogHandler struct {
	Users    store.UserStore
	Workouts store.WorkoutStore
}

// NewTrainingLogHandler creates a TrainingLogHandler.
func NewTrainingLogHandler(users store.UserStore, workouts store.WorkoutStore) *TrainingLogHandler {
	return &TrainingLogHandler{Users: users, Workouts: workouts}
}

// ---- Helpers ----

// loadMyBlock checks the caller is a trainee and loads the block from the
// :blockId URL parameter. It returns 404 if the block doesn't exist OR belongs
// to another trainee, so nobody can find out about other people's blocks.
func (h *TrainingLogHandler) loadMyBlock(c echo.Context) (*models.User, *models.WorkoutBlock, error) {
	trainee, err := requireRole(c, h.Users, models.RoleTrainee)
	if err != nil {
		return nil, nil, err
	}

	block, err := h.Workouts.GetWorkoutBlock(c.Request().Context(), c.Param("blockId"))
	if errors.Is(err, store.ErrWorkoutBlockNotFound) || (err == nil && block.TraineeID != trainee.UID) {
		return nil, nil, echo.NewHTTPError(http.StatusNotFound, "workout block not found")
	}
	if err != nil {
		return nil, nil, err
	}

	block.Status = block.StatusAt(time.Now())
	return trainee, block, nil
}

// parseWeek reads :week from the URL and checks the block has that week.
func parseWeek(c echo.Context, block *models.WorkoutBlock) (int, error) {
	week, err := strconv.Atoi(c.Param("week"))
	if err != nil || !block.HasWeek(week) {
		return 0, echo.NewHTTPError(http.StatusNotFound, "week not found")
	}
	return week, nil
}

// parseWeekDay reads :week and :day from the URL and checks the block has them.
func parseWeekDay(c echo.Context, block *models.WorkoutBlock) (int, int, error) {
	week, err := parseWeek(c, block)
	if err != nil {
		return 0, 0, err
	}
	day, err := strconv.Atoi(c.Param("day"))
	if err != nil || !block.HasWeekDay(week, day) {
		return 0, 0, echo.NewHTTPError(http.StatusNotFound, "day not found")
	}
	return week, day, nil
}

// tooLong reports whether text has more than max characters.
func tooLong(text string, max int) bool {
	return utf8.RuneCountInString(text) > max
}

// validateVideoText checks a video's title and note, returning an error message or "".
func validateVideoText(title, note string) string {
	if title == "" {
		return "title is required"
	}
	if tooLong(title, maxVideoTitleLength) {
		return "title must be 100 characters or fewer"
	}
	if tooLong(note, maxVideoNoteLength) {
		return "note must be 1000 characters or fewer"
	}
	return ""
}

// loadMyVideo loads the video from the :videoId URL parameter and checks it
// belongs to the caller (404 otherwise).
func (h *TrainingLogHandler) loadMyVideo(c echo.Context) (*models.WorkoutVideo, error) {
	trainee, err := requireRole(c, h.Users, models.RoleTrainee)
	if err != nil {
		return nil, err
	}

	video, err := h.Workouts.GetVideo(c.Request().Context(), c.Param("videoId"))
	if errors.Is(err, store.ErrVideoNotFound) || (err == nil && video.TraineeID != trainee.UID) {
		return nil, echo.NewHTTPError(http.StatusNotFound, "video not found")
	}
	if err != nil {
		return nil, err
	}
	return video, nil
}

// ---- Pages ----

// GetBlock handles GET /api/v1/workout-blocks/:blockId.
// It returns the block plus a progress summary for each week.
// The trainee and their coach can both use it.
func (h *TrainingLogHandler) GetBlock(c echo.Context) error {
	access, err := loadViewableBlock(c, h.Users, h.Workouts)
	if err != nil {
		return err
	}
	block := access.Block

	ctx := c.Request().Context()
	videos, err := h.Workouts.ListVideosForBlock(ctx, block.ID)
	if err != nil {
		return err
	}
	logs, err := h.Workouts.ListDayLogsForBlock(ctx, block.ID)
	if err != nil {
		return err
	}

	// Start with an empty progress entry for every week...
	now := time.Now()
	weeks := make([]models.WeekProgress, block.Weeks)
	for i := range weeks {
		week := i + 1
		start := block.WeekStart(week)
		weeks[i] = models.WeekProgress{
			Week:      week,
			StartDate: start,
			EndDate:   start.AddDate(0, 0, 6),
			IsCurrent: !now.Before(start) && now.Before(start.AddDate(0, 0, 7)),
		}
	}
	// ...then count the videos and notes. (week-1) turns week 1 into index 0.
	for _, v := range videos {
		if block.HasWeek(v.Week) {
			weeks[v.Week-1].VideoCount++
		}
	}
	for _, l := range logs {
		if block.HasWeek(l.Week) && strings.TrimSpace(l.Summary) != "" {
			weeks[l.Week-1].DaysLogged++
		}
	}
	exercises, err := h.Workouts.ListExercisesForBlock(ctx, block.ID)
	if err != nil {
		return err
	}
	for _, ex := range exercises {
		if !block.HasWeekDay(ex.Week, ex.Day) {
			continue // hidden after the coach shortened the block
		}
		weeks[ex.Week-1].ExercisesPlanned++
		if ex.IsDone() {
			weeks[ex.Week-1].ExercisesDone++
		}
	}

	return c.JSON(http.StatusOK, models.BlockDetail{
		Block:   *block,
		Trainee: models.SummaryOf(*access.Trainee),
		Weeks:   weeks,
	})
}

// GetWeek handles GET /api/v1/workout-blocks/:blockId/weeks/:week.
// It returns the week's dates plus a progress summary for each day.
func (h *TrainingLogHandler) GetWeek(c echo.Context) error {
	access, err := loadViewableBlock(c, h.Users, h.Workouts)
	if err != nil {
		return err
	}
	block := access.Block
	week, err := parseWeek(c, block)
	if err != nil {
		return err
	}

	ctx := c.Request().Context()
	videos, err := h.Workouts.ListVideosForBlock(ctx, block.ID)
	if err != nil {
		return err
	}
	logs, err := h.Workouts.ListDayLogsForBlock(ctx, block.ID)
	if err != nil {
		return err
	}

	days := make([]models.DayProgress, block.Days())
	for i := range days {
		days[i].Day = i + 1
	}
	for _, v := range videos {
		if v.Week == week && block.HasWeekDay(week, v.Day) {
			days[v.Day-1].VideoCount++
		}
	}
	for _, l := range logs {
		if l.Week == week && block.HasWeekDay(week, l.Day) && strings.TrimSpace(l.Summary) != "" {
			days[l.Day-1].HasSummary = true
		}
	}
	exercises, err := h.Workouts.ListExercisesForBlock(ctx, block.ID)
	if err != nil {
		return err
	}
	for _, ex := range exercises {
		if ex.Week == week && block.HasWeekDay(week, ex.Day) {
			days[ex.Day-1].ExercisesPlanned++
			if ex.IsDone() {
				days[ex.Day-1].ExercisesDone++
			}
		}
	}

	start := block.WeekStart(week)
	return c.JSON(http.StatusOK, models.WeekDetail{
		Block:     *block,
		Trainee:   models.SummaryOf(*access.Trainee),
		Week:      week,
		StartDate: start,
		EndDate:   start.AddDate(0, 0, 6),
		Days:      days,
	})
}

// GetDay handles GET /api/v1/workout-blocks/:blockId/weeks/:week/days/:day.
// It returns the day's program, videos, "how did it feel" note and comments.
func (h *TrainingLogHandler) GetDay(c echo.Context) error {
	access, err := loadViewableBlock(c, h.Users, h.Workouts)
	if err != nil {
		return err
	}
	block := access.Block
	week, day, err := parseWeekDay(c, block)
	if err != nil {
		return err
	}

	ctx := c.Request().Context()
	allVideos, err := h.Workouts.ListVideosForBlock(ctx, block.ID)
	if err != nil {
		return err
	}
	logs, err := h.Workouts.ListDayLogsForBlock(ctx, block.ID)
	if err != nil {
		return err
	}

	// Keep only this day's videos.
	videos := []models.WorkoutVideo{}
	for _, v := range allVideos {
		if v.Week == week && v.Day == day {
			videos = append(videos, v)
		}
	}

	// Find this day's note, if there is one.
	summary := ""
	for _, l := range logs {
		if l.Week == week && l.Day == day {
			summary = l.Summary
		}
	}

	// Keep only this day's comments.
	allComments, err := h.Workouts.ListCommentsForBlock(ctx, block.ID)
	if err != nil {
		return err
	}
	comments := []models.Comment{}
	for _, cm := range allComments {
		if cm.Week == week && cm.Day == day {
			comments = append(comments, cm)
		}
	}

	// The day's program, in order.
	allExercises, err := h.Workouts.ListExercisesForBlock(ctx, block.ID)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, models.DayDetail{
		Block:     *block,
		Trainee:   models.SummaryOf(*access.Trainee),
		Week:      week,
		Day:       day,
		Exercises: filterDay(allExercises, week, day),
		Videos:    videos,
		Summary:   summary,
		Comments:  comments,
	})
}

// ---- Videos ----

// AddVideo handles POST .../weeks/:week/days/:day/videos.
//
// The frontend uploads the video file to Firebase Storage first, then calls
// this to save the title, note and where the file is.
func (h *TrainingLogHandler) AddVideo(c echo.Context) error {
	trainee, block, err := h.loadMyBlock(c)
	if err != nil {
		return err
	}
	week, day, err := parseWeekDay(c, block)
	if err != nil {
		return err
	}

	var req models.CreateVideoRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "invalid request body")
	}
	title := strings.TrimSpace(req.Title)
	note := strings.TrimSpace(req.Note)
	if msg := validateVideoText(title, note); msg != "" {
		return echo.NewHTTPError(http.StatusBadRequest, msg)
	}
	if !strings.HasPrefix(req.VideoURL, firebaseStoragePrefix) {
		return echo.NewHTTPError(http.StatusBadRequest, "videoUrl must be a Firebase Storage URL")
	}
	// Videos must be in the trainee's own folder, e.g. workout-videos/{uid}/...
	// ".." is refused too, so a path can't climb out of that folder. (The backend
	// deletes this file later with full access, so the path must be trusted.)
	if !strings.HasPrefix(req.StoragePath, "workout-videos/"+trainee.UID+"/") || strings.Contains(req.StoragePath, "..") {
		return echo.NewHTTPError(http.StatusBadRequest, "storagePath must be in your own workout-videos folder")
	}

	video := &models.WorkoutVideo{
		BlockID:     block.ID,
		TraineeID:   trainee.UID,
		Week:        week,
		Day:         day,
		Title:       title,
		Note:        note,
		VideoURL:    req.VideoURL,
		StoragePath: req.StoragePath,
		CreatedAt:   time.Now().UTC(),
	}
	if err := h.Workouts.CreateVideo(c.Request().Context(), video); err != nil {
		return err
	}
	return c.JSON(http.StatusCreated, video)
}

// UpdateVideo handles PUT /api/v1/trainee/videos/:videoId (title and note only).
func (h *TrainingLogHandler) UpdateVideo(c echo.Context) error {
	video, err := h.loadMyVideo(c)
	if err != nil {
		return err
	}

	var req models.UpdateVideoRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "invalid request body")
	}
	title := strings.TrimSpace(req.Title)
	note := strings.TrimSpace(req.Note)
	if msg := validateVideoText(title, note); msg != "" {
		return echo.NewHTTPError(http.StatusBadRequest, msg)
	}

	video.Title = title
	video.Note = note
	if err := h.Workouts.UpdateVideo(c.Request().Context(), video); err != nil {
		return err
	}
	return c.JSON(http.StatusOK, video)
}

// DeleteVideo handles DELETE /api/v1/trainee/videos/:videoId.
// It also deletes the comments on the video.
// The frontend deletes the file from Firebase Storage afterwards.
func (h *TrainingLogHandler) DeleteVideo(c echo.Context) error {
	video, err := h.loadMyVideo(c)
	if err != nil {
		return err
	}

	ctx := c.Request().Context()
	if err := h.Workouts.DeleteVideo(ctx, video.ID); err != nil {
		return err
	}

	comments, err := h.Workouts.ListCommentsForBlock(ctx, video.BlockID)
	if err != nil {
		return err
	}
	for _, cm := range comments {
		if cm.VideoID == video.ID {
			if err := h.Workouts.DeleteComment(ctx, cm.ID); err != nil {
				return err
			}
		}
	}
	return c.NoContent(http.StatusNoContent)
}

// ---- Day notes ----

// SaveSummary handles PUT .../weeks/:week/days/:day/summary.
// It saves the "how did the workout feel?" note, replacing any old one.
func (h *TrainingLogHandler) SaveSummary(c echo.Context) error {
	trainee, block, err := h.loadMyBlock(c)
	if err != nil {
		return err
	}
	week, day, err := parseWeekDay(c, block)
	if err != nil {
		return err
	}

	var req models.SaveSummaryRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "invalid request body")
	}
	summary := strings.TrimSpace(req.Summary)
	if tooLong(summary, maxSummaryLength) {
		return echo.NewHTTPError(http.StatusBadRequest, "summary must be 2000 characters or fewer")
	}

	log := &models.DayLog{
		ID:        models.DayLogID(block.ID, week, day),
		BlockID:   block.ID,
		TraineeID: trainee.UID,
		Week:      week,
		Day:       day,
		Summary:   summary,
		UpdatedAt: time.Now().UTC(),
	}
	if err := h.Workouts.SaveDayLog(c.Request().Context(), log); err != nil {
		return err
	}
	return c.JSON(http.StatusOK, log)
}

// ---- Comments ----

// AddComment handles POST /api/v1/workout-blocks/:blockId/weeks/:week/days/:day/comments.
//
// The trainee and their coach can both comment. Send a videoId to reply to a
// video, or leave it empty to reply to the day's "how it felt" note.
func (h *TrainingLogHandler) AddComment(c echo.Context) error {
	access, err := loadViewableBlock(c, h.Users, h.Workouts)
	if err != nil {
		return err
	}
	week, day, err := parseWeekDay(c, access.Block)
	if err != nil {
		return err
	}

	var req models.CreateCommentRequest
	if err := c.Bind(&req); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "invalid request body")
	}
	text := strings.TrimSpace(req.Text)
	if text == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "comment text is required")
	}
	if tooLong(text, maxCommentLength) {
		return echo.NewHTTPError(http.StatusBadRequest, "comment must be 1000 characters or fewer")
	}

	ctx := c.Request().Context()

	// A video comment must be about a video on this same day.
	if req.VideoID != "" {
		video, err := h.Workouts.GetVideo(ctx, req.VideoID)
		if errors.Is(err, store.ErrVideoNotFound) ||
			(err == nil && (video.BlockID != access.Block.ID || video.Week != week || video.Day != day)) {
			return echo.NewHTTPError(http.StatusBadRequest, "that video is not on this day")
		}
		if err != nil {
			return err
		}
	}

	comment := &models.Comment{
		BlockID:    access.Block.ID,
		TraineeID:  access.Trainee.UID,
		Week:       week,
		Day:        day,
		VideoID:    req.VideoID,
		AuthorID:   access.Viewer.UID,
		AuthorName: access.Viewer.DisplayName,
		AuthorRole: access.Viewer.Role,
		Text:       text,
		CreatedAt:  time.Now().UTC(),
	}
	if err := h.Workouts.CreateComment(ctx, comment); err != nil {
		return err
	}
	return c.JSON(http.StatusCreated, comment)
}

// DeleteComment handles DELETE /api/v1/comments/:commentId.
// Only the person who wrote a comment can delete it (404 for anyone else).
func (h *TrainingLogHandler) DeleteComment(c echo.Context) error {
	user, err := currentProfile(c, h.Users)
	if err != nil {
		return err
	}

	ctx := c.Request().Context()
	comment, err := h.Workouts.GetComment(ctx, c.Param("commentId"))
	if errors.Is(err, store.ErrCommentNotFound) || (err == nil && comment.AuthorID != user.UID) {
		return echo.NewHTTPError(http.StatusNotFound, "comment not found")
	}
	if err != nil {
		return err
	}

	if err := h.Workouts.DeleteComment(ctx, comment.ID); err != nil {
		return err
	}
	return c.NoContent(http.StatusNoContent)
}
