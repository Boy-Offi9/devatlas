# Similar products — what they do, what devatlas borrowed, what’s still missing

*Researched December 2026. Sources are linked; everything here is paraphrased.*

| Product | What it ranks / shows | What we took from it |
|---|---|---|
| [top-github-users](https://github.com/gayanvoice/top-github-users) | Most active users per country/state/city by public contributions, private contributions and followers; ~138 countries, ~674 cities; a per-country minimum-follower threshold | Per-city granularity; being explicit about the inclusion threshold (our “top N per city, by followers” is now stated in the UI as a spotlight, not a census) |
| [committers.top](https://github.com/ashkulz/committers.top) | Ranks by number of contributions via GitHub’s GraphQL API, preset locations, private contributions counted separately | The case for an **activity** rank next to the popularity rank (see “Next” below) |
| [OSS Insight](https://ossinsight.io/blog/trends-and-insights-from-github-2022) | Country behaviour profiles (who reviews, who stars, who pushes), language trends over time, most active developers per year | Language mix and growth-over-time as first-class insights |
| [GitHub Innovation Graph](https://innovationgraph.github.com/) ([data](https://github.com/github/innovationgraph)) | Quarterly, per-economy: developers, git pushes, repositories, organizations, languages (by unique developers pushing), licenses, topics, collaborating economies; open CSVs | **The “Ghana on GitHub” tab.** Real country-wide numbers, fetched by `scripts/fetch-innovation-graph.mjs` |
| [Octoverse](https://github.blog/news-insights/octoverse/octoverse-2024/) / [WIPO GII write-up](https://www.wipo.int/en/web/global-innovation-index/w/blogs/2026/github-commits-reaches-nearly-5-billion-in-2025-as-the-us-lead-with-india-africa-and-asia-accelerate-growing-fast-in-software-coding-collaboration) | Country growth, language shifts, regional commit volumes | Year-over-year framing (“+50% yr/yr”) next to every national number |

## What the national data says about Ghana (Innovation Graph, Q2 2026)

- 367,218 developer accounts, up 50% year over year and ~8.6× since Q1 2020.
- 688,524 code pushes in the quarter (+94% yr/yr); 789,110 repositories; 16,520 organizations.
- Top languages by developers pushing: HTML, JavaScript, CSS, TypeScript, Python, Shell.
- Most collaboration with the United States, Nigeria, the EU, Rwanda, the UK.

## Method differences you should know about

- **Innovation Graph locates people by IP address** and only reports economies with 100+ developers.
  **devatlas uses the location people type into their profile** and only sees public profiles that have one.
  They’re different lenses; the UI keeps them on separate tabs and says so.
- **devatlas is a sample, not a census.** 673 indexed profiles is ~0.18% of the accounts GitHub places in
  Ghana. That’s by design (most-followed per city) and is now stated next to the numbers.

## What this research led to

1. **Ghana on GitHub** tab: national developers, pushes, repos, orgs with yr/yr change, a growth sparkline,
   top languages, top collaborating economies, and the coverage statement.
2. **Concentration** callouts: share of the index in the biggest region / top 3, and how much of all followers
   the top 10 developers hold.
3. **Region panel**: share of Ghana’s index, rank by developers and by followers, total/average followers,
   top languages once language data exists.
4. **Activity** (“pushed in the last 90 days”) and **join-year** charts — appear automatically once the indexer
   has collected `pushed` / `joined` (needs one token-backed run).
5. **Reliable avatars**: the indexer stores each numeric GitHub id so pictures load straight from the avatar
   CDN (no redirect), falling back to the login URL, then to initials.

## Next (not built — needs a token to validate against the live API)

- **Contributions rank** (last 12 months) via the GraphQL `contributionsCollection`, batched ~50 users per
  query. This is what top-github-users and committers.top rank by, and the biggest remaining gap: followers
  measure popularity, contributions measure activity. A sort toggle “followers | contributions” would sit
  naturally above the list.
- **Per-developer language/topic detail** from the repos already fetched.
- **Other economies**, now trivial for the context tab: `ECONOMY=KE node scripts/fetch-innovation-graph.mjs`.
