// Package progress turns a lifter's logged sets into progress: estimated
// 1-rep maxes, best lifts, weekly volume and planned-vs-done counts.
//
// Everything here is a plain function with no database, so it's easy to test.
package progress

import (
	"math"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/bebo561/ironvault/backend/internal/models"
)

// lbPerKg converts kilograms to pounds (the frontend uses the same number).
const lbPerKg = 2.20462

// maxE1RMReps: sets with more reps than this aren't used for estimated
// 1-rep maxes, because the formula gets unreliable. They still count as volume.
const maxE1RMReps = 12

// maxBest is the highest best lift a profile can hold (the same limit as
// the profile form).
const maxBest = 1500

// plannedWeeksShown is how many block-weeks the "planned vs done" chart shows.
const plannedWeeksShown = 12

// mainLiftNames lists the exercise names that count as each competition lift.
// Names are compared after lowercasing and removing punctuation (see
// normalize), so "Back Squat" and "back-squat" both match "back squat".
// Variations such as "Romanian deadlift" or "front squat" deliberately don't.
var mainLiftNames = map[string]string{
	"squat":                 models.LiftSquat,
	"back squat":            models.LiftSquat,
	"competition squat":     models.LiftSquat,
	"comp squat":            models.LiftSquat,
	"bench":                 models.LiftBench,
	"bench press":           models.LiftBench,
	"competition bench":     models.LiftBench,
	"comp bench":            models.LiftBench,
	"deadlift":              models.LiftDeadlift,
	"conventional deadlift": models.LiftDeadlift,
	"sumo deadlift":         models.LiftDeadlift,
	"competition deadlift":  models.LiftDeadlift,
	"comp deadlift":         models.LiftDeadlift,
}

// mainLifts is the order the big three are always shown in.
var mainLifts = []string{models.LiftSquat, models.LiftBench, models.LiftDeadlift}

// chartNames are the chart titles for the big three.
var chartNames = map[string]string{
	models.LiftSquat:    "Squat",
	models.LiftBench:    "Bench",
	models.LiftDeadlift: "Deadlift",
}

// ---- Small helpers ----

// E1RM estimates a 1-rep max from a set with the Epley formula:
// weight × (1 + reps/30). A single (1 rep) is just its weight.
func E1RM(weight float64, reps int) float64 {
	if reps <= 1 {
		return weight
	}
	return weight * (1 + float64(reps)/30)
}

// ToUnits converts a weight from one unit ("kg" or "lb") to another.
// An empty unit counts as kg.
func ToUnits(weight float64, from, to string) float64 {
	from, to = unitOrKg(from), unitOrKg(to)
	switch {
	case from == to:
		return weight
	case to == models.UnitsLb:
		return weight * lbPerKg
	default:
		return weight / lbPerKg
	}
}

// unitOrKg returns the unit, using kg when it's empty.
func unitOrKg(unit string) string {
	if unit == models.UnitsLb {
		return models.UnitsLb
	}
	return models.UnitsKg
}

// round1 rounds to one decimal place, e.g. 154.6667 → 154.7.
func round1(x float64) float64 {
	return math.Round(x*10) / 10
}

// normalize lowercases a name and turns punctuation into spaces, so
// "Back-Squat!" becomes "back squat".
func normalize(name string) string {
	cleaned := strings.Map(func(r rune) rune {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			return unicode.ToLower(r)
		}
		return ' '
	}, name)
	return strings.Join(strings.Fields(cleaned), " ")
}

// MainLift says which competition lift an exercise is (LiftSquat, LiftBench
// or LiftDeadlift), or "" if it's something else.
func MainLift(name string) string {
	return mainLiftNames[normalize(name)]
}

// countsAsSet reports whether a logged set counts for progress: it was
// ticked Done, with some weight and at least one rep.
func countsAsSet(s models.SetLog) bool {
	return s.Done && s.Weight > 0 && s.Reps >= 1
}

// dayDate is the planned date of a training day: day 1 of a week is the
// week's first day, day 2 the next day, and so on.
func dayDate(block models.WorkoutBlock, week, day int) time.Time {
	return block.WeekStart(week).AddDate(0, 0, day-1)
}

