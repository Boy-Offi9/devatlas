// devatlas indexer — walks GitHub users by location and writes a ranked dataset.
//
// Queries the public GitHub search API (no dependencies). Each city maps to a
// Ghana admin region; every city becomes a slice of devs ranked by followers,
// with the top N per city detail-fetched. Devs are deduped across cities and
// grouped into regions in the output.
//
// Usage: GITHUB_TOKEN=ghp_... go run ./indexer -top 5 -out ../data/gh.json [City ...]
// With no cities it sweeps every city in ghanaCities.
package main

import (
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"
)

// ghanaCities: GitHub users usually write a city, not a region — map the
// major cities to their admin regions.
var ghanaCities = map[string]string{
	// Ahafo
	"Goaso": "Ahafo", "Hwidiem": "Ahafo", "Bechem": "Ahafo",
	"Mim": "Ahafo", "Kukuom": "Ahafo",
	// Ashanti
	"Kumasi": "Ashanti", "Obuasi": "Ashanti", "Mampong": "Ashanti",
	"Ejisu": "Ashanti", "Konongo": "Ashanti", "Bekwai": "Ashanti",
	"Offinso": "Ashanti", "Agogo": "Ashanti", "Juaben": "Ashanti",
	"Effiduase": "Ashanti",
	// Bono
	"Sunyani": "Bono", "Berekum": "Bono", "Wenchi": "Bono",
	"Dormaa Ahenkro": "Bono", "Duayaw Nkwanta": "Bono",
	// Bono East
	"Techiman": "Bono East", "Kintampo": "Bono East",
	"Atebubu": "Bono East", "Yeji": "Bono East", "Prang": "Bono East",
	// Central
	"Cape Coast": "Central", "Winneba": "Central", "Swedru": "Central",
	"Elmina": "Central", "Kasoa": "Central", "Assin Fosu": "Central",
	"Mankessim": "Central", "Saltpond": "Central", "Ajumako": "Central",
	"Breman Asikuma": "Central",
	// Eastern
	"Koforidua": "Eastern", "Nsawam": "Eastern", "Nkawkaw": "Eastern",
	"Akosombo": "Eastern", "Akim Oda": "Eastern", "Suhum": "Eastern",
	"Begoro": "Eastern", "Aburi": "Eastern", "Asamankese": "Eastern",
	"Kade": "Eastern",
	// Greater Accra
	"Accra": "Greater Accra", "Tema": "Greater Accra", "Madina": "Greater Accra",
	"Adenta": "Greater Accra", "Teshie": "Greater Accra", "Nungua": "Greater Accra",
	"Legon": "Greater Accra", "Dansoman": "Greater Accra", "Spintex": "Greater Accra",
	"Ashaiman": "Greater Accra", "Osu": "Greater Accra", "East Legon": "Greater Accra",
	"Haatso": "Greater Accra", "Amasaman": "Greater Accra", "Weija": "Greater Accra",
	"Oyibi": "Greater Accra",
	// Northern
	"Tamale": "Northern", "Yendi": "Northern", "Savelugu": "Northern",
	"Bimbilla": "Northern", "Kpandai": "Northern", "Gushegu": "Northern",
	"Tolon": "Northern",
	// North East
	"Nalerigu": "North East", "Walewale": "North East", "Gambaga": "North East",
	"Chereponi": "North East",
	// Oti
	"Hohoe": "Oti", "Nkwanta": "Oti", "Jasikan": "Oti", "Kete-Krachi": "Oti",
	"Dambai": "Oti", "Worawora": "Oti",
	// Savannah
	"Damongo": "Savannah", "Salaga": "Savannah", "Bole": "Savannah",
	"Buipe": "Savannah",
	// Upper East
	"Bolgatanga": "Upper East", "Bawku": "Upper East", "Navrongo": "Upper East",
	"Sandema": "Upper East", "Paga": "Upper East", "Garu": "Upper East",
	"Zuarungu": "Upper East",
	// Upper West
	"Wa": "Upper West", "Tumu": "Upper West", "Nandom": "Upper West",
	"Lawra": "Upper West", "Jirapa": "Upper West",
	// Volta
	"Ho": "Volta", "Kpando": "Volta", "Keta": "Volta", "Aflao": "Volta",
	"Sogakope": "Volta", "Dzodze": "Volta", "Anloga": "Volta",
	"Akatsi": "Volta", "Adidome": "Volta", "Peki": "Volta",
	// Western
	"Takoradi": "Western", "Sekondi": "Western", "Tarkwa": "Western", "Axim": "Western",
	"Prestea": "Western", "Bogoso": "Western", "Half Assini": "Western",
	// Western North
	"Sefwi-Wiawso": "Western North", "Bibiani": "Western North",
	"Enchi": "Western North", "Asankrangwa": "Western North",
}

