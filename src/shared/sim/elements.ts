import type { Direction, Element, FlammableElement, ToolKind } from './types';

/** What happens when a cell of this element is destroyed. */
export type DestroyEffect = 'none' | 'ring' | 'area' | 'flood';

export interface ElementRule {
  /** Character used in Day.map. */
  readonly char: string;
  /** Can burn and be destroyed. */
  readonly flammable: boolean;
  /** Burning orthogonal neighbors (wind included) needed to ignite. 0 = never. */
  readonly igniteAt: number;
  /** Ticks spent burning before the cell is destroyed. */
  readonly burnTicks: number;
  readonly value: number;
  readonly effect: DestroyEffect;
  /** Reinforced: explosions never ignite it (Depot). */
  readonly blastImmune: boolean;
  /** Counts as a "building" for percentage missions. Trees do not. */
  readonly building: boolean;
}

/**
 * How far an effect reaches from the destroyed cell, in cells (a square around it: 1 is the 8
 * cells around, 2 is a 5x5). The simulation and the interface text both read this table.
 */
export const BLAST_RADIUS: Readonly<
  Record<Exclude<DestroyEffect, 'none'>, number>
> = { ring: 1, area: 2, flood: 1 };

const NOT_FLAMMABLE = {
  flammable: false,
  igniteAt: 0,
  burnTicks: 0,
  value: 0,
  effect: 'none',
  blastImmune: false,
  building: false,
} as const;

// docs/GAME_DESIGN.md section 4.
export const ELEMENT_RULES: Readonly<Record<Element, ElementRule>> = {
  empty: { char: '.', ...NOT_FLAMMABLE },
  road: { char: '=', ...NOT_FLAMMABLE },
  pond: { char: '~', ...NOT_FLAMMABLE },
  ruins: { char: '#', ...NOT_FLAMMABLE },
  tree: {
    char: 't',
    flammable: true,
    igniteAt: 1,
    burnTicks: 1,
    value: 1,
    effect: 'none',
    blastImmune: false,
    building: false,
  },
  house: {
    char: 'h',
    flammable: true,
    igniteAt: 1,
    burnTicks: 2,
    value: 2,
    effect: 'none',
    blastImmune: false,
    building: true,
  },
  tower: {
    char: 'T',
    flammable: true,
    igniteAt: 2,
    burnTicks: 3,
    value: 5,
    effect: 'none',
    blastImmune: false,
    building: true,
  },
  hospital: {
    char: 'H',
    flammable: true,
    igniteAt: 2,
    burnTicks: 2,
    value: 5,
    effect: 'none',
    blastImmune: false,
    building: true,
  },
  tank: {
    char: 'k',
    flammable: true,
    igniteAt: 1,
    burnTicks: 1,
    value: 3,
    effect: 'ring',
    blastImmune: false,
    building: true,
  },
  depot: {
    char: 'D',
    flammable: true,
    igniteAt: 2,
    burnTicks: 2,
    value: 6,
    effect: 'area',
    blastImmune: true,
    building: true,
  },
  watertower: {
    char: 'w',
    flammable: true,
    igniteAt: 2,
    burnTicks: 1,
    value: 3,
    effect: 'flood',
    blastImmune: false,
    building: true,
  },
};

/** Fixed iteration order. Never rely on object key order for rules. */
export const ELEMENTS: readonly Element[] = [
  'empty',
  'tree',
  'house',
  'tower',
  'hospital',
  'tank',
  'depot',
  'watertower',
  'road',
  'pond',
  'ruins',
];

export const FLAMMABLE_ELEMENTS: readonly FlammableElement[] = [
  'tree',
  'house',
  'tower',
  'hospital',
  'tank',
  'depot',
  'watertower',
];

export const TOOL_KINDS: readonly ToolKind[] = [
  'spark',
  'meteor',
  'rain',
  'bulldozer',
  'wind',
];

/** Tools that start a fire. Every day's loadout has at least one. */
export const FIRE_SOURCES: readonly ToolKind[] = ['spark', 'meteor'];

/** Tools are applied at tick 0 in this fixed order (docs/GAME_DESIGN.md section 5). */
export const TOOL_ORDER: readonly ToolKind[] = [
  'rain',
  'bulldozer',
  'wind',
  'meteor',
  'spark',
];

export const DIRECTIONS: readonly Direction[] = ['N', 'E', 'S', 'W'];

/** Row/col step for each wind direction. Row 0 is the top, so north is -1. */
export const DIRECTION_STEP: Readonly<
  Record<Direction, { readonly dr: number; readonly dc: number }>
> = {
  N: { dr: -1, dc: 0 },
  E: { dr: 0, dc: 1 },
  S: { dr: 1, dc: 0 },
  W: { dr: 0, dc: -1 },
};

export function isFlammable(element: Element): element is FlammableElement {
  return ELEMENT_RULES[element].flammable;
}

const CHAR_TO_ELEMENT: ReadonlyMap<string, Element> = new Map(
  ELEMENTS.map((e) => [ELEMENT_RULES[e].char, e] as const)
);

export function elementFromChar(char: string): Element | undefined {
  return CHAR_TO_ELEMENT.get(char);
}

export const MAP_CHARS: string = ELEMENTS.map(
  (e) => ELEMENT_RULES[e].char
).join('');
