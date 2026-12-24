// Applies data/manual.json (people who asked to be listed) to a copy of the dataset at build
// time, so a submission that lands mid-week ships on the next deploy instead of waiting for the
// weekly re-index. The indexer still does the authoritative merge; this only bridges the gap.
//
// Returns how many entries changed the dataset. Mutates `gh`.
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const LOGIN_RE = /^[A-Za-z0-9](?:-?[A-Za-z0-9])*$/;

// remove fields the developer opted out of ("show" prefs from their add-me issue).
// followers/repos are never removed — they are what the index ranks by. Returns 1 if anything changed.
function stripHidden(dev, show) {
  if (!show || typeof show !== "object") return 0;
  let changed = 0;
  const drop = (key, allowed) => { if (!allowed && key in dev) { delete dev[key]; changed = 1; } };
  drop("bio", show.bio); drop("langs", show.langs); drop("stars", show.stars);
  drop("joined", show.joined); drop("company", show.links); drop("blog", show.links);
  return changed;
}

export function applyManualToDataset(gh, manual) {
  let changed = 0;
  for (const e of Array.isArray(manual) ? manual : []) {
    // the file is bot-edited from untrusted issue text: re-check even though the bot validates
    if (!e || typeof e.login !== "string" || e.login.length > 39 || !LOGIN_RE.test(e.login) || !e.city || !e.region) continue;
    const target = gh.regions.find((r) => r.name === e.region);
    if (!target) continue;

    let from = null, at = -1;
    for (const r of gh.regions) {
      at = r.devs.findIndex((d) => same(d.login, e.login));
      if (at >= 0) { from = r; break; }
    }

    if (from) {                                   // already found by the location search
      const dev = from.devs[at];
      changed += stripHidden(dev, e.show);        // the sweep may have re-shipped everything: re-apply their choices
      if (from === target) {
        if (dev.city !== e.city) { dev.city = e.city; dev.manual = true; changed++; }  // same region, different town: their word wins
        continue;
      }
      from.devs.splice(at, 1); from.count = from.devs.length;          // moved regions
      target.devs.push({ ...dev, city: e.city, region: e.region, manual: true });
      target.count = target.devs.length; changed++; continue;
    }

    // not swept yet: a stand-in from what the submission workflow fetched; the next sweep replaces it
    const show = e.show ?? { bio: true, langs: true, stars: true, joined: true, links: true };
    target.devs.push({
      login: e.login, name: String(e.name ?? e.login).slice(0, 100),
      ...(show.bio ? { bio: String(e.bio ?? "") } : {}), city: e.city, region: e.region,
      followers: Number(e.followers) || 0, repos: Number(e.repos) || 0,
      ...(Number.isInteger(e.id) ? { id: e.id } : {}),
      ...(show.langs && Array.isArray(e.langs) && e.langs.length ? { langs: e.langs.slice(0, 5).map(String) } : {}),
      ...(show.stars && Number.isInteger(e.stars) ? { stars: e.stars } : {}),
      ...(show.joined && e.joined ? { joined: String(e.joined).slice(0, 10) } : {}),
      ...(show.links && e.company ? { company: String(e.company).slice(0, 100) } : {}),
      ...(show.links && e.blog ? { blog: String(e.blog).slice(0, 200) } : {}),
      url: `https://github.com/${e.login}`, manual: true,
    });
    target.count = target.devs.length; changed++;
  }
  return changed;
}
