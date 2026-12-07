import { memo, useMemo, useRef } from 'react';
import type { CSSProperties, PointerEvent, ReactNode } from 'react';
import { GRID_SIZE } from '../../shared/sim';
import type { Cell, Direction, FrameEvents, ToolKind } from '../../shared/sim';
import { hashCell, planCars, roadTileName, waterTileName } from './terrain';
import { ANIMATED_PROPS } from './decor';
import { fxKind, lampSide } from './lights';
import { layoutKey, planLots } from './lots';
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
  /** Meteor only: the ring the shockwave will reach, drawn lighter than the crater. */
  previewRing?: ReadonlySet<number>;
  /**
   * A cell tool is picked: the board aims and places. Hover (mouse) or a finger that is down
   * shows the preview, dragging adjusts it, letting go over the board places, letting go
   * outside cancels. A quick tap places at once.
   */
  aiming: boolean;
  onAim: (cell: { row: number; col: number } | null) => void;
  onPlace: (row: number, col: number) => void;
  /** Cells covered by tools already placed. */
  placed: ReadonlySet<number>;
  /** Small tool icon on the anchor cell of each placed tool. */
  markers: ReadonlyMap<number, ToolKind>;
  inspected: number | null;
  wind: WindArrow | null;
  onTap: (row: number, col: number) => void;
  /** Community heatmap: a shade 0..4 per cell, row-major. Null when it is not shown. */
  heat?: readonly number[] | null;
}

const EMPTY: ReadonlySet<number> = new Set();
// No orange car: fire is the loudest orange on the board.
const CAR_SPRITES = ['carTeal0', 'carPurple0'] as const;

