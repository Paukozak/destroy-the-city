# Destroy the City: Game Design

Status legend used in this document:

- **FIXED**: decided by the designer. Do not change without asking.
- **PROPOSED**: drafted to unblock the engine. The designer can change it. If something here
  feels wrong while building, ask instead of silently changing it.

## 1. Pitch (FIXED)

A new pixel city every day. You get a few tools and one chance to plan the perfect chain
reaction. Fire spreads, tanks explode, water towers flood, and the whole city reacts. Reach the
mission goal, then compare your result with the community.

Title: **Destroy the City**. Tagline candidates: "NEW CITY EVERY DAY".
Tone: playful, retro 90s web, pixel art. No people anywhere in the game.

## 2. Core loop (FIXED)

1. Open the daily post. See a 12x12 city and today's mission.
2. Place your tools on the map (press, drag to aim, let go to place).
3. Press Go. The chain reaction plays out, step by step.
4. Get a score and mission result. See the community heatmap, your streak, and share a card.

One scored attempt per user per day. Practice runs (not scored) are allowed on the client.

## 3. Board and simulation model

Board: 12x12 cells (FIXED), coordinates (row, col), row-major order.

Cell state (PROPOSED):

- element: one of the elements below, or empty ground
- status: `intact` | `burning` | `destroyed` (a destroyed cell becomes Ruins)
- destroyedBy (only on destroyed cells): `burn` (it caught fire and burned down), `meteor` (smashed by
  the Meteor's 3x3 impact) or `dozer` (flattened by the Bulldozer). Missions with method `burn` read it.
- wet: boolean. Wet cells cannot be ignited. Wetness lasts the whole day and never
  extinguishes a cell that is already burning (FIXED).

Time is discrete ticks. Setup happens at tick 0, then the simulation runs tick by tick.
It ends when nothing is burning, with a safety cap of 200 ticks. No effect is ever pending
between ticks (FIXED).

Tick order (FIXED, see section 12 Q5 and Q6), all cells processed in row-major order and
updated simultaneously:

1. Burning cells advance their timer.
2. Intact, dry, flammable cells check ignition: they ignite if the number of burning
   orthogonal neighbors is at least their ignition threshold. Wind adds extra reach
   (see Wind). Every check reads the same snapshot, and that snapshot still includes
   cells whose timer just ran out.
3. Cells whose burn timer ended become destroyed (Ruins) and trigger their destroy effect.
4. Destroy effects resolve in the same tick: all floods first, then all explosion ignitions.
   Cells ignited this way start burning next tick.

Determinism (FIXED): no randomness, no time, no environment. Same input, same output.

## 4. Elements (PROPOSED)

| Element     | Ignites when                            | Burns for | When destroyed                     | Value |
| ----------- | --------------------------------------- | --------- | ---------------------------------- | ----- |
| Tree        | 1 burning neighbor                      | 1 tick    | nothing                            | 1     |
| House       | 1 burning neighbor                      | 2 ticks   | nothing                            | 2     |
| Tower       | 2 burning neighbors                     | 3 ticks   | nothing                            | 5     |
| Hospital    | 2 burning neighbors                     | 2 ticks   | nothing                            | 5     |
| Tank        | 1 burning neighbor or blast ring        | 1 tick    | explodes: ring of 8 neighbors      | 3     |
| Depot       | 2 burning neighbors (not by blast ring) | 2 ticks   | big explosion: 5x5 area            | 6     |
| Water tower | 2 burning neighbors                     | 1 tick    | floods: its 8 neighbors become wet | 3     |
| Road        | never                                   | n/a       | n/a                                | 0     |
| Pond        | never                                   | n/a       | n/a                                | 0     |
| Ruins       | never                                   | n/a       | n/a                                | 0     |

Notes:

- Road is a firebreak. Fire does not cross it by contact.
- Pond is fireproof and works as a wall, just like Road: fire does not cross it by contact.
  Nothing starts the day wet. A building next to a pond burns as usual when the fire reaches
  it from another side (CHANGED: ponds used to wet their 8 neighbors).
- Level design rule: water is never a lone cell. Draw it as a river or a lake of 3 or more
  connected cells (it may run off the board edge). days.test.ts checks this for every day.
- Ruins come from destroyed cells and may also be placed in the starting map as obstacles.
- Explosions: only a DESTROYED explosive detonates (FIXED). A burning one does not.
- A blast ring ignites dry flammable cells but does not ignite wet cells (FIXED).
- Depot is reinforced: a blast ring from a Tank does not ignite it, so a Depot next to a
  Tank blast survives and does not go off (FIXED). It ignites only from real neighboring
  fire (2 burning neighbors).
- A Tank next to a Tank blast ring does ignite, burn 1 tick, then explode. That is the
  chain reaction the game is about.
- An explosion (Tank ring or Depot 5x5) only IGNITES. It never destroys by itself (FIXED, Q1).
  It ignores the neighbor threshold, so it also ignites Tower, Hospital and Water tower.
  It never ignites a Depot, including the 5x5 blast of another Depot (FIXED, Q1).
- Road, Pond, Ruins and empty ground are immune to Meteor and Bulldozer (FIXED, Q3).
- The Meteor's shockwave works like a blast ring: it ignores neighbor thresholds, skips wet cells and
  never ignites a Depot (FIXED, designer request, Dec 7).

## 5. Tools (names FIXED, exact effect PROPOSED)

Tools are applied at tick 0 in this fixed order: Rain, Bulldozer, Wind, Meteor, Spark.

| Tool      | Effect                                                                                                                                                                                     |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Spark     | Ignites 1 chosen cell. The cell must be flammable, dry and intact, or the plan is rejected (Spark guard, Q12).                                                                             |
| Meteor    | Instantly destroys a 3x3 area centered on the chosen cell (clipped at the edges). Destroyed cells trigger their destroy effects, then a shockwave ignites the ring of cells at distance 2. |
| Rain      | Makes a 3x3 area wet.                                                                                                                                                                      |
| Bulldozer | Demolishes a straight line of 3 cells: they count as DESTROYED (full value) but trigger NO effects (Q10). Acts as a firebreak.                                                             |
| Wind      | Picks one direction (N, E, S, W). Each burning cell also counts as a burning neighbor for the cell 2 tiles away in that direction. Fire can jump a 1-cell road.                            |

Each day defines a fixed loadout of 3 tool uses (FIXED: 3 per day). The loadout always includes
at least one fire source (Spark or Meteor) so a solution exists.

Placements (FIXED, Q4). Coordinates are (row, col), 0-based, row 0 at the top:

- Spark: a flammable, dry, intact cell, after Rain, Bulldozer, Wind and Meteor have been applied (so a
  Rain, a Dozer line or a Meteor on that cell makes it invalid). Ignites it directly, even a Tower or
  Depot, with no neighbor threshold (Q8). A Spark on bare ground, decoration, road, water, ruins, a wet
  cell or a destroyed or already burning cell has nothing to light: the whole plan is rejected, by the
  engine and therefore by the server (Spark guard, Q12). The client shows that preview in red and does
  not place it. `canLightCell` in `src/shared/sim` is the one rule both use.
- Meteor: the chosen cell is the center of the 3x3 crater. It is clipped at the board edges, like
  Rain. The crater destroys every flammable cell in it (wet or not), counted as destroyed for score and
  missions (method `burn` excepted, see section 6), and the destroy effects (explosions, floods) resolve in the usual
  order: floods first, then explosions. After that the SHOCKWAVE: the cells at distance 2 from the
  center (the ring around the 3x3, clipped) ignite if they are dry, flammable and intact. It ignores
  neighbor thresholds (a Tower or Hospital ignites at once), does not ignite wet cells, burning or
  destroyed cells, or a Depot. The Meteor is a fire source for the loadout rule.
- Rain: the chosen cell is the center of the 3x3. It is clipped at the board edges.
- Bulldozer: the chosen cell is the start, plus an orientation `h` (goes right) or `v` (goes down).
  All 3 cells must fit on the board.
- Wind: only a direction. It blows during every tick of the run.
- Each loadout tool is used at most once, and fewer than 3 placements are allowed (practice).
  Any invalid placement makes the whole submission invalid: the engine returns errors and
  nothing is simulated, and the server rejects it.

Footprint (FIXED): `footprint(placement)` in `src/shared/sim/footprint.ts` returns the cells a
placement covers (row-major, clipped to the board) and whether it fits. The engine applies Rain,
Bulldozer and Meteor with that same function, and the client draws its preview with it, so the
preview always equals what happens.

Interface helper (FIXED): `fitPlacement(tool, row, col, orientation)` moves the anchor just enough
for the footprint to fit, so the player taps the cell they want to hit and never has to aim at a
corner. The tapped cell is always inside the footprint. It is only a convenience for the client:
the engine still rejects invalid placements.

Bulldozer (FIXED, Q10, designer change of Dec 7 that replaces Q2): CONTROLLED DEMOLITION. The cells
the Dozer flattens become Ruins and count as DESTROYED, with the element's full value in the score
and for every mission whose method is `any`. The one exception is that a demolition triggers NO
effect: a flattened Tank does not explode, a flattened Depot does not blast and a flattened Water
tower does not flood. Road, pond, ground and ruins are left alone. Survive checks do not change: a
bulldozed protected cell no longer holds its original element, so it does not survive.

Wind (FIXED, Q9): the extra neighbor counts for every element, including the Depot ("real
neighboring fire"). It only counts toward ignition; it does not make explosions bigger.

## 6. Missions (PROPOSED)

Each day has one mission, for example:

- Destroy at least N houses.
- Destroy every Tank.
- Destroy the Tower while the Hospital survives.
- Destroy at least X% of the buildings.

A mission is pass or fail. Passing keeps the streak.

Mission types in the engine (FIXED, Q7):

Every destroy-type mission has an optional `method` (FIXED, Q11), `any` by default:

- `any`: every destroyed cell counts: burned down, destroyed by an explosion chain, smashed by the
  Meteor or demolished by the Dozer.
- `burn`: only cells that BURNED DOWN count. A cell burned down when it caught fire, whoever lit it (a
  Spark, a burning neighbor, an explosion or the Meteor's shockwave ring), and the fire finished it.
  It does NOT count if the Dozer flattened it or the Meteor's 3x3 impact smashed it directly. Those
  cells still score their points. A Tank smashed by the Meteor still explodes, and the neighbors its
  blast sets on fire count when they burn down.
- The text says DESTROY for `any`. For `burn` it says BLOW UP for the elements that explode (their rule
  has a ring or area effect: Tank, Depot) and BURN DOWN for everything else, buildings in percentage
  missions included. The chips say, for example, TANKS BLOWN UP or BUILDINGS BURNED.

Mission types in the engine:

- `destroyCount`: destroy at least N cells of one element.
- `destroyAll`: destroy every cell of one element.
- `destroyAndSurvive`: destroy every cell of one element while every cell of another element
  survives. "Survives" means the cell still holds its original element at the end. A bulldozed
  Hospital turned into Ruins does NOT survive.
- `destroyPercent`: destroy at least X% of the buildings (integer X, 1 to 100, rounded up to
  a whole number of buildings).
- `destroyCountAndSurvive` (added Dec 7, designer request): destroy at least N cells of one element
  while every cell of another element survives (same meaning of "survives" as above).
- `destroyPercentAndSurvive` (added Dec 7, designer request): destroy at least X% of the buildings
  while every cell of a protected element survives. The percentage is taken over the buildings
  that are NOT of the protected element (the protected ones can never be destroyed), rounded up
  to a whole number of buildings.

"Buildings" are House, Tower, Hospital, Tank, Depot and Water tower. A Tree is not a building
(it still scores its Value). Every building counts in the denominator of a percentage mission,
whatever happens to it. A bulldozed building counts as destroyed for `any` missions and not for
`burn` ones.

Live progress (FIXED): `evaluateMission` can be called on any frame. For the missions with a protected element it
also returns `survivorsLost`, the number of cells that had to survive and no longer hold their
original element (burned down, smashed or bulldozed). 0 means they are all safe so far. The client uses it to
show the "save" part of the mission without re-implementing the rule.

The day validator rejects a mission that cannot be played: for example `destroyAll` Tank on a map
with no Tanks, a count above what the map holds, or a percent outside 1 to 100. Such a day never
reaches runtime. If bad data slips through anyway, the engine reports the mission as not passed.

## 7. Score (PROPOSED)

Score = sum of the Value of every destroyed cell (table in section 4, Trees included) + 50 if the
mission passes. Demolished cells (Dozer) score like any destroyed cell (FIXED, Q10); the method of a
mission only decides what counts for the mission, never the points. The result card says what
happened when it matters, for example "NO FIRE STARTED. 2 CELLS DEMOLISHED." (`stats.demolished`,
and `stats.ticks` is 0 when no fire started).
Ties are fine. The server computes the score by re-running the shared simulation.

## 8. Daily content (FIXED)

- The days live in `data/days/` as JSON: starting map, loadout, mission.
- Every day is validated offline by a solver: it must be solvable, and not solvable with
  trivial placements.
- Target for the hackathon: 4 or 5 verified days with rising difficulty.
- The demo post stores a fixed catalog day index, not "today" (judging runs Dec 9-16).
- A scheduler creates the daily post on a real deployment.

## 9. Community features (PROPOSED)

Redis keeps:

- Per day: one result per user (score, mission result, placements).
- Per day: heatmap counters, how many players placed a tool on each cell.
- Per user: current streak and best streak.
  Plus a shareable comment card with the result.

## 10. Onboarding (FIXED)

No walls of text. Short contextual hints that appear when relevant, and tap-to-inspect on any
element to read its rule in one sentence.

## 11. Visual style (FIXED)

Retro 90s web, pixel art, flat colors, chunky pixel font. Palette: navy background, orange and teal
accents, cream text. A window-style frame with a title bar (DESTROY_THE_CITY.EXE) and a pixel
flame icon. Mobile first: cells around 28px.

## 12. Engine rule decisions (FIXED)

Decided by the designer while building the engine in `src/shared/sim/`. Each one has a test.

| #   | Decision                                                                                                                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | Explosions (Tank ring, Depot 5x5) only ignite dry, intact, flammable cells. They ignore the neighbor threshold. They never ignite a Depot, not even the 5x5 of another Depot.                                                                                                                                       |
| Q2  | REPLACED by Q10. (It said bulldozed cells give no points and count as NOT destroyed.)                                                                                                                                                                                                                               |
| Q3  | Road, Pond, Ruins and empty ground are immune to Meteor and Bulldozer.                                                                                                                                                                                                                                              |
| Q4  | Placement geometry as in section 5. Invalid placements invalidate the whole submission.                                                                                                                                                                                                                             |
| Q5  | A cell ignited in tick t burns from the end of t. It counts as a burning neighbor in the ignition check of each of its next N ticks (N = burn ticks), and is destroyed at the end of the N-th. So a Tree lit in tick t can light neighbors in tick t+1 and is destroyed in t+1. No effect is pending between ticks. |
| Q6  | Within a tick, all floods resolve first, then all explosion ignitions. A cell already ignited by a neighbor in that tick keeps burning even if a flood wets it later in the same tick. Wetness never extinguishes.                                                                                                  |
| Q7  | Mission types and the "building" definition as in section 6. "Survives" = still holds its original element. Impossible missions are rejected by the day validator.                                                                                                                                                  |
| Q8  | Spark ignites any flammable, dry, intact cell directly, with no neighbor threshold.                                                                                                                                                                                                                                 |
| Q9  | Wind counts as neighboring fire for every element, including the Depot.                                                                                                                                                                                                                                             |
| Q10 | Bulldozer = controlled demolition: flattened cells count as destroyed with full value for score and for `any` missions, trigger NO effects (no explosion, no flood), and do not survive a survive check.                                                                                                            |
| Q11 | Missions have a method: `any` (default) or `burn` (only cells that burned down count; not Dozer cells, not cells smashed by the Meteor impact). Text: DESTROY / BLOW UP / BURN DOWN.                                                                                                                                |
| Q12 | Spark guard: a Spark must target a flammable, dry, intact cell after the other tools (Rain, Dozer, Wind, Meteor) are applied. Otherwise the plan is invalid, in the engine and so on the server.                                                                                                                    |

Map format of a day (`Day.map`): 12 strings of 12 characters.
`.` ground, `t` tree, `h` house, `T` tower, `H` hospital, `k` tank, `D` depot, `w` water tower,
`=` road, `~` pond, `#` ruins. A day also has an `id`, a `loadout` (exactly 3 tool names) and a `mission`.

Output of `simulate(day, placements)`: either `{ ok: false, errors }`, or `{ ok: true, frames, stats }`.
Frame 0 is the board after the tools, then one frame per tick. Each frame lists what changed
(ignited, destroyed, bulldozed, wetted, blasts) so the client can animate it.

## 13. Board interface decisions (FIXED)

How the player places tools in `src/client/game.tsx`. All of it is interface only: the rules stay in
`src/shared/sim/`.

- The tool bar shows the day's loadout, each tool once. A placed tool is greyed out until undone.
- One-tap placement (no confirm step). Pick a tool, then press the board: the footprint preview
  (built with `fitPlacement` and `footprint`) shows while the pointer is down, and on mouse hover.
  Dragging moves it. Letting go over the board places the tool there. Letting go outside the board
  cancels the aim and the tool stays picked. A quick tap places immediately. A Meteor preview also
  shows its shockwave ring (`shockwaveCells`), lighter than the crater.
- Tapping the selected tool again, or Cancel, drops the picked tool. The Bulldozer has an `h` / `v`
  toggle: choose the orientation before placing.
- Choosing a tool that is already placed picks it up again, so it can be moved: it comes back to
  where it was if the player gives up (Cancel, the same tool again, Undo, another tool).
- Wind has no cell: it shows four arrows. Tapping an arrow places the wind immediately.
- Undo drops the picked tool first, then removes the last placement. Before Go only.
- Go needs at least one fire source (Spark or Meteor) placed. Using fewer than 3 tools is fine.
- After a run, Try again KEEPS the placements so they can be adjusted. Clear removes them all.
- Tapping a cell with no tool selected inspects it: one sentence built from `ELEMENT_RULES`.
- Playback: one tick per step, with a Fast button and a Skip button that jumps to the result. A
  Meteor plays on the first step: it streaks in from above, an impact flash and a short board shake
  (off with `prefers-reduced-motion`), a crater of ruins with a few specks of debris, then the
  shockwave ring and the fire it lights.
- Touch: the board uses `touch-action: none` (and no text selection or callout), so pressing and
  dragging on it never scrolls or zooms the page.
- Hidden dev mode: 5 quick taps on the title bar toggle a practice mode with all 5 tools. It is
  client only, never scored, and its runs can never be sent to the server.
