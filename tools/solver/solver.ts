// Offline solver for a daily puzzle. NOT part of the game: it is never imported by the
// client or the server bundles. It searches every tool placement with the shared simulate().
//
// How it stays fast (and exact):
// - Tools are applied at tick 0 in a fixed order, so a run only depends on the board right
//   AFTER the tools (plus the wind). `setupBoard` gives that board. Two different placements
//   that lead to the same board (and wind) are the same run, so each distinct board is
//   simulated once and the answer is cached.
// - Placements with no effect (a Spark on a non-flammable cell, a Rain that wets nothing,
//   a Meteor or Bulldozer over nothing flammable) are folded into "tool not used".
// - Placements of the same tool with an identical effect (two Rain centers that wet the same
//   flammable cells) are one class. Each class remembers how many raw placements it stands
//   for, so the reported totals are the true totals, not the pruned ones.
// - "Wet" only matters on an intact flammable cell, so the board key ignores it elsewhere.

import {
  simulate,
  simulateStats,
  setupBoard,
  validatePlacements,
} from '../../src/shared/sim';
import {
  ELEMENTS,
  ELEMENT_RULES,
  TOOL_ORDER,
  parseMap,
} from '../../src/shared/sim';
import type {
  Day,
  Element,
  Mission,
  Placement,
  ToolKind,
} from '../../src/shared/sim';

// ---- Gates ----------------------------------------------------------------------------

/** Quality gates for one day. Every field has a strict default, a day can relax it. */
export interface Gates {
  /** At least this many winning combinations. */
  readonly minWins: number;
  /** The smallest winning solution must use at least this many tools. */
  readonly minToolsNeeded: number;
  /** Every tool in the loadout must be necessary: no win exists without it. */
  readonly allToolsNecessary: boolean;
  /** Winning combinations / all combinations, at most this (0..1). */
  readonly maxWinRatio: number;
  /** Allow a win where the Spark lights a mission target directly. */
  readonly allowDirectSpark: boolean;
}

export const DEFAULT_GATES: Gates = {
  minWins: 1,
  minToolsNeeded: 2,
  allToolsNecessary: true,
  maxWinRatio: 0.02,
  allowDirectSpark: false,
};

// ---- Placements, classes --------------------------------------------------------------

const GRID = 12;

/** Every placement the rules accept for one tool, in a fixed order (row-major, then h, v). */
export function rawPlacements(day: Day, tool: ToolKind): Placement[] {
  const out: Placement[] = [];
  if (tool === 'wind') {
    for (const dir of ['N', 'E', 'S', 'W'] as const) {
      out.push({ tool: 'wind', dir });
    }
    return out;
  }
  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < GRID; col++) {
      if (tool === 'bulldozer') {
        for (const orientation of ['h', 'v'] as const) {
          out.push({ tool, row, col, orientation });
        }
      } else {
        out.push({ tool, row, col } as Placement);
      }
    }
  }
  // The rules decide what is valid (a Dozer line that falls off the board is not, a Meteor is clipped like Rain).
  return out.filter((p) => validatePlacements(day, [p]).length === 0);
}

/** One tool option: a placement (or null = unused) standing for `weight` raw placements. */
export interface ToolClass {
  readonly placement: Placement | null;
  readonly weight: number;
}

const ELEMENT_INDEX: Readonly<Record<string, number>> = Object.fromEntries(
  ELEMENTS.map((e, i) => [e, i])
);
const STATUS_INDEX = { intact: 0, burning: 1, destroyed: 2 } as const;

/** One number per cell: what can still change the run. Wet only counts on intact flammable cells. */
function cellCodes(
  cells: readonly {
    element: Element;
    status: 'intact' | 'burning' | 'destroyed';
    wet: boolean;
    burnLeft: number;
  }[]
): number[] {
  return cells.map((c) => {
    const wet =
      c.wet && c.status === 'intact' && ELEMENT_RULES[c.element].flammable
        ? 1
        : 0;
    return (
      (((ELEMENT_INDEX[c.element] ?? 0) * 3 + STATUS_INDEX[c.status]) * 4 +
        c.burnLeft) *
        2 +
      wet
    );
  });
}

