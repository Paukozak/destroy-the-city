import { describe, expect, it } from 'vitest';
import { DEMO_DAY } from '../../shared/days';
import type { StoredResult, SubmitResponse } from '../../shared/api';
import { simulate } from '../../shared/sim';
import type { Placement, SimStats } from '../../shared/sim';
import {
  cardMode,
  isMismatch,
  modeBanner,
  shouldSubmit,
  statsDisagree,
} from './session';
import type { ScoringState } from './session';

const WIN: Placement[] = [
  { tool: 'spark', row: 7, col: 4 },
  { tool: 'wind', dir: 'E' },
  { tool: 'bulldozer', row: 2, col: 9, orientation: 'h' },
];
const LOSE: Placement[] = [{ tool: 'spark', row: 1, col: 1 }];

function run(placements: Placement[]): SimStats {
  const r = simulate(DEMO_DAY, placements);
  if (!r.ok) throw new Error(r.errors.join('; '));
  return r.stats;
}

const stored = (placements: Placement[]): StoredResult => ({
  dayId: DEMO_DAY.id,
  stats: run(placements),
  placements,
});

const fresh: ScoringState = { canScore: true, result: null, inFlight: false };

describe('shouldSubmit', () => {
  it('submits the first run of a logged-in user', () => {
    expect(shouldSubmit(fresh, false)).toBe(true);
  });

  it('never submits a dev run', () => {
    expect(shouldSubmit(fresh, true)).toBe(false);
  });

  it('never submits for a logged-out user', () => {
    expect(shouldSubmit({ ...fresh, canScore: false }, false)).toBe(false);
  });

  it('never submits once the user has a result: that is practice', () => {
    expect(shouldSubmit({ ...fresh, result: stored(WIN) }, false)).toBe(false);
  });

  it('does not send a second run while the first is still on its way', () => {
    expect(shouldSubmit({ ...fresh, inFlight: true }, false)).toBe(false);
  });
});

describe('comparing the local run with the server', () => {
  it('agrees when both ran the same placements', () => {
    expect(statsDisagree(run(WIN), run(WIN))).toBe(false);
  });

  it('disagrees on a different score or mission result', () => {
    expect(statsDisagree(run(WIN), run(LOSE))).toBe(true);
    const lie: SimStats = { ...run(LOSE), score: run(LOSE).score + 1 };
    expect(statsDisagree(run(LOSE), lie)).toBe(true);
    const flip: SimStats = {
      ...run(LOSE),
      mission: { ...run(LOSE).mission, passed: true },
    };
    expect(statsDisagree(run(LOSE), flip)).toBe(true);
  });

  it('flags a fresh server result that contradicts the local run', () => {
    const res: SubmitResponse = {
      type: 'submit',
      fresh: true,
      result: { ...stored(WIN), stats: run(LOSE) },
    };
    expect(isMismatch(run(WIN), WIN, res)).toBe(true);
  });

  it('is quiet when the server agrees', () => {
    const res: SubmitResponse = {
      type: 'submit',
      fresh: true,
      result: stored(WIN),
    };
    expect(isMismatch(run(WIN), WIN, res)).toBe(false);
  });

  it('is quiet when the server kept an older attempt with other placements', () => {
    const res: SubmitResponse = {
      type: 'submit',
      fresh: false,
      result: stored(LOSE),
    };
    expect(isMismatch(run(WIN), WIN, res)).toBe(false);
  });

  it('flags an older attempt that has the same placements but other numbers', () => {
    const res: SubmitResponse = {
      type: 'submit',
      fresh: false,
      result: { ...stored(WIN), stats: run(LOSE) },
    };
    expect(isMismatch(run(WIN), WIN, res)).toBe(true);
  });
});

describe('the result card mode', () => {
  const placements: Placement[] = WIN;
  it('says dev for a dev run, whatever the save state', () => {
    expect(cardMode(true, { status: 'none' })).toBe('dev');
    expect(cardMode(true, { status: 'saved', fresh: true })).toBe('dev');
  });

  it('follows the save state', () => {
    expect(cardMode(false, { status: 'none' })).toBe('practice');
    expect(cardMode(false, { status: 'sending', placements })).toBe('saving');
    expect(
      cardMode(false, { status: 'failed', message: 'x', placements })
    ).toBe('failed');
    expect(cardMode(false, { status: 'saved', fresh: true })).toBe('scored');
    expect(cardMode(false, { status: 'saved', fresh: false })).toBe('already');
  });
});

describe('the practice banner', () => {
  it('tells a logged-out user they can only practice', () => {
    expect(modeBanner(false, false, false)).toMatch(/LOG IN/);
  });

  it('tells a user with a result that runs are not scored', () => {
    expect(modeBanner(false, true, true)).toMatch(/NOT SCORED/);
  });

  it('is silent before the first scored run, and in dev mode', () => {
    expect(modeBanner(false, true, false)).toBeNull();
    expect(modeBanner(true, false, true)).toBeNull();
  });
});