// mondayOf returns midnight (UTC) on the Monday of t's week.
func mondayOf(t time.Time) time.Time {
	t = t.UTC()
	daysSinceMonday := (int(t.Weekday()) + 6) % 7 // Monday = 0 ... Sunday = 6
	return time.Date(t.Year(), t.Month(), t.Day()-daysSinceMonday, 0, 0, 0, 0, time.UTC)
}

// BestFor returns the best lift saved on a user's profile (0 if none).
func BestFor(user models.User, lift string) float64 {
	switch lift {
	case models.LiftSquat:
		return user.BestSquat
	case models.LiftBench:
		return user.BestBench
	case models.LiftDeadlift:
		return user.BestDeadlift
	}
	return 0
}

// SetBest saves a new best lift on a user's profile.
func SetBest(user *models.User, lift string, weight float64) {
	switch lift {
	case models.LiftSquat:
		user.BestSquat = weight
	case models.LiftBench:
		user.BestBench = weight
	case models.LiftDeadlift:
		user.BestDeadlift = weight
	}
}

// ---- Personal records ----

// NewPRs checks a just-saved exercise against the lifter's best lifts. If it
// is one of the big three and its heaviest Done set beats the saved best,
// it returns the new record. Bests only ever go up.
func NewPRs(user models.User, ex models.Exercise) []models.PersonalRecord {
	lift := MainLift(ex.Name)
	if lift == "" {
		return nil
	}

	units := unitOrKg(user.Units)
	heaviest := 0.0
	for _, s := range ex.Logged {
		if countsAsSet(s) {
			heaviest = math.Max(heaviest, round1(ToUnits(s.Weight, ex.LoggedUnit, units)))
		}
	}
	heaviest = math.Min(heaviest, maxBest)

	previous := BestFor(user, lift)
	if heaviest <= previous {
		return nil
	}
	return []models.PersonalRecord{{Lift: lift, Weight: heaviest, Previous: previous, Units: units}}
}

// ---- The progress page ----

// Build works out everything on the progress page from a trainee's blocks
// and exercises. Exercises outside their block's weeks or days (after the
// coach shortened it) are skipped.
func Build(trainee models.User, blocks []models.WorkoutBlock, exercises []models.Exercise) models.Progress {
	units := unitOrKg(trainee.Units)
	blocksByID := map[string]models.WorkoutBlock{}
	for _, b := range blocks {
		blocksByID[b.ID] = b
	}

	// Collected while going through every set:
	lifts := map[string]*models.LiftProgress{} // chart data, by chart key
	bestOfDay := map[string]int{}              // chart key + day → index of that day's point
	bests := map[string]*models.LiftBest{}     // the big three's cards
	volume := map[time.Time]float64{}          // by Monday
	completion := map[string]*models.WeekCompletion{}
	completionStart := map[string]time.Time{} // when each block-week starts, for sorting

	for _, lift := range mainLifts {
		bests[lift] = &models.LiftBest{Lift: lift, Profile: BestFor(trainee, lift)}
	}

	for _, ex := range exercises {
		block, ok := blocksByID[ex.BlockID]
		if !ok || !block.HasWeekDay(ex.Week, ex.Day) {
			continue
		}
		date := dayDate(block, ex.Week, ex.Day)

		// Planned vs done, per block-week.
		weekKey := block.ID + "/" + strconv.Itoa(ex.Week)
		if completion[weekKey] == nil {
			completion[weekKey] = &models.WeekCompletion{BlockID: block.ID, BlockTitle: block.Title, Week: ex.Week}
			completionStart[weekKey] = block.WeekStart(ex.Week)
		}
		completion[weekKey].Planned++
		if ex.IsDone() {
			completion[weekKey].Done++
		}

		// The chart key: the big three share one chart each ("Back squat"
		// and "Squat" go together); everything else uses its own name.
		main := MainLift(ex.Name)
		key, title := main, chartNames[main]
		if main == "" {
			key, title = normalize(ex.Name), strings.TrimSpace(ex.Name)
		}

		for _, s := range ex.Logged {
			if !countsAsSet(s) {
				continue
			}
			weight := round1(ToUnits(s.Weight, ex.LoggedUnit, units))
			volume[mondayOf(date)] += weight * float64(s.Reps)

			if main != "" {
				best := bests[main]
				if weight > best.Heaviest {
					best.Heaviest, best.HeaviestReps, best.HeaviestDate = weight, s.Reps, date
					best.BlockID, best.Week, best.Day = block.ID, ex.Week, ex.Day
				}
			}

			if s.Reps > maxE1RMReps {
				continue
			}
			e1rm := round1(E1RM(weight, s.Reps))
			if main != "" {
				bests[main].BestE1RM = math.Max(bests[main].BestE1RM, e1rm)
			}

			if lifts[key] == nil {
				lifts[key] = &models.LiftProgress{Name: title}
			}
			point := models.ProgressPoint{Date: date, E1RM: e1rm, Weight: weight, Reps: s.Reps, BlockID: block.ID, Week: ex.Week, Day: ex.Day}

			// Keep only the best point of each training day.
			dayKey := key + "|" + weekKey + "/" + strconv.Itoa(ex.Day)
			if i, seen := bestOfDay[dayKey]; seen {
				if e1rm > lifts[key].Points[i].E1RM {
					lifts[key].Points[i] = point
				}
				continue
			}
			bestOfDay[dayKey] = len(lifts[key].Points)
			lifts[key].Points = append(lifts[key].Points, point)
		}
	}

	return models.Progress{
		Trainee:       models.SummaryOf(trainee),
		Units:         units,
		Lifts:         sortedLifts(lifts),
		Bests:         []models.LiftBest{*bests[models.LiftSquat], *bests[models.LiftBench], *bests[models.LiftDeadlift]},
		WeeklyVolume:  sortedVolume(volume),
		PlannedVsDone: latestWeeks(completion, completionStart),
	}
}