/** A 53-bit hash of the board after the tools plus the wind. */
function boardKey(codes: readonly number[], winds: readonly string[]): number {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (const code of codes) {
    h1 = Math.imul(h1 ^ code, 0x01000193);
    h2 = Math.imul(h2 + code + 0x9e3779b9, 0x85ebca6b);
    h2 ^= h2 >>> 13;
  }
  for (const w of winds) {
    h1 = Math.imul(h1 ^ w.charCodeAt(0), 0x01000193);
    h2 = Math.imul(h2 + w.charCodeAt(0) * 7919, 0x85ebca6b);
  }
  return (h1 >>> 0) * 2097152 + ((h2 >>> 0) & 0x1fffff);
}

/**
 * Groups every placement of `tool` by its effect on the starting map. The first class is
 * always "unused", which also absorbs every placement with no effect at all.
 */
export function toolClasses(
  day: Day,
  start: readonly Element[],
  tool: ToolKind
): { classes: ToolClass[]; raw: number } {
  const raw = rawPlacements(day, tool);
  const base = cellCodes(setupBoard(start, []).cells);
  const bySig = new Map<string, { placement: Placement; weight: number }>();
  let noops = 0;
  for (const p of raw) {
    const board = setupBoard(start, [p]);
    const codes = cellCodes(board.cells);
    const diff: string[] = [];
    codes.forEach((c, i) => {
      if (c !== base[i]) diff.push(`${i}:${c}`);
    });
    const sig =
      tool === 'wind' ? `wind${board.winds.join('')}` : diff.join(',');
    if (sig === '') {
      noops++;
      continue;
    }
    const known = bySig.get(sig);
    if (known) known.weight++;
    else bySig.set(sig, { placement: p, weight: 1 });
  }
  return {
    classes: [{ placement: null, weight: 1 + noops }, ...[...bySig.values()]],
    raw: raw.length,
  };
}

// ---- Missions ---------------------------------------------------------------------------

/** True if a Spark lighting this element is lighting something the mission asks to destroy. */
export function isMissionTarget(mission: Mission, element: Element): boolean {
  switch (mission.type) {
    case 'destroyCount':
    case 'destroyAll':
      return element === mission.element;
    case 'destroyAndSurvive':
      return element === mission.destroy;
    case 'destroyCountAndSurvive':
      return element === mission.element;
    case 'destroyPercent':
      return ELEMENT_RULES[element].building;
    case 'destroyPercentAndSurvive':
      return ELEMENT_RULES[element].building && element !== mission.survive;
  }
}

// ---- The search -------------------------------------------------------------------------

export interface Family {
  /** e.g. "spark r7 c4 + wind E" (1-indexed), the fire source and the wind. */
  readonly key: string;
  /** Raw winning placements in the family. */
  readonly wins: number;
}

export interface ToolReport {
  readonly tool: ToolKind;
  /** Winning raw combinations that do not use this tool. 0 means it is necessary. */
  readonly winsWithout: number;
  readonly necessary: boolean;
}

export interface DayReport {
  readonly id: string;
  readonly loadout: readonly ToolKind[];
  /** Every combination the rules allow, each tool used once or not at all. */
  readonly rawCombinations: number;
  /** Combinations actually enumerated after folding no-ops and equal effects. */
  readonly searchedCombinations: number;
  /** Distinct boards (after the tools) that were simulated. */
  readonly distinctStates: number;
  /** Raw winning combinations. */
  readonly wins: number;
  readonly winningStates: number;
  readonly winRatio: number;
  /** The fewest tools any winning solution uses (null if nothing wins). */
  readonly minToolsInWin: number | null;
  readonly tools: readonly ToolReport[];
  /** Raw wins where the Spark lights a mission target on its own cell. */
  readonly directSparkWins: number;
  readonly families: readonly Family[];
  /** First winning solution in search order, for a quick look. */
  readonly sample: readonly Placement[] | null;
  readonly runtimeMs: number;
}

