import Link from "next/link";
import { ROUNDS, type Game } from "@/lib/nfl";
import { LEAGUE, loadBoard, type PlayerLine, type RoundStatus, type TeamLine } from "@/lib/standings";
import { AutoRefresh } from "./auto-refresh";

const fmt = (x: number) => x.toFixed(2);

const BTN =
  "inline-block rounded border border-slate-700 bg-slate-800/60 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 transition hover:border-indigo-500 hover:text-indigo-200";

const POS_BADGE: Record<string, string> = {
  QB: "bg-orange-500/20 text-orange-300",
  RB: "bg-yellow-500/20 text-yellow-300",
  WR: "bg-emerald-500/20 text-emerald-200",
  TE: "bg-purple-500/20 text-purple-300",
  K: "bg-sky-500/20 text-sky-300",
  DEF: "bg-slate-500/30 text-slate-200",
};

export async function Board() {
  const board = await loadBoard();
  const { teams, games, currentRound, anyLive } = board;
  const cur = ROUNDS.find((r) => r.round === currentRound)!;
  const roundGames = games.filter((g) => g.round === currentRound);

  return (
    <div className="space-y-8">
      {/* Refresh every 15s during games, every 5 min otherwise. */}
      <AutoRefresh seconds={anyLive ? 15 : 300} />

      <section className="space-y-2">
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          {cur.name} games
          {anyLive && <LiveDot />}
        </h2>
        {roundGames.length ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {roundGames.map((g) => (
              <GameCard key={`${g.away}@${g.home}`} game={g} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">Matchups not set yet.</p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Standings</h2>
        <div className="overflow-hidden rounded-xl border border-slate-800">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr className="bg-slate-900 text-[11px] text-slate-500">
                <th className="border-b border-slate-800 px-2 py-2 text-left font-medium sm:px-3">#</th>
                <th className="border-b border-slate-800 px-2 py-2 text-left font-medium">Team</th>
                <th className="border-b border-slate-800 px-2 py-2 text-right font-medium">Total</th>
                {ROUNDS.map((r) => (
                  <th
                    key={r.round}
                    className={`border-b border-slate-800 px-2 py-2 text-right font-medium ${r.round === currentRound ? "" : "hidden sm:table-cell"}`}
                  >
                    {r.short}
                  </th>
                ))}
                <th className="border-b border-slate-800 px-2 py-2 text-right font-medium" title="Players whose NFL team is still alive">
                  Left
                </th>
                <th className="border-b border-slate-800 px-2 py-2 text-right font-medium" title="Draft prices of the players still alive">
                  $ Left
                </th>
                <th className="hidden border-b border-slate-800 px-3 py-2 text-right font-medium sm:table-cell">Payout</th>
              </tr>
            </thead>
            <tbody>
              {teams.map((t) => (
                <tr key={t.team.id} className="bg-slate-900/40">
                  <td className="border-b border-slate-800/60 px-2 py-2 text-xs tabular-nums text-slate-500 sm:px-3">{t.rank}</td>
                  <td className="border-b border-slate-800/60 px-2 py-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-medium text-slate-100">{t.team.name}</span>
                      <span className="flex gap-1">
                        <a href={`#${t.team.id}`} className={BTN} title="Jump to this team's round-by-round totals">
                          Rounds
                        </a>
                        <Link href={`/team/${t.team.id}`} className={BTN} title="Full stats for every player">
                          Stats
                        </Link>
                      </span>
                    </div>
                    {t.team.owner && <div className="text-[11px] text-slate-500">{t.team.owner}</div>}
                  </td>
                  <td className="border-b border-slate-800/60 px-2 py-2 text-right font-semibold tabular-nums text-white">{fmt(t.total)}</td>
                  {ROUNDS.map((r, i) => (
                    <td
                      key={r.round}
                      className={`border-b border-slate-800/60 px-2 py-2 text-right text-xs tabular-nums ${r.round === currentRound ? "text-slate-200" : "hidden text-slate-400 sm:table-cell"}`}
                    >
                      {r.round > currentRound ? "—" : fmt(t.rounds[i])}
                    </td>
                  ))}
                  <td className="border-b border-slate-800/60 px-2 py-2 text-right text-xs tabular-nums">
                    <span className={t.alive === 0 ? "text-slate-600" : "text-slate-200"}>{t.alive}</span>
                    <span className="text-slate-600">/{t.players.length}</span>
                    {t.live > 0 && <div className="text-[10px] text-emerald-400">{t.live} playing</div>}
                  </td>
                  <td className="border-b border-slate-800/60 px-2 py-2 text-right text-xs tabular-nums">
                    <span className={t.dollarsLeft === 0 ? "text-slate-600" : "text-amber-300"}>${t.dollarsLeft}</span>
                    <span className="text-slate-600">/{t.spent}</span>
                  </td>
                  <td className="hidden border-b border-slate-800/60 px-3 py-2 text-right text-xs tabular-nums text-emerald-400/80 sm:table-cell">
                    {LEAGUE.payouts[t.rank - 1] ? `$${LEAGUE.payouts[t.rank - 1]}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Rosters</h2>
        <div className="grid gap-3 lg:grid-cols-2">
          {teams.map((t) => (
            <TeamCard key={t.team.id} line={t} currentRound={currentRound} />
          ))}
        </div>
      </section>
    </div>
  );
}

function LiveDot() {
  return (
    <span className="relative inline-flex h-2 w-2">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
    </span>
  );
}

function GameCard({ game: g }: { game: Game }) {
  const side = (team: string, score: number) => (
    <div className="flex items-center justify-between">
      <span className={g.winner && g.winner !== team ? "text-slate-500" : "text-slate-100"}>{team}</span>
      {g.state !== "pre" && <span className="tabular-nums">{score}</span>}
    </div>
  );
  return (
    <div className={`rounded-lg border px-3 py-2 text-sm ${g.state === "in" ? "border-emerald-800/60 bg-emerald-950/20" : "border-slate-800 bg-slate-900/40"}`}>
      {side(g.away, g.awayScore)}
      {side(g.home, g.homeScore)}
      <div className={`mt-1 text-[11px] ${g.state === "in" ? "font-medium text-emerald-400" : "text-slate-500"}`}>{g.detail}</div>
    </div>
  );
}

function TeamCard({ line: t, currentRound }: { line: TeamLine; currentRound: number }) {
  return (
    <div id={t.team.id} className="scroll-mt-4 overflow-hidden rounded-xl border border-slate-800">
      <div className="flex items-baseline justify-between gap-2 bg-slate-900 px-3 py-2">
        <span className="truncate text-sm font-medium text-slate-100">
          <span className="mr-1.5 text-slate-500">{t.rank}.</span>
          {t.team.name} <span className="text-xs font-normal text-slate-500">{t.team.owner}</span>{" "}
          <Link href={`/team/${t.team.id}`} className={`${BTN} ml-1 align-middle`}>
            Stats
          </Link>
        </span>
        <span className="flex shrink-0 items-baseline gap-3 tabular-nums">
          <span className="text-[11px] text-slate-400">
            {t.alive}/{t.players.length} left · <span className="text-amber-300">${t.dollarsLeft}</span>/{t.spent}
          </span>
          <span className="text-sm font-bold text-white">{fmt(t.total)}</span>
        </span>
      </div>
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr className="text-[10px] uppercase tracking-wider text-slate-500">
            <th className="border-b border-slate-800 px-3 py-1.5 text-left font-medium">Player</th>
            <th className="border-b border-slate-800 px-1.5 py-1.5 text-right font-medium">$</th>
            {ROUNDS.map((r) => (
              <th
                key={r.round}
                className={`border-b border-slate-800 px-1.5 py-1.5 text-right font-medium ${r.round === currentRound ? "" : "hidden sm:table-cell"}`}
              >
                {r.short}
              </th>
            ))}
            <th className="border-b border-slate-800 px-3 py-1.5 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody>
          {t.players.map((p) => (
            <PlayerRow key={p.id} p={p} currentRound={currentRound} />
          ))}
        </tbody>
      </table>
      {t.team.dropped?.length ? (
        <div className="px-3 py-1.5 text-[11px] text-slate-500">
          Dropped: {t.team.dropped.map((d) => `${d.name} (${d.price})`).join(", ")}
        </div>
      ) : null}
    </div>
  );
}

function PlayerRow({ p, currentRound }: { p: PlayerLine; currentRound: number }) {
  const now = p.rounds[currentRound - 1].status;
  return (
    <tr className={p.live ? "bg-emerald-950/25" : p.eliminated ? "opacity-50" : ""}>
      <td className="border-b border-slate-800/60 px-3 py-1.5">
        <div className="flex items-center gap-1.5">
          <span className="truncate font-medium text-slate-100">{p.name}</span>
          <span className={`shrink-0 rounded px-1 py-0.5 text-[10px] font-medium ${POS_BADGE[p.position] ?? ""}`}>{p.position}</span>
        </div>
        <div className="mt-0.5 flex gap-1.5 text-[10px] tabular-nums text-slate-500">
          <span>{p.nflTeam}</span>
          <StatusLabel status={now} eliminated={p.eliminated} />
        </div>
      </td>
      <td className="border-b border-slate-800/60 px-1.5 py-1.5 text-right text-xs tabular-nums text-amber-300/90">${p.price}</td>
      {p.rounds.map((r) => (
        <td
          key={r.round}
          className={`border-b border-slate-800/60 px-1.5 py-1.5 text-right text-xs tabular-nums ${r.round === currentRound ? "" : "hidden sm:table-cell"} ${r.status.kind === "live" ? "font-semibold text-emerald-300" : r.status.kind === "none" ? "text-slate-700" : "text-slate-300"}`}
        >
          {r.status.kind === "none" || r.status.kind === "upcoming" ? "—" : fmt(r.points)}
        </td>
      ))}
      <td className="border-b border-slate-800/60 px-3 py-1.5 text-right text-xs font-semibold tabular-nums text-white">{fmt(p.total)}</td>
    </tr>
  );
}

function StatusLabel({ status, eliminated }: { status: RoundStatus; eliminated: boolean }) {
  if (status.kind === "live") return <span className="font-medium text-emerald-400">{status.label}</span>;
  if (status.kind === "upcoming") return <span>{status.label}</span>;
  if (status.kind === "final") return <span className={status.won ? "text-slate-400" : "text-red-400/80"}>{status.won ? "Won" : "Lost"}</span>;
  return eliminated ? <span className="text-red-400/80">Out</span> : <span>Bye</span>;
}