// canonical admin-region order for output
var regionOrder = []string{
	"Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern",
	"Greater Accra", "Northern", "North East", "Oti", "Savannah",
	"Upper East", "Upper West", "Volta", "Western", "Western North",
}

// ghanaPlaces: lowercase names a profile location may consist of without
// saying "Ghana" outright (cities, regions, "GH").
var ghanaPlaces = func() map[string]bool {
	m := map[string]bool{"gh": true}
	for c := range ghanaCities {
		m[strings.ToLower(c)] = true
	}
	for _, r := range regionOrder {
		m[strings.ToLower(r)] = true
		m[strings.ToLower(r)+" region"] = true
	}
	return m
}()

// looksGhanaian reports whether a free-text GitHub location plausibly means
// Ghana. GitHub's location search is substring-based, so "Bole" returns Addis
// Ababa and "Mim" returns anyone whose location contains those letters.
// Accept an explicit "Ghana", or a location made up only of known Ghana places
// ("Accra", "Osu, Accra"); anything pointing elsewhere is rejected.
func looksGhanaian(loc string) bool {
	l := strings.ToLower(strings.TrimSpace(loc))
	if l == "" {
		return false
	}
	if strings.Contains(l, "ghana") {
		return true
	}
	for _, part := range strings.Split(l, ",") {
		p := strings.TrimSpace(part)
		if p == "" {
			continue
		}
		// two-letter names ("Wa", "Ho") are too ambiguous without "Ghana"
		if len([]rune(p)) <= 2 && p != "gh" {
			return false
		}
		if ghanaPlaces[p] {
			continue
		}
		// "Kumasi-Agogo", "Amasaman, P.O.Box 221", "Accra - Osu": a compound or
		// decorated form still names a Ghana place if a known place of ≥4
		// letters appears inside the part. Short places stay substring-free
		// (they matched the wrong country last time this was tried).
		found := false
		for place := range ghanaPlaces {
			if len([]rune(place)) >= 4 && strings.Contains(p, place) {
				found = true
				break
			}
		}
		if !found {
			return false
		}
	}
	return true
}

type repoInfo struct {
	Language string `json:"language"`
	Stars    int    `json:"stargazers_count"`
	Fork     bool   `json:"fork"`
	PushedAt string `json:"pushed_at"`
}

// summarize totals stars across a user's own (non-fork) repos and returns their
// three most-used languages (ties broken alphabetically so output is stable), and the
// date of their latest push (YYYY-MM-DD, "" if unknown).
func summarize(repos []repoInfo) (stars int, langs []string, pushed string) {
	count := map[string]int{}
	for _, r := range repos {
		if r.Fork {
			continue
		}
		stars += r.Stars
		if len(r.PushedAt) >= 10 && r.PushedAt[:10] > pushed { // RFC 3339 dates sort lexically
			pushed = r.PushedAt[:10]
		}
		if r.Language != "" {
			count[r.Language]++
		}
	}
	for l := range count {
		langs = append(langs, l)
	}
	sort.Slice(langs, func(i, j int) bool {
		if count[langs[i]] != count[langs[j]] {
			return count[langs[i]] > count[langs[j]]
		}
		return langs[i] < langs[j]
	})
	return stars, langs[:min(3, len(langs))], pushed
}

