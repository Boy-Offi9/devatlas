package main

import "testing"

func TestLooksGhanaian(t *testing.T) {
	yes := []string{"Accra, Ghana", "Ghana", "Kumasi", "Osu, Accra", "Tamale, Northern Region", "accra", "East Legon, Accra, GH", "Wa, Ghana"}
	no := []string{"", "Addis Ababa, Bole", "Bole, Ethiopia", "Mim, Brazil", "Wa", "Ho", "Lagos, Nigeria", "Osu, Japan", "London"}
	for _, l := range yes {
		if !looksGhanaian(l) {
			t.Errorf("want true for %q", l)
		}
	}
	for _, l := range no {
		if looksGhanaian(l) {
			t.Errorf("want false for %q", l)
		}
	}
}

func TestSummarize(t *testing.T) {
	repos := []repoInfo{
		{Language: "Go", Stars: 10, PushedAt: "2026-03-01T10:00:00Z"},
		{Language: "Go", Stars: 5, PushedAt: "2026-11-20T08:30:00Z"},
		{Language: "TypeScript", Stars: 1, PushedAt: "2025-01-01T00:00:00Z"},
		{Language: "Python"}, {Language: "Rust", Stars: 2}, {Language: "Rust"},
		{Language: "C", Stars: 999, Fork: true, PushedAt: "2026-12-19T00:00:00Z"}, // forks never count — not stars, not "last active"
		{Stars: 4}, // no detected language
	}
	stars, langs, pushed := summarize(repos)
	if stars != 22 {
		t.Errorf("stars = %d, want 22", stars)
	}
	want := []string{"Go", "Rust", "Python"} // Go×2, Rust×2 (tie → alphabetical), then Python before TypeScript
	if len(langs) != 3 || langs[0] != want[0] || langs[1] != want[1] || langs[2] != want[2] {
		t.Errorf("langs = %v, want %v", langs, want)
	}
	if pushed != "2026-11-20" {
		t.Errorf("pushed = %q, want 2026-11-20 (the fork's newer push must be ignored)", pushed)
	}
	if _, l, p := summarize(nil); len(l) != 0 || p != "" {
		t.Errorf("empty input should give nothing, got %v %q", l, p)
	}
}
