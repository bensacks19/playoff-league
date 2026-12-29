// League scoring, applied to Sleeper's raw per-game stat lines.
//
// Sleeper stat objects are sparse: a missing key means the event didn't happen,
// so every read defaults to 0. Field names were checked against the 2025
// postseason (api.sleeper.app/v1/stats/nfl/post/2025/{1-4}).

export type RawStats = Record<string, number | undefined>;

const n = (s: RawStats, k: string) => s[k] ?? 0;

/** QB / RB / WR / TE: The Rook's scoring with half a point per reception, plus return TDs. */
export function offensePoints(s: RawStats): number {
  return (
    n(s, "pass_yd") * 0.04 +
    n(s, "pass_td") * 5 +
    n(s, "pass_int") * -2 +
    n(s, "pass_2pt") * 2 +
    n(s, "rush_yd") * 0.1 +
    n(s, "rush_td") * 6 +
    n(s, "rush_2pt") * 2 +
    n(s, "rec") * 0.5 +
    n(s, "rec_yd") * 0.1 +
    n(s, "rec_td") * 6 +
    n(s, "rec_2pt") * 2 +
    n(s, "fum_lost") * -2 +
    // Kick and punt return TDs. Sleeper files them under st_td on the player's
    // line (there is no ret_td); the defense also gets its def_st_td for them.
    n(s, "st_td") * 6
  );
}

/**
 * Kicker: 1 per extra point; a made field goal is worth 0.1 x its distance with
 * a floor of 3.0. Scored from each kick's exact length (ESPN play-by-play) when
 * given; otherwise from Sleeper's summed yardage. Misses never cost points.
 */
export function kickerPoints(s: RawStats, fieldGoals?: number[] | null): number {
  if (fieldGoals) return n(s, "xpm") + fieldGoals.reduce((sum, d) => sum + fieldGoalPoints(d), 0);
  return n(s, "xpm") + n(s, "fgm") * 3 + yardsPast30(s) * 0.1;
}

/** One made field goal: 0.1 x its length, never less than 3.0. */
export function fieldGoalPoints(distance: number): number {
  return Math.max(3, distance * 0.1);
}

/**
 * Yards past 30 summed over made field goals. Sleeper's `fgm_yds_over_30` can
 * drop a kick (2025 NFC title game: Mevis made 44 and 50, Sleeper said 20, not
 * 34) while `fgm_yds` stays right. Total yards minus 30 per make can only
 * undercount (a kick under 30 subtracts), so the larger of the two is never
 * too high and catches the dropped kick.
 */
export function yardsPast30(s: RawStats): number {
  return Math.max(n(s, "fgm_yds_over_30"), n(s, "fgm_yds") - 30 * n(s, "fgm"));
}

/** Points-allowed scale from the rules sheet, indexed by points allowed 0–37; 38+ is -4. */
const PA_SCALE = [
  10, 10, 9, 9, 8, 8, 7, 7, 6, 6, 5, 5, 4, 4, 4, 3, 3, 3, 2, // 0–18
  2, 2, 1, 1, 1, 0, 0, 0, 0, 0, -1, -1, -1, -2, -2, -2, -3, -3, -3, // 19–37
];

export function pointsAllowedScore(allowed: number): number {
  if (allowed < 0) return PA_SCALE[0];
  return allowed >= PA_SCALE.length ? -4 : PA_SCALE[Math.floor(allowed)];
}

/**
 * Team defense. Points allowed is Sleeper's `pts_allow` as-is (it already drops
 * the 6 for touchdowns the other team's defense scores). Every defensive and
 * special-teams touchdown counts.
 */
export function defensePoints(s: RawStats): number {
  return (
    n(s, "sack") * 1 +
    n(s, "int") * 2 +
    // Fumble recoveries on defense and on special teams (muffed punts/kicks),
    // which Sleeper keeps in a separate def_st_fum_rec.
    (n(s, "fum_rec") + n(s, "def_st_fum_rec")) * 2 +
    n(s, "safe") * 2 +
    n(s, "blk_kick") * 2 +
    n(s, "def_td") * 6 +
    n(s, "def_st_td") * 6 +
    pointsAllowedScore(n(s, "pts_allow"))
  );
}

export type Position = "QB" | "RB" | "WR" | "TE" | "K" | "DEF";

/** `fieldGoals`: exact made-FG lengths from ESPN, when available (kickers only). */
export function playerPoints(position: Position, s: RawStats | undefined, fieldGoals?: number[] | null): number {
  if (!s && !fieldGoals?.length) return 0;
  s ??= {};
  const pts = position === "K" ? kickerPoints(s, fieldGoals) : position === "DEF" ? defensePoints(s) : offensePoints(s);
  return Math.round(pts * 100) / 100;
}
