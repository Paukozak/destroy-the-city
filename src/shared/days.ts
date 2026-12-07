import type { Day } from './sim';

/**
 * A catalog day: the simulation's Day plus the text the player reads. `title` is the short
 * name shown in the title bar and `hint` is the one line shown while the board is idle.
 * The simulation never reads them, so they cannot change a score.
 *
 * The intended solutions are NOT here. They live in data/solutions/, which no bundle may
 * import (see tools/bundle-guard.test.ts and `npm run check-bundles`).
 */
export interface CatalogDay extends Day {
  readonly title: string;
  readonly hint: string;
}

/**
 * Day 001. One avenue crosses the town west to east. North of it: downtown towers, a Hospital
 * and a park with a pond. South of it: houses, an industrial corner (Tanks, a Depot, Water
 * Towers) and a second park. A Spark in any block of houses lights enough, so this is the "learn
 * the controls" day. Rain and Wind are there to try, not to need. Mission: destroy 8 houses.
 */
const DAY_001: CatalogDay = {
  id: '001',
  title: 'FIRST SPARK',
  hint: 'Fire jumps to every touching building.',
  map: [
    'TT.TT.t.tt~~',
    'TT.TTH.t~~t.',
    '.hh..h..tth.',
    'hh.hh.hh.h..',
    'hh.hh.hh.w..',
    '.hhh..t.k.k.',
    '============',
    'hhh.hh..k.Dt',
    'h.hh.hh.w.k.',
    '.hh.t.tt.k.T',
    'h.hh..t~~.h.',
    'T.tth..t~~tT',
  ],
  loadout: ['spark', 'rain', 'wind'],
  mission: { type: 'destroyCount', element: 'house', count: 8 },
};

/**
 * Day 002. Two streets cross near the bottom right and leave one big district in the corner:
 * downtown towers, houses, a park and two Tanks. The Tanks must not blow up, yet 40% of the
 * buildings have to burn. Rain soaks the Tank in the middle of the block (it has many
 * neighbors), the Bulldozer cuts the only house that touches the Tank in the corner. Wet and
 * bulldozed cells do not burn, so they also cost a few buildings of the target. The other
 * districts (park, industrial yard) are too small to reach the target by themselves.
 */
const DAY_002: CatalogDay = {
  id: '002',
  title: 'SAFE TANKS',
  hint: 'Wet or cut cells never burn.',
  map: [
    'TTTThht.=~~.',
    'T.TTh.ht=~~.',
    'hhhhkhT.=.tt',
    'h.hhTh.h=.t.',
    'hhtt.hht=...',
    'h.tth.hH=h..',
    'h.httthh=.h.',
    'hTh.t..k=..w',
    '============',
    'HH.hh..w=h..',
    '..hh.D..=.t.',
    'hh..tt..=..T',
  ],
  loadout: ['spark', 'bulldozer', 'rain'],
  mission: {
    type: 'destroyPercentAndSurvive',
    percent: 40,
    survive: 'tank',
    method: 'burn',
  },
};

/**
 * Day 003, the first hand-made day (it was the only one for a while, id "demo-day-1").
 *
 * Mission: destroy every Tank and save the Hospital. Loadout: Spark, Bulldozer, Wind.
 * Layout: an L-shaped road (along row 4, then down column 8) splits the town into the
 * north-east side and a south-west block.
 *
 * The idea, left to right:
 * - Tank 1 (west block) and Tank 2 (east side) sit on both sides of the road. The fire cannot
 *   cross the road by contact, so Wind has to carry it from the tree at (8,7) to the tree at
 *   (8,9), or the other way.
 * - Tank 3 is lit by Tank 2's blast through a column of trees.
 * - Its blast ring then lights the houses that wrap the Hospital in the north-east corner,
 *   and two burning neighbors destroy it. The Bulldozer has to cut that row of houses, and
 *   without it the Hospital always goes.
 * - The rest (north town, the west block, the south-east streets) is decoration. It only
 *   matters when the player sparks it.
 *
 * Verified by days.test.ts and by the solver (`npm run validate-days`).
 */
const DAY_003: CatalogDay = {
  id: '003',
  title: 'ACROSS THE ROAD',
  hint: 'Fire cannot cross a road. Wind can.',
  map: [
    'TT.TT.~~.hhh',
    'TT.TT.h~.hHh',
    '.h.hh.t.thhh',
    '========tkt.',
    'hh.T..t=.th.',
    'h..TT.h=Tt..',
    '.t..h..=.th.',
    'hh.hktt=tkt.',
    '.h..h.t=.wh.',
    '~~hhh..=..h.',
    '~~.t.hT=.t~~',
    'ht..w..=..~~',
  ],
  loadout: ['spark', 'bulldozer', 'wind'],
  mission: {
    type: 'destroyAndSurvive',
    destroy: 'tank',
    survive: 'hospital',
    method: 'burn',
  },
};

