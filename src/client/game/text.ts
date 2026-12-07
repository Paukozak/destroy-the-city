// Short texts for the interface. Numbers always come from the simulation tables
// (ELEMENT_RULES, MISSION_BONUS), so a rule change can never leave a stale sentence.

import {
  BLAST_RADIUS,
  ELEMENT_RULES,
  ELEMENTS,
  MISSION_BONUS,
} from '../../shared/sim';
import { describeLot } from './lots';
import type { Lot } from './lots';
import type {
  Cell,
  Element,
  Mission,
  MissionProgress,
  SimStats,
  ToolKind,
} from '../../shared/sim';

export const ELEMENT_NAMES: Readonly<Record<Element, string>> = {
  empty: 'GROUND',
  tree: 'TREE',
  house: 'HOUSE',
  tower: 'TOWER',
  hospital: 'HOSPITAL',
  tank: 'TANK',
  depot: 'DEPOT',
  watertower: 'WATER TOWER',
  road: 'ROAD',
  pond: 'POND',
  ruins: 'RUINS',
};

const PLURALS: Readonly<Partial<Record<Element, string>>> = {
  watertower: 'WATER TOWERS',
  hospital: 'HOSPITALS',
};

export function pluralName(element: Element): string {
  return plural(element);
}

function plural(element: Element): string {
  return PLURALS[element] ?? `${ELEMENT_NAMES[element]}S`;
}

