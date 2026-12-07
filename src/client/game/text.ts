// Short texts for the interface. Numbers always come from the simulation tables
// (ELEMENT_RULES, MISSION_BONUS), so a rule change can never leave a stale sentence.

import { ELEMENT_RULES, ELEMENTS, MISSION_BONUS } from '../../shared/sim';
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

function plural(element: Element): string {
  return PLURALS[element] ?? `${ELEMENT_NAMES[element]}S`;
}

function count(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 'S'}`;
}

/** One sentence about an element, built from ELEMENT_RULES. */
export function describeElement(element: Element): string {
  const rule = ELEMENT_RULES[element];
  const name = ELEMENT_NAMES[element];
  if (rule.flammable) {
    const effect = {
      none: '',
      ring: ', then blasts its 8 neighbors',
      area: ', then blasts a 5x5 area (blasts never light it)',
      flood: ', then floods its 8 neighbors',
    }[rule.effect];
    return `${name}: lights at ${count(rule.igniteAt, 'BURNING NEIGHBOR')}, burns ${count(rule.burnTicks, 'TICK')}${effect}, worth ${rule.value}.`;
  }
  switch (element) {
    case 'road':
      return `${name}: never burns. Fire cannot cross it by touch.`;
    case 'pond':
      return `${name}: never burns. Fire cannot cross it by touch.`;
    case 'ruins':
      return `${name}: nothing left to burn.`;
    default:
      return `${name}: nothing here.`;
  }
}

/** The sentence for a cell on the board, with its current state. */
export function describeCell(cell: Cell, lot: Lot | null = null): string {
  // An empty cell is a city lot: decoration, it cannot burn.
  if (cell.element === 'empty' && lot !== null)
    return describeLot(lot.kind, lot.prop);
  const text = describeElement(cell.element);
  if (cell.status === 'burning') return `${text} BURNING now.`;
  if (cell.wet && ELEMENT_RULES[cell.element].flammable) {
    return `${text} WET: it cannot catch fire.`;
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
}

/** What each tool does, in one short line, shown while the tool is picked. */
export const TOOL_DETAIL: Readonly<Record<ToolKind, string>> = {
  spark: 'SPARK = STARTS A FIRE.',
  bulldozer: 'DOZER = FLATTENS 3 CELLS, FIRE CANNOT CROSS.',
  wind: 'WIND = FIRE JUMPS ONE EXTRA CELL IN THAT DIRECTION.',
  meteor: 'METEOR = SMASHES 3X3, THEN A SHOCKWAVE LIGHTS THE RING AROUND IT.',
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
    return i.hint === undefined
      ? { title: 'STEP 1: PICK A TOOL BELOW.' }
      : { title: 'STEP 1: PICK A TOOL BELOW.', detail: i.hint };
  }
  return { title: 'PICK ANOTHER TOOL. YOU NEED A FIRE STARTER.' };
}

/** The line above the mission: which day this is. */
export function dayLabel(id: string, title: string): string {
  return `DAY ${id}: ${title}`;
}

export function missionTitle(mission: Mission): string {
  switch (mission.type) {
    case 'destroyCount':
      return `DESTROY ${mission.count} ${mission.count === 1 ? ELEMENT_NAMES[mission.element] : plural(mission.element)}`;
    case 'destroyAll':
      return `DESTROY EVERY ${ELEMENT_NAMES[mission.element]}`;
    case 'destroyAndSurvive':
      return `DESTROY EVERY ${ELEMENT_NAMES[mission.destroy]}. SAVE THE ${ELEMENT_NAMES[mission.survive]}.`;
    case 'destroyPercent':
      return `DESTROY ${mission.percent}% OF BUILDINGS`;
    case 'destroyCountAndSurvive':
      return `DESTROY ${mission.count} ${mission.count === 1 ? ELEMENT_NAMES[mission.element] : plural(mission.element)}. SAVE THE ${ELEMENT_NAMES[mission.survive]}.`;
    case 'destroyPercentAndSurvive':
      return `DESTROY ${mission.percent}% OF BUILDINGS. SAVE THE ${plural(mission.survive)}.`;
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
  const amount: Chip = {
    label:
      mission.type === 'destroyPercent' ||
      mission.type === 'destroyPercentAndSurvive'
        ? 'BUILDINGS'
        : plural(
            mission.type === 'destroyAndSurvive'
              ? mission.destroy
              : mission.element
          ),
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
