package handlers

import (
	"context"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/bebo561/ironvault/backend/internal/auth"
	"github.com/bebo561/ironvault/backend/internal/models"
	"github.com/bebo561/ironvault/backend/internal/store"
)

var noRoleAuth = &auth.User{UID: noRoleUser.UID, Email: noRoleUser.Email}

type inviteTest struct {
	h       *InviteHandler
	users   *store.MemoryUserStore
	invites *store.MemoryInviteStore
}

// newInviteTest seeds both coaches, a trainee with no coach yet and a
// user who hasn't picked a role.
func newInviteTest(t *testing.T) inviteTest {
	t.Helper()
	users := store.NewMemoryUserStore()
	seedUser(t, users, coachUser)
	seedUser(t, users, otherCoach)
	seedUser(t, users, traineeUser)
	seedUser(t, users, noRoleUser)
	invites := store.NewMemoryInviteStore()
	return inviteTest{h: NewInviteHandler(users, invites), users: users, invites: invites}
}

// addInvite saves an invite from coach-1 that expires after the given time.
func (it inviteTest) addInvite(t *testing.T, code string, expiresIn time.Duration) *models.Invite {
	t.Helper()
	now := time.Now().UTC()
	inv := &models.Invite{Code: code, CoachID: coachUser.UID, CreatedAt: now, ExpiresAt: now.Add(expiresIn)}
	if err := it.invites.CreateInvite(context.Background(), inv); err != nil {
		t.Fatal(err)
	}
	return inv
}

func TestCreateInvite(t *testing.T) {
	it := newInviteTest(t)
	c, rec := logContext(http.MethodPost, "", coachAuth)
	if err := it.h.CreateInvite(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201", rec.Code)
	}
	inv := decode[models.Invite](t, rec)
	if len(inv.Code) < 20 || inv.CoachID != coachUser.UID {
		t.Errorf("invite = %+v", inv)
	}
	if d := inv.ExpiresAt.Sub(inv.CreatedAt); d != models.InviteLifetime {
		t.Errorf("lifetime = %v, want %v", d, models.InviteLifetime)
	}
	if _, err := it.invites.GetInvite(context.Background(), inv.Code); err != nil {
		t.Errorf("invite not saved: %v", err)
	}

	// Two invites never share a code.
	c, rec = logContext(http.MethodPost, "", coachAuth)
	if err := it.h.CreateInvite(c); err != nil {
		t.Fatal(err)
	}
	if decode[models.Invite](t, rec).Code == inv.Code {
		t.Error("two invites got the same code")
	}
}

func TestCreateInviteCoachOnly(t *testing.T) {
	it := newInviteTest(t)
	c, _ := logContext(http.MethodPost, "", traineeAuth)
	expectHTTPError(t, it.h.CreateInvite(c), http.StatusForbidden)
}

func TestGetInvite(t *testing.T) {
	it := newInviteTest(t)
	it.addInvite(t, "valid-code", time.Hour)
	it.addInvite(t, "old-code", -time.Hour)
	used := it.addInvite(t, "used-code", time.Hour)
	used.UsedBy = "someone"
	used.UsedAt = time.Now()
	_ = it.invites.UpdateInvite(context.Background(), used)

	for code, want := range map[string]string{
		"valid-code": models.InviteValid,
		"old-code":   models.InviteExpired,
		"used-code":  models.InviteUsed,
	} {
		// No signed-in user: this endpoint is public.
		c, rec := logContext(http.MethodGet, "", nil, "code", code)
		if err := it.h.GetInvite(c); err != nil {
			t.Fatalf("%s: %v", code, err)
		}
		info := decode[models.InviteInfo](t, rec)
		if info.Status != want || info.Coach.DisplayName != coachUser.DisplayName {
			t.Errorf("%s: info = %+v, want status %s", code, info, want)
		}
	}

	c, _ := logContext(http.MethodGet, "", nil, "code", "nope")
	expectHTTPError(t, it.h.GetInvite(c), http.StatusNotFound)
}

func TestGetInviteHidesEmail(t *testing.T) {
	it := newInviteTest(t)
	it.addInvite(t, "valid-code", time.Hour)
	c, rec := logContext(http.MethodGet, "", nil, "code", "valid-code")
	if err := it.h.GetInvite(c); err != nil {
		t.Fatal(err)
	}
	if body := rec.Body.String(); strings.Contains(body, coachUser.Email) {
		t.Errorf("public invite shows the coach's email: %s", body)
	}
}

func TestAcceptInviteNewUserBecomesTrainee(t *testing.T) {
	it := newInviteTest(t)
	it.addInvite(t, "code", time.Hour)

	c, rec := logContext(http.MethodPost, "", noRoleAuth, "code", "code")
	if err := it.h.AcceptInvite(c); err != nil {
		t.Fatal(err)
	}
	me := decode[models.User](t, rec)
	if me.Role != models.RoleTrainee || me.CoachID != coachUser.UID {
		t.Errorf("me = %+v", me)
	}
	saved, _ := it.users.GetUser(context.Background(), noRoleUser.UID)
	if saved.CoachID != coachUser.UID {
		t.Errorf("saved coach = %q", saved.CoachID)
	}
	inv, _ := it.invites.GetInvite(context.Background(), "code")
	if inv.UsedBy != noRoleUser.UID || inv.UsedAt.IsZero() {
		t.Errorf("invite not marked used: %+v", inv)
	}
}

