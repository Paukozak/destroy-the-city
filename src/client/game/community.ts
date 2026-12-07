// The community tab: how the heatmap is shaded and what the lines under it say.
// Pure functions, no React, so they are easy to test.

import { HEAT_TOOLS } from '../../shared/api';
import type { CommunityResponse, HeatTool } from '../../shared/api';
import type { Streak } from '../../shared/streak';

/** The heatmap toggle: every tool added together, or one tool. */
export type HeatChoice = 'all' | HeatTool;

/** Darkest step of the heatmap. Steps 1..HEAT_STEPS are drawn in pink, 0 is nothing. */
export const HEAT_STEPS = 4;

/** The counts to show for a choice: the sum of every tool, or one tool's own. */
export function heatCounts(
  community: CommunityResponse,
  choice: HeatChoice
): number[] {
  if (choice !== 'all') return [...community.heat[choice]];
  const total = new Array<number>(community.heat.spark.length).fill(0);
  for (const tool of HEAT_TOOLS) {
    community.heat[tool].forEach((n, i) => {
      total[i] = (total[i] ?? 0) + n;
    });
  }
  return total;
}

/**
 * A shade for every cell, 0 to HEAT_STEPS. A cell nobody used is 0; the most used cell is
 * HEAT_STEPS; any used cell gets at least step 1, so a lone pick is still visible.
 */
export function heatLevels(counts: readonly number[]): number[] {
  const max = Math.max(0, ...counts);
  return counts.map((n) =>
    n <= 0 || max === 0 ? 0 : Math.max(1, Math.ceil((HEAT_STEPS * n) / max))
  );
}

/** Which tools the toggle offers: "all" and the heat tools this day's loadout has. */
export function heatChoices(loadout: readonly string[]): HeatChoice[] {
  return ['all', ...HEAT_TOOLS.filter((tool) => loadout.includes(tool))];
}

export const HEAT_LABELS: Readonly<Record<HeatChoice, string>> = {
  all: 'ALL',
  spark: 'SPARK',
  meteor: 'METEOR',
  rain: 'RAIN',
  bulldozer: 'DOZER',
};

/** The one-line legend under the toggle. */
export const HEAT_LEGEND = 'PINK = WHERE PLAYERS PUT TOOLS';

/** What tapping a heat cell says: how many players' tools covered it, for the shown choice. */
export function heatCellLine(choice: HeatChoice, count: number): string {
  if (choice === 'all') {
    if (count <= 0) return 'NO TOOLS PLACED HERE';
    return `${count} ${count === 1 ? 'TOOL' : 'TOOLS'} PLACED HERE`;
  }
  const name = HEAT_LABELS[choice];
  if (count <= 0) return `NOBODY USED ${name} HERE`;
  return `${count} ${count === 1 ? 'PLAYER' : 'PLAYERS'} USED ${name} HERE`;
}

/** Whole percent of players who passed (0 when nobody has played). */
export function passRate(community: CommunityResponse): number {
  return community.players <= 0
    ? 0
    : Math.floor((100 * community.passed) / community.players);
}

/** The short lines under the heatmap. */
export function communityLines(community: CommunityResponse): string[] {
  return [
    `PLAYERS ${community.players}`,
    `PASS RATE ${passRate(community)} PERCENT`,
    `YOUR SCORE ${community.yourScore}`,
    community.beatPercent === null
      ? 'YOU ARE THE FIRST PLAYER'
      : `YOU BEAT ${community.beatPercent} PERCENT`,
  ];
}

/** The streak chip text, or null when there is nothing worth showing. */
export function streakChip(streak: Streak | null | undefined): string | null {
  if (streak === null || streak === undefined || streak.current <= 0) {
    return null;
  }
  return `STREAK ${streak.current} ${streak.current === 1 ? 'DAY' : 'DAYS'}`;
}

// ---- Share card ----

/** What the share card needs. No placements: only how the board ended. */
export interface ShareInput {
  readonly label: string; // "DAY 001: FIRST SPARK"
  readonly passed: boolean;
  readonly score: number;
  readonly streak: Streak | null | undefined;
  /** The board before the run, and after it (same length, row-major). */
  readonly start: readonly { readonly element: string }[];
  readonly end: readonly { readonly status: string }[];
  readonly size?: number;
}

const SQUARE = {
  destroyed: '\u{1F7E5}', // red: a building or tree that went down
  standing: '\u{1F7E9}', // green: one that survived
  water: '\u{1F7E6}',
  other: '\u{2B1B}', // street or empty ground
} as const;

/**
 * A text result card for sharing: the day, the verdict, the score, the streak and a small
 * grid of emoji marking which cells were destroyed. It shows how the board ended and nothing
 * about which tools went where.
 */
export function shareText(input: ShareInput): string {
  const size = input.size ?? 12;
  const lines = [
    `DESTROY THE CITY - ${input.label}`,
    `${input.passed ? 'MISSION COMPLETE' : 'MISSION FAILED'} - SCORE ${input.score}`,
  ];
  const chip = streakChip(input.streak);
  if (chip !== null) lines.push(chip);
  for (let r = 0; r < size; r++) {
    let row = '';
    for (let c = 0; c < size; c++) {
      const i = r * size + c;
      const element = input.start[i]?.element ?? 'empty';
      if (element === 'pond') row += SQUARE.water;
      else if (element === 'empty' || element === 'road') row += SQUARE.other;
      else if (input.end[i]?.status === 'destroyed') row += SQUARE.destroyed;
      else row += SQUARE.standing;
    }
    lines.push(row);
  }
  return lines.join('\n');
}

/**
 * Copies text. First the async Clipboard API; if the webview refuses it, the old way (select a
 * hidden field and execCommand). Resolves false when neither worked: the caller then shows
 * the text to select by hand.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard !== undefined) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Not allowed here: try the fallback.
  }
  try {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(field);
    return ok;
  } catch {
    return false;
  }
}