function BoardView({
  cells,
  events,
  tick,
  preview,
  previewRing = EMPTY,
  aiming,
  onAim,
  onPlace,
  placed,
  markers,
  inspected,
  wind,
  onTap,
  heat = null,
}: BoardProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  const lastAim = useRef(-1);
  // The click that follows the release of a placement must not also inspect the cell.
  const swallowClick = useRef(false);

  /** The cell under the pointer, or null off the board. Plain geometry: no hit testing. */
  const cellAt = (e: PointerEvent): { row: number; col: number } | null => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return null;
    const x = (e.clientX - rect.left) / (rect.width / GRID_SIZE);
    const y = (e.clientY - rect.top) / (rect.height / GRID_SIZE);
    if (x < 0 || y < 0 || x >= GRID_SIZE || y >= GRID_SIZE) return null;
    return { row: Math.floor(y), col: Math.floor(x) };
  };
  const aimAt = (cell: { row: number; col: number } | null) => {
    const key = cell === null ? -1 : cell.row * GRID_SIZE + cell.col;
    if (key === lastAim.current) return;
    lastAim.current = key;
    onAim(cell);
  };
  const onPointerDown = (e: PointerEvent) => {
    swallowClick.current = false;
    if (!aiming || (e.pointerType === 'mouse' && e.button !== 0)) return;
    pressed.current = true;
    try {
      // Keeps the moves coming when the finger slides off the board (release there cancels).
      boardRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Not an active pointer (some embedded webviews): the board still works without it.
    }
    aimAt(cellAt(e));
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!aiming) return;
    // A finger only aims while it is down. A mouse also aims on hover.
    if (pressed.current || e.pointerType === 'mouse') aimAt(cellAt(e));
  };
  const onPointerUp = (e: PointerEvent) => {
    if (!pressed.current) return;
    pressed.current = false;
    const cell = cellAt(e);
    lastAim.current = -1;
    swallowClick.current = true;
    if (cell === null) onAim(null);
    else onPlace(cell.row, cell.col);
  };
  const onPointerCancel = () => {
    if (!pressed.current) return;
    pressed.current = false;
    lastAim.current = -1;
    onAim(null);
  };
  const onPointerLeave = (e: PointerEvent) => {
    if (aiming && !pressed.current && e.pointerType === 'mouse') aimAt(null);
  };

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

  // A Meteor impact is on the first frame (the tools are applied at tick 0). The streak, the
  // flash and the shake play first; the crater and the fire ring show up right after them.
  const impact =
    tick === 0
      ? (events?.blasts.find((b) => b.kind === 'shock') ?? null)
      : null;

  const isRoad = (r: number, c: number) =>
    cells[r * GRID_SIZE + c]?.element === 'road';
  const isWater = (r: number, c: number) =>
    cells[r * GRID_SIZE + c]?.element === 'pond';
  // A few cars that cross the board on its streets, from one edge to the other. They only ever
  // pass over road cells, and roads never change, so the plan is made once per layout.
  const roadKey = cells.map((c) => (c.element === 'road' ? '=' : '.')).join('');
  const carPlan = useMemo(
    () =>
      planCars(
        (r, c) => roadKey.charAt(r * GRID_SIZE + c) === '=',
        GRID_SIZE,
        5
      ),
    [roadKey]
  );
  const cars = carPlan.cars;
  // The lots (plaza, parking, park...) only depend on which cells are empty, road or water.
  const layout = layoutKey(cells);
  const lots = useMemo(() => planLots(layout), [layout]);

  return (
    <div
      ref={boardRef}
      className={`board${impact !== null ? ' quake' : ''}${aiming ? ' aiming' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onPointerLeave={onPointerLeave}
      onClickCapture={(e) => {
        if (!swallowClick.current) return;
        swallowClick.current = false;
        e.stopPropagation();
        e.preventDefault();
      }}
      onContextMenu={(e) => e.preventDefault()}
      role="grid"
      aria-label="City, 12 by 12"
    >
      {cells.map((cell, i) => {
        const row = Math.floor(i / GRID_SIZE);
        const col = i % GRID_SIZE;
        const classes = ['cell', `e-${cell.element}`];
        // The floor of an empty cell is a city lot: plaza, parking, park, sidewalk.
        const lot = cell.element === 'empty' ? (lots[i] ?? null) : null;
        if (lot !== null) classes.push(`spr-${lot.tile}`);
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
        if (impact !== null && destroyed.has(i)) classes.push('after-impact');
        if (impact !== null && ignited.has(i))
          classes.push('after-impact-fire');
        if (bulldozed.has(i)) classes.push('ev-bulldoze');
        if (wetted.has(i)) classes.push('ev-wet');
        if (placed.has(i)) classes.push('placed');
        if (preview.has(i)) classes.push('pv');
        else if (previewRing.has(i)) classes.push('pv-ring');
        if (inspected === i) classes.push('inspected');
        const marker = markers.get(i);
        // Little lights: windows and a beacon on intact buildings, lamps along the roads.
        const phase = { '--ph': hashCell(row, col) % 8 } as CSSProperties;
        const kind = cell.status === 'intact' ? fxKind(cell.element) : null;
        let fx: ReactNode = null;
        if (kind !== null) {
          fx = (
            <>
              {(kind === 'house' || kind === 'tower') && (
                <span className={`fx lights-${kind}`} style={phase} />
              )}
              {kind !== 'house' && (
                <span className={`fx beacon-${kind}`} style={phase} />
              )}
              {kind === 'house' && roofOfHouse(hashCell(row, col), phase)}
              {kind === 'tower' && roofOfTower(hashCell(row, col), phase)}
            </>
          );
        } else if (cell.element === 'empty' && lot !== null) {
          const prop = lot.prop;
          const animated = prop !== null && ANIMATED_PROPS.includes(prop);
          if (prop !== null) {
            fx = (
              <span
                className={`deco ${
                  animated
                    ? `anim-${prop.slice(4).toLowerCase()}`
                    : `spr-${prop}`
                }${lot.corner ? ` corner-${lot.corner}` : ''}`}
                style={phase}
              />
            );
          }
          const side =
            prop === null
              ? lampSide(
                  hashCell(row, col),
                  col < GRID_SIZE - 1 && isRoad(row, col + 1),
                  col > 0 && isRoad(row, col - 1)
                )
              : null;
          if (side !== null) {
            fx = <span className={`fx lamp lamp-${side}`} style={phase} />;
          }
        }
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
            {fx}
            {(heat?.[i] ?? 0) > 0 && <span className={`heat h${heat?.[i]}`} />}
          </button>
        );
      })}
      {cars.length > 0 && (
        <div className="cars" aria-hidden>
          <style>{carPlan.css}</style>
          {cars.map((car, n) => (
            <span
              key={`${car.name}-${n}`}
              className="car-move"
              style={
                {
                  '--trip': car.name,
                  '--dur': `${car.seconds}s`,
                  '--delay': `${-car.phase * car.seconds}s`,
                } as CSSProperties
              }
            >
              <span
                className={`car spr-${CAR_SPRITES[car.kind % CAR_SPRITES.length]}`}
              />
            </span>
          ))}
        </div>
      )}
      {events?.blasts.map((b) => {
        const row = Math.floor(b.cell / GRID_SIZE);
        const col = b.cell % GRID_SIZE;
        const span = b.kind === 'ring' ? 3 : 5;
        return (
          <span
            key={`${tick}-${b.cell}`}
            className={b.kind === 'shock' ? 'blast shock' : 'blast'}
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
      {impact !== null && <MeteorImpact cell={impact.cell} />}
      {wind !== null && (
        <span className={`wind-arrow ${wind.dir} ${wind.kind}`} aria-hidden />
      )}
    </div>
  );
}

/**
 * Small static details on a house roof, one thing per house: an air conditioner, a chimney
 * that smokes, a satellite dish or an awning over the door. About one house in six has
 * nothing, so the street does not look stamped.
 */
function roofOfHouse(h: number, phase: CSSProperties): ReactNode {
  switch (h % 6) {
    case 0:
      return <span className="deco spr-roofBox" />;
    case 1:
      return (
        <>
          <span className="deco spr-roofChimney" />
          <span className="deco puff spr-puffHouse" style={phase} />
        </>
      );
    case 2:
      return <span className="deco spr-roofDish" />;
    case 3:
      return <span className="deco spr-roofAwning" />;
    case 4:
      return (
        <>
          <span className="deco spr-roofDish" />
          <span className="deco spr-roofAwning" />
        </>
      );
    default:
      return null;
  }
}

/** Air conditioners on a tower roof, one in three with a puff of steam. */
function roofOfTower(h: number, phase: CSSProperties): ReactNode {
  switch (h % 3) {
    case 0:
      return <span className="deco spr-roofAc" />;
    case 1:
      return (
        <>
          <span className="deco spr-roofAc" />
          <span className="deco puff spr-puffTower" style={phase} />
        </>
      );
    default:
      return null;
  }
}

// Where each piece of debris flies, in cells from the impact: a few specks, not a fireworks show.
const DEBRIS: readonly (readonly [number, number])[] = [
  [-2, -1],
  [2, -2],
  [-1, 2],
  [2, 1],
  [0, -2],
  [-2, 2],
];

/** The Meteor: a streak from above, a flash over the crater, and debris. All CSS, no state. */
function MeteorImpact({ cell }: { cell: number }) {
  const row = Math.floor(cell / GRID_SIZE);
  const col = cell % GRID_SIZE;
  const at = { '--r': row, '--c': col } as CSSProperties;
  return (
    <>
      <span className="meteor-fall" style={at} aria-hidden />
      <span
        className="impact-flash"
        style={{ '--r': row - 1, '--c': col - 1, '--n': 3 } as CSSProperties}
        aria-hidden
      />
      {DEBRIS.map(([dx, dy], n) => (
        <span
          key={n}
          className={`debris d${n % 2}`}
          style={{ ...at, '--dx': dx, '--dy': dy } as CSSProperties}
          aria-hidden
        />
      ))}
    </>
  );
}

export const Board = memo(BoardView);