const coord = (row: number, col: number): string => `r${row + 1} c${col + 1}`;

function familyKey(placements: readonly Placement[]): string {
  const parts: string[] = [];
  for (const p of placements) {
    if (p.tool === 'spark' || p.tool === 'meteor') {
      parts.push(`${p.tool} ${coord(p.row, p.col)}`);
    }
  }
  for (const p of placements)
    if (p.tool === 'wind') parts.push(`wind ${p.dir}`);
  return parts.length > 0 ? parts.join(' + ') : 'no fire source';
}

/** Everything about a day the search needs, worked out once. */
export interface Prepared {
  readonly day: Day;
  readonly start: readonly Element[];
  /** The loadout in the order the tools are applied. */
  readonly tools: readonly ToolKind[];
  readonly perTool: readonly { classes: ToolClass[]; raw: number }[];
  readonly rawCombinations: number;
  readonly searchedCombinations: number;
}

export function prepareDay(day: Day): Prepared {
  const parsed = parseMap(day.map);
  if (!('elements' in parsed)) throw new Error(parsed.errors.join('; '));
  const start = parsed.elements;
  if (new Set(day.loadout).size !== day.loadout.length) {
    throw new Error('the solver expects distinct tools in the loadout');
  }
  // The loadout in the order the tools are applied, so a combination is always listed the same way.
  const tools = [...day.loadout].sort(
    (a, b) => TOOL_ORDER.indexOf(a) - TOOL_ORDER.indexOf(b)
  );
  const perTool = tools.map((tool) => toolClasses(day, start, tool));
  return {
    day,
    start,
    tools,
    perTool,
    rawCombinations: perTool.reduce((n, t) => n * (t.raw + 1), 1),
    searchedCombinations: perTool.reduce((n, t) => n * t.classes.length, 1),
  };
}

/** What one slice of the search found. Slices are merged into a DayReport. */
export interface SliceResult {
  readonly wins: number;
  readonly directSparkWins: number;
  readonly minTools: number | null;
  readonly winsWithout: readonly [ToolKind, number][];
  readonly families: readonly [string, number][];
  /** The first winning solution of this slice and the class index it was found under. */
  readonly sample: {
    readonly at: number;
    readonly placements: Placement[];
  } | null;
  /** Every distinct board key this slice simulated, and whether it won (1) or not (0). */
  readonly keys: Float64Array;
  readonly keyWins: Uint8Array;
}

/**
 * Searches the combinations whose FIRST tool class has an index with (index % sliceCount ===
 * slice). Slices never overlap, so they can run in parallel and be merged.
 */
export function solveSlice(
  prep: Prepared,
  slice: number,
  sliceCount: number
): SliceResult {
  const { day, start, tools, perTool } = prep;
  const cache = new Map<number, boolean>();
  const winsWithout = new Map<ToolKind, number>(tools.map((t) => [t, 0]));
  const families = new Map<string, number>();
  let wins = 0;
  let directSparkWins = 0;
  let minTools: number | null = null;
  let sample: { at: number; placements: Placement[] } | null = null;
  let firstIndex = 0;

  const chosen: (Placement | null)[] = [];
  const visit = (weight: number): void => {
    const placements = chosen.filter((p): p is Placement => p !== null);
    const board = setupBoard(start, placements);
    // Spark guard: a combination whose Spark has nothing to light is not a legal plan.
    if (board.deadSparks.length > 0) return;
    const key = boardKey(cellCodes(board.cells), board.winds);
    let win = cache.get(key);
    if (win === undefined) {
      win = simulateStats(day, start, placements).mission.passed;
      cache.set(key, win);
    }
    if (!win) return;
    wins += weight;
    sample ??= { at: firstIndex, placements };
    if (minTools === null || placements.length < minTools) {
      minTools = placements.length;
    }
    for (let i = 0; i < tools.length; i++) {
      if (chosen[i] === null) {
        const t = tools[i] as ToolKind;
        winsWithout.set(t, (winsWithout.get(t) ?? 0) + weight);
      }
    }
    const fam = familyKey(placements);
    families.set(fam, (families.get(fam) ?? 0) + weight);
    for (const p of placements) {
      if (
        p.tool === 'spark' &&
        isMissionTarget(day.mission, start[p.row * GRID + p.col] as Element)
      ) {
        directSparkWins += weight;
        break;
      }
    }
  };

  const recurse = (depth: number, weight: number): void => {
    if (depth === tools.length) {
      visit(weight);
      return;
    }
    const classes = (perTool[depth] as (typeof perTool)[number]).classes;
    classes.forEach((cls, index) => {
      if (depth === 0) {
        if (index % sliceCount !== slice) return;
        firstIndex = index;
      }
      chosen[depth] = cls.placement;
      recurse(depth + 1, weight * cls.weight);
    });
    chosen.length = depth;
  };
  recurse(0, 1);

  const keys = new Float64Array(cache.size);
  const keyWins = new Uint8Array(cache.size);
  let n = 0;
  for (const [key, win] of cache) {
    keys[n] = key;
    keyWins[n] = win ? 1 : 0;
    n++;
  }
  return {
    wins,
    directSparkWins,
    minTools,
    winsWithout: [...winsWithout.entries()],
    families: [...families.entries()],
    sample,
    keys,
    keyWins,
  };
}

