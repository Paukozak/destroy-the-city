import { describe, expect, it } from 'vitest';
import { DAYS, DAY_IDS } from '../../shared/days';
import { parseMap } from '../../shared/sim';
import {
  GROUND_SPRITES,
  ROAD_E,
  ROAD_N,
  ROAD_S,
  ROAD_W,
  allRoadTiles,
  alternativeRoute,
  findLanes,
  findRoutes,
  groundSprite,
  hashCell,
  planCars,
  roadMask,
  roadRows,
  roadTileName,
  routeKeyframes,
  NOTCH_NE,
  NOTCH_SW,
  allWaterTiles,
  rippleRows,
  waterMask,
  waterNotch,
  waterRows,
  waterTileName,
} from './terrain';

const grid = (rows: string[]) => (r: number, c: number) =>
  rows[r]?.charAt(c) === '=';

describe('ground', () => {
  it('is deterministic: the same cell always gets the same tile', () => {
    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < 12; c++) {
        expect(groundSprite(r, c, false)).toBe(groundSprite(r, c, false));
        expect(groundSprite(r, c, true)).toBe(groundSprite(r, c, true));
        expect(hashCell(r, c)).toBe(hashCell(r, c));
      }
    }
  });

  it('is mostly plain pavement with only a few grass patches', () => {
    const counts = new Map<string, number>();
    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < 12; c++) {
        const name = groundSprite(r, c, false);
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
    }
    const grass = (counts.get('grassA') ?? 0) + (counts.get('grassB') ?? 0);
    expect(grass).toBeGreaterThan(0);
    expect(grass).toBeLessThan(144 * 0.2);
    for (const name of ['pave0', 'pave1', 'pave2']) {
      expect(counts.get(name) ?? 0).toBeGreaterThan(0);
    }
    for (const name of counts.keys()) expect(GROUND_SPRITES).toContain(name);
  });

  it('gives cells next to a road a sidewalk, and never grass', () => {
    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < 12; c++) {
        expect(groundSprite(r, c, true)).toMatch(/^walk[012]$/);
      }
    }
  });
});

