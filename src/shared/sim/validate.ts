import {
  DIRECTIONS,
  FIRE_SOURCES,
  ELEMENT_RULES,
  FLAMMABLE_ELEMENTS,
  TOOL_KINDS,
} from './elements';
import { footprint } from './footprint';
import { countBuildings, countElement, inBounds, parseMap } from './grid';
import { LOADOUT_SIZE } from './types';
import type { Day, Element, Mission, ToolKind } from './types';

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function isFlammableName(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    (FLAMMABLE_ELEMENTS as readonly string[]).includes(value)
  );
}

/** Number of starting cells with this element, or 0 if the map is broken. */
function starting(elements: readonly Element[], element: string): number {
  return countElement(elements, element as Element);
}

function validateMission(
  mission: Mission,
  elements: readonly Element[]
): string[] {
  const errors: string[] = [];
  const raw: unknown = mission;
  if (typeof raw !== 'object' || raw === null)
    return ['mission must be an object'];
  const method: unknown = (raw as { method?: unknown }).method;
  if (method !== undefined && method !== 'any' && method !== 'burn') {
    errors.push(
      `mission: method must be "any" or "burn", got "${String(method)}"`
    );
  }
  switch (mission.type) {
    case 'destroyCount': {
      if (!isFlammableName(mission.element)) {
        errors.push(
          `mission: "${String(mission.element)}" cannot be destroyed`
        );
        break;
      }
      const available = starting(elements, mission.element);
      if (!isInt(mission.count) || mission.count < 1) {
        errors.push('mission: count must be an integer of at least 1');
      } else if (mission.count > available) {
        errors.push(
          `mission: asks to destroy ${mission.count} ${mission.element} but the map has ${available}`
        );
      }
      break;
    }
    case 'destroyAll': {
      if (!isFlammableName(mission.element)) {
        errors.push(
          `mission: "${String(mission.element)}" cannot be destroyed`
        );
        break;
      }
      // A "destroy all" mission on a map without that element is invalid by design:
      // reject it here instead of letting it fail at runtime.
      if (starting(elements, mission.element) < 1) {
        errors.push(
          `mission: destroyAll ${mission.element} but the map has none`
        );
      }
      break;
    }
    case 'destroyAndSurvive': {
      for (const key of ['destroy', 'survive'] as const) {
        const element = mission[key];
        if (!isFlammableName(element)) {
          errors.push(
            `mission: ${key} "${String(element)}" is not a destroyable element`
          );
        } else if (starting(elements, element) < 1) {
          errors.push(`mission: ${key} ${element} but the map has none`);
        }
      }
      if (mission.destroy === mission.survive) {
        errors.push('mission: destroy and survive must be different elements');
      }
      break;
    }
    case 'destroyPercent': {
      if (
        !isInt(mission.percent) ||
        mission.percent < 1 ||
        mission.percent > 100
      ) {
        errors.push('mission: percent must be an integer from 1 to 100');
      }
      if (countBuildings(elements) < 1)
        errors.push('mission: the map has no buildings');
      break;
    }
    case 'destroyCountAndSurvive': {
      for (const key of ['element', 'survive'] as const) {
        if (!isFlammableName(mission[key])) {
          errors.push(
            `mission: ${key} "${String(mission[key])}" is not a destroyable element`
          );
        } else if (starting(elements, mission[key]) < 1) {
          errors.push(`mission: ${key} ${mission[key]} but the map has none`);
        }
      }
      if (mission.element === mission.survive) {
        errors.push('mission: element and survive must be different elements');
      }
      const available = starting(elements, mission.element);
      if (!isInt(mission.count) || mission.count < 1) {
        errors.push('mission: count must be an integer of at least 1');
      } else if (mission.count > available) {
        errors.push(
          `mission: asks to destroy ${mission.count} ${mission.element} but the map has ${available}`
        );
      }
      break;
    }
    case 'destroyPercentAndSurvive': {
      if (
        !isInt(mission.percent) ||
        mission.percent < 1 ||
        mission.percent > 100
      ) {
        errors.push('mission: percent must be an integer from 1 to 100');
      }
      if (!isFlammableName(mission.survive)) {
        errors.push(
          `mission: survive "${String(mission.survive)}" is not a destroyable element`
        );
      } else if (starting(elements, mission.survive) < 1) {
        errors.push(`mission: survive ${mission.survive} but the map has none`);
      }
      const others = elements.filter(
        (e) => ELEMENT_RULES[e].building && e !== mission.survive
      ).length;
      if (others < 1) {
        errors.push('mission: the map has no buildings besides the survivors');
      }
      break;
    }
    default:
      errors.push(
        `mission: unknown type "${String((raw as { type?: unknown }).type)}"`
      );
  }
  return errors;
}