/** Joins the slices into the report. The result does not depend on how the work was split. */
export function mergeSlices(
  prep: Prepared,
  slices: readonly SliceResult[],
  runtimeMs: number
): DayReport {
  const { day, tools } = prep;
  let wins = 0;
  let directSparkWins = 0;
  let minTools: number | null = null;
  let sample: { at: number; placements: Placement[] } | null = null;
  const winsWithout = new Map<ToolKind, number>(tools.map((t) => [t, 0]));
  const families = new Map<string, number>();
  const states = new Map<number, number>();
  for (const sl of slices) {
    wins += sl.wins;
    directSparkWins += sl.directSparkWins;
    if (sl.minTools !== null && (minTools === null || sl.minTools < minTools)) {
      minTools = sl.minTools;
    }
    if (sl.sample && (sample === null || sl.sample.at < sample.at)) {
      sample = sl.sample;
    }
    for (const [t, n] of sl.winsWithout) {
      winsWithout.set(t, (winsWithout.get(t) ?? 0) + n);
    }
    for (const [k, n] of sl.families)
      families.set(k, (families.get(k) ?? 0) + n);
    sl.keys.forEach((key, i) => states.set(key, sl.keyWins[i] as number));
  }
  let winningStates = 0;
  for (const w of states.values()) winningStates += w;

  return {
    id: day.id,
    loadout: day.loadout,
    rawCombinations: prep.rawCombinations,
    searchedCombinations: prep.searchedCombinations,
    distinctStates: states.size,
    wins,
    winningStates,
    winRatio: wins / prep.rawCombinations,
    minToolsInWin: minTools,
    tools: [...day.loadout].map((tool) => ({
      tool,
      winsWithout: winsWithout.get(tool) ?? 0,
      necessary: (winsWithout.get(tool) ?? 0) === 0 && wins > 0,
    })),
    directSparkWins,
    families: [...families.entries()]
      .map(([key, w]) => ({ key, wins: w }))
      .sort((a, b) => b.wins - a.wins || (a.key < b.key ? -1 : 1)),
    sample: (sample as { placements: Placement[] } | null)?.placements ?? null,
    runtimeMs,
  };
}

/** The whole search on one thread. See parallel.ts for the multi-core version. */
export function solveDay(day: Day): DayReport {
  const t0 = Date.now();
  const prep = prepareDay(day);
  return mergeSlices(prep, [solveSlice(prep, 0, 1)], Date.now() - t0);
}

// ---- Gates and report -------------------------------------------------------------------