export function count(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 'S'}`;
}

/** The cells an effect reaches, as the player counts them: 8 for radius 1, 24 for radius 2. */
function reach(effect: 'ring' | 'area' | 'flood'): number {
  const side = 2 * BLAST_RADIUS[effect] + 1;
  return side * side - 1;
}

/**
 * How easy an element is to light, from its rule: 1 flame = easy (one burning neighbor is
 * enough), 2 flames = hard (it needs 2 or more burning neighbors at once), 0 = it never burns.
 * How long it burns is NOT shown to the player: the animation says it.
 */
export function lightFlames(element: Element): 0 | 1 | 2 {
  const rule = ELEMENT_RULES[element];
  if (!rule.flammable) return 0;
  return rule.igniteAt <= 1 ? 1 : 2;
}

/**
 * One short, plain line about an element, built from ELEMENT_RULES (and BLAST_RADIUS), so a
 * number here can never differ from the rules. Explosive elements say what they do; the others
 * say how they light and what they are worth. The flame icons next to the line (see
 * lightFlames) carry the "easy or hard to light" part for every element.
 */
export function describeElement(element: Element): string {
  const rule = ELEMENT_RULES[element];
  const name = ELEMENT_NAMES[element];
  if (rule.flammable) {
    switch (rule.effect) {
      case 'ring':
        return `${name}: EXPLODES AFTER BURNING, LIGHTING THE ${reach('ring')} CELLS AROUND IT.`;
      case 'area':
        return `${name}: ${rule.blastImmune ? 'SURVIVES BLASTS. ' : ''}HUGE EXPLOSION WHEN IT BURNS OUT.`;
      case 'flood':
        return `${name}: FLOODS THE ${reach('flood')} CELLS AROUND IT AFTER BURNING.`;
      case 'none': {
        const lights =
          rule.igniteAt <= 1
            ? `LIGHTS WHEN ${count(rule.igniteAt, 'NEIGHBOR')} BURNS.`
            : `HARD TO LIGHT: NEEDS ${count(rule.igniteAt, 'BURNING NEIGHBOR')} AT ONCE.`;
        return `${name}: ${lights} ${count(rule.value, 'POINT')}.`;
      }
    }
  }
  switch (element) {
    case 'road':
    case 'pond':
      return `${name}: NEVER BURNS. FIRE CANNOT CROSS IT.`;
    case 'ruins':
      return `${name}: NOTHING LEFT TO BURN.`;
    default:
      return `${name}: NOTHING HERE.`;
  }
}

/** The sentence for a cell on the board, with its current state. */
export function describeCell(cell: Cell, lot: Lot | null = null): string {
  // An empty cell is a city lot: decoration, it cannot burn.
  if (cell.element === 'empty' && lot !== null) return describeLot();
  const text = describeElement(cell.element);
  if (cell.status === 'burning') return `${text} BURNING NOW.`;
  if (cell.wet && ELEMENT_RULES[cell.element].flammable) {
    return `${text} WET: IT CANNOT CATCH FIRE.`;
  }
  return text;
}

export const TOOL_NAMES: Readonly<Record<ToolKind, string>> = {
  spark: 'SPARK',
  meteor: 'METEOR',
  rain: 'RAIN',
  bulldozer: 'DOZER',
  wind: 'WIND',
};

/** Short hint for each tool while it is picked and nothing is previewed yet. */
export const TOOL_HINTS: Readonly<Record<ToolKind, string>> = {
  spark: 'SPARK: lights 1 cell. Tap the map.',
  meteor: 'METEOR: smashes 3x3. Tap the map.',
  rain: 'RAIN: wets 3x3. Tap the map.',
  bulldozer: 'DOZER: ruins a line of 3. Tap the map.',
  wind: 'WIND: fire jumps 1 cell that way. Pick one.',
};

/** One line the player reads under the board, and an optional one-line description. */
export interface Coach {
  readonly title: string;
  readonly detail?: string;
  /** Small flame icons shown before the title: how hard the inspected element is to light. */
  readonly flames?: 0 | 1 | 2;
}

/** The coach line for a tapped cell: its sentence, plus the flames for how easy it is to light. */
export function inspectCoach(cell: Cell, lot: Lot | null = null): Coach {
  const isLot = cell.element === 'empty' && lot !== null;
  return {
    title: describeCell(cell, lot),
    flames: isLot ? 0 : lightFlames(cell.element),
  };
}

/**
 * What happened, in one short line, for the result card: whether a fire started and how many
 * cells the Dozer demolished or the Meteor smashed. Null when there is nothing to add.
 * Example: "NO FIRE STARTED. 2 CELLS DEMOLISHED."
 */
export function happenedLine(stats: SimStats): string | null {
  const cells = (n: number) => `${n} ${n === 1 ? 'CELL' : 'CELLS'}`;
  const noFire = stats.ticks === 0;
  const smashed = stats.cellsDestroyed - stats.demolished;
  const parts: string[] = [];
  if (noFire) parts.push('NO FIRE STARTED.');
  if (stats.demolished > 0)
    parts.push(`${cells(stats.demolished)} DEMOLISHED.`);
  if (noFire && smashed > 0) parts.push(`${cells(smashed)} SMASHED.`);
  return parts.length > 0 ? parts.join(' ') : null;
}

/** Under the result card's rows. */
export const SCORE_NOTE =
  'SCORE = POINTS FOR EVERYTHING YOU DESTROY. BEAT THE OTHERS.';

/**
 * A one-line tip when the day's mission has a hard-to-light building in it: the protected one
 * first (the way to save it), else the target. Null when every building is easy to light.
 */
export function missionTip(mission: Mission): string | null {
  const hard = (e: Element) => lightFlames(e) === 2;
  if ('survive' in mission && hard(mission.survive)) {
    const n = ELEMENT_RULES[mission.survive].igniteAt;
    return `TIP: THE ${ELEMENT_NAMES[mission.survive]} NEEDS ${count(n, 'BURNING NEIGHBOR')} AT ONCE. KEEP IT TO ${n - 1} AND IT SURVIVES.`;
  }
  const target =
    mission.type === 'destroyAndSurvive'
      ? mission.destroy
      : 'element' in mission
        ? mission.element
        : null;
  if (target !== null && hard(target)) {
    const n = ELEMENT_RULES[target].igniteAt;
    return `TIP: THE ${ELEMENT_NAMES[target]} NEEDS ${count(n, 'BURNING NEIGHBOR')} AT ONCE. LIGHT ${n} AROUND IT.`;
  }
  return null;
}

/** What each tool does, in one short line, shown while the tool is picked. */
export const TOOL_DETAIL: Readonly<Record<ToolKind, string>> = {
  spark: 'SPARK = STARTS A FIRE.',
  bulldozer: 'DOZER = FLATTENS 3 CELLS, FIRE CANNOT CROSS.',
  wind: 'WIND = FIRE JUMPS ONE EXTRA CELL IN THAT DIRECTION.',
  meteor: 'METEOR = SMASHES 3X3, THEN LIGHTS THE RING AROUND IT.',
  rain: 'RAIN = WETS 3X3. WET CELLS CANNOT BURN.',
};

export interface CoachInput {
  readonly tool: ToolKind | null;
  /** The pointer is aiming at the map: a preview is showing, letting go places the tool. */
  readonly previewing: boolean;
  readonly placedCount: number;
  /** GO would work. */
  readonly canGo: boolean;
  /** The day's one-line hint. Shown on the first step, while nothing is placed. */
  readonly hint?: string;
  /** A tip about a hard-to-light building in the mission (see missionTip). Beats the hint. */
  readonly tip?: string | null;
}

/** The step-by-step line that changes with what the player is doing while planning. */
export function coachLine(i: CoachInput): Coach {
  if (i.tool !== null) {
    if (i.previewing) {
      return { title: 'LET GO TO PLACE IT. DRAG OFF THE MAP TO CANCEL.' };
    }
    return {
      title:
        i.tool === 'wind'
          ? 'STEP 2: TAP A DIRECTION BELOW.'
          : 'STEP 2: TAP THE MAP TO PLACE IT.',
      detail: TOOL_DETAIL[i.tool],
    };
  }
  if (i.canGo) return { title: 'STEP 3: PRESS GO!' };
  if (i.placedCount === 0) {
    const detail = i.tip ?? i.hint;
    return detail === undefined
      ? { title: 'STEP 1: PICK A TOOL BELOW.' }
      : { title: 'STEP 1: PICK A TOOL BELOW.', detail };
  }
  return i.tip
    ? { title: 'PICK ANOTHER TOOL. YOU NEED A FIRE STARTER.', detail: i.tip }
    : { title: 'PICK ANOTHER TOOL. YOU NEED A FIRE STARTER.' };
}

/** The line above the mission: which day this is. */
export function dayLabel(id: string, title: string): string {
  return `DAY ${id}: ${title}`;
}

/**
 * The verb a mission uses. Method `any`: DESTROY (fire, explosion, Meteor or Dozer all count).
 * Method `burn`: BLOW UP for an element that explodes (its rule has a ring or area effect:
 * Tank, Depot), BURN DOWN for everything else, buildings in percentage missions included.
 */
export function missionVerb(mission: Mission, element: Element | null): string {
  if (mission.method !== 'burn') return 'DESTROY';
  if (element === null) return 'BURN DOWN';
  const effect = ELEMENT_RULES[element].effect;
  return effect === 'ring' || effect === 'area' ? 'BLOW UP' : 'BURN DOWN';
}

export function missionTitle(mission: Mission): string {
  switch (mission.type) {
    case 'destroyCount':
      return `${missionVerb(mission, mission.element)} ${mission.count} ${mission.count === 1 ? ELEMENT_NAMES[mission.element] : plural(mission.element)}`;
    case 'destroyAll':
      return `${missionVerb(mission, mission.element)} EVERY ${ELEMENT_NAMES[mission.element]}`;
    case 'destroyAndSurvive':
      return `${missionVerb(mission, mission.destroy)} EVERY ${ELEMENT_NAMES[mission.destroy]}. SAVE THE ${ELEMENT_NAMES[mission.survive]}.`;
    case 'destroyPercent':
      return `${missionVerb(mission, null)} ${mission.percent}% OF BUILDINGS`;
    case 'destroyCountAndSurvive':
      return `${missionVerb(mission, mission.element)} ${mission.count} ${mission.count === 1 ? ELEMENT_NAMES[mission.element] : plural(mission.element)}. SAVE THE ${ELEMENT_NAMES[mission.survive]}.`;
    case 'destroyPercentAndSurvive':
      return `${missionVerb(mission, null)} ${mission.percent}% OF BUILDINGS. SAVE THE ${plural(mission.survive)}.`;
  }
}

export interface Chip {
  readonly label: string;
  readonly value: string;
  readonly state: 'todo' | 'done' | 'bad';
}

/** The live chips of the mission bar. Rules come from the progress the engine reports. */
export function missionChips(
  mission: Mission,
  progress: MissionProgress
): Chip[] {
  const target =
    mission.type === 'destroyPercent' ||
    mission.type === 'destroyPercentAndSurvive'
      ? null
      : mission.type === 'destroyAndSurvive'
        ? mission.destroy
        : mission.element;
  const noun = target === null ? 'BUILDINGS' : plural(target);
  // A burn mission names what counts: "TANKS BLOWN UP", "BUILDINGS BURNED".
  const how =
    mission.method !== 'burn'
      ? ''
      : missionVerb(mission, target) === 'BLOW UP'
        ? ' BLOWN UP'
        : ' BURNED';
  const amount: Chip = {
    label: `${noun}${how}`,
    value: `${progress.current}/${progress.target}`,
    state: progress.current >= progress.target ? 'done' : 'todo',
  };
  if (
    mission.type !== 'destroyAndSurvive' &&
    mission.type !== 'destroyCountAndSurvive' &&
    mission.type !== 'destroyPercentAndSurvive'
  ) {
    return [amount];
  }
  const lost = (progress.survivorsLost ?? 0) > 0;
  return [
    amount,
    {
      label: ELEMENT_NAMES[mission.survive],
      value: lost ? 'LOST' : 'SAFE',
      state: lost ? 'bad' : 'done',
    },
  ];
}

export interface ScoreRow {
  readonly label: string;
  readonly points: number;
}

/** The score breakdown, in the order of the element table. */
export function scoreRows(stats: SimStats): ScoreRow[] {
  const rows: ScoreRow[] = [];
  for (const element of ELEMENTS) {
    const n =
      stats.destroyedByElement[
        element as keyof typeof stats.destroyedByElement
      ];
    if (n === undefined || n === 0) continue;
    rows.push({
      label: `${n} x ${n === 1 ? ELEMENT_NAMES[element] : plural(element)}`,
      points: n * ELEMENT_RULES[element].value,
    });
  }
  if (stats.missionBonus > 0) {
    rows.push({ label: 'MISSION BONUS', points: MISSION_BONUS });
  }
  return rows;
}
