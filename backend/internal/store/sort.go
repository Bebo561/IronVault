package store

import (
	"sort"
	"strings"

	"github.com/bebo561/ironvault/backend/internal/models"
)

// sortByDisplayName sorts users alphabetically (ignoring upper/lower case).
// We sort in Go instead of in Firestore so we don't need a Firestore index.
func sortByDisplayName(users []models.User) {
	sort.Slice(users, func(i, j int) bool {
		return strings.ToLower(users[i].DisplayName) < strings.ToLower(users[j].DisplayName)
	})
}
