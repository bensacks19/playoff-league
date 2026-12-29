// Cross-checks src/lib/scoring.ts against Sleeper's own half-PPR totals for a
// finished postseason. Offense should differ from Sleeper only by our 5-pt pass
// TD and -2 INT; kickers and defenses are printed for eyeballing.
// Usage: npx tsx scripts/check-scoring.mts [season]
import { defensePoints, kickerPoints, offensePoints, type RawStats } from "../src/lib/scoring.ts";

const season = Number(process.argv[2] ?? 2025);
const players = (await (await fetch("https://api.sleeper.app/v1/players/nfl")).json()) as Record<string, { position?: string; full_name?: string }>;

let checked = 0;
const mismatches: string[] = [];
for (const w of [1, 2, 3, 4]) {
  const stats = (await (await fetch(`https://api.sleeper.app/v1/stats/nfl/post/${season}/${w}`)).json()) as Record<string, RawStats>;
  for (const [id, s] of Object.entries(stats)) {
    const pos = /^[A-Z]{2,3}$/.test(id) ? "DEF" : players[id]?.position;
    const name = players[id]?.full_name ?? id;
    if (pos === "QB" || pos === "RB" || pos === "WR" || pos === "TE") {
      if (s.pts_half_ppr == null) continue;
      checked++;
      const expected = (s.pts_half_ppr ?? 0) + (s.pass_td ?? 0) * 1 + (s.pass_int ?? 0) * -1 - (s.st_fum_rec ?? 0) - (s.st_ff ?? 0);
      const got = offensePoints(s);
      if (Math.abs(got - expected) > 0.011) mismatches.push(`wk${w} ${name}: ours ${got.toFixed(2)} vs sleeper-adjusted ${expected.toFixed(2)}`);
    } else if (pos === "K" && (s.fga || s.xpa)) {
      console.log(`wk${w} K   ${name.padEnd(22)} ${kickerPoints(s).toFixed(1).padStart(5)}  (fgm ${s.fgm ?? 0}, yds ${s.fgm_yds ?? 0}, over30 ${s.fgm_yds_over_30 ?? 0}, xp ${s.xpm ?? 0})`);
    } else if (pos === "DEF") {
      console.log(`wk${w} DEF ${id.padEnd(22)} ${defensePoints(s).toFixed(1).padStart(5)}  (allow ${s.pts_allow}, sack ${s.sack ?? 0}, int ${s.int ?? 0}, fr ${s.fum_rec ?? 0}, td ${(s.def_td ?? 0) + (s.def_st_td ?? 0)}, blk ${s.blk_kick ?? 0}, sfty ${s.safe ?? 0})`);
    }
  }
}
console.log(`\noffense: ${checked} stat lines checked, ${mismatches.length} mismatches`);
for (const m of mismatches.slice(0, 20)) console.log("  " + m);
