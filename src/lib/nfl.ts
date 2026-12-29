// Live NFL data: per-player stats from Sleeper; game clocks, results and exact
// field goal lengths from ESPN. Read fresh on every request so scores are live,
// except finished games' field goals, which never change and are cached.

import { cacheLife } from "next/cache";
import type { RawStats } from "./scoring";

export const ROUNDS = [
  { round: 1, short: "WC", name: "Wild Card", espnWeek: 1 },
  { round: 2, short: "DIV", name: "Divisional", espnWeek: 2 },
  { round: 3, short: "CONF", name: "Conference", espnWeek: 3 },
  // ESPN's postseason week 4 is the Pro Bowl; the Super Bowl is week 5.
  { round: 4, short: "SB", name: "Super Bowl", espnWeek: 5 },
] as const;

export type Game = {
  /** ESPN event id. */
  id: string;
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
  id: string;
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
        id: ev.id,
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

/** Made field goal distances by kicking team for one game, e.g. { LAR: [44, 50] }. */
export type FieldGoals = Record<string, number[]>;

/**
 * Field goal distances from ESPN's play-by-play. Sleeper only gives summed
 * yardage, which it has gotten wrong (it dropped a Mevis 44-yarder from the
 * 2025 NFC title game), so kickers are scored from these exact lengths.
 * Finished games never change and are cached; games in progress are read fresh.
 * Returns null if ESPN can't be reached, so callers can fall back to Sleeper.
 */
export async function fetchFieldGoals(game: Game): Promise<FieldGoals | null> {
  if (game.state === "pre") return {};
  try {
    return game.state === "post" ? await finishedFieldGoals(game.id) : await readFieldGoals(game.id, true);
  } catch {
    return null;
  }
}

/** Throws on failure so a bad response is never cached. */
async function finishedFieldGoals(eventId: string): Promise<FieldGoals> {
  "use cache";
  cacheLife("days");
  return readFieldGoals(eventId, false);
}

type EspnSummary = {
  drives?: {
    previous?: EspnDrive[];
    current?: EspnDrive;
  };
};
type EspnDrive = {
  id?: string;
  team?: { abbreviation?: string };
  plays?: Array<{ type?: { id?: string }; statYardage?: number }>;
};

/** ESPN play type 59 is "Field Goal Good"; its statYardage is the kick's length. */
const FIELD_GOAL_GOOD = "59";

async function readFieldGoals(eventId: string, live: boolean): Promise<FieldGoals> {
  const r = await fetch(
    `https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=${eventId}`,
    live ? { cache: "no-store" } : undefined
  );
  if (!r.ok) throw new Error(`ESPN summary ${eventId}: HTTP ${r.status}`);
  const data = (await r.json()) as EspnSummary;
  if (!data.drives) throw new Error(`ESPN summary ${eventId}: no drives`);
  const drives = [...(data.drives.previous ?? []), ...(data.drives.current ? [data.drives.current] : [])];
  const out: FieldGoals = {};
  const seen = new Set<string>();
  for (const d of drives) {
    // The live drive can also appear at the end of previous; count it once.
    if (d.id) {
      if (seen.has(d.id)) continue;
      seen.add(d.id);
    }
    const team = d.team?.abbreviation ? abbr(d.team.abbreviation) : null;
    if (!team) continue;
    for (const p of d.plays ?? []) {
      if (p.type?.id === FIELD_GOAL_GOOD && typeof p.statYardage === "number") {
        (out[team] ??= []).push(p.statYardage);
      }
    }
  }
  return out;
}
