// Live NFL data: per-player stats from Sleeper, game clocks and results from ESPN.
// Both are fetched fresh on every request (no cache) so scores are live.

import type { RawStats } from "./scoring";

export const ROUNDS = [
  { round: 1, short: "WC", name: "Wild Card", espnWeek: 1 },
  { round: 2, short: "DIV", name: "Divisional", espnWeek: 2 },
  { round: 3, short: "CONF", name: "Conference", espnWeek: 3 },
  // ESPN's postseason week 4 is the Pro Bowl; the Super Bowl is week 5.
  { round: 4, short: "SB", name: "Super Bowl", espnWeek: 5 },
] as const;

export type Game = {
  round: number;
  date: string;
  state: "pre" | "in" | "post";
  /** "Q3 7:19", "Halftime", "Final", "Final/OT", or kickoff time. */
  detail: string;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  /** Winning team once final. */
  winner: string | null;
};

const ESPN_TO_SLEEPER: Record<string, string> = { WSH: "WAS" };
const abbr = (a: string) => ESPN_TO_SLEEPER[a] ?? a;

/** Sleeper stat lines for one playoff round, keyed by player id (team abbreviation for defenses). */
export async function fetchRoundStats(season: number, round: number): Promise<Record<string, RawStats>> {
  try {
    const r = await fetch(`https://api.sleeper.app/v1/stats/nfl/post/${season}/${round}`, { cache: "no-store" });
    if (!r.ok) return {};
    return (await r.json()) as Record<string, RawStats>;
  } catch {
    return {};
  }
}

type EspnEvent = {
  date: string;
  status?: { type?: { state?: string; completed?: boolean; shortDetail?: string } };
  competitions?: Array<{
    competitors?: Array<{ homeAway: string; score?: string; winner?: boolean; team: { abbreviation: string } }>;
  }>;
};

export async function fetchRoundGames(season: number, round: number): Promise<Game[]> {
  const meta = ROUNDS.find((r) => r.round === round)!;
  try {
    const r = await fetch(
      `https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?seasontype=3&week=${meta.espnWeek}&dates=${season}`,
      { cache: "no-store" }
    );
    if (!r.ok) return [];
    const data = (await r.json()) as { events?: EspnEvent[] };
    const games: Game[] = [];
    for (const ev of data.events ?? []) {
      const comp = ev.competitions?.[0];
      const home = comp?.competitors?.find((c) => c.homeAway === "home");
      const away = comp?.competitors?.find((c) => c.homeAway === "away");
      if (!home || !away || home.team.abbreviation === "TBD") continue;
      const t = ev.status?.type;
      const state = t?.completed ? "post" : t?.state === "in" ? "in" : t?.state === "post" ? "post" : "pre";
      const winnerSide = state === "post" ? (home.winner ? home : away.winner ? away : null) : null;
      games.push({
        round,
        date: ev.date,
        state,
        detail: state === "pre" ? kickoffLabel(ev.date) : (t?.shortDetail ?? ""),
        home: abbr(home.team.abbreviation),
        away: abbr(away.team.abbreviation),
        homeScore: Number(home.score ?? 0),
        awayScore: Number(away.score ?? 0),
        winner: winnerSide ? abbr(winnerSide.team.abbreviation) : null,
      });
    }
    return games;
  } catch {
    return [];
  }
}

export function kickoffLabel(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