/**
 * Day 004. A ring road with two streets out to the top and bottom edges splits the town into
 * suburbs and a downtown block. Two Depots must be destroyed and the Hospital downtown must
 * survive. The outer Depot has only one flammable neighbor, so only the Spark (or the Meteor)
 * can set it off. The downtown Depot blasts a 5x5 area that reaches the Hospital, so the Rain
 * has to soak it first. The Meteor is the only way to start the second fire: its shockwave
 * jumps the ring road (the bottom row of downtown is a plaza, so one Meteor cannot start both).
 */
const DAY_004: CatalogDay = {
  id: '004',
  title: 'BIG BANG',
  hint: 'Wet cells do not catch a blast.',
  map: [
    'h.t..=.Th.t.',
    '.h.hT=h..th.',
    'h.========.t',
    '.h=T.hT.h=h.',
    'h.=hHh.t.=.t',
    '.t=.hht.h=h.',
    'h.=ThDh..=.h',
    '.h=h.wh.t=h.',
    '..=~~..~~=..',
    'h.========.h',
    'h.t~.=.t.h.t',
    '.h~Dh=..tTh.',
  ],
  loadout: ['spark', 'rain', 'meteor'],
  mission: {
    type: 'destroyCountAndSurvive',
    element: 'depot',
    count: 2,
    survive: 'hospital',
  },
};

/**
 * Day 005. A river with empty banks runs across the town and one avenue crosses it on a
 * bridge. Avenue and creeks cut the town in districts: downtown, hospital, an industrial yard
 * with a Depot, residential blocks and parks. A fire cannot cross water or roads, but Wind carries
 * it over a 1-cell creek or the avenue, and a Meteor shockwave lights cells 2 away. The river is
 * too wide for both, so each bank needs its own fire: the Spark on one bank, the Meteor on the
 * other, and Wind to sweep the districts. Mission: destroy 70% of the buildings.
 */
const DAY_005: CatalogDay = {
  id: '005',
  title: 'RIVER RUN',
  hint: 'A meteor also lights the ring around its crater.',
  map: [
    '.t~Th=hk~hDt',
    'Th~hh=w.~hh.',
    'h.~.H=h.~t.t',
    '.h~hh=Th~.tt',
    '.....=......',
    '~~~~~=~~~~~~',
    '~~~~~=~~~~~~',
    '.....=......',
    '.t~hT=.h~.th',
    'Th~hh=k.~.h.',
    'ht~t.=hw~t.h',
    '.t~.h=.h~hht',
  ],
  loadout: ['meteor', 'spark', 'wind'],
  mission: { type: 'destroyPercent', percent: 70 },
};

/** The day the demo post is tied to. Never "today": judging runs Dec 9-16. */
export const DEMO_DAY: CatalogDay = DAY_003;
export const DEMO_DAY_ID = DEMO_DAY.id;

/**
 * The id the demo day had before the catalog existed. Posts created back then have it in
 * their Redis record, so it still resolves (to day 003). Their saved results were stored
 * under that old id and are not carried over: they were playtest data.
 */
export const LEGACY_DAY_IDS: Readonly<Record<string, string>> = {
  'demo-day-1': '003',
};

/**
 * The catalog, by day id. To add a day, define it and add it here: posts, scoring and the
 * client all look days up by id, so nothing else needs to change. days.test.ts checks every
 * entry (well formed, solvable) and that each key matches the day's own id.
 */
export const DAYS: Readonly<Record<string, CatalogDay>> = {
  [DAY_001.id]: DAY_001,
  [DAY_002.id]: DAY_002,
  [DAY_003.id]: DAY_003,
  [DAY_004.id]: DAY_004,
  [DAY_005.id]: DAY_005,
};

/** Day ids in play order. */
export const DAY_IDS: readonly string[] = Object.keys(DAYS).sort();

/** The day with this id (or its legacy id), or undefined if the catalog does not have it. */
export function getDay(id: string): CatalogDay | undefined {
  const real = Object.hasOwn(LEGACY_DAY_IDS, id) ? LEGACY_DAY_IDS[id] : id;
  if (real === undefined || !Object.hasOwn(DAYS, real)) return undefined;
  return DAYS[real];
}
