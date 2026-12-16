<a href="https://www.reddit.com/r/destroy_the_city_dev/comments/1yfgk5h/destroy_the_city_day_003_across_the_road/">
  <img src="docs/readme/banner.png" alt="DESTROY_THE_CITY.EXE. Destroy the City, new city every day: a pixel skyline on fire with a big explosion" width="100%">
</a>

<br>
<br>

<p align="center">
  <a href="https://www.reddit.com/r/destroy_the_city_dev/comments/1yfgk5h/destroy_the_city_day_003_across_the_road/"><img src="https://img.shields.io/badge/PLAY%20ON%20REDDIT-f47b2a?style=for-the-badge" alt="Play on Reddit"></a>
  &nbsp;
  <a href="https://www.reddit.com/r/destroy_the_city_dev/"><img src="https://img.shields.io/badge/r%2Fdestroy__the__city__dev-5ed4c6?style=for-the-badge" alt="r/destroy_the_city_dev"></a>
</p>

<p align="center">
  <a href="README.md"><img src="https://img.shields.io/badge/ENGLISH-E84A7F?style=for-the-badge" alt="English"></a>
  <a href="README.es.md"><img src="https://img.shields.io/badge/ESPA%C3%91OL-0E0E12?style=for-the-badge" alt="Español"></a>
</p>

<p align="center">
  <a href="#how-to-play">How to play</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="#the-tools">Tools</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="#the-city">The city</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="#a-new-city-every-day">Daily system</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="#under-the-hood">Under the hood</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="#running-it">Running it</a>
</p>

<p align="center">
  <img src="https://github.com/Paukozak/destroy-the-city/actions/workflows/ci.yaml/badge.svg" alt="CI status">
  <img src="https://img.shields.io/badge/Devvit%20Web-1b1446?style=flat-square&logo=reddit" alt="Devvit Web">
  <img src="https://img.shields.io/badge/React%2019-1b1446?style=flat-square&logo=react" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-1b1446?style=flat-square&logo=typescript" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite-1b1446?style=flat-square&logo=vite" alt="Vite">
  <img src="https://img.shields.io/badge/Hono-1b1446?style=flat-square&logo=hono" alt="Hono">
  <img src="https://img.shields.io/badge/Redis-1b1446?style=flat-square&logo=redis" alt="Redis">
</p>

Destroy the City is a daily puzzle game that lives inside a Reddit post. Every day there is a new 12x12 pixel city and a mission. You get three tools and **one** scored try to plan the perfect chain reaction: place your tools, press GO and watch fire spread, tanks blow up and water towers flood. Then compare your plan with the rest of the community.

The city has buildings and infrastructure only. No people, no casualties, just a playful retro-90s tone.

<p align="center">
  <img src="docs/readme/gameplay.webp" alt="A full run of Day 003: a Spark next to a Tank, a Dozer line that protects the Hospital, an east Wind, and the chain reaction that blows up every Tank" width="100%">
</p>

<img src="docs/readme/stats.webp" alt="12x12 pixel city, 3 tools a day, 1 scored try, 5 hand-made days, 0 people hurt" width="100%">

## How to play

1. Open the daily post and read the mission, for example "blow up every tank, save the hospital".
2. Pick one of your 3 tools and press the board. A footprint preview shows where it will land. Drag to aim, let go over the board to place it, let go outside to cancel.
3. Press **GO**. The chain reaction plays out tick by tick.
4. Get your score and the mission result, then see the community heatmap, your streak and a share card.

Only your **first** attempt of the day is scored. After that, TRY AGAIN lets you keep experimenting just for fun.

<table>
  <tr>
    <td width="50%" valign="top">
      <br>
      <img src="docs/readme/mission.webp" alt="Day 003 board with the mission: blow up every tank, save the hospital">
      <h3>The mission</h3>
      Every day has its own goal, with live chips that count tanks, depots or buildings while the fire spreads.
      <br><br>
    </td>
    <td width="50%" valign="top">
      <br>
      <img src="docs/readme/aim.webp" alt="Aiming a Meteor on Day 004: the 3x3 crater and its shockwave ring are drawn on the board">
      <h3>Aim before you strike</h3>
      The preview draws exactly what the tool will hit, from the same code the engine uses.
      <br><br>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <br>
      <img src="docs/readme/chain.webp" alt="A Tank explodes in the middle of the run and lights the ring of cells around it">
      <h3>Chain reactions</h3>
      One spark reaches a tank, the tank blows up and lights the next block. Plan the chain, not the fire.
      <br><br>
    </td>
    <td width="50%" valign="top">
      <br>
      <img src="docs/readme/result.webp" alt="Result card: mission complete, destroyed cells by type, mission bonus and a total of 102">
      <h3>Score card</h3>
      Every destroyed cell adds its value, and a passed mission adds 50 more.
      <br><br>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <br>
      <img src="docs/readme/community.webp" alt="Community tab with a pink heatmap of where players put their tools, shown with sample data">
      <h3>Community heatmap</h3>
      After your scored try, see where everyone else put their tools and how many passed.
      <br><br>
    </td>
    <td width="50%" valign="top">
      <br>
      <img src="docs/readme/share.webp" alt="Share card with the day, the score, the streak and a colored map of the destroyed city">
      <h3>Share card</h3>
      A short result card, with a tiny map of your ruins, to paste as a comment under the daily post.
      <br><br>
    </td>
  </tr>
