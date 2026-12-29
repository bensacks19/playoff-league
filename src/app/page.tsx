import { Suspense } from "react";
import { LEAGUE } from "@/lib/standings";
import { Board } from "./board";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-100">{LEAGUE.name}</h1>
        <p className="mt-1 text-sm text-slate-400">
          {LEAGUE.season}–{String(LEAGUE.season + 1).slice(2)} NFL playoffs · total points through the Super Bowl
        </p>
        {LEAGUE.demo && (
          <p className="mt-3 rounded-lg border border-amber-800/50 bg-amber-950/30 px-3 py-2 text-xs text-amber-300">
            Demo: made-up rosters scored on last season&apos;s playoffs. Real rosters go in after the auction.
          </p>
        )}
      </header>
      <Suspense fallback={<p className="text-sm text-slate-500">Loading live scores…</p>}>
        <Board />
      </Suspense>
    </main>
  );
}