type searchResult struct {
	TotalCount int `json:"total_count"`
	Items      []struct {
		Login string `json:"login"`
	} `json:"items"`
}

type userDetail struct {
	ID          int    `json:"id"`
	Login       string `json:"login"`
	Name        string `json:"name"`
	Bio         string `json:"bio"`
	Followers   int    `json:"followers"`
	PublicRepos int    `json:"public_repos"`
	HTMLURL     string `json:"html_url"`
	Location    string `json:"location"`
	CreatedAt   string `json:"created_at"`
	Company     string `json:"company"`
	Blog        string `json:"blog"`
}

type Dev struct {
	ID        int    `json:"id,omitempty"` // numeric GitHub id → avatars.githubusercontent.com/u/<id>, no redirect
	Login     string `json:"login"`
	Name      string `json:"name"`
	Bio       string `json:"bio"`
	City      string `json:"city"`
	Location  string `json:"location"`
	Region    string `json:"region"`
	Followers int    `json:"followers"`
	Repos     int    `json:"repos"`
	URL       string `json:"url"`

	// enrichment (indexer v0.4+); omitted when not collected
	Stars   int      `json:"stars,omitempty"`
	Joined  string   `json:"joined,omitempty"` // YYYY-MM-DD
	Manual  bool     `json:"manual,omitempty"` // location was submitted by the developer, not read from their profile
	Pushed  string   `json:"pushed,omitempty"` // most recent push to one of their own repos, YYYY-MM-DD
	Langs   []string `json:"langs,omitempty"`  // up to 3, by number of own repos
	Company string   `json:"company,omitempty"`
	Blog    string   `json:"blog,omitempty"`
}

type RegionBlock struct {
	Name  string `json:"name"`
	Count int    `json:"count"`
	Devs  []Dev  `json:"devs"`
}

type Dataset struct {
	Country string        `json:"country"`
	Updated time.Time     `json:"updated"`
	Regions []RegionBlock `json:"regions"`
}

var client = &http.Client{Timeout: 30 * time.Second}

// rateLimitError carries how long GitHub asked us to wait.
type rateLimitError struct{ wait time.Duration }

func (e *rateLimitError) Error() string {
	return fmt.Sprintf("rate limited (retry in %s)", e.wait.Round(time.Second))
}

func get(url string) ([]byte, error) {
	req, _ := http.NewRequest("GET", url, nil)
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "devatlas-indexer/0.3")
	if tok := os.Getenv("GITHUB_TOKEN"); tok != "" {
		req.Header.Set("Authorization", "Bearer "+tok)
	}
	res, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode == 403 || res.StatusCode == 429 {
		wait := 60 * time.Second
		if ra, err := strconv.Atoi(res.Header.Get("Retry-After")); err == nil {
			wait = time.Duration(ra) * time.Second
		} else if reset, err := strconv.ParseInt(res.Header.Get("X-RateLimit-Reset"), 10, 64); err == nil {
			wait = time.Until(time.Unix(reset, 0)) + time.Second
		}
		return nil, &rateLimitError{wait: wait}
	}
	if res.StatusCode != 200 {
		return nil, fmt.Errorf("status %d for %s", res.StatusCode, url)
	}
	return io.ReadAll(res.Body)
}

// maxWait caps how long we sleep for one rate-limit window; a longer wait
// (e.g. an hourly quota with no token) aborts the run instead.
const maxWait = 3 * time.Minute

// getRetry is get, but sleeps through short rate-limit windows.
func getRetry(url string) ([]byte, error) {
	for attempt := 0; ; attempt++ {
		body, err := get(url)
		var rl *rateLimitError
		if !errors.As(err, &rl) {
			return body, err
		}
		if rl.wait > maxWait || attempt >= 3 {
			return nil, err
		}
		fmt.Fprintf(os.Stderr, "  rate limited, sleeping %s\n", rl.wait.Round(time.Second))
		time.Sleep(rl.wait)
	}
}

