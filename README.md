# Destroy the City

<p align="center">
  <a href="README.md"><img src="https://img.shields.io/badge/ENGLISH-E84A7F?style=for-the-badge" alt="English"></a>
  <a href="README.es.md"><img src="https://img.shields.io/badge/ESPA%C3%91OL-0E0E12?style=for-the-badge" alt="Español"></a>
</p>

**A new pixel city every day. Three tools. One chance to plan the perfect chain reaction.**

Destroy the City is a daily puzzle game that lives inside a Reddit post. Each day you get a
12x12 pixel city and a mission. You place three tools, press GO, and watch fire spread, tanks
blow up and water towers flood. Hit the mission goal, then compare your plan with the rest of
the community.

Built with [Devvit Web](https://developers.reddit.com/) for the Reddit "Game of the Day"
Hackathon. The city has buildings and infrastructure only: no people, no casualties, a playful
retro-90s tone.

## Try it

Subreddit: [r/destroy_the_city_dev](https://www.reddit.com/r/destroy_the_city_dev/)

Demo post (Day 003, play it here): https://www.reddit.com/r/destroy_the_city_dev/comments/1yfgk5h/destroy_the_city_day_003_across_the_road/

## How to play

1. Open the daily post and read the mission under the day number (for example "destroy every
   tank while the hospitals survive").
2. Pick one of your 3 tools, then press the board. A footprint preview shows where it will land.
   Drag to adjust, let go over the board to place it, let go outside to cancel. Tap a placed tool
   again to pick it up and move it.
3. Press GO. The chain reaction plays out tick by tick.
4. You get a score and a pass/fail for the mission. Then you see the community heatmap, your
   streak and a share card.

Only your **first** attempt of the day is scored. After that you can keep experimenting with TRY
AGAIN, but those runs are for fun and never change your score.

### The tools

| Tool          | What it does                                                                                   |
| ------------- | ---------------------------------------------------------------------------------------------- |
| **Spark**     | Sets one flammable, dry cell on fire.                                                          |
| **Meteor**    | Smashes a 3x3 area, then a shockwave ignites the ring around it.                               |
| **Rain**      | Wets a 3x3 area. Wet cells cannot be ignited.                                                  |
| **Bulldozer** | Demolishes a line of 3 cells. It scores points and works as a firebreak, but sets off nothing. |
| **Wind**      | Pushes the fire in one direction so it can jump a 1-cell road.                                 |

Every day defines a fixed loadout of 3 tool uses, and the loadout always has at least one fire
source, so a solution always exists.

### The city

Trees, houses, towers and hospitals burn. **Tanks** explode when destroyed (ring of 8 cells),
**depots** make a big 5x5 explosion, and **water towers** flood their neighbors. Roads and ponds
stop fire. The fun is in the chain reactions: one spark, one tank, and half the city goes.

The score is the value of every destroyed cell plus 50 if the mission passes. The full rules are
in [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

## The daily system

- The catalog holds five hand-made, solver-validated days with rising difficulty
  (`src/shared/days.ts`).
- The day is picked from the UTC date and cycles through the catalog (`src/shared/daily.ts`).
  It changes at 00:00 UTC, starting on 2026-12-09.
- Automatic daily posting is implemented and tested: a Devvit scheduler task (cron
  `0 13 * * *`, start date 2026-12-09) creates the post, and a Redis guard makes sure only one
  post is made per UTC date. It is turned off for the contest: there is no `scheduler` block in
  `devvit.json`, so no cron runs. The five catalog days were posted by hand so judges can play
  all of them at once.
- To turn it on, add this back to `devvit.json`:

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

- Moderators also get menu items to create a post for a specific catalog day and a demo post.
  The demo post is pinned to a fixed catalog day, not to "today", so judges always find a
  playable puzzle between Dec 9 and 16.

## Reddit features

- **Streak:** consecutive days with a scored attempt, plus your best streak.
- **Community heatmap:** after you play, see where other players placed their tools, per cell.
- **Community stats:** how many players tried the day and how many completed the mission.
- **Share card:** copies a short result card to the clipboard so the player can paste it as a
  comment.
- **Score distribution:** scores are kept per day in Redis (no public leaderboard UI).

## Tech stack

- [Devvit Web](https://developers.reddit.com/) 0.15.6 (Reddit's developer platform)
- React 19 and Vite for the client (the game runs in a Reddit webview)
- Hono for the server, with Redis for persistence
- TypeScript everywhere, Vitest for tests
- Pixel art drawn in code, rendered with `image-rendering: pixelated`

## Architecture: the server re-simulates every submission

```
src/shared/sim/   Pure, deterministic game engine (no Math.random, no Date, integer math)
src/shared/       Day catalog, daily rotation, streak logic, API types
src/client/       React UI: splash card and the expanded game
src/server/       Hono API, menu actions, scheduler, Redis storage
tools/            Day solver and validators
```

The simulation in `src/shared/sim/` is the single source of truth. The client uses it for the
preview and the animation. The server never trusts the client:

1. The client sends **only the tool placements**, nothing else.
2. The server validates them against the day's loadout and the placement rules.
3. The server re-runs the same simulation from the day's starting map and computes the result
   and the score itself.
4. Only that server result is stored. One scored attempt per user per day is enforced
   server-side, and a repeat submission returns the stored result.

Because the engine is deterministic, the same placements always give the same result on both
sides. The intended solutions live in the solver tooling and `data/solutions`, and
`npm run check-bundles` fails if they ever end up in the client or server bundle.

## Running it

Requirements: Node 24 or newer and a Reddit developer account.

```
npm install
npm run login      # log in to Reddit
npm run dev        # playtest on Reddit (needs a test subreddit)
```

Backend calls (Redis, Reddit API) do not work locally, so playtest on Reddit with `npm run dev`.

| Command                 | What it does                                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`         | Builds the client and server.                                                                                             |
| `npm run test:unit`     | Runs all unit tests (engine rules, days, server logic).                                                                   |
| `npm run test:types`    | Type checks every project (`tsc --build`).                                                                                |
| `npm run lint`          | Runs ESLint.                                                                                                              |
| `npm run validate-days` | Solves every daily puzzle by exhaustive search and checks its quality gates (about 35 s). Use `-- --day 003` for one day. |
| `npm run check-bundles` | Builds the game and fails if solutions or solver code ended up in a bundle.                                               |
| `npm run deploy`        | Type checks, lints and uploads a new version of the app.                                                                  |

### Moderator menu (testing)

Mods of the subreddit get these items: create today's post, create a post for a given day, create
the demo post, reset my score, and delete all community data and results. The last two exist for
testing only.

## What is verified and what is not

**Verified by automated checks**

- The simulation rules, mission types, scoring and determinism (unit tests in `src/shared`).
- Every catalog day is solvable, and not solvable by trivial placements (`validate-days`).
- The server logic with an in-memory store: the single attempt per day, the heatmap and stats
  counters, streaks and the reset (unit tests in `src/server`).
- The solutions are not shipped in the bundles (`check-bundles`).
- Types and lint are clean.

**Checked by hand, not automated**

- The UI on a desktop browser and at phone widths in a browser preview.
- Touch behavior (press, drag to aim, let go to place, tap to pick up), tested on a real phone
  inside the Reddit app by the developer. Other phones and other Reddit clients were not tested.
- The share card copy button: the clipboard inside the Reddit webview was only tested by hand and
  not on every device.

**Not verified**

- The scheduler task was never run on a real deployment. Its logic is covered by unit tests, and
  the same post creation was only exercised through the manual menu items in the test subreddit.
- Redis behavior under many concurrent players. The counters use atomic Redis operations, but no
  load test was run.
- The share card pasted as a comment from many different accounts and devices.

## License

See [LICENSE](LICENSE).