</table>

<p align="center"><sub>The streak, player counts and heatmap in these screenshots come from a local preview with sample data.</sub></p>

### On your phone

<p align="center">
  <img src="docs/readme/phones.webp" alt="Three phone screens of Day 004: aiming a Meteor, the run in progress and the score card" width="90%">
</p>

The game is built for touch first: press, drag to aim, let go to place. Tap a placed tool to pick it up and move it. It was tested on a real phone inside the Reddit app.

## The tools

<img src="docs/readme/tools.webp" alt="The five tools: Spark lights one cell, Meteor smashes 3x3 with a shockwave, Rain soaks 3x3, Dozer flattens a line of 3, Wind lets fire jump a road" width="100%">

Every day defines a fixed loadout of 3 tool uses, and it always has at least one fire source, so a solution always exists.

<details>
<summary><b>🔥 Exact tool rules</b></summary>
<br>

| Tool          | What it does                                                                                   |
| ------------- | ---------------------------------------------------------------------------------------------- |
| **Spark**     | Sets one flammable, dry cell on fire.                                                          |
| **Meteor**    | Smashes a 3x3 area, then a shockwave ignites the ring around it.                               |
| **Rain**      | Wets a 3x3 area. Wet cells cannot be ignited.                                                  |
| **Bulldozer** | Demolishes a line of 3 cells. It scores points and works as a firebreak, but sets off nothing. |
| **Wind**      | Pushes the fire in one direction so it can jump a 1-cell road.                                 |

Tools are applied in a fixed order (Rain, Bulldozer, Wind, Meteor, Spark), so a Spark on a cell that Rain soaked is rejected before the run starts.

</details>

## The city

<img src="docs/readme/city.webp" alt="The seven city elements with what lights them, their value and what happens when they are destroyed" width="100%">

Trees, houses, towers and hospitals burn. **Tanks** explode when destroyed (ring of 8 cells), **depots** make a big 5x5 explosion, and **water towers** flood their neighbors. Roads and ponds stop the fire. The fun is in the chain reactions: one spark, one tank, and half the city goes.