// writeAtomic writes via a temp file + rename so a crash never leaves a
// half-written dataset behind.
func writeAtomic(path string, v any) error {
	tmp, err := os.CreateTemp(filepath.Dir(path), ".devatlas-*.json")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	enc := json.NewEncoder(tmp)
	enc.SetIndent("", "  ")
	if err := enc.Encode(v); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(tmp.Name(), path)
}

// fetchUser loads one profile. A rate limit aborts the whole run; anything else is returned.
func fetchUser(login string) (userDetail, error) {
	var u userDetail
	body, err := getRetry("https://api.github.com/users/" + login)
	if err != nil {
		var rl *rateLimitError
		if errors.As(err, &rl) {
			fatalRateLimit(err)
		}
		return u, err
	}
	return u, json.Unmarshal(body, &u)
}

// buildDev turns a profile into a dataset entry, optionally enriched with repo stats.
func buildDev(u userDetail, city, region string, enrich bool) Dev {
	dev := Dev{
		ID:        u.ID,
		Login:     u.Login,
		Name:      strings.TrimSpace(u.Name),
		Bio:       strings.TrimSpace(u.Bio),
		City:      city,
		Location:  strings.TrimSpace(u.Location),
		Region:    region,
		Followers: u.Followers,
		Repos:     u.PublicRepos,
		URL:       u.HTMLURL,
		Company:   strings.TrimSpace(u.Company),
		Blog:      strings.TrimSpace(u.Blog),
	}
	if len(u.CreatedAt) >= 10 {
		dev.Joined = u.CreatedAt[:10]
	}
	if enrich {
		body, err := getRetry("https://api.github.com/users/" + u.Login + "/repos?per_page=100&sort=pushed")
		var rl *rateLimitError
		switch {
		case errors.As(err, &rl):
			fatalRateLimit(err)
		case err != nil:
			fmt.Fprintf(os.Stderr, "  %s: repos: %v\n", u.Login, err)
		default:
			var repos []repoInfo
			if json.Unmarshal(body, &repos) == nil {
				dev.Stars, dev.Langs, dev.Pushed = summarize(repos)
			}
		}
	}
	return dev
}

func fatalRateLimit(err error) {
	fmt.Fprintf(os.Stderr, "aborting: %v — nothing written. Set GITHUB_TOKEN and re-run.\n", err)
	os.Exit(1)
}

