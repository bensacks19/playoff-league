// Prints the standings the site would show. Usage: npx tsx scripts/print-board.mts
import { loadBoard } from "../src/lib/standings.ts";
const b = await loadBoard();
console.log(`current round ${b.currentRound}, games ${b.games.length}, live ${b.anyLive}`);
for (const t of b.teams) console.log(`${String(t.rank).padStart(2)}. ${t.team.name.padEnd(18)} ${t.total.toFixed(2).padStart(7)}  [${t.rounds.map((r) => r.toFixed(2)).join(", ")}]  left ${t.alive}/9`);
