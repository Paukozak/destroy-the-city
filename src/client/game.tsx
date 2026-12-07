import './index.css';
import './game.css';

import {
  StrictMode,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { createRoot } from 'react-dom/client';
import type { StoredResult } from '../shared/api';
import { DAY_IDS, getDay } from '../shared/days';
import type { CatalogDay } from '../shared/days';
import {
  evaluateMission,
  footprint,
  parseMap,
  shockwaveCells,
  simulate,
} from '../shared/sim';
import type {
  Cell,
  Day,
  Placement,
  SimStats,
  Frame,
  ToolKind,
} from '../shared/sim';
import { fetchDay, submitPlacements } from './api';
import { loadPixelFont } from './fonts';
import { Board } from './game/Board';
import type { WindArrow } from './game/Board';
import {
  ContextRow,
  FontMissing,
  HowToPlay,
  DayPicker,
  MissionBar,
  ResultCard,
  TitleBar,
  ToolBar,
} from './game/Panels';
import { hasSeenHowTo, markHowToSeen } from './game/howto';
import { SIDE_WIDTH, planLayout } from './game/layout';
import { layoutKey, planLots } from './game/lots';
import { cardMode, isMismatch, modeBanner, shouldSubmit } from './game/session';
import type { Save } from './game/session';
import { injectSprites } from './game/sprites';
import {
  DEV_LOADOUT,
  buildSubmission,
  canGo,
  createPlanState,
  planReducer,
  previewOf,
  registerTap,
  slotsOf,
} from './game/state';
import type { TapCounter } from './game/state';
import { coachLine, dayLabel, describeCell } from './game/text';
import type { Coach } from './game/text';
import type { CSSProperties } from 'react';

/** One column on phones, board plus side panel on a wide screen. See planLayout. */
function currentLayout() {
  return planLayout({
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: window.devicePixelRatio,
  });
}

injectSprites();
const fontOk = loadPixelFont();

type Phase = 'plan' | 'run' | 'result';

interface Run {
  readonly frames: readonly Frame[];
  readonly stats: SimStats;
}

// Time per step of the chain reaction, in ms.
const HOLD_MS = 900;
const TICK_MS = 650;
const FAST_MS = 220;

/** What the server told us about this post: the day, and what this user may do with it. */
interface Loaded {
  readonly day: CatalogDay;
  readonly canScore: boolean;
  readonly result: StoredResult | null;
}

/** The board for one day, with the day's start state worked out once. */
function useDayBoard(day: Day) {
  return useMemo(() => {
    const idle = simulate(day, []);
    if (!idle.ok) throw new Error(idle.errors.join('; '));
    const parsed = parseMap(day.map);
    if (!('elements' in parsed)) throw new Error(parsed.errors.join('; '));
    return {
      startCells: idle.frames[0]?.cells ?? ([] as readonly Cell[]),
      startElements: parsed.elements,
    };
  }, [day]);
}

/** The result the player already has, replayed locally so the board shows how it ended. */
function storedRun(day: Day, result: StoredResult | null): Run | null {
  if (result === null) return null;
  const replay = simulate(day, result.placements);
  return replay.ok ? { frames: replay.frames, stats: replay.stats } : null;
}

const Game = ({ day: postDay, canScore, result: firstResult }: Loaded) => {
  const [plan, dispatch] = useReducer(
    planReducer,
    postDay.loadout,
    createPlanState
  );
  // Dev mode only: a catalog day picked to practice. It is never scored or submitted.
  const [devDayId, setDevDayId] = useState<string | null>(null);
  const DAY: CatalogDay =
    plan.dev && devDayId !== null ? (getDay(devDayId) ?? postDay) : postDay;
  const { startCells: START_CELLS, startElements: START_ELEMENTS } =
    useDayBoard(DAY);
  // The scored result, once there is one. From then on every run is practice.
  const [result, setResult] = useState<StoredResult | null>(firstResult);
  // A player who already played opens on their result, with the board as it ended.
  const [first] = useState(() => storedRun(DAY, firstResult));
  const [save, setSave] = useState<Save>(
    first === null ? { status: 'none' } : { status: 'saved', fresh: false }
  );
  const inFlight = useRef(false);
  // Which run owns the card. A late answer for an older run must not change a newer card.
  const runId = useRef(0);
  const [phase, setPhase] = useState<Phase>(first === null ? 'plan' : 'result');
  const [run, setRun] = useState<Run | null>(first);
  const [frameIdx, setFrameIdx] = useState(
    first === null ? 0 : first.frames.length - 1
  );
  const [fast, setFast] = useState(false);
  const [inspected, setInspected] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const taps = useRef<TapCounter>({ count: 0, last: 0 });
  const [showHelp, setShowHelp] = useState(() => !hasSeenHowTo());
  // Layout and cell size follow the screen. The cell is a whole number of device pixels per
  // sprite pixel, so nothing looks uneven.
  const [layout, setLayout] = useState(currentLayout);
  useEffect(() => {
    const update = () => setLayout(currentLayout());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  const closeHelp = () => {
    markHowToSeen();
    setShowHelp(false);
  };

  // Playback: one frame per step, then the result card.
  useEffect(() => {
    if (phase !== 'run' || run === null) return;
    const last = run.frames.length - 1;
    const done = frameIdx >= last;
    const delay =
      done || frameIdx === 0
        ? fast
          ? 300
          : HOLD_MS
        : fast
          ? FAST_MS
          : TICK_MS;
    const id = window.setTimeout(() => {
      if (done) setPhase('result');
      else setFrameIdx(frameIdx + 1);
    }, delay);
    return () => window.clearTimeout(id);
  }, [phase, run, frameIdx, fast]);

  const preview = previewOf(plan);
  const previewCells = useMemo(
    () => new Set(preview ? footprint(preview).cells : []),
    [preview]
  );
  // The Meteor also lights a ring around its crater: show it, lighter than the crater itself.
  const previewRing = useMemo(
    () => new Set(preview?.tool === 'meteor' ? shockwaveCells(preview) : []),
    [preview]
  );
  const placedCells = useMemo(
    () => new Set(plan.placements.flatMap((p) => footprint(p).cells)),
    [plan.placements]
  );
  const markers = useMemo(() => {
    const m = new Map<number, ToolKind>();
    for (const p of plan.placements) {
      if (p.tool === 'wind') continue;
      const first = footprint(p).cells[0];
      if (first !== undefined) m.set(first, p.tool);
    }
    return m;
  }, [plan.placements]);

  const planning = phase === 'plan';
  const frame = run?.frames[frameIdx];
  const cells: readonly Cell[] = !planning && frame ? frame.cells : START_CELLS;
  const progress = evaluateMission(DAY.mission, START_ELEMENTS, cells);
  const lotsKey = layoutKey(START_CELLS);
  const lots = useMemo(() => planLots(lotsKey), [lotsKey]);

  const placedWind = plan.placements.find((p) => p.tool === 'wind');
  const wind: WindArrow | null =
    placedWind?.tool === 'wind'
      ? { dir: placedWind.dir, kind: 'placed' }
      : null;

  // With a cell tool picked the board aims and places by itself (see Board). Any other tap on
  // a cell just inspects it.
  const aiming = planning && plan.tool !== null && plan.tool !== 'wind';
  const onCellTap = (row: number, col: number) => {
    if (planning && plan.tool !== null) return;
    const index = row * 12 + col;
    setInspected((prev) => (prev === index ? null : index));
  };

  const onPickTool = (tool: ToolKind) => {
    setInspected(null);
    dispatch({ type: 'selectTool', tool });
  };

  /** Asks the server to score a run. It answers with ITS numbers, which the card shows. */
  const send = (
    id: number,
    placements: readonly Placement[],
    local: SimStats
  ) => {
    inFlight.current = true;
    setSave({ status: 'sending', placements });
    submitPlacements(placements).then(
      (response) => {
        inFlight.current = false;
        setResult(response.result);
        if (isMismatch(local, placements, response)) {
          console.warn(
            'The server scored this run differently from the local simulation. Showing the server score.',
            { local: local.score, server: response.result.stats.score }
          );
        }
        if (runId.current === id) {
          setSave({ status: 'saved', fresh: response.fresh });
        }
      },
      (error: unknown) => {
        inFlight.current = false;
        if (runId.current === id) {
          setSave({
            status: 'failed',
            message: error instanceof Error ? error.message : 'Unknown error.',
            placements,
          });
        }
      }
    );
  };

  const onGo = () => {
    // Dev runs are local practice: buildSubmission gives null for them, so they have no
    // payload that could ever be sent to a server.
    const submission = buildSubmission(plan);
    const placements: readonly Placement[] = submission ?? plan.placements;
    const runDay: Day = plan.dev ? { ...DAY, loadout: DEV_LOADOUT } : DAY;
    const local = simulate(runDay, placements);
    if (!local.ok) {
      setError(local.errors.join(' '));
      return;
    }
    setError(null);
    setInspected(null);
    setRun({ frames: local.frames, stats: local.stats });
    setFrameIdx(0);
    setPhase('run');
    // The animation plays while the server scores the same placements.
    runId.current += 1;
    if (
      submission !== null &&
      shouldSubmit({ canScore, result, inFlight: inFlight.current }, plan.dev)
    ) {
      send(runId.current, submission, local.stats);
    } else {
      setSave({ status: 'none' });
    }
  };

  const onRetry = () => {
    if (run === null || save.status !== 'failed') return;
    send(runId.current, save.placements, run.stats);
  };

  const backToPlan = (clear: boolean) => {
    setPhase('plan');
    setRun(null);
    setFrameIdx(0);
    setInspected(null);
    if (clear) dispatch({ type: 'clear' });
  };

  const skip = () => {
    if (run === null) return;
    setFrameIdx(run.frames.length - 1);
    setPhase('result');
  };

  const onPickDevDay = (id: string) => {
    setDevDayId(id);
    backToPlan(true);
  };

  const onTitleTap = () => {
    const { counter, triggered } = registerTap(taps.current, Date.now());
    taps.current = counter;
    if (triggered) {
      dispatch({ type: 'toggleDev' });
      backToPlan(false);
    }
  };

  const info = (): Coach => {
    if (!planning) {
      if (inspected !== null && cells[inspected]) {
        return {
          title: describeCell(cells[inspected], lots[inspected] ?? null),
        };
      }
      return {
        title:
          phase === 'run' && run
            ? `TICK ${frameIdx} OF ${run.frames.length - 1}`
            : 'TAP A CELL TO INSPECT IT.',
      };
    }
    if (plan.tool === null && inspected !== null && cells[inspected]) {
      return {
        title: describeCell(cells[inspected], lots[inspected] ?? null),
      };
    }
    return coachLine({
      tool: plan.tool,
      previewing: preview !== null,
      placedCount: plan.placements.length,
      canGo: canGo(plan),
      hint: DAY.hint,
    });
  };
  const coach = info();
  const mode = cardMode(plan.dev, save);
  // The scored card already says what it is: the banner only speaks while planning or practicing.
  const banner =
    phase === 'result' && (mode === 'scored' || mode === 'already')
      ? null
      : modeBanner(plan.dev, canScore, result !== null);
  const ready =
    planning && plan.tool === null && canGo(plan) && inspected === null;

  return (
    <div
      className={`game${layout.wide ? ' wide' : ''}`}
      style={
        {
          '--cell': `${layout.cell}px`,
          '--side': `${SIDE_WIDTH}px`,
        } as CSSProperties
      }
    >
      <div className="window">
        {!fontOk && <FontMissing />}
        <TitleBar
          dev={plan.dev}
          onTap={onTitleTap}
          onHelp={() => setShowHelp(true)}
        />
        {plan.dev && (
          <div className="devbar">DEV MODE: ALL TOOLS. NOT SCORED.</div>
        )}
        {plan.dev && (
          <DayPicker
            days={DAY_IDS.map((id) => ({
              id,
              title: getDay(id)?.title ?? id,
            }))}
            selected={DAY.id}
            onPick={onPickDevDay}
          />
        )}
        {banner !== null && <div className="notebar">{banner}</div>}
        <div className="layout">
          <div className="stage board-wrap">
            <Board
              cells={cells}
              events={planning ? null : (frame?.events ?? null)}
              tick={frameIdx}
              preview={previewCells}
              previewRing={previewRing}
              aiming={aiming}
              onAim={(cell) =>
                dispatch(
                  cell === null
                    ? { type: 'aimOff' }
                    : { type: 'aim', row: cell.row, col: cell.col }
                )
              }
              onPlace={(row, col) => {
                setInspected(null);
                dispatch({ type: 'place', row, col });
              }}
              placed={planning ? placedCells : new Set()}
              markers={planning ? markers : new Map()}
              inspected={inspected}
              wind={wind}
              onTap={onCellTap}
            />
            {phase === 'result' && run !== null && (
              <ResultCard
                stats={
                  mode === 'saving' || mode === 'failed'
                    ? null
                    : save.status === 'saved' && result !== null
                      ? result.stats
                      : run.stats
                }
                mode={mode}
                message={save.status === 'failed' ? save.message : undefined}
                officialScore={result?.stats.score ?? null}
                onTryAgain={() => backToPlan(false)}
                onClear={() => backToPlan(true)}
                onRetry={onRetry}
              />
            )}
          </div>
          <div className="side">
            <MissionBar
              mission={DAY.mission}
              progress={progress}
              label={dayLabel(DAY.id, DAY.title)}
            />
            <div className="info">
              <div className="coach">{coach.title}</div>
              {coach.detail !== undefined && (
                <div className="detail">{coach.detail}</div>
              )}
            </div>
            <ToolBar
              slots={slotsOf(plan)}
              selected={plan.tool}
              disabled={!planning}
              onPick={onPickTool}
            />
            {planning && plan.tool !== null && (
              <ContextRow
                tool={plan.tool}
                orientation={plan.orientation}
                onCancel={() => dispatch({ type: 'cancel' })}
                onToggleOrientation={() =>
                  dispatch({ type: 'toggleOrientation' })
                }
                onWind={(dir) => dispatch({ type: 'pickWind', dir })}
              />
            )}
            <div className="actions">
              {planning && (
                <>
                  <button
                    type="button"
                    className="btn"
                    disabled={
                      plan.tool === null && plan.placements.length === 0
                    }
                    onClick={() => dispatch({ type: 'undo' })}
                  >
                    UNDO
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={plan.placements.length === 0}
                    onClick={() => dispatch({ type: 'clear' })}
                  >
                    CLEAR
                  </button>
                  <button
                    type="button"
                    className={`btn primary go${ready ? ' ready' : ''}`}
                    disabled={!canGo(plan)}
                    onClick={onGo}
                  >
                    GO!
                  </button>
                </>
              )}
              {phase === 'run' && (
                <>
                  <button
                    type="button"
                    className={`btn${fast ? ' sel' : ''}`}
                    onClick={() => setFast((f) => !f)}
                  >
                    FAST
                  </button>
                  <button
                    type="button"
                    className="btn primary go"
                    onClick={skip}
                  >
                    SKIP
                  </button>
                </>
              )}
              {phase === 'result' && <span className="spacer" />}
            </div>
            {error !== null && <div className="devbar">{error}</div>}
          </div>
        </div>
        {showHelp && <HowToPlay onClose={closeHelp} />}
      </div>
    </div>
  );
};

type Load =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'ready'; readonly loaded: Loaded };

/** Asks the server which day this post plays, then hands the game what it needs. */
export const App = () => {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    fetchDay().then(
      (response) => {
        if (!alive) return;
        const day = getDay(response.dayId);
        setLoad(
          day === undefined
            ? {
                status: 'error',
                message: 'This day is not in this version of the game.',
              }
            : {
                status: 'ready',
                loaded: {
                  day,
                  canScore: response.canScore,
                  result: response.result,
                },
              }
        );
      },
      (error: unknown) => {
        if (!alive) return;
        setLoad({
          status: 'error',
          message: error instanceof Error ? error.message : 'Unknown error.',
        });
      }
    );
    return () => {
      alive = false;
    };
  }, [attempt]);

  if (load.status === 'ready') return <Game {...load.loaded} />;
  return (
    <div className="game">
      <div className="window">
        {!fontOk && <FontMissing />}
        <TitleBar dev={false} onTap={() => undefined} />
        <div
          className="status"
          role={load.status === 'error' ? 'alert' : 'status'}
        >
          {load.status === 'loading' ? (
            <div className="coach">LOADING TODAY&apos;S CITY...</div>
          ) : (
            <>
              <div className="coach">{load.message}</div>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  setLoad({ status: 'loading' });
                  setAttempt((n) => n + 1);
                }}
              >
                RETRY
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
