package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"
)

// ManualEntry is a developer who asked to be listed even though their profile's own
// location doesn't say where in Ghana they are. Entries are written by the
// submissions workflow (scripts/process-submission.mjs) and merged here.
type ManualEntry struct {
	Login  string `json:"login"`
	City   string `json:"city"`
	Region string `json:"region"`
	Added  string `json:"added,omitempty"`
	By     string `json:"by,omitempty"` // "self" (author owns the account) or "maintainer"
	Issue  int    `json:"issue,omitempty"`
}

// GitHub usernames: alphanumerics and single hyphens, no leading/trailing hyphen, ≤39 chars.
// (RE2 has no lookahead, so the length cap is checked separately.)
var loginRE = regexp.MustCompile(`^[A-Za-z0-9](?:-?[A-Za-z0-9])*$`)

func validLogin(s string) bool { return len(s) >= 1 && len(s) <= 39 && loginRE.MatchString(s) }

// cleanCity tidies a free-text city/town and returns "" if it isn't acceptable:
// letters, spaces and . , ' ’ - only, at most 60 characters. Whitespace runs collapse.
func cleanCity(raw string) string {
	s := strings.Join(strings.Fields(raw), " ")
	if s == "" || utf8.RuneCountInString(s) > 60 {
		return ""
	}
	for _, r := range s {
		if !(unicode.IsLetter(r) || r == ' ' || r == '.' || r == ',' || r == '\'' || r == '’' || r == '-') {
			return ""
		}
	}
	return s
}

// loadManual reads and validates the manual list. A missing file is not an error.
// Invalid or duplicate entries are dropped with a warning — the file is edited by a
// bot from untrusted issue text, so nothing in it is taken on faith.
func loadManual(path string, regions []string) (entries []ManualEntry, warnings []string, err error) {
	raw, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil, nil
	}
	if err != nil {
		return nil, nil, err
	}
	var in []ManualEntry
	if err := json.Unmarshal(raw, &in); err != nil {
		return nil, nil, fmt.Errorf("%s: %w", path, err)
	}
	okRegion := map[string]bool{}
	for _, r := range regions {
		okRegion[r] = true
	}
	seen := map[string]bool{}
	for _, e := range in {
		city := cleanCity(e.City)
		switch {
		case !validLogin(e.Login):
			warnings = append(warnings, fmt.Sprintf("manual: bad login %q — skipped", e.Login))
		case !okRegion[e.Region]:
			warnings = append(warnings, fmt.Sprintf("manual: %s has unknown region %q — skipped", e.Login, e.Region))
		case city == "":
			warnings = append(warnings, fmt.Sprintf("manual: %s has an unusable city %q — skipped", e.Login, e.City))
		case seen[strings.ToLower(e.Login)]:
			warnings = append(warnings, fmt.Sprintf("manual: duplicate %s — keeping the first", e.Login))
		default:
			seen[strings.ToLower(e.Login)] = true
			e.City = city
			entries = append(entries, e)
		}
	}
	return entries, warnings, nil
}

// loadExclude reads the opt-out list (people who asked to be removed). Lower-cased set.
func loadExclude(path string) (map[string]bool, error) {
	out := map[string]bool{}
	raw, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return out, nil
	}
	if err != nil {
		return nil, err
	}
	var logins []string
	if err := json.Unmarshal(raw, &logins); err != nil {
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	for _, l := range logins {
		if validLogin(l) {
			out[strings.ToLower(l)] = true
		}
	}
	return out, nil
}