func main() {
	top := flag.Int("top", 5, "detail-fetch the top N per city")
	out := flag.String("out", "../data/gh.json", "output file")
	enrich := flag.Bool("enrich", true, "also fetch each kept dev's repos for stars + top languages (1 extra call per dev)")
	manualPath := flag.String("manual", "../data/manual.json", "developers who asked to be listed (see scripts/process-submission.mjs)")
	excludePath := flag.String("exclude", "../data/exclude.json", "developers who asked to be removed")
	minDevs := flag.Int("min", 1, "refuse to write the dataset if fewer devs than this were indexed")
	flag.Parse()
	cities := flag.Args()
	if len(cities) == 0 { // full sweep, in a stable order
		for c := range ghanaCities {
			cities = append(cities, c)
		}
		sort.Strings(cities)
	}

	if os.Getenv("GITHUB_TOKEN") == "" {
		fmt.Fprintln(os.Stderr, "note: no GITHUB_TOKEN — detail fetches capped at ~60/hour; set one for a full sweep")
	}

	exclude, err := loadExclude(*excludePath)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	manual, warns, err := loadManual(*manualPath, regionOrder)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	for _, w := range warns {
		fmt.Fprintln(os.Stderr, w)
	}

	seen := map[string]bool{} // lower-cased logins already handled (GitHub logins are case-insensitive)
	for l := range exclude {
		seen[l] = true
	}
	regions := map[string][]Dev{}

	// Manual entries first: the developer told us where they are, which beats guessing from
	// their profile, and they needn't pass the "looks Ghanaian" check (their profile may say nothing).
	for _, m := range manual {
		key := strings.ToLower(m.Login)
		if exclude[key] {
			fmt.Printf("[manual] %s opted out — skipped\n", m.Login)
			continue
		}
		u, err := fetchUser(m.Login)
		if err != nil {
			fmt.Fprintf(os.Stderr, "[manual] %s: %v — skipped\n", m.Login, err)
			continue
		}
		seen[key] = true
		dev := buildDev(u, m.City, m.Region, *enrich)
		dev.Manual = true
		regions[m.Region] = append(regions[m.Region], dev)
		fmt.Printf("[manual] %s → %s, %s\n", u.Login, m.City, m.Region)
		time.Sleep(500 * time.Millisecond)
	}
	for _, city := range cities {
		region, ok := ghanaCities[city]
		if !ok {
			fmt.Fprintf(os.Stderr, "[%s] not a known Ghana city — add it to ghanaCities\n", city)
			continue
		}
		// single location qualifier — repeated qualifiers get OR'd by GitHub
		// and return the whole country; "City" substring-matches "City, Ghana" too.
		// Short names ("Wa", "Ho") substring-match the whole planet — those need
		// the exact "City, Ghana" phrase.
		term := city
		if len([]rune(city)) <= 2 {
			term = city + ", Ghana" // short names ("Wa", "Ho") substring-match the whole planet
		}
		// over-fetch: some hits are other countries and get filtered out below
		pool := *top * 3
		if pool > 100 {
			pool = 100
		}
		q := url.QueryEscape(fmt.Sprintf("location:%q", term)) + fmt.Sprintf("&sort=followers&per_page=%d", pool)
		body, err := getRetry("https://api.github.com/search/users?q=" + q)
		if err != nil {
			var rl *rateLimitError
			if errors.As(err, &rl) {
				fatalRateLimit(err)
			}
			fmt.Fprintf(os.Stderr, "[%s] search failed: %v\n", city, err)
			continue
		}
		var sr searchResult
		if err := json.Unmarshal(body, &sr); err != nil {
			fmt.Fprintf(os.Stderr, "[%s] parse failed: %v\n", city, err)
			continue
		}
		fmt.Printf("[%s/%s] %d users, keeping top %d that look Ghanaian\n", city, region, sr.TotalCount, *top)
		kept := 0
		for _, it := range sr.Items {
			if kept >= *top {
				break
			}
			if seen[strings.ToLower(it.Login)] {
				continue
			}
			seen[strings.ToLower(it.Login)] = true
			u, err := fetchUser(it.Login)
			if err != nil {
				fmt.Fprintf(os.Stderr, "  %s: %v\n", it.Login, err)
				continue
			}
			if !looksGhanaian(u.Location) {
				fmt.Fprintf(os.Stderr, "  skip %s: location %q is not Ghana\n", u.Login, u.Location)
				continue
			}
			kept++
			dev := buildDev(u, city, region, *enrich)
			regions[region] = append(regions[region], dev)
			time.Sleep(500 * time.Millisecond) // be polite to the API
		}
		time.Sleep(2 * time.Second)
	}

	var blocks []RegionBlock
	for _, name := range regionOrder {
		devs := regions[name]
		if len(devs) == 0 {
			continue
		}
		sort.Slice(devs, func(i, j int) bool {
			if devs[i].Followers != devs[j].Followers {
				return devs[i].Followers > devs[j].Followers
			}
			return devs[i].Repos > devs[j].Repos
		})
		blocks = append(blocks, RegionBlock{Name: name, Count: len(devs), Devs: devs})
	}
	if blocks == nil {
		blocks = []RegionBlock{}
	}
	total := 0
	for _, r := range blocks {
		total += r.Count
	}
	if total < *minDevs {
		fmt.Fprintf(os.Stderr, "only %d devs indexed (need %d) — keeping the existing %s\n", total, *minDevs, *out)
		os.Exit(1)
	}
	ds := Dataset{Country: "Ghana", Updated: time.Now().UTC(), Regions: blocks}
	if err := writeAtomic(*out, &ds); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	for _, r := range blocks {
		fmt.Printf("%-14s %d devs\n", r.Name, r.Count)
	}
	fmt.Printf("wrote %s: %d regions, %d devs\n", *out, len(blocks), total)
}