func TestAcceptInviteWorksOnce(t *testing.T) {
	it := newInviteTest(t)
	it.addInvite(t, "code", time.Hour)

	c, _ := logContext(http.MethodPost, "", traineeAuth, "code", "code")
	if err := it.h.AcceptInvite(c); err != nil {
		t.Fatal(err)
	}
	c, _ = logContext(http.MethodPost, "", noRoleAuth, "code", "code")
	expectHTTPError(t, it.h.AcceptInvite(c), http.StatusGone)

	// The first lifter opening the link again is fine.
	c, rec := logContext(http.MethodPost, "", traineeAuth, "code", "code")
	if err := it.h.AcceptInvite(c); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusOK {
		t.Errorf("status = %d", rec.Code)
	}
}

func TestAcceptInviteSameCoachDoesNotUseItUp(t *testing.T) {
	it := newInviteTest(t)
	it.addInvite(t, "code", time.Hour)
	linked := traineeUser
	linked.CoachID = coachUser.UID
	_ = it.users.UpdateUser(context.Background(), &linked)

	c, _ := logContext(http.MethodPost, "", traineeAuth, "code", "code")
	if err := it.h.AcceptInvite(c); err != nil {
		t.Fatal(err)
	}
	inv, _ := it.invites.GetInvite(context.Background(), "code")
	if inv.UsedBy != "" {
		t.Error("invite was used up by someone who already had this coach")
	}
}

func TestAcceptInviteRefusals(t *testing.T) {
	it := newInviteTest(t)
	it.addInvite(t, "code", time.Hour)
	it.addInvite(t, "old", -time.Hour)

	// Someone with a different coach.
	withCoach := traineeUser
	withCoach.CoachID = otherCoach.UID
	_ = it.users.UpdateUser(context.Background(), &withCoach)
	c, _ := logContext(http.MethodPost, "", traineeAuth, "code", "code")
	expectHTTPError(t, it.h.AcceptInvite(c), http.StatusConflict)

	// A coach.
	otherCoachAuth := &auth.User{UID: otherCoach.UID, Email: otherCoach.Email}
	c, _ = logContext(http.MethodPost, "", otherCoachAuth, "code", "code")
	expectHTTPError(t, it.h.AcceptInvite(c), http.StatusConflict)

	// An expired link.
	c, _ = logContext(http.MethodPost, "", noRoleAuth, "code", "old")
	expectHTTPError(t, it.h.AcceptInvite(c), http.StatusGone)

	// An unknown link.
	c, _ = logContext(http.MethodPost, "", noRoleAuth, "code", "nope")
	expectHTTPError(t, it.h.AcceptInvite(c), http.StatusNotFound)

	// Nobody was changed, and the good invite is still unused.
	inv, _ := it.invites.GetInvite(context.Background(), "code")
	if inv.UsedBy != "" {
		t.Error("a refused accept used up the invite")
	}
	me, _ := it.users.GetUser(context.Background(), noRoleUser.UID)
	if me.CoachID != "" || me.Role != "" {
		t.Errorf("refused user changed: %+v", me)
	}
}

func TestAcceptInviteFromDeletedCoach(t *testing.T) {
	it := newInviteTest(t)
	it.addInvite(t, "code", time.Hour)
	if err := it.users.DeleteUser(context.Background(), coachUser.UID); err != nil {
		t.Fatal(err)
	}
	c, _ := logContext(http.MethodPost, "", noRoleAuth, "code", "code")
	expectHTTPError(t, it.h.AcceptInvite(c), http.StatusNotFound)
}

func TestInviteStatusAt(t *testing.T) {
	now := time.Now()
	inv := models.Invite{ExpiresAt: now.Add(time.Hour)}
	if got := inv.StatusAt(now); got != models.InviteValid {
		t.Errorf("got %s", got)
	}
	if got := inv.StatusAt(now.Add(2 * time.Hour)); got != models.InviteExpired {
		t.Errorf("got %s", got)
	}
	inv.UsedBy = "x"
	if got := inv.StatusAt(now.Add(2 * time.Hour)); got != models.InviteUsed {
		t.Errorf("used should win over expired, got %s", got)
	}
}

func TestAcceptInviteClearsCoachRequest(t *testing.T) {
	it := newInviteTest(t)
	it.addInvite(t, "code", time.Hour)
	u := traineeUser
	u.PendingCoachID = otherCoach.UID
	_ = it.users.UpdateUser(context.Background(), &u)

	c, _ := logContext(http.MethodPost, "", traineeAuth, "code", "code")
	if err := it.h.AcceptInvite(c); err != nil {
		t.Fatal(err)
	}
	saved, _ := it.users.GetUser(context.Background(), traineeUser.UID)
	if saved.CoachID != coachUser.UID || saved.PendingCoachID != "" {
		t.Errorf("saved = %+v", saved)
	}
}
