// Builds a DEMO league from last season's playoffs so the app can be checked
// end to end before the real auction. Draws 12 rosters snake-style from the
// 2025 postseason's top scorers. Usage: node scripts/make-demo.mjs
import { writeFileSync } from "node:fs";

const SEASON = 2025;
const get = (u) => fetch(u).then((r) => r.json());
const players = await get("https://api.sleeper.app/v1/players/nfl");

// Total half-PPR points across the playoffs, as a rough draft order.
const totals = new Map();
// Team at the time of the game (the player directory shows today's team).
const teamThen = new Map();
for (const w of [1, 2, 3, 4]) {
  for (const e of await get(`https://api.sleeper.com/stats/nfl/${SEASON}/${w}?season_type=post`)) {
    if (e.team) teamThen.set(e.player_id, e.team);
  }
}
for (const w of [1, 2, 3, 4]) {
  const s = await get(`https://api.sleeper.app/v1/stats/nfl/post/${SEASON}/${w}`);
  for (const [id, v] of Object.entries(s)) totals.set(id, (totals.get(id) ?? 0) + (v.pts_half_ppr ?? 0));
}
const info = (id) => {
  if (/^[A-Z]{2,3}$/.test(id)) return { name: `${id} D/ST`, position: "DEF", nflTeam: id };
  const p = players[id];
  return p && { name: p.full_name, position: p.position, nflTeam: teamThen.get(id) ?? p.team };
};
// Wild Card teams only (so eliminations show), ranked so rosters mix winners and losers.
const pool = [...totals.entries()]
  .map(([id, pts]) => ({ id, pts, ...info(id) }))
  .filter((p) => p.name && ["QB", "RB", "WR", "TE", "K", "DEF"].includes(p.position))
  .sort((a, b) => b.pts - a.pts);

const NEED = { QB: 1, RB: 2, WRTE: 4, K: 1, DEF: 1 };
const slot = (pos) => (pos === "WR" || pos === "TE" ? "WRTE" : pos);
const names = ["Gridiron Gang", "Blitz Boys", "Red Zone", "Hail Marys", "Pick Six", "Two Minute Drill",
  "Goal Line", "Fourth & Long", "Audible", "Play Action", "Shotgun", "Hurry Up"];
const teams = names.map((name, i) => ({ id: `t${i + 1}`, name, owner: `Owner ${i + 1}`, players: [], need: { ...NEED } }));
const taken = new Set();
for (let pick = 0; pick < 12 * 9; pick++) {
  const roundIdx = Math.floor(pick / 12);
  const t = teams[roundIdx % 2 === 0 ? pick % 12 : 11 - (pick % 12)];
  const p = pool.find((x) => !taken.has(x.id) && t.need[slot(x.position)] > 0);
  taken.add(p.id);
  t.need[slot(p.position)]--;
  t.players.push({ id: p.id, name: p.name, position: p.position, nflTeam: p.nflTeam, price: Math.max(1, Math.round(p.pts / 4)) });
}
const order = { QB: 0, RB: 1, WR: 2, TE: 2, K: 3, DEF: 4 };
const league = {
  name: "Playoff League",
  season: SEASON,
  demo: true,
  payouts: [700, 400, 100],
  teams: teams.map(({ need, ...t }) => ({ ...t, players: t.players.sort((a, b) => order[a.position] - order[b.position]) })),
};
writeFileSync(new URL("../src/data/league.json", import.meta.url), JSON.stringify(league, null, 2) + "\n");
console.log("wrote demo league:", league.teams.length, "teams");