/**
 * Checks a daily puzzle. Used by the offline catalog validator: it returns every problem
 * found, an empty list means the day is well formed. It does NOT check solvability.
 */
export function validateDay(day: Day): string[] {
  const errors: string[] = [];
  const parsed = parseMap(day.map);
  if ('errors' in parsed) errors.push(...parsed.errors);

  if (!Array.isArray(day.loadout) || day.loadout.length !== LOADOUT_SIZE) {
    errors.push(`loadout must have exactly ${LOADOUT_SIZE} tools`);
  } else {
    for (const tool of day.loadout) {
      if (!TOOL_KINDS.includes(tool))
        errors.push(`loadout: unknown tool "${String(tool)}"`);
    }
    if (!day.loadout.some((tool) => FIRE_SOURCES.includes(tool))) {
      errors.push('loadout needs a fire source (spark or meteor)');
    }
  }

  errors.push(
    ...validateMission(day.mission, 'elements' in parsed ? parsed.elements : [])
  );
  return errors;
}

/**
 * Checks tool placements against the day's loadout and the board. The server calls this
 * on untrusted input, so it accepts `unknown` and checks every field.
 */
export function validatePlacements(day: Day, placements: unknown): string[] {
  if (!Array.isArray(placements)) return ['placements must be an array'];
  const errors: string[] = [];
  const left = new Map<ToolKind, number>();
  for (const tool of day.loadout) left.set(tool, (left.get(tool) ?? 0) + 1);

  placements.forEach((raw: unknown, i) => {
    const label = `placement ${i}`;
    if (typeof raw !== 'object' || raw === null) {
      errors.push(`${label}: must be an object`);
      return;
    }
    const p = raw as Record<string, unknown>;
    const tool = p['tool'];
    if (
      typeof tool !== 'string' ||
      !(TOOL_KINDS as readonly string[]).includes(tool)
    ) {
      errors.push(`${label}: unknown tool "${String(tool)}"`);
      return;
    }
    const kind = tool as ToolKind;
    const remaining = left.get(kind) ?? 0;
    if (remaining < 1) {
      errors.push(`${label}: the loadout has no more "${kind}" to use`);
    } else {
      left.set(kind, remaining - 1);
    }

    if (kind === 'wind') {
      if (
        typeof p['dir'] !== 'string' ||
        !(DIRECTIONS as readonly string[]).includes(p['dir'])
      ) {
        errors.push(`${label}: wind needs a direction N, E, S or W`);
      }
      return;
    }

    const row = p['row'];
    const col = p['col'];
    if (!isInt(row) || !isInt(col)) {
      errors.push(`${label}: ${kind} needs integer row and col`);
      return;
    }
    if (!inBounds(row, col)) {
      errors.push(`${label}: (${row}, ${col}) is outside the board`);
      return;
    }
    if (kind === 'bulldozer') {
      const orientation = p['orientation'];
      if (orientation !== 'h' && orientation !== 'v') {
        errors.push(`${label}: bulldozer needs orientation "h" or "v"`);
      } else if (
        !footprint({ tool: 'bulldozer', row, col, orientation }).fits
      ) {
        errors.push(
          `${label}: the bulldozer line from (${row}, ${col}) does not fit on the board`
        );
      }
    }
  });
  return errors;
}