describe('road autotile', () => {
  it('sees its road neighbours', () => {
    const is = grid(['...', '===', '.=.']);
    expect(roadMask(is, 3, 1, 1)).toBe(ROAD_E | ROAD_W | ROAD_S);
    expect(roadMask(is, 3, 1, 0)).toBe(ROAD_E | ROAD_W); // west is off the board
    expect(roadMask(is, 3, 2, 1)).toBe(ROAD_N | ROAD_S); // south is off the board
  });

  it('keeps going past the board edge', () => {
    const is = grid(['.=.', '.=.', '.=.']);
    expect(roadMask(is, 3, 0, 1)).toBe(ROAD_N | ROAD_S);
    expect(roadMask(is, 3, 2, 1)).toBe(ROAD_N | ROAD_S);
  });

  it('does not sprout a branch off the board for a road that runs along the edge', () => {
    const is = grid(['=..', '=..', '=..']);
    expect(roadMask(is, 3, 1, 0)).toBe(ROAD_N | ROAD_S); // no west branch
    expect(roadMask(is, 3, 0, 0)).toBe(ROAD_N | ROAD_S);
    expect(roadMask(is, 3, 2, 0)).toBe(ROAD_N | ROAD_S);
  });

  it('a road that meets the edge has no end cap and no curb across the border', () => {
    const is = grid(['.=.', '.=.', '.=.']);
    const top = roadMask(is, 3, 0, 1);
    const bottom = roadMask(is, 3, 2, 1);
    expect(top).toBe(ROAD_N | ROAD_S);
    expect(bottom).toBe(ROAD_N | ROAD_S);
    const tile = allRoadTiles()[roadTileName(is, 3, 0, 1)] ?? [];
    // The asphalt reaches the first and the last pixel row, with only the side curbs.
    expect(tile[0]).toBe('.ljjjjjjjjjjjjl.');
    expect(tile[15]).toBe('.ljjjjjjjjjjjjl.');
    // A horizontal road meeting a side edge, the same.
    const side = grid(['...', '===', '...']);
    const west = (allRoadTiles()[roadTileName(side, 3, 1, 0)] ?? []).map(
      (row) => row.charAt(0)
    );
    const east = (allRoadTiles()[roadTileName(side, 3, 1, 2)] ?? []).map(
      (row) => row.charAt(15)
    );
    expect(west.join('')).toBe('.ljjjjjjjjjjjjl.');
    expect(east.join('')).toBe('.ljjjjjjjjjjjjl.');
  });

  it('makes a 16x16 tile for every tile name', () => {
    const tiles = allRoadTiles();
    expect(Object.keys(tiles).length).toBeGreaterThanOrEqual(16);
    for (const rows of Object.values(tiles)) {
      expect(rows).toHaveLength(16);
      for (const row of rows) expect(row).toMatch(/^[.ljoqW]{16}$/);
    }
  });

  it('runs the asphalt strip unbroken from cell to cell', () => {
    const ns = roadRows(ROAD_N | ROAD_S);
    expect(ns[0]).toBe(ns[15]);
    // Asphalt 12 wide with a curb on each side and a sliver of sidewalk beyond it.
    expect(ns[6]).toBe('.ljjjjjjjjjjjjl.'); // y=6: between two dashes
    expect(ns[2]).toBe('.ljjjjjoojjjjjl.'); // y=2: a lane dash
  });

  it('lines the lane dashes up across cells', () => {
    const ns = roadRows(ROAD_N | ROAD_S);
    // Dashes repeat every 8 rows, which divides the tile: row y and y+8 match.
    for (let y = 0; y < 8; y++) expect(ns[y]).toBe(ns[y + 8]);
    const ew = roadRows(ROAD_E | ROAD_W);
    const col = (rows: string[], x: number) =>
      rows.map((r) => r.charAt(x)).join('');
    for (let x = 0; x < 8; x++) expect(col(ew, x)).toBe(col(ew, x + 8));
  });

  it('paints a crosswalk on a straight road next to a junction, and only there', () => {
    // A vertical road crossing a horizontal one at row 2.
    const is = grid(['.=.', '.=.', '===', '.=.', '.=.']);
    expect(roadTileName(is, 5, 1, 1)).toBe(`road${ROAD_N | ROAD_S}_${ROAD_S}`);
    expect(roadTileName(is, 5, 3, 1)).toBe(`road${ROAD_N | ROAD_S}_${ROAD_N}`);
    expect(roadTileName(is, 5, 2, 1)).toBe(`road15_0`);
    const far = roadTileName(is, 5, 0, 1);
    expect(far.split('_')[1]).toBe('0');
    const zebra = roadRows(ROAD_N | ROAD_S, ROAD_S);
    expect(zebra.slice(12).join('')).toContain('W');
    expect(zebra.slice(0, 8).join('')).not.toContain('W');
  });

  it('draws no manholes: no dark dot on any road tile or sidewalk', () => {
    const tiles = allRoadTiles();
    for (const rows of Object.values(tiles)) {
      expect(rows.join('')).not.toContain('q');
    }
    expect(GROUND_SPRITES).not.toContain('walk2');
    for (let row = 0; row < 40; row++) {
      for (let col = 0; col < 40; col++) {
        expect(['walk0', 'walk1']).toContain(groundSprite(row, col, true));
      }
    }
  });

  it('names every road tile roadTileName can return', () => {
    const tiles = allRoadTiles();
    // Every name roadTileName can return exists as a tile.
    const is = grid(['.=.', '.=.', '===', '.=.', '.=.']);
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 3; c++) {
        if (is(r, c))
          expect(Object.keys(tiles)).toContain(roadTileName(is, 5, r, c));
      }
    }
  });

  it('has no lane dash running through the middle of a junction', () => {
    const cross = roadRows(ROAD_N | ROAD_E | ROAD_S | ROAD_W);
    expect(cross[7]?.slice(4, 12)).toBe('jjjjjjjj');
  });

  it('leaves west and east curbs alone on a vertical road', () => {
    const ns = roadRows(ROAD_N | ROAD_S);
    expect(ns[3]?.charAt(1)).toBe('l');
    expect(ns[3]?.charAt(14)).toBe('l');
    expect(ns[3]?.charAt(ROAD_W)).toBeDefined();
  });
});

