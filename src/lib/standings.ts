import league from "@/data/league.json";
import { fetchFieldGoals, fetchRoundGames, fetchRoundStats, ROUNDS, type FieldGoals, type Game } from "./nfl";
import { playerPoints, type Position, type RawStats } from "./scoring";

export type LeaguePlayer = { id: string; name: string; position: Position; nflTeam: string; price: number };
export type LeagueTeam = {
  id: string;
  name: string;
  owner: string;
  players: LeaguePlayer[];
  /** Released before rosters locked: their price stays spent, they never score. */
  dropped?: Array<{ name: string; price: number }>;
};
export type League = {
  name: string;
  season: number;
  demo?: boolean;
  payouts: number[];
  teams: LeagueTeam[];
};

export const LEAGUE = league as League;

/** Where a player's NFL team stands in one round. */
export type RoundStatus =
  | { kind: "none" } // bye, or already eliminated
  | { kind: "upcoming"; label: string }
  | { kind: "live"; label: string }
  | { kind: "final"; label: string; won: boolean };

export type PlayerLine = LeaguePlayer & {
  total: number;
  rounds: Array<{
    round: number;
    points: number;
    status: RoundStatus;
    /** Sleeper's raw stat line for the round, if he has played. */
    stats: RawStats | null;
    /** "vs BUF" / "@ BUF" when his team has a game this round. */
    opponent: string | null;
    /** Kickers: lengths of made field goals (ESPN), null if unavailable. */
    fieldGoals: number[] | null;
  }>;
  eliminated: boolean;
  /** Playing right now. */
  live: boolean;
};

export type TeamLine = {
  team: LeagueTeam;
  total: number;
  rounds: number[];
  players: PlayerLine[];
  alive: number;
  /** Draft prices of the players still alive. */
  dollarsLeft: number;
  /** Everything spent at the auction, dropped players included. */
  spent: number;
  live: number;
  rank: number;
};

export type Board = {
  teams: TeamLine[];
  games: Game[];
  /** The round being played now, or the next one up. */
  currentRound: number;
  anyLive: boolean;
};

export async function loadBoard(): Promise<Board> {
  const season = LEAGUE.season;
  const [stats, games] = await Promise.all([
    Promise.all(ROUNDS.map((r) => fetchRoundStats(season, r.round))),
    Promise.all(ROUNDS.map((r) => fetchRoundGames(season, r.round))).then((g) => g.flat()),
  ]);

  // A team is out once it has lost a finished game.
  const eliminatedIn = new Map<string, number>();
  for (const g of games) {
    if (g.state === "post" && g.winner) {
      const loser = g.winner === g.home ? g.away : g.home;
      eliminatedIn.set(loser, g.round);
    }
  }

  const gameFor = (team: string, round: number) =>
    games.find((g) => g.round === round && (g.home === team || g.away === team)) ?? null;

  // Exact field goal lengths for every started game with a rostered kicker in it.
  const kickerTeams = new Set(LEAGUE.teams.flatMap((t) => t.players.filter((p) => p.position === "K").map((p) => p.nflTeam)));
  const fgGames = games.filter((g) => g.state !== "pre" && (kickerTeams.has(g.home) || kickerTeams.has(g.away)));
  const fgByGame = new Map<string, FieldGoals | null>(
    await Promise.all(fgGames.map(async (g) => [g.id, await fetchFieldGoals(g)] as const))
  );

  const teams: TeamLine[] = LEAGUE.teams.map((team) => {
    const players: PlayerLine[] = team.players.map((p) => {
      const rounds = ROUNDS.map(({ round }) => {
        const g = gameFor(p.nflTeam, round);
        const status: RoundStatus = !g
          ? { kind: "none" }
          : g.state === "pre"
            ? { kind: "upcoming", label: g.detail }
            : g.state === "in"
              ? { kind: "live", label: g.detail }
              : { kind: "final", label: g.detail || "Final", won: g.winner === p.nflTeam };
        const line = stats[round - 1][p.id] ?? null;
        const opponent = g ? (g.home === p.nflTeam ? `vs ${g.away}` : `@ ${g.home}`) : null;
        const fgs = p.position === "K" && g ? fgByGame.get(g.id) : null;
        const fieldGoals = fgs ? (fgs[p.nflTeam] ?? []) : null;
        return { round, points: playerPoints(p.position, line ?? undefined, fieldGoals), status, stats: line, opponent, fieldGoals };
      });
      return {
        ...p,
        rounds,
        total: round2(rounds.reduce((s, r) => s + r.points, 0)),
        eliminated: eliminatedIn.has(p.nflTeam),
        live: rounds.some((r) => r.status.kind === "live"),
      };
    });
    return {
      team,
      players,
      total: round2(players.reduce((s, p) => s + p.total, 0)),
      rounds: ROUNDS.map((_, i) => round2(players.reduce((s, p) => s + p.rounds[i].points, 0))),
      alive: players.filter((p) => !p.eliminated).length,
      dollarsLeft: players.filter((p) => !p.eliminated).reduce((s, p) => s + p.price, 0),
      spent: [...team.players, ...(team.dropped ?? [])].reduce((s, p) => s + p.price, 0),
      live: players.filter((p) => p.live).length,
      rank: 0,
    };
  });

  teams.sort((a, b) => b.total - a.total || b.alive - a.alive);
  teams.forEach((t, i) => {
    // Ties share a rank.
    t.rank = i > 0 && t.total === teams[i - 1].total ? teams[i - 1].rank : i + 1;
  });

  // First round not yet fully played (later rounds show no games until matchups are set).
  const currentRound =
    ROUNDS.find((r) => {
      const gs = games.filter((g) => g.round === r.round);
      return gs.length === 0 || gs.some((g) => g.state !== "post");
    })?.round ?? ROUNDS[ROUNDS.length - 1].round;

  return { teams, games, currentRound, anyLive: games.some((g) => g.state === "in") };
}

const round2 = (x: number) => Math.round(x * 100) / 100;
