#!/usr/bin/env python3
"""Rebuilds js/ftc-snapshot.js, the saved copy of our FTC Scout stats.

The site already pulls this season's numbers live in the browser. The saved copy is
what people see in the first moment, and what they keep seeing if FTC Scout is down or
blocked. Run it after a meet:   python3 tools/refresh-ftc-data.py
"""
import datetime, json, pathlib, urllib.request

TEAM, REGION = 17670, "USNJ"
SEASONS = [2020, 2021, 2022, 2023, 2024, 2025, 2026]   # FTC Scout calls 2026-27 "2026"
API = "https://api.ftcscout.org/graphql"

def ask(query):
    req = urllib.request.Request(API, json.dumps({"query": query}).encode(),
                                 {"content-type": "application/json", "user-agent": "ftc-team-site"})
    with urllib.request.urlopen(req, timeout=30) as r:
        out = json.load(r)
    if out.get("errors"):
        raise SystemExit(out["errors"])
    return out["data"]

def clean(n):
    """Round long decimals so the file stays readable."""
    if isinstance(n, float): return round(n, 2)
    if isinstance(n, dict):  return {k: clean(v) for k, v in n.items()}
    if isinstance(n, list):  return [clean(v) for v in n]
    return n

EVENT = "code name type start end location{venue city}"
seasons = {}
for y in SEASONS:
    # Remote 2020 events and traditional ones have different stat types.
    stats = "" if y == 2020 else f"""stats{{...on TeamEventStats{y}{'Trad' if y == 2021 else ''}{{
        rank wins losses ties opr{{totalPointsNp}} max{{totalPointsNp}}}}}}"""
    t = ask(f"""{{teamByNumber(number:{TEAM}){{
        quickStats(season:{y}){{count tot{{value rank}} auto{{value rank}} dc{{value rank}} eg{{value rank}}}}
        events(season:{y}){{eventCode event{{{EVENT}}} {stats}}}
    }}}}""")["teamByNumber"]
    t["events"].sort(key=lambda e: e["event"]["start"])
    seasons[y] = t

now = SEASONS[-1]
rest = ask(f"""{{
    teamByNumber(number:{TEAM}){{
        awards{{season eventCode type placement event{{name type}}}}
        matches(season:{now}){{alliance eventCode match{{id matchNum tournamentLevel hasBeenPlayed
            scores{{...on MatchScores{now}{{red{{totalPointsNp totalPoints tips}} blue{{totalPointsNp totalPoints tips}}}}}}
            teams{{alliance teamNumber team{{name}}}}}}}}
    }}
    eventsSearch(season:{now},region:{REGION},limit:200){{{EVENT} leagueCode}}
}}""")
team = rest["teamByNumber"]
data = clean({
    "savedAt": datetime.date.today().isoformat(), "season": now, "seasons": seasons,
    "awards": team["awards"], "matches": team["matches"],
    "region": sorted(rest["eventsSearch"], key=lambda e: e["start"]),
})
out = pathlib.Path(__file__).resolve().parent.parent / "js" / "ftc-snapshot.js"
out.write_text("// Made by tools/refresh-ftc-data.py. Don't edit by hand.\nwindow.FTC_SNAPSHOT = "
               + json.dumps(data, separators=(",", ":"), ensure_ascii=False) + ";\n")
print(f"Saved {out} ({out.stat().st_size // 1024} KB)")