describe('cars', () => {
  it('finds straight runs of road, longest first', () => {
    const is = grid(['.=..', '.=..', '.=..', '.===', '....']);
    const lanes = findLanes(is, 5, 3);
    expect(lanes[0]).toEqual({ axis: 'v', row: 0, col: 1, length: 4 });
    expect(lanes).toHaveLength(2);
  });

  it('plans cars that cross the board edge to edge, spaced out on a shared route', () => {
    const rows = ['.=.', '.=.', '.=.', '.=.', '.=.'];
    const plan = planCars(grid(rows), 5, 3);
    expect(plan.cars).toHaveLength(3);
    // Two ways on the route: 2 cars one way (half a trip apart), 1 the other.
    const phases = plan.cars.map((c) => c.phase).sort();
    expect(phases).toEqual([0, 0, 0.5]);
    expect(new Set(plan.cars.map((c) => c.name)).size).toBe(2);
  });

  it('routes go from one edge to another and turn at corners', () => {
    // An L: enters at the left edge, turns down at column 3 and leaves at the bottom.
    const rows = ['....', '===.', '..=.', '..=.'];
    const routes = findRoutes(grid(rows), 4);
    expect(routes).toHaveLength(1);
    const route = routes[0] ?? [];
    expect(route[0]).toEqual([1, 0]);
    expect(route[route.length - 1]).toEqual([3, 2]);
    for (const [r, c] of route) expect(rows[r]?.charAt(c)).toBe('=');
    const css = routeKeyframes('t', route);
    // Starts one cell outside the left edge, ends one cell outside the bottom edge.
    expect(css).toContain(
      'translate(calc(var(--cell) * -1),calc(var(--cell) * 1)) rotate(90deg)'
    );
    expect(css).toContain(
      'translate(calc(var(--cell) * 2),calc(var(--cell) * 4)) rotate(180deg)'
    );
    expect(css.startsWith('@keyframes t{0.000%')).toBe(true);
  });

  it('drives a street that is cut short by a junction all the way through it', () => {
    const rows = ['..=...', '..=...', '.====.', '.=..=.', '.====.', '..=...'];
    const routes = findRoutes(grid(rows), 6);
    expect(routes).toHaveLength(1);
    const route = routes[0] ?? [];
    expect(route[0]).toEqual([0, 2]);
    expect(route[route.length - 1]).toEqual([5, 2]);
  });

  it('sends the way back round the other side of a ring street', () => {
    const rows = ['..=...', '..=...', '.====.', '.=..=.', '.====.', '..=...'];
    const is = grid(rows);
    const route = findRoutes(is, 6)[0] ?? [];
    const other = alternativeRoute(is, 6, route);
    expect(other).not.toBeNull();
    const cols = (r: readonly (readonly [number, number])[]) =>
      new Set(r.map(([, c]) => c));
    // One way runs down column 1, the other down column 4.
    expect(cols(route).has(1) !== cols(other ?? []).has(1)).toBe(true);
    expect(cols(route).has(4) !== cols(other ?? []).has(4)).toBe(true);
    // A plain street has no other way.
    const plain = grid(['.=.', '.=.', '.=.', '.=.', '.=.']);
    expect(
      alternativeRoute(plain, 5, findRoutes(plain, 5)[0] ?? [])
    ).toBeNull();
  });

  it('plans no cars on a closed ring or without roads', () => {
    expect(planCars(grid(['....', '....']), 4).cars).toEqual([]);
    const ring = ['....', '.==.', '.==.', '....'];
    expect(planCars(grid(ring), 4)).toEqual({ css: '', cars: [] });
  });

  it('is deterministic', () => {
    const is = grid(['.=.', '.=.', '.=.']);
    expect(planCars(is, 3)).toEqual(planCars(is, 3));
  });
});