The score is the value of every destroyed cell plus 50 if the mission passes. The full rules are in [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

## A new city every day

<img src="docs/readme/days.webp" alt="The five catalog days: First Spark, Safe Tanks, Across the Road, Big Bang and River Run, each with its map, mission and tools" width="100%">

- The catalog holds five hand-made, solver-validated days with rising difficulty (`src/shared/days.ts`).
- The day is picked from the UTC date and cycles through the catalog (`src/shared/daily.ts`). It changes at 00:00 UTC, starting on 2026-12-09.
- Moderators get menu items to create a post for a specific catalog day and a demo post. The demo post is pinned to a fixed catalog day, not to "today", so judges always find a playable puzzle between Dec 9 and 16.

<details>
<summary><b>⏰ Automatic daily posting</b></summary>
<br>

Automatic posting is implemented and tested: a Devvit scheduler task (cron `0 13 * * *`, start date 2026-12-09) creates the post, and a Redis guard makes sure only one post is made per UTC date.

It is turned off for the contest: there is no `scheduler` block in `devvit.json`, so no cron runs. The five catalog days were posted by hand so judges can play all of them at once. To turn it on, add this back to `devvit.json`:

```json
"scheduler": {
  "tasks": {
    "daily-post": {
      "endpoint": "/internal/scheduler/daily-post",
      "cron": "0 13 * * *"
    }
  }
},
```

</details>

### Reddit features

| Feature                | What it does                                                       |
| ---------------------- | ------------------------------------------------------------------ |
| **Streak**             | Consecutive days with a passed mission, plus your best streak.     |
| **Community heatmap**  | Where other players placed their tools, per cell, after you play.  |
| **Community stats**    | How many players tried the day and how many completed the mission. |
| **Share card**         | Copies a short result card to the clipboard to paste as a comment. |
| **Score distribution** | Scores are kept per day in Redis to say how many players you beat. |

## Under the hood

<img src="docs/readme/server.webp" alt="The player sends only the placements, the server checks them, re-runs the same engine and stores one result per player per day in Redis" width="100%">

The simulation in `src/shared/sim/` is the single source of truth. The client uses it for the preview and the animation, and the server never trusts the client:

1. The client sends **only the tool placements**, nothing else.
2. The server validates them against the day's loadout and the placement rules.
3. The server re-runs the same simulation from the day's starting map and computes the result and the score itself.
4. Only that server result is stored. One scored attempt per user per day is enforced server-side, and a repeat submission returns the stored result.

The engine is deterministic (no `Math.random`, no `Date`, integer math only), so the same placements always give the same result on both sides. The intended solutions live in the solver tooling and `data/solutions`, and `npm run check-bundles` fails if they ever end up in the client or server bundle.

| Area      | Tools                                                                            |
| --------- | -------------------------------------------------------------------------------- |
| Platform  | [Devvit Web](https://developers.reddit.com/) 0.15.6, Reddit's developer platform |
| Client    | React 19 and Vite, running in a Reddit webview                                   |
| Server    | Hono, with Redis for persistence                                                 |
| Pixel art | Drawn in code as SVG sprites, rendered with `image-rendering: pixelated`         |
| Tests     | Vitest, with 847 tests                                                           |
| Language  | TypeScript everywhere                                                            |

## Running it

Requirements: Node 24 or newer and a Reddit developer account.

```bash
npm install
npm run login      # log in to Reddit
npm run dev        # playtest on Reddit (needs a test subreddit)
```

Backend calls (Redis, Reddit API) do not work locally, so playtest on Reddit with `npm run dev`.

<details>
<summary><b>Other commands</b></summary>
<br>

| Command                 | What it does                                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`         | Builds the client and server.                                                                                             |
| `npm run test:unit`     | Runs all unit tests (engine rules, days, server logic).                                                                   |
| `npm run test:types`    | Type checks every project (`tsc --build`).                                                                                |
| `npm run lint`          | Runs ESLint.                                                                                                              |
| `npm run validate-days` | Solves every daily puzzle by exhaustive search and checks its quality gates (about 35 s). Use `-- --day 003` for one day. |
| `npm run check-bundles` | Builds the game and fails if solutions or solver code ended up in a bundle.                                               |
| `npm run deploy`        | Type checks, lints and uploads a new version of the app.                                                                  |

</details>

<details>
<summary><b>Moderator menu (testing)</b></summary>
<br>

Mods of the subreddit get these items: create today's post, create a post for a given day, create the demo post, reset my score, and delete all community data and results. The last two exist for testing only.

</details>

<details>
<summary><b>Code structure</b></summary>
<br>

```
src/
  shared/sim/   pure, deterministic game engine
  shared/       day catalog, daily rotation, streak logic, API types
  client/       React UI: splash card and the expanded game
  server/       Hono API, menu actions, scheduler, Redis storage
tools/          day solver and validators
data/solutions/ intended solutions (dev only, never bundled)
docs/           game design and the images of this README
```

</details>

## What is verified and what is not

**Verified by automated checks**

- The simulation rules, mission types, scoring and determinism (unit tests in `src/shared`).
- Every catalog day is solvable, and not solvable by trivial placements (`validate-days`).
- The server logic with an in-memory store: the single attempt per day, the heatmap and stats counters, streaks and the reset (unit tests in `src/server`).
- The solutions are not shipped in the bundles (`check-bundles`).
- Types and lint are clean.

**Checked by hand, not automated**

- The UI on a desktop browser and at phone widths in a browser preview.
- Touch behavior (press, drag to aim, let go to place, tap to pick up), tested on a real phone inside the Reddit app by the developer. Other phones and other Reddit clients were not tested.
- The share card copy button: the clipboard inside the Reddit webview was only tested by hand and not on every device.

**Not verified**

- The scheduler task was never run on a real deployment. Its logic is covered by unit tests, and the same post creation was only exercised through the manual menu items in the test subreddit.
- Redis behavior under many concurrent players. The counters use atomic Redis operations, but no load test was run.
- The share card pasted as a comment from many different accounts and devices.

---

<p align="center">
  <b>NEW CITY EVERY DAY.</b> No people were harmed in the making of this game, only pixels.
</p>

<p align="center">
  <sub>Built by <a href="https://www.linkedin.com/in/paula-kozak/">Pau Kozak</a> with <a href="https://developers.reddit.com/">Devvit Web</a> for the Reddit "Game of the Day" Hackathon. License: <a href="LICENSE">BSD-3-Clause</a>.</sub>
</p>