// sortedLifts puts each chart's points in date order, then lists squat,
// bench and deadlift first, then the exercises with the most points.
func sortedLifts(lifts map[string]*models.LiftProgress) []models.LiftProgress {
	rank := func(key string) int {
		for i, lift := range mainLifts {
			if key == lift {
				return i
			}
		}
		return len(mainLifts)
	}

	keys := make([]string, 0, len(lifts))
	for key, lift := range lifts {
		keys = append(keys, key)
		sort.SliceStable(lift.Points, func(i, j int) bool { return lift.Points[i].Date.Before(lift.Points[j].Date) })
	}
	sort.Slice(keys, func(i, j int) bool {
		a, b := keys[i], keys[j]
		if rank(a) != rank(b) {
			return rank(a) < rank(b)
		}
		if len(lifts[a].Points) != len(lifts[b].Points) {
			return len(lifts[a].Points) > len(lifts[b].Points)
		}
		return a < b
	})

	result := make([]models.LiftProgress, 0, len(keys))
	for _, key := range keys {
		result = append(result, *lifts[key])
	}
	return result
}

// sortedVolume turns the weekly totals into a list, oldest week first.
func sortedVolume(volume map[time.Time]float64) []models.VolumePoint {
	result := make([]models.VolumePoint, 0, len(volume))
	for monday, total := range volume {
		result = append(result, models.VolumePoint{WeekStart: monday, Volume: round1(total)})
	}
	sort.Slice(result, func(i, j int) bool { return result[i].WeekStart.Before(result[j].WeekStart) })
	return result
}

// latestWeeks returns the most recent block-weeks with a program, oldest first.
func latestWeeks(completion map[string]*models.WeekCompletion, start map[string]time.Time) []models.WeekCompletion {
	keys := make([]string, 0, len(completion))
	for key := range completion {
		keys = append(keys, key)
	}
	sort.Slice(keys, func(i, j int) bool {
		if !start[keys[i]].Equal(start[keys[j]]) {
			return start[keys[i]].Before(start[keys[j]])
		}
		return keys[i] < keys[j]
	})
	if len(keys) > plannedWeeksShown {
		keys = keys[len(keys)-plannedWeeksShown:]
	}

	result := make([]models.WeekCompletion, 0, len(keys))
	for _, key := range keys {
		result = append(result, *completion[key])
	}
	return result
}
