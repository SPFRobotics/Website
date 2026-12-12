// Our stats, live from FTC Scout (https://ftcscout.org, free public API).
// Pages draw right away from the saved copy in js/ftc-snapshot.js, then redraw when the live
// answer arrives. Use FTC.use(draw): draw runs once now and again after any update.
const FTC = (() => {
  const S = window.FTC_SNAPSHOT,
    Y = S.season,
    KEY = `ftcscout-${Y}`,
    FRESH = 10 * 60 * 1000;
  let live = null,
    drawers = [];

  const EVENT = "code name type start end location{venue city}";
  const query = `{teamByNumber(number:${TEAM.number}){
    quickStats(season:${Y}){count tot{value rank} auto{value rank} dc{value rank} eg{value rank}}
    events(season:${Y}){eventCode event{${EVENT}} stats{...on TeamEventStats${Y}{rank wins losses ties opr{totalPointsNp} max{totalPointsNp}}}}
    awards{season eventCode type placement event{name type}}
    matches(season:${Y}){alliance eventCode match{id matchNum tournamentLevel hasBeenPlayed
      scores{...on MatchScores${Y}{red{totalPointsNp totalPoints tips} blue{totalPointsNp totalPoints tips}}}
      teams{alliance teamNumber team{name}}}}
  } eventsSearch(season:${Y},region:USNJ,limit:200){${EVENT} leagueCode}}`;

  function view() {
    const t = live?.data.teamByNumber;
    const seasons = { ...S.seasons };
    if (t) seasons[Y] = { quickStats: t.quickStats, events: t.events };
    const byDate = (a, b) => a.event.start.localeCompare(b.event.start);
    const events = [...seasons[Y].events].sort(byDate),
      order = events.map((e) => e.eventCode);
    const matches = (t?.matches ?? S.matches)
      .filter((m) => m.match?.hasBeenPlayed && m.match.scores?.red && m.match.scores?.blue)
      .map((m) => {
        const us = m.alliance.toLowerCase(),
          them = us === "red" ? "blue" : "red",
          sc = m.match.scores;
        const side = (a) =>
          m.match.teams
            .filter((x) => x.alliance.toLowerCase() === a && x.teamNumber !== TEAM.number)
            .map((x) => ({ number: x.teamNumber, name: x.team?.name ?? "" }));
        const o = sc[us].totalPoints,
          p = sc[them].totalPoints;
        return {
          id: m.match.id,
          num: m.match.matchNum,
          level: m.match.tournamentLevel,
          code: m.eventCode,
          event: events.find((e) => e.eventCode === m.eventCode)?.event,
          us: o,
          them: p,
          tips: sc[us].tips ?? 0,
          themTips: sc[them].tips ?? 0,
          color: us,
          result: o > p ? "W" : o < p ? "L" : "T",
          partners: side(us),
          rivals: side(them),
        };
      })
      .sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code) || a.id - b.id);
    const n = (r) => matches.filter((m) => m.result === r).length;
    return {
      season: Y,
      seasons,
      events,
      matches,
      quick: seasons[Y].quickStats,
      record: { w: n("W"), l: n("L"), t: n("T") },
      awards: (t?.awards ?? S.awards).filter((a) => a.event?.type !== "Scrimmage"), // practice judging isn't an award
      region: [...(live?.data.eventsSearch ?? S.region)].sort((a, b) => a.start.localeCompare(b.start)),
      updated: live ? new Date(live.at) : null,
      savedAt: S.savedAt,
    };
  }
  const redraw = () => {
    const v = view();
    drawers.forEach((d) => d(v));
  };

  async function refresh() {
    try {
      const c = JSON.parse(sessionStorage.getItem(KEY));
      if (c && Date.now() - c.at < FRESH) {
        live = c;
        return redraw();
      }
    } catch {}
    const stop = new AbortController(),
      timer = setTimeout(() => stop.abort(), 9000);
    try {
      const r = await fetch("https://api.ftcscout.org/graphql", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query }),
        signal: stop.signal,
      });
      const { data } = await r.json();
      if (!data?.teamByNumber?.events?.length) return; // odd answer: keep the saved copy
      live = { at: Date.now(), data };
      try {
        sessionStorage.setItem(KEY, JSON.stringify(live));
      } catch {}
      redraw();
    } catch {
    } finally {
      clearTimeout(timer);
    } // offline or blocked: keep the saved copy
  }

  const day = (s) => new Date(`${s}T12:00:00`);
  return {
    use(d) {
      drawers.push(d);
      d(view());
      if (drawers.length === 1) setTimeout(refresh);
    },
    recordText: (r) => `${r.w}\u2060–\u2060${r.l}${r.t ? `\u2060–\u2060${r.t}` : ""}`,
    seasonName: (y) => `${y}\u2060–\u2060${String(+y + 1).slice(2)}`,
    ordinal: (n) => n + (["th", "st", "nd", "rd"][(n % 100 >> 3) ^ 1 && n % 10] || "th"),
    date: (s, o = { month: "short", day: "numeric" }) => day(s).toLocaleDateString("en-US", o),
    source: (v) =>
      `<a href="https://ftcscout.org/teams/${TEAM.number}" target="_blank" rel="noopener">FTC Scout</a>, ${v.updated ? `updated today at ${v.updated.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : `saved ${day(v.savedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`}`,
    // On alliance awards, FIRST numbers the teams: 1 is the captain, 2 and 3 are the teams they picked.
    award(a) {
      const team = a.type === "Winner" || a.type === "Finalist",
        name =
          { Winner: "Winning Alliance", Finalist: "Finalist Alliance" }[a.type] || `${a.type} Award`;
      return {
        name,
        won: a.type === "Winner" || (!team && a.placement === 1),
        place: team
          ? ["", "Captain", "1st team selected", "2nd team selected"][a.placement] || ""
          : `${this.ordinal(a.placement)} place`,
        at: a.event?.type === "Championship" ? "State Championship" : "League Tournament",
      };
    },
  };
})();
