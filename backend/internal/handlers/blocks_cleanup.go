package handlers

import (
	"github.com/labstack/echo/v4"

	"github.com/bebo561/ironvault/backend/internal/files"
	"github.com/bebo561/ironvault/backend/internal/store"
)

// deleteBlockAndContents deletes a workout block and everything in it:
// videos (records and files), day notes, comments and exercises, and finally
// the block itself. The block goes last, so if something fails halfway the
// caller can simply try again.
//
// It's used when a coach deletes a block, and when a trainee deletes their
// account.
func deleteBlockAndContents(c echo.Context, workouts store.WorkoutStore, fileDeleter files.Deleter, blockID string) error {
	ctx := c.Request().Context()

	// 1. Videos: delete the record, then try to delete the file.
	videos, err := workouts.ListVideosForBlock(ctx, blockID)
	if err != nil {
		return err
	}
	for _, v := range videos {
		if err := workouts.DeleteVideo(ctx, v.ID); err != nil {
			return err
		}
		// A file we couldn't delete isn't worth failing the request over.
		if err := fileDeleter.Delete(ctx, v.StoragePath); err != nil {
			c.Logger().Warnf("could not delete video file %q: %v", v.StoragePath, err)
		}
	}

	// 2. Day notes.
	logs, err := workouts.ListDayLogsForBlock(ctx, blockID)
	if err != nil {
		return err
	}
	for _, l := range logs {
		if err := workouts.DeleteDayLog(ctx, l.ID); err != nil {
			return err
		}
	}

	// 3. Comments.
	comments, err := workouts.ListCommentsForBlock(ctx, blockID)
	if err != nil {
		return err
	}
	for _, cm := range comments {
		if err := workouts.DeleteComment(ctx, cm.ID); err != nil {
			return err
		}
	}

	// 4. Exercises (the program and the lifter's logged sets).
	exercises, err := workouts.ListExercisesForBlock(ctx, blockID)
	if err != nil {
		return err
	}
	for _, ex := range exercises {
		if err := workouts.DeleteExercise(ctx, ex.ID); err != nil {
			return err
		}
	}

	// 5. The block itself.
	return workouts.DeleteWorkoutBlock(ctx, blockID)
}