/** What is wrong with a day, as readable lines. Empty means every gate holds. */
export function checkGates(
  report: DayReport,
  gates: Partial<Gates> = {}
): string[] {
  const g = { ...DEFAULT_GATES, ...gates };
  const problems: string[] = [];
  if (report.wins < g.minWins) {
    problems.push(
      `only ${report.wins} winning combinations, need ${g.minWins}`
    );
  }
  if (report.wins > 0) {
    if ((report.minToolsInWin ?? 0) < g.minToolsNeeded) {
      problems.push(
        `a win exists with ${report.minToolsInWin} tool(s), need at least ${g.minToolsNeeded}`
      );
    }
    if (g.allToolsNecessary) {
      for (const t of report.tools) {
        if (!t.necessary) {
          problems.push(
            `${t.tool} is not necessary: ${t.winsWithout} wins do not use it`
          );
        }
      }
    }
    if (report.winRatio > g.maxWinRatio) {
      problems.push(
        `win ratio ${pct(report.winRatio)} is above the maximum ${pct(g.maxWinRatio)}`
      );
    }
    if (!g.allowDirectSpark && report.directSparkWins > 0) {
      problems.push(
        `${report.directSparkWins} wins light a mission target directly with the Spark`
      );
    }
  }
  return problems;
}

const pct = (x: number): string => `${(x * 100).toFixed(4)}%`;

/** The deterministic part of the report: the same input always gives the same text. */
export function formatReport(
  report: DayReport,
  gates: Partial<Gates> = {},
  maxFamilies = 12
): string {
  const lines = [
    `DAY ${report.id}  loadout: ${report.loadout.join(', ')}`,
    `  combinations (raw):      ${report.rawCombinations}`,
    `  combinations (searched): ${report.searchedCombinations}`,
    `  distinct states:         ${report.distinctStates}`,
    `  winning combinations:    ${report.wins}  (${pct(report.winRatio)})`,
    `  winning states:          ${report.winningStates}`,
    `  fewest tools in a win:   ${report.minToolsInWin ?? '-'}`,
    `  direct spark wins:       ${report.directSparkWins}`,
    `  tools:`,
    ...report.tools.map(
      (t) =>
        `    ${t.tool.padEnd(10)} ${t.necessary ? 'NECESSARY' : 'optional '}  wins without it: ${t.winsWithout}`
    ),
    `  families (${report.families.length}):`,
    ...report.families
      .slice(0, maxFamilies)
      .map((f) => `    ${String(f.wins).padStart(8)}  ${f.key}`),
  ];
  if (report.families.length > maxFamilies) {
    lines.push(`    ... ${report.families.length - maxFamilies} more`);
  }
  const problems = checkGates(report, gates);
  lines.push(
    problems.length === 0
      ? '  gates: PASS'
      : ['  gates: FAIL', ...problems.map((p) => `    - ${p}`)].join('\n')
  );
  return lines.join('\n');
}

// ---- Self check -------------------------------------------------------------------------

/**
 * Re-runs `samples` random combinations through the plain simulate() and compares them with
 * what the cache said for their board. Proves the board key and the folding are exact. A
 * small fixed generator keeps it deterministic. Returns the number of disagreements.
 */
export function verifySample(day: Day, samples: number): number {
  const parsed = parseMap(day.map);
  if (!('elements' in parsed)) throw new Error(parsed.errors.join('; '));
  const start = parsed.elements;
  const tools = [...day.loadout];
  const raws = tools.map((t) => rawPlacements(day, t));
  let seed = 123456789;
  const next = (n: number): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return seed % n;
  };
  const cache = new Map<number, boolean>();
  let bad = 0;
  for (let i = 0; i < samples; i++) {
    const placements: Placement[] = [];
    tools.forEach((_, t) => {
      const list = raws[t] as Placement[];
      const pick = next(list.length + 1);
      if (pick < list.length) placements.push(list[pick] as Placement);
    });
    const board = setupBoard(start, placements);
    const key = boardKey(cellCodes(board.cells), board.winds);
    const out = simulate(day, placements);
    const win = out.ok && out.stats.mission.passed;
    const known = cache.get(key);
    if (known === undefined) cache.set(key, win);
    else if (known !== win) bad++;
  }
  return bad;
}
