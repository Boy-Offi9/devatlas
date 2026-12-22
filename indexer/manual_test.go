package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

// shared with the Node and TypeScript validators so all three agree
type cases struct {
	PlainLoginValid   []string `json:"plainLoginValid"`
	PlainLoginInvalid []string `json:"plainLoginInvalid"`
	CleanCity         []struct {
		In  string  `json:"in"`
		Out *string `json:"out"`
	} `json:"cleanCity"`
}

func loadCases(t *testing.T) cases {
	t.Helper()
	raw, err := os.ReadFile("../scripts/submission-cases.json")
	if err != nil {
		t.Fatal(err)
	}
	var c cases
	if err := json.Unmarshal(raw, &c); err != nil {
		t.Fatal(err)
	}
	return c
}

func TestSharedCases(t *testing.T) {
	c := loadCases(t)
	for _, l := range c.PlainLoginValid {
		if !validLogin(l) {
			t.Errorf("validLogin(%q) = false, want true", l)
		}
	}
	for _, l := range c.PlainLoginInvalid {
		if validLogin(l) {
			t.Errorf("validLogin(%q) = true, want false", l)
		}
	}
	for _, tc := range c.CleanCity {
		want := ""
		if tc.Out != nil {
			want = *tc.Out
		}
		if got := cleanCity(tc.In); got != want {
			t.Errorf("cleanCity(%q) = %q, want %q", tc.In, got, want)
		}
	}
}

// The region list lives in three places (Go, the issue form, data/regions.json). Fail loudly if they drift.
func TestRegionListsAgree(t *testing.T) {
	raw, err := os.ReadFile("../data/regions.json")
	if err != nil {
		t.Fatal(err)
	}
	var shared []string
	if err := json.Unmarshal(raw, &shared); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(shared, regionOrder) {
		t.Errorf("data/regions.json %v != regionOrder %v", shared, regionOrder)
	}
}

func write(t *testing.T, body string) string {
	t.Helper()
	p := filepath.Join(t.TempDir(), "m.json")
	if err := os.WriteFile(p, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	return p
}

func TestLoadManualValidates(t *testing.T) {
	p := write(t, `[
	  {"login":"ama","city":"  Techiman  ","region":"Bono East","by":"self","issue":7},
	  {"login":"AMA","city":"Accra","region":"Greater Accra"},
	  {"login":"-bad","city":"Accra","region":"Greater Accra"},
	  {"login":"kojo","city":"Accra","region":"Narnia"},
	  {"login":"esi","city":"<b>x</b>","region":"Volta"},
	  {"login":"yaw","city":"Ho","region":"Volta"}
	]`)
	got, warns, err := loadManual(p, regionOrder)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[0].Login != "ama" || got[0].City != "Techiman" || got[1].Login != "yaw" {
		t.Fatalf("kept %+v", got)
	}
	if len(warns) != 4 {
		t.Errorf("want 4 warnings (duplicate, bad login, bad region, bad city), got %d: %v", len(warns), warns)
	}
	for _, w := range warns {
		if !strings.HasPrefix(w, "manual:") {
			t.Errorf("unexpected warning %q", w)
		}
	}
}

func TestMissingFilesAreFine(t *testing.T) {
	if e, w, err := loadManual("/no/such/file.json", regionOrder); err != nil || e != nil || w != nil {
		t.Errorf("missing manual file: %v %v %v", e, w, err)
	}
	if ex, err := loadExclude("/no/such/file.json"); err != nil || len(ex) != 0 {
		t.Errorf("missing exclude file: %v %v", ex, err)
	}
}

func TestLoadExcludeIsCaseInsensitiveAndIgnoresJunk(t *testing.T) {
	ex, err := loadExclude(write(t, `["Ama","not valid","kojo-"]`))
	if err != nil {
		t.Fatal(err)
	}
	if !ex["ama"] || len(ex) != 1 {
		t.Errorf("got %v", ex)
	}
}
