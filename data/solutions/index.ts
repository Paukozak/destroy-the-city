// The intended solution of each day, and the solver's quality gates for it.
//
// DEV ONLY. The client and server bundles must never import this folder, or players could read
// the answers in the built code. `tools/bundle-guard.test.ts` and `npm run check-bundles`
// enforce that. Coordinates here are 0-based (row, col) like every Placement.

import type { Placement } from '../../src/shared/sim';
import type { Gates } from '../../tools/solver/solver';

export interface SolutionEntry {
  readonly solution: readonly Placement[];
  /** Overrides of the default gates for this day, each with the reason it is relaxed. */
  readonly gates?: Partial<Gates>;
}

export const SOLUTIONS: Readonly<Record<string, SolutionEntry>> = {
  // Day 1 is the "learn the controls" day: one Spark does most of the work and the other
  // tools are optional on purpose, so most gates are relaxed. It still needs a real fire.
  '001': {
    solution: [{ tool: 'spark', row: 3, col: 3 }],
    gates: {
      minToolsNeeded: 1,
      allToolsNecessary: false,
      maxWinRatio: 0.6,
      allowDirectSpark: true,
    },
  },
  // Half of the town has to burn, so a Spark in the big district lights a lot by itself; the
  // puzzle is protecting the two Tanks (Rain for the one in the block, Bulldozer for the one
  // in the corner), which is why a direct Spark is fine.
  '002': {
    solution: [
      { tool: 'rain', row: 1, col: 3 },
      { tool: 'bulldozer', row: 4, col: 7, orientation: 'v' },
      { tool: 'spark', row: 2, col: 6 },
    ],
    gates: { allowDirectSpark: true },
  },
  // The Tanks are the mission targets and the Spark may light the west Tank directly: the
  // puzzle is the Hospital, not the ignition.
  '003': {
    solution: [
      { tool: 'spark', row: 7, col: 4 },
      { tool: 'bulldozer', row: 2, col: 9, orientation: 'h' },
      { tool: 'wind', dir: 'E' },
    ],
    gates: { allowDirectSpark: true },
  },
  // The Depots are the mission targets, so the Spark may set the outer one off directly.
  '004': {
    solution: [
      { tool: 'rain', row: 4, col: 4 },
      { tool: 'meteor', row: 6, col: 5 },
      { tool: 'spark', row: 11, col: 3 },
    ],
    gates: { allowDirectSpark: true },
  },
  // Burning most of the town is the mission itself, so the Spark lights buildings directly.
  '005': {
    solution: [
      { tool: 'wind', dir: 'E' },
      { tool: 'meteor', row: 0, col: 1 },
      { tool: 'spark', row: 8, col: 1 },
    ],
    gates: { allowDirectSpark: true },
  },
};
