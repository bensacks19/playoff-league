import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ROUNDS } from "@/lib/nfl";
import type { RawStats } from "@/lib/scoring";
import { LEAGUE, loadBoard, type PlayerLine } from "@/lib/standings";
import { AutoRefresh } from "../../auto-refresh";

export function generateStaticParams() {
  return LEAGUE.teams.map((t) => ({ id: t.id }));
}

export default function TeamPage({ params, searchParams }: PageProps<"/team/[id]">) {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <Link href="/" className="text-xs text-slate-500 hover:text-indigo-300">← Standings</Link>
      <Suspense fallback={<p className="text-sm text-slate-500">Loading live stats…</p>}>
        <TeamStats params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

type View = number | "total";

async function TeamStats({
  params,
  searchParams,
}: {
  params: PageProps<"/team/[id]">["params"];
  searchParams: PageProps<"/team/[id]">["searchParams"];
}) {
  const { id } = await params;
  const { round } = await searchParams;
  if (!LEAGUE.teams.some((t) => t.id === id)) notFound();

  const board = await loadBoard();
  const line = board.teams.find((t) => t.team.id === id)!;
  const view: View = ROUNDS.some((r) => String(r.round) === round) ? Number(round) : "total";
  const viewPoints = view === "total" ? line.total : line.rounds[view - 1];

  const groups: Array<{ title: string; cols: Col[]; players: PlayerLine[] }> = [
    { title: "Quarterback", cols: QB_COLS, players: line.players.filter((p) => p.position === "QB") },
    { title: "Running backs, receivers & tight ends", cols: SKILL_COLS, players: line.players.filter((p) => ["RB", "WR", "TE"].includes(p.position)) },
    { title: "Kicker", cols: K_COLS, players: line.players.filter((p) => p.position === "K") },
    { title: "Defense / special teams", cols: DEF_COLS, players: line.players.filter((p) => p.position === "DEF") },
  ];

  return (
    <div className="space-y-6">
      {board.anyLive && <AutoRefresh seconds={30} />}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-100">{line.team.name}</h1>
          <p className="mt-1 text-sm text-slate-400">
            {ordinal(line.rank)} place · {line.alive}/{line.players.length} players left ·{" "}
            <span className="text-amber-300">${line.dollarsLeft}</span> of ${line.spent} left
          </p>
        </div>
        <div className="text-right">
          <div className="text-3xl font-bold tabular-nums text-white">{viewPoints.toFixed(2)}</div>
          <div className="text-xs text-slate-500">{view === "total" ? "Total points" : `${ROUNDS[view - 1].name} points`}</div>
        </div>
      </header>

      {/* Round picker */}
      <nav className="flex flex-wrap gap-1.5">
        {[...ROUNDS.map((r) => ({ key: r.round as View, label: r.name, pts: line.rounds[r.round - 1] })), { key: "total" as View, label: "Total", pts: line.total }].map((o) => {
          const active = o.key === view;
          return (
            <Link
              key={String(o.key)}
              href={o.key === "total" ? `/team/${id}` : `/team/${id}?round=${o.key}`}
              scroll={false}
              className={`rounded-lg border px-3 py-1.5 text-xs transition ${active ? "border-indigo-500 bg-indigo-600 text-white" : "border-slate-800 bg-slate-900/40 text-slate-400 hover:border-slate-700 hover:text-slate-200"}`}
            >
              {o.label} <span className={`ml-1 tabular-nums ${active ? "text-indigo-100" : "text-slate-500"}`}>{o.pts.toFixed(2)}</span>
            </Link>
          );
        })}
      </nav>

      {groups.map((g) =>
        g.players.length ? <StatTable key={g.title} title={g.title} cols={g.cols} players={g.players} view={view} /> : null
      )}

      {line.team.dropped?.length ? (
        <p className="text-xs text-slate-500">
          Dropped before the playoffs: {line.team.dropped.map((d) => `${d.name} ($${d.price})`).join(", ")}
        </p>
      ) : null}
    </div>
  );
}

// ---------- stat columns ----------

/** `fgs`: a kicker's made field goal lengths for the view (ESPN), null if unknown. */
type Col = { label: string; title?: string; value: (s: RawStats, fgs: number[] | null) => string };

const v = (s: RawStats, k: string) => s[k] ?? 0;
const num = (k: string) => (s: RawStats) => String(v(s, k));
const pair = (a: string, b: string) => (s: RawStats) => `${v(s, a)}/${v(s, b)}`;
const twoPt = (s: RawStats) => String(v(s, "pass_2pt") + v(s, "rush_2pt") + v(s, "rec_2pt"));

const QB_COLS: Col[] = [
  { label: "Cmp/Att", value: pair("pass_cmp", "pass_att") },
  { label: "Pass Yds", value: num("pass_yd") },
  { label: "Pass TD", value: num("pass_td") },
  { label: "INT", value: num("pass_int") },
  { label: "Rush", title: "Rushing attempts", value: num("rush_att") },
  { label: "Rush Yds", value: num("rush_yd") },
  { label: "Rush TD", value: num("rush_td") },
  { label: "2PT", value: twoPt },
  { label: "Fum Lost", value: num("fum_lost") },
];

const SKILL_COLS: Col[] = [
  { label: "Rush", title: "Rushing attempts", value: num("rush_att") },
  { label: "Rush Yds", value: num("rush_yd") },
  { label: "Rush TD", value: num("rush_td") },
  { label: "Rec/Tgt", value: pair("rec", "rec_tgt") },
  { label: "Rec Yds", value: num("rec_yd") },
  { label: "Rec TD", value: num("rec_td") },
  { label: "Ret TD", title: "Kick/punt return touchdowns", value: num("st_td") },
  { label: "2PT", value: twoPt },
  { label: "Fum Lost", value: num("fum_lost") },
];

const K_COLS: Col[] = [
  { label: "FG", title: "Made/attempted", value: pair("fgm", "fga") },
  { label: "Made FGs (yds)", title: "Each make is worth 0.1 x its length, minimum 3.0", value: (_s, fgs) => (fgs ? (fgs.length ? fgs.join(", ") : "—") : "n/a") },
  { label: "XP", title: "Made/attempted", value: pair("xpm", "xpa") },
];

const DEF_COLS: Col[] = [
  { label: "Pts Allowed", value: num("pts_allow") },
  { label: "Sacks", value: num("sack") },
  { label: "INT", value: num("int") },
  { label: "Fum Rec", title: "Includes special-teams recoveries (muffed punts/kicks)", value: (s) => String(v(s, "fum_rec") + v(s, "def_st_fum_rec")) },
  { label: "Def TD", value: num("def_td") },
  { label: "ST TD", value: num("def_st_td") },
  { label: "Safety", value: num("safe") },
  { label: "Blk Kick", value: num("blk_kick") },
];

/** Adds stat lines together for the Total view (longest FG is a max, not a sum). */
function sumStats(lines: Array<RawStats | null>): RawStats | null {
  const present = lines.filter((l): l is RawStats => l != null);
  if (!present.length) return null;
  const out: RawStats = {};
  for (const l of present) {
    for (const [k, x] of Object.entries(l)) {
      if (typeof x !== "number") continue;
      out[k] = k === "fgm_lng" ? Math.max(out[k] ?? 0, x) : (out[k] ?? 0) + x;
    }
  }
  // Rates make no sense summed; none are displayed, but keep sums honest.
  for (const k of Object.keys(out)) if (/_pct$|_ypa$|_ypr$|_ypt$|^pos_rank/.test(k)) delete out[k];
  return out;
}

function StatTable({ title, cols, players, view }: { title: string; cols: Col[]; players: PlayerLine[]; view: View }) {
  const th = "border-b border-slate-800 px-2 py-2 text-right text-[11px] font-medium text-slate-500 whitespace-nowrap";
  const td = "border-b border-slate-800/60 px-2 py-2 text-right text-xs tabular-nums";
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</h2>
      <div className="overflow-x-auto rounded-xl border border-slate-800">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="bg-slate-900">
              <th className="sticky left-0 z-10 border-b border-slate-800 bg-slate-900 px-3 py-2 text-left text-[11px] font-medium text-slate-500">Player</th>
              <th className={th}>$</th>
              {cols.map((c) => (
                <th key={c.label} className={th} title={c.title}>{c.label}</th>
              ))}
              <th className={th}>Pts</th>
            </tr>
          </thead>
          <tbody>
            {players.map((p) => {
              const r = view === "total" ? null : p.rounds[view - 1];
              const stats = r ? r.stats : sumStats(p.rounds.map((x) => x.stats));
              const fgs = r
                ? r.fieldGoals
                : p.rounds.some((x) => x.fieldGoals)
                  ? p.rounds.flatMap((x) => x.fieldGoals ?? [])
                  : null;
              const points = r ? r.points : p.total;
              const played = r ? r.status.kind === "live" || r.status.kind === "final" : p.rounds.some((x) => x.status.kind === "live" || x.status.kind === "final");
              const live = r ? r.status.kind === "live" : p.live;
              return (
                <tr key={p.id} className={live ? "bg-emerald-950/25" : p.eliminated && view === "total" ? "opacity-60" : ""}>
                  <td className={`sticky left-0 z-10 border-b border-slate-800/60 px-3 py-2 ${live ? "bg-emerald-950" : "bg-slate-950"}`}>
                    <div className="whitespace-nowrap font-medium text-slate-100">
                      {p.name} <span className="text-[10px] font-normal text-slate-500">{p.position} · {p.nflTeam}</span>
                    </div>
                    <div className="mt-0.5 whitespace-nowrap text-[10px]">{statusText(p, view)}</div>
                  </td>
                  <td className={`${td} text-amber-300/90`}>${p.price}</td>
                  {cols.map((c) => (
                    <td key={c.label} className={`${td} ${played && stats ? "text-slate-300" : "text-slate-700"}`}>
                      {played && stats ? c.value(stats, fgs) : "—"}
                    </td>
                  ))}
                  <td className={`${td} font-semibold ${live ? "text-emerald-300" : played ? "text-white" : "text-slate-700"}`}>
                    {played ? points.toFixed(2) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function statusText(p: PlayerLine, view: View) {
  if (view === "total") {
    if (p.live) {
      const r = p.rounds.find((x) => x.status.kind === "live")!;
      return <span className="font-medium text-emerald-400">Playing {r.opponent} · {"label" in r.status ? r.status.label : ""}</span>;
    }
    return p.eliminated ? <span className="text-red-400/80">Eliminated</span> : <span className="text-slate-500">Still alive</span>;
  }
  const r = p.rounds[view - 1];
  switch (r.status.kind) {
    case "live":
      return <span className="font-medium text-emerald-400">{r.opponent} · {r.status.label}</span>;
    case "upcoming":
      return <span className="text-slate-500">{r.opponent} · {r.status.label}</span>;
    case "final":
      return (
        <span className={r.status.won ? "text-slate-400" : "text-red-400/80"}>
          {r.opponent} · {r.status.won ? "W" : "L"} · {r.status.label}
        </span>
      );
    default: {
      const lostEarlier = p.rounds.some((x) => x.round < r.round && x.status.kind === "final" && !x.status.won);
      return <span className="text-slate-600">{lostEarlier ? "Eliminated" : "Bye / not playing"}</span>;
    }
  }
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
