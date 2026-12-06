import { memo, useMemo } from 'react';
import type { CSSProperties } from 'react';
import { GRID_SIZE } from '../../shared/sim';
import type { Cell, Direction, FrameEvents, ToolKind } from '../../shared/sim';
import {
  findLanes,
  groundSprite,
  hashCell,
  planCars,
  roadTileName,
  waterTileName,
} from './terrain';
import { ELEMENT_NAMES } from './text';

export interface WindArrow {
  readonly dir: Direction;
  /** `preview` blinks, `placed` stays on. */
  readonly kind: 'preview' | 'placed';
}

interface BoardProps {
  cells: readonly Cell[];
  /** What just happened in this frame, for the animations. Null while planning. */
  events: FrameEvents | null;
  tick: number;
  /** Cells of the preview footprint. */
  preview: ReadonlySet<number>;
  /** Cells covered by tools already placed. */
  placed: ReadonlySet<number>;
  /** Small tool icon on the anchor cell of each placed tool. */
  markers: ReadonlyMap<number, ToolKind>;
  inspected: number | null;
  wind: WindArrow | null;
  onTap: (row: number, col: number) => void;
}

const EMPTY: ReadonlySet<number> = new Set();
// No orange car: fire is the loudest orange on the board.
const CAR_SPRITES = ['carTeal0', 'carPurple0'] as const;

function BoardView({
  cells,
  events,
  tick,
  preview,
  placed,
  markers,
  inspected,
  wind,
  onTap,
}: BoardProps) {
  const ignited = useMemo(
    () => (events ? new Set(events.ignited) : EMPTY),
    [events]
  );
  const destroyed = useMemo(
    () => (events ? new Set(events.destroyed) : EMPTY),
    [events]
  );
  const bulldozed = useMemo(
    () => (events ? new Set(events.bulldozed) : EMPTY),
    [events]
  );
  const wetted = useMemo(
    () => (events ? new Set(events.wetted) : EMPTY),
    [events]
  );

  const isRoad = (r: number, c: number) =>
    cells[r * GRID_SIZE + c]?.element === 'road';
  const isWater = (r: number, c: number) =>
    cells[r * GRID_SIZE + c]?.element === 'pond';
  const nextToRoad = (r: number, c: number) =>
    (r > 0 && isRoad(r - 1, c)) ||
    (r < GRID_SIZE - 1 && isRoad(r + 1, c)) ||
    (c > 0 && isRoad(r, c - 1)) ||
    (c < GRID_SIZE - 1 && isRoad(r, c + 1));
  // A few cars on the straight roads. They only ever pass over road cells.
  const cars = planCars(findLanes(isRoad, GRID_SIZE));

  return (
    <div className="board" role="grid" aria-label="City, 12 by 12">
      {cells.map((cell, i) => {
        const row = Math.floor(i / GRID_SIZE);
        const col = i % GRID_SIZE;
        const classes = ['cell', `e-${cell.element}`];
        // The floor: pavement, sidewalks next to roads, and roads that join up.
        if (cell.element === 'empty') {
          classes.push(`spr-${groundSprite(row, col, nextToRoad(row, col))}`);
        }
        if (cell.element === 'road') {
          classes.push(`spr-${roadTileName(isRoad, GRID_SIZE, row, col)}`);
        }
        // Ponds join up into lakes, with a shore only on the sides that are not water.
        if (cell.element === 'pond') {
          classes.push(`spr-${waterTileName(isWater, GRID_SIZE, row, col)}`);
        }
        if (cell.status === 'burning') classes.push('burning');
        // Wet ground has two droplet layouts, picked per cell so a wet 3x3 does not look stamped.
        if (cell.wet && cell.element !== 'pond') {
          classes.push('wet', `d${hashCell(row, col) % 2}`);
        }
        // Water gets ripple dashes, in one of two layouts.
        if (cell.element === 'pond')
          classes.push(`rip${hashCell(row, col) % 2}`);
        if (ignited.has(i)) classes.push('ev-ignite');
        if (destroyed.has(i)) classes.push('ev-destroy');
        if (bulldozed.has(i)) classes.push('ev-bulldoze');
        if (wetted.has(i)) classes.push('ev-wet');
        if (placed.has(i)) classes.push('placed');
        if (preview.has(i)) classes.push('pv');
        if (inspected === i) classes.push('inspected');
        const marker = markers.get(i);
        // Each tree and ruin sways/flickers on its own beat: a fixed offset per cell.
        const style =
          cell.element === 'tree' || cell.element === 'ruins'
            ? ({ '--ph': hashCell(row, col) % 8 } as CSSProperties)
            : undefined;
        return (
          <button
            key={i}
            type="button"
            className={classes.join(' ')}
            style={style}
            aria-label={`Row ${row + 1}, column ${col + 1}: ${ELEMENT_NAMES[cell.element]}`}
            onClick={() => onTap(row, col)}
          >
            {marker !== undefined && <span className={`marker m-${marker}`} />}
          </button>
        );
      })}
      {cars.length > 0 && (
        <div className="cars" aria-hidden>
          {cars.map((car, n) => {
            const { lane } = car;
            const vertical = lane.axis === 'v';
            // Alternate the way of travel from lane to lane.
            const forward = (vertical ? lane.col : lane.row) % 2 === 0;
            const dir = vertical
              ? forward
                ? 'down'
                : 'up'
              : forward
                ? 'right'
                : 'left';
            return (
              <span
                key={`${lane.axis}-${lane.row}-${lane.col}-${n}`}
                className="lane"
                style={
                  {
                    '--r': lane.row,
                    '--c': lane.col,
                    '--w': vertical ? 1 : lane.length,
                    '--h': vertical ? lane.length : 1,
                    '--len': lane.length,
                    '--dur': `${car.seconds}s`,
                    '--delay': `${-car.phase * car.seconds}s`,
                  } as CSSProperties
                }
              >
                <span className={`car-move go-${dir}`}>
                  <span
                    className={`car face-${dir} spr-${CAR_SPRITES[car.kind % CAR_SPRITES.length]}`}
                  />
                </span>
              </span>
            );
          })}
        </div>
      )}
      {events?.blasts.map((b) => {
        const row = Math.floor(b.cell / GRID_SIZE);
        const col = b.cell % GRID_SIZE;
        const span = b.kind === 'ring' ? 3 : 5;
        return (
          <span
            key={`${tick}-${b.cell}`}
            className="blast"
            style={
              {
                '--r': row - (span - 1) / 2,
                '--c': col - (span - 1) / 2,
                '--n': span,
              } as CSSProperties
            }
          />
        );
      })}
      {wind !== null && (
        <span className={`wind-arrow ${wind.dir} ${wind.kind}`} aria-hidden />
      )}
    </div>
  );
}

export const Board = memo(BoardView);
