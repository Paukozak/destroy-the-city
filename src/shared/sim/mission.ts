import { ELEMENT_RULES } from './elements';
import { cellAt } from './grid';
import type { Cell, Element, Mission, MissionProgress } from './types';

/** True if the cell was destroyed during the run. Bulldozed cells are NOT destroyed. */
function wasDestroyed(final: Cell): boolean {
  return final.status === 'destroyed';
}

/**
 * Evaluates a mission against the final board.
 * - `start` is the starting element of every cell.
 * - A bulldozed building counts as NOT destroyed, and it does not survive either
 *   (it no longer holds its original element). It still counts in percentage denominators.
 * - A degenerate mission (nothing to destroy) is never passed. The day validator rejects
 *   those days, so this only guards against bad data.
 */
export function evaluateMission(
  mission: Mission,
  start: readonly Element[],
  final: readonly Cell[]
): MissionProgress {
  const countWhere = (
    test: (element: Element, cell: Cell) => boolean
  ): number => {
    let total = 0;
    start.forEach((element, i) => {
      if (test(element, cellAt(final, i))) total++;
    });
    return total;
  };

  switch (mission.type) {
    case 'destroyCount': {
      const current = countWhere(
        (e, c) => e === mission.element && wasDestroyed(c)
      );
      return {
        type: mission.type,
        current,
        target: mission.count,
        passed: current >= mission.count,
      };
    }
    case 'destroyAll': {
      const target = countWhere((e) => e === mission.element);
      const current = countWhere(
        (e, c) => e === mission.element && wasDestroyed(c)
      );
      return {
        type: mission.type,
        current,
        target,
        passed: target > 0 && current === target,
      };
    }
    case 'destroyAndSurvive': {
      const target = countWhere((e) => e === mission.destroy);
      const current = countWhere(
        (e, c) => e === mission.destroy && wasDestroyed(c)
      );
      const survivors = countWhere((e) => e === mission.survive);
      const surviving = countWhere(
        (e, c) =>
          e === mission.survive && c.element === e && c.status !== 'destroyed'
      );
      const passed =
        target > 0 &&
        survivors > 0 &&
        current === target &&
        surviving === survivors;
      return {
        type: mission.type,
        current,
        target,
        passed,
        survivorsLost: survivors - surviving,
      };
    }
    case 'destroyPercent': {
      const total = countWhere((e) => ELEMENT_RULES[e].building);
      const current = countWhere(
        (e, c) => ELEMENT_RULES[e].building && wasDestroyed(c)
      );
      // Integer math only: smallest whole number of buildings that reaches the percentage.
      const target = Math.floor((mission.percent * total + 99) / 100);
      return {
        type: mission.type,
        current,
        target,
        passed: total > 0 && current >= target,
      };
    }
  }
}