describe('water', () => {
  const isWater = (rows: string[]) => (r: number, c: number) =>
    rows[r]?.charAt(c) === '~';

  it('sees its water neighbours, and keeps going past the board edge', () => {
    const is = isWater(['~~.', '...', '...']);
    expect(waterMask(is, 3, 0, 0)).toBe(ROAD_N | ROAD_E | ROAD_W); // edges count as water
    expect(waterMask(is, 3, 0, 1)).toBe(ROAD_N | ROAD_W);
    expect(waterMask(is, 3, 1, 1)).toBe(ROAD_N); // only the pond above it
  });

  it('is a deterministic tile name per cell', () => {
    const is = isWater(['...', '.~.', '...']);
    expect(waterTileName(is, 3, 1, 1)).toBe(waterTileName(is, 3, 1, 1));
    expect(waterTileName(is, 3, 1, 1)).toBe('water0_0');
  });

  it('is water all the way to the edge of the tile where it joins more water', () => {
    // All four sides open: no shore anywhere, so the tile is water except the ripples.
    const open = waterRows(15, 0).join('');
    expect(open).not.toContain('u');
    expect(open).not.toContain('.');
  });

  it('draws a shore only on the sides that are not water, with rounded corners', () => {
    const lone = waterRows(0, 0);
    expect(lone[0]).toBe('..uuuuuuuuuuuu..');
    expect(lone[15]).toBe('..uuuuuuuuuuuu..');
    expect(lone[8]?.[0]).toBe('u');
    expect(lone[8]?.[15]).toBe('u');
    // Water to the east: no shore on that side, so the column runs on into the next cell.
    const east = waterRows(ROAD_E, 0);
    for (let y = 2; y < 14; y++) expect(east[y]?.[15]).not.toBe('u');
    expect(east[0]?.[15]).toBe('u'); // the shore along the top reaches the edge
  });

  it('ripples never touch the shore', () => {
    for (const layout of [0, 1]) {
      rippleRows(layout).forEach((row, y) =>
        [...row].forEach((ch, x) => {
          if (ch !== 't') return;
          expect(x).toBeGreaterThan(1);
          expect(x).toBeLessThan(14);
          expect(y).toBeGreaterThan(1);
          expect(y).toBeLessThan(14);
        })
      );
    }
  });

  it('closes the shore at a concave corner (a bend in a river)', () => {
    // Water above, left and right, land below and at both top diagonals.
    const edge = isWater(['.~.', '~~~', '...']);
    expect(waterNotch(edge, 3, 1, 1)).toBe(NOTCH_NE | 8);
    // A fully surrounded cell has none.
    const full = isWater(['~~~', '~~~', '~~~']);
    expect(waterNotch(full, 3, 1, 1)).toBe(0);
    // Without the notch that corner pixel is water; with it, it is shore.
    expect(waterRows(15, 0)[0]?.[0]).toBe('s');
    expect(waterRows(15, 8)[0]?.[0]).toBe('u');
    expect(waterRows(15, NOTCH_NE)[0]?.[15]).toBe('u');
    expect(waterRows(15, NOTCH_SW)[15]?.[0]).toBe('u');
  });

  it('has a tile for every mask and notch that can be asked for', () => {
    const tiles = allWaterTiles();
    for (const rows of Object.values(tiles)) {
      expect(rows).toHaveLength(16);
      for (const row of rows) expect(row).toMatch(/^[.su]{16}$/);
    }
    // A river bend: water N, E and W of a cell, land at its north-west diagonal.
    const is = isWater(['.~.', '~~~', '...']);
    expect(tiles[waterTileName(is, 3, 1, 1)]).toBeDefined();
    // A lone cell and a lake interior.
    expect(tiles.water0_0).toBeDefined();
    expect(tiles.water15_0).toBeDefined();
    expect(tiles.water15_15).toBeDefined();
  });
});

describe('cars on the catalog days', () => {
  it('every day has cars, each driving edge to edge over road cells only', () => {
    for (const id of DAY_IDS) {
      const parsed = parseMap(
        (DAYS[id] as NonNullable<(typeof DAYS)[string]>).map
      );
      if (!('elements' in parsed)) throw new Error('bad map');
      const isRoad = (r: number, c: number) =>
        parsed.elements[r * 12 + c] === 'road';
      const routes = findRoutes(isRoad, 12);
      expect(routes.length, id).toBeGreaterThan(0);
      for (const route of routes) {
        const first = route[0] as readonly [number, number];
        const last = route[route.length - 1] as readonly [number, number];
        const onEdge = (p: readonly [number, number]) =>
          p[0] === 0 || p[1] === 0 || p[0] === 11 || p[1] === 11;
        expect(onEdge(first) && onEdge(last), id).toBe(true);
        for (const [r, c] of route) expect(isRoad(r, c), id).toBe(true);
      }
      expect(planCars(isRoad, 12).cars.length, id).toBe(5);
    }
  });
});
