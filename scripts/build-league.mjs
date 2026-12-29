// Turns a hand-entered roster file (names + prices) into src/data/league.json,
// resolving each name to its Sleeper player id, position and NFL team.
//
// Usage: node scripts/build-league.mjs data/rosters-2025.json
//
// Input: { name, season, payouts, teams: [{ name, owner?, players: [[name, price]], dropped?: [[name, price]] }] }
// Defenses are entered by nickname ("Patriots"). A player's NFL team is taken
// from that season's playoff stat lines when he has one (the player directory
// only knows his team today), otherwise from the directory.
import { readFileSync, writeFileSync } from "node:fs";

const input = JSON.parse(readFileSync(process.argv[2], "utf8"));
const season = input.season;
const get = (u) => fetch(u).then((r) => r.json());

const DEFENSES = {
  Cardinals: "ARI", Falcons: "ATL", Ravens: "BAL", Bills: "BUF", Panthers: "CAR", Bears: "CHI", Bengals: "CIN",
  Browns: "CLE", Cowboys: "DAL", Broncos: "DEN", Lions: "DET", Packers: "GB", Texans: "HOU", Colts: "IND",
  Jaguars: "JAX", Chiefs: "KC", Raiders: "LV", Chargers: "LAC", Rams: "LAR", Dolphins: "MIA", Vikings: "MIN",
  Patriots: "NE", Saints: "NO", Giants: "NYG", Jets: "NYJ", Eagles: "PHI", Steelers: "PIT", "49ers": "SF",
  Seahawks: "SEA", Buccaneers: "TB", Titans: "TEN", Commanders: "WAS",
};
const POSITIONS = new Set(["QB", "RB", "WR", "TE", "K"]);

const players = await get("https://api.sleeper.app/v1/players/nfl");
const teamThen = new Map();
for (const w of [1, 2, 3, 4]) {
  const lines = await get(`https://api.sleeper.com/stats/nfl/${season}/${w}?season_type=post`).catch(() => []);
  for (const e of Array.isArray(lines) ? lines : []) if (e.team) teamThen.set(e.player_id, e.team);
}

const norm = (s) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[.'’-]/g, "").replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "").replace(/\s+/g, " ").trim();
const byName = new Map();
for (const [id, p] of Object.entries(players)) {
  if (!p.full_name || !POSITIONS.has(p.position)) continue;
  const k = norm(p.full_name);
  byName.set(k, [...(byName.get(k) ?? []), id]);
}

const problems = [];
function resolve(name, price, teamName) {
  if (DEFENSES[name]) {
    const t = DEFENSES[name];
    return { id: t, name: `${name} D/ST`, position: "DEF", nflTeam: t, price };
  }
  let ids = byName.get(norm(name)) ?? [];
  // Several players share the name: prefer one who played in these playoffs, then an active one.
  if (ids.length > 1) {
    const played = ids.filter((id) => teamThen.has(id));
    const active = ids.filter((id) => players[id].active);
    ids = played.length ? played : active.length ? active : ids;
  }
  if (ids.length !== 1) {
    problems.push(`${teamName}: "${name}" ${ids.length ? "is ambiguous (" + ids.join(", ") + ")" : "not found"}`);
    return null;
  }
  const id = ids[0];
  const p = players[id];
  return { id, name: p.full_name, position: p.position, nflTeam: teamThen.get(id) ?? p.team ?? "FA", price };
}

const order = { QB: 0, RB: 1, WR: 2, TE: 2, K: 3, DEF: 4 };
const teams = input.teams.map((t, i) => {
  const roster = t.players.map(([n, $]) => resolve(n, $, t.name)).filter(Boolean);
  roster.sort((a, b) => order[a.position] - order[b.position]);
  const dropped = (t.dropped ?? []).map(([n, $]) => ({ name: DEFENSES[n] ? `${n} D/ST` : n, price: $ }));
  return { id: `t${i + 1}`, name: t.name, owner: t.owner ?? "", players: roster, dropped };
});

if (problems.length) {
  console.error("Could not resolve:\n  " + problems.join("\n  "));
  process.exit(1);
}
const league = { name: input.name, season, payouts: input.payouts, teams };
writeFileSync(new URL("../src/data/league.json", import.meta.url), JSON.stringify(league, null, 2) + "\n");
for (const t of teams) console.log(`${t.name.padEnd(14)} ${t.players.map((p) => `${p.name} (${p.position} ${p.nflTeam} $${p.price})`).join(", ")}`);
