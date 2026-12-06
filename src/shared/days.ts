import type { Day } from './sim';

/**
 * The one hardcoded day used until the server and the catalog in data/days/ exist.
 *
 * Mission: destroy every Tank and save the Hospital. Loadout: Spark, Bulldozer, Wind.
 *
 * The idea, left to right:
 * - Tank 1 (6,3) and Tank 2 (6,7) sit on both sides of a road. The fire cannot cross
 *   the road by contact, so Wind has to carry it from (6,4) to (6,6), or the other way.
 * - Tank 3 (3,8) is lit by Tank 2's blast through a line of trees.
 * - Its blast ring then lights the houses next to the Hospital (3,10), and two burning
 *   neighbors destroy it. The Bulldozer has to cut that path without removing the link
 *   that still has to burn to reach Tank 3.
 * - The rest (top-left town, the two bottom streams of water and trees) is decoration. It is far from the
 *   chain, so it only burns if the player sparks it.
 *
 * Verified by days.test.ts: nothing wins without Wind or without Bulldozer.
 */
export const DAY_ONE: Day = {
  id: 'demo-day-1',
  map: [
    '.....=......',
    '.tt..=......',
    '.hht.=...th.',
    '.....=..khH.',
    '.....=..t...',
    '...t.=..t...',
    '..tkt=tk....',
    '...t.=.h....',
    '.....=......',
    '.ht..=.tt...',
    '~~~..=...~~~',
    '.t~~.=....~~',
  ],
  loadout: ['spark', 'bulldozer', 'wind'],
  mission: { type: 'destroyAndSurvive', destroy: 'tank', survive: 'hospital' },
};

/** The day the demo post is tied to. Never "today": judging runs Dec 9-16. */
export const DEMO_DAY_ID = DAY_ONE.id;

/**
 * The catalog, by day id. To add a day, define it and add it here: posts, scoring and the
 * client all look days up by id, so nothing else needs to change. days.test.ts checks every
 * entry (well formed, solvable) and that each key matches the day's own id.
 */
export const DAYS: Readonly<Record<string, Day>> = {
  [DAY_ONE.id]: DAY_ONE,
};

/** The day with this id, or undefined if the catalog does not have it. */
export function getDay(id: string): Day | undefined {
  return Object.hasOwn(DAYS, id) ? DAYS[id] : undefined;
}
