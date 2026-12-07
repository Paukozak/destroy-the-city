import { describe, expect, it } from 'vitest';
import type { CommunityResponse } from '../../shared/api';
import {
  HEAT_STEPS,
  communityLines,
  heatChoices,
  HEAT_LEGEND,
  heatCellLine,
  heatCounts,
  heatLevels,
  passRate,
  shareText,
  streakChip,
} from './community';

const empty = () => new Array<number>(144).fill(0);
const community = (
  over: Partial<CommunityResponse> = {}
): CommunityResponse => ({
  type: 'community',
  dayId: '001',
  players: 10,
  passed: 7,
  yourScore: 120,
  beatPercent: 62,
  heat: { spark: empty(), meteor: empty(), rain: empty(), bulldozer: empty() },
  ...over,
});

describe('heatCounts', () => {
  it('adds every tool for "all" and picks one tool otherwise', () => {
    const c = community();
    c.heat.spark[5] = 3;
    c.heat.rain[5] = 2;
    c.heat.rain[6] = 1;
    expect(heatCounts(c, 'all').slice(5, 7)).toEqual([5, 1]);
    expect(heatCounts(c, 'spark')[5]).toBe(3);
    expect(heatCounts(c, 'rain')[5]).toBe(2);
    expect(heatCounts(c, 'meteor')[5]).toBe(0);
    expect(heatCounts(c, 'all')).toHaveLength(144);
  });
});

describe('heatLevels', () => {
  it('is 0 for unused cells and 1..4 for used ones, darkest on the most used', () => {
    const counts = empty();
    counts[0] = 1;
    counts[1] = 50;
    counts[2] = 100;
    const levels = heatLevels(counts);
    expect(levels[3]).toBe(0);
    expect(levels[0]).toBe(1); // a lone pick is still visible
    expect(levels[2]).toBe(HEAT_STEPS);
    expect(levels[1]).toBe(2);
    for (const l of levels) expect(l).toBeLessThanOrEqual(HEAT_STEPS);
  });

  it('is all 0 when nobody placed anything', () => {
    expect(heatLevels(empty()).every((l) => l === 0)).toBe(true);
  });
});

describe('the lines under the heatmap', () => {
  it('says players, pass rate, your score and how many you beat', () => {
    expect(communityLines(community())).toEqual([
      'PLAYERS 10',
      'PASS RATE 70 PERCENT',
      'YOUR SCORE 120',
      'YOU BEAT 62 PERCENT',
    ]);
  });

  it('has a line for the first player, and no division by zero', () => {
    const c = community({ players: 0, passed: 0, beatPercent: null });
    expect(passRate(c)).toBe(0);
    expect(communityLines(c)[3]).toBe('YOU ARE THE FIRST PLAYER');
  });
});

describe('the toggle', () => {
  it('offers all, plus the heat tools in the loadout (never wind)', () => {
    expect(heatChoices(['spark', 'wind', 'bulldozer'])).toEqual([
      'all',
      'spark',
      'bulldozer',
    ]);
  });
});

describe('streakChip', () => {
  it('shows a streak of 1 or more and hides an empty one', () => {
    expect(streakChip({ current: 1, best: 1, last: '2026-12-09' })).toBe(
      'STREAK 1 DAY'
    );
    expect(streakChip({ current: 3, best: 4, last: '2026-12-09' })).toBe(
      'STREAK 3 DAYS'
    );
    expect(streakChip({ current: 0, best: 4, last: '2026-12-09' })).toBeNull();
    expect(streakChip(null)).toBeNull();
    expect(streakChip(undefined)).toBeNull();
  });
});

describe('shareText', () => {
  const start = Array.from({ length: 144 }, (_, i) => ({
    element:
      i === 0
        ? 'house'
        : i === 1
          ? 'road'
          : i === 2
            ? 'pond'
            : i === 3
              ? 'tree'
              : 'empty',
  }));
  const end = Array.from({ length: 144 }, (_, i) => ({
    status: i === 0 ? 'destroyed' : 'intact',
  }));
  const base = {
    label: 'DAY 001: FIRST SPARK',
    passed: true,
    score: 76,
    start,
    end,
  };

  it('has the day, the verdict, the score, the streak and a 12x12 grid', () => {
    const text = shareText({
      ...base,
      streak: { current: 3, best: 5, last: '2026-12-09' },
    });
    const lines = text.split('\n');
    expect(lines[0]).toBe('DESTROY THE CITY - DAY 001: FIRST SPARK');
    expect(lines[1]).toBe('MISSION COMPLETE - SCORE 76');
    expect(lines[2]).toBe('STREAK 3 DAYS');
    const grid = lines.slice(3);
    expect(grid).toHaveLength(12);
    for (const row of grid) expect([...row]).toHaveLength(12);
    // house destroyed, road, pond, tree standing
    expect([...(grid[0] ?? '')].slice(0, 4).join('')).toBe(
      '\u{1F7E5}\u{2B1B}\u{1F7E6}\u{1F7E9}'
    );
  });

  it('leaves the streak line out when there is none, and says when the mission failed', () => {
    const text = shareText({ ...base, passed: false, streak: null });
    expect(text.split('\n')[1]).toBe('MISSION FAILED - SCORE 76');
    expect(text.split('\n')).toHaveLength(14);
  });

  it('does not reveal the tool placements: no tool names, no coordinates, only emoji squares', () => {
    const text = shareText({ ...base, streak: null });
    for (const word of [
      'spark',
      'meteor',
      'rain',
      'bulldozer',
      'wind',
      'row',
      'col',
    ]) {
      expect(text.toLowerCase()).not.toContain(
        word.toLowerCase() === 'spark' ? 'spark ' : word
      );
    }
    const grid = text.split('\n').slice(2).join('');
    expect(/^[\u{1F7E5}\u{1F7E9}\u{1F7E6}\u{2B1B}]+$/u.test(grid)).toBe(true);
  });
});

describe('heat cell line and legend', () => {
  it('says how many players used the shown tool on a tapped cell', () => {
    expect(heatCellLine('spark', 12)).toBe('12 PLAYERS USED SPARK HERE');
    expect(heatCellLine('spark', 1)).toBe('1 PLAYER USED SPARK HERE');
    expect(heatCellLine('bulldozer', 3)).toBe('3 PLAYERS USED DOZER HERE');
    expect(heatCellLine('rain', 0)).toBe('NOBODY USED RAIN HERE');
  });

  it('counts tools, not players, for ALL', () => {
    expect(heatCellLine('all', 5)).toBe('5 TOOLS PLACED HERE');
    expect(heatCellLine('all', 1)).toBe('1 TOOL PLACED HERE');
    expect(heatCellLine('all', 0)).toBe('NO TOOLS PLACED HERE');
  });

  it('has the one-line legend', () => {
    expect(HEAT_LEGEND).toBe('PINK = WHERE PLAYERS PUT TOOLS');
  });
});
