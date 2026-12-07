// Fast tests for the offline solver. The full exhaustive search of every day is NOT here: it
// takes minutes and lives in `npm run validate-days`. These use a tiny day and Day 003 (0.3 s).

import { describe, expect, it } from 'vitest';
import { DAYS } from '../../src/shared/days';
import { simulate } from '../../src/shared/sim';
import type { Day, Placement } from '../../src/shared/sim';
import {
  checkGates,
  mergeSlices,
  prepareDay,
  rawPlacements,
  solveDay,
  solveSlice,
  verifySample,
} from './solver';

/** A small town with a road in the middle: the Spark needs the Wind to cross it. */
const TINY: Day = {
  id: 'tiny',
  map: [
    '............',
    '.tt..=......',
    '.tht.=..hk..',
    '.tt..=..tt..',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
  ],
  // Two tools only on purpose: the solver does not need three, and 725 combinations are
  // cheap enough to check one by one against simulate().
  loadout: ['spark', 'wind'],
  mission: { type: 'destroyAll', element: 'tank' },
};

function bruteForce(day: Day) {
  const sparks = rawPlacements(day, 'spark');
  const winds = rawPlacements(day, 'wind');
  let wins = 0;
  let withoutSpark = 0;
  let withoutWind = 0;
  let fewest: number | null = null;
  for (const s of [null, ...sparks]) {
    for (const w of [null, ...winds]) {
      const placements: Placement[] = [];
      if (s) placements.push(s);
      if (w) placements.push(w);
      const out = simulate(day, placements);
      if (!out.ok || !out.stats.mission.passed) continue;
      wins++;
      if (!s) withoutSpark++;
      if (!w) withoutWind++;
      fewest = Math.min(fewest ?? 9, placements.length);
    }
  }
  return { wins, withoutSpark, withoutWind, fewest };
}

describe('the solver on a tiny day', () => {
  const brute = bruteForce(TINY);
  const report = solveDay(TINY);

  it('has something to find', () => {
    expect(brute.wins).toBeGreaterThan(0);
  });

  it('counts exactly the wins that a plain loop over simulate() finds', () => {
    expect(report.rawCombinations).toBe(145 * 5);
    expect(report.wins).toBe(brute.wins);
    expect(report.minToolsInWin).toBe(brute.fewest);
    const winsWithout = Object.fromEntries(
      report.tools.map((t) => [t.tool, t.winsWithout])
    );
    expect(winsWithout).toEqual({
      spark: brute.withoutSpark,
      wind: brute.withoutWind,
    });
  });

  it('is deterministic: the same day gives the same report', () => {
    const again = solveDay(TINY);
    expect({ ...again, runtimeMs: 0 }).toEqual({ ...report, runtimeMs: 0 });
  });

  it('gives the same report however the work is split between workers', () => {
    const prep = prepareDay(TINY);
    for (const parts of [2, 3, 7]) {
      const slices = Array.from({ length: parts }, (_, i) =>
        solveSlice(prep, i, parts)
      );
      const merged = mergeSlices(prep, slices, 0);
      expect(merged).toEqual({ ...report, runtimeMs: 0 });
    }
  });
});

describe('the quality gates', () => {
  const real = DAYS['003'];
  if (real === undefined) throw new Error('Day 003 is missing');
  const report = solveDay(real);

  it('finds the 175 wins of Day 003, and all three tools are necessary', () => {
    expect(report.wins).toBe(175);
    expect(report.tools.every((t) => t.necessary)).toBe(true);
    expect(report.minToolsInWin).toBe(3);
  });

  it('flags a direct Spark win unless the day allows it', () => {
    expect(report.directSparkWins).toBeGreaterThan(0);
    expect(checkGates(report).join('\n')).toMatch(/directly with the Spark/);
    expect(checkGates(report, { allowDirectSpark: true })).toEqual([]);
  });

  it('flags a day nobody can win', () => {
    const none = { ...report, wins: 0, winningStates: 0, sample: null };
    expect(checkGates(none, { allowDirectSpark: true }).join('\n')).toMatch(
      /only 0 winning combinations/
    );
  });

  it('flags a win that needs too few tools, and a tool that is not necessary', () => {
    const easy = {
      ...report,
      minToolsInWin: 1,
      tools: report.tools.map((t, i) =>
        i === 0 ? { ...t, necessary: false, winsWithout: 5 } : t
      ),
    };
    const text = checkGates(easy, { allowDirectSpark: true }).join('\n');
    expect(text).toMatch(/a win exists with 1 tool/);
    expect(text).toMatch(/is not necessary: 5 wins/);
    // Relaxing both gates (what Day 1 does) makes the same report pass.
    expect(
      checkGates(easy, {
        allowDirectSpark: true,
        minToolsNeeded: 1,
        allToolsNecessary: false,
      })
    ).toEqual([]);
  });

  it('flags a day that is too easy by win ratio', () => {
    const loose = { ...report, winRatio: 0.5 };
    expect(checkGates(loose, { allowDirectSpark: true }).join('\n')).toMatch(
      /win ratio/
    );
    expect(
      checkGates(loose, { allowDirectSpark: true, maxWinRatio: 0.6 })
    ).toEqual([]);
  });

  it('agrees with simulate() on a random sample of Day 003 combinations', () => {
    expect(verifySample(real, 3000)).toBe(0);
  });
});
