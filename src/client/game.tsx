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
  fitPlacement,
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
import type { CommunityResponse } from '../shared/api';
import type { Streak } from '../shared/streak';
import { fetchCommunity, fetchDay, submitPlacements } from './api';
import { loadPixelFont } from './fonts';
import { Board } from './game/Board';
import type { WindArrow } from './game/Board';
import {
  CommunityPanel,
  ContextRow,
  FontMissing,
  HowToPlay,
  DayPicker,
  TipChip,
  MissionBar,
  ResultCard,
  ResultTabs,
  ShareCard,
  TitleBar,
  ToolBar,
} from './game/Panels';
import type { CommunityState, ResultView } from './game/Panels';
import {
  copyText,
  heatChoices,
  heatCellLine,
  heatCounts,
  heatLevels,
  shareText,
} from './game/community';
import type { HeatChoice } from './game/community';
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
  SPARK_BLOCK_TEXT,
  sparkBlocked,
  sparkBlockedReason,
  registerTap,
  slotsOf,
} from './game/state';
import type { TapCounter } from './game/state';
import { coachLine, dayLabel, inspectCoach, missionTip } from './game/text';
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
  readonly streak: Streak | null;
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

const Game = ({
  day: postDay,
  canScore,
  result: firstResult,
  streak: firstStreak,
}: Loaded) => {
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
  // The streak, as the server last said (on load and after the scored submit).
  const [streak, setStreak] = useState<Streak | null>(firstStreak);
  // After a scored result: the card, or the community heatmap on the board.
  const [view, setView] = useState<ResultView>('result');
  const [sharing, setSharing] = useState(false);
  const [heatChoice, setHeatChoice] = useState<HeatChoice>('all');
  const [community, setCommunity] = useState<CommunityState>({
    status: 'loading',
  });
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
  // The tip is optional: it only shows after the player presses TIP.
  const [tipOpen, setTipOpen] = useState(false);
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
  const previewBlock = sparkBlockedReason(plan, START_ELEMENTS, preview);
  const previewBad = previewBlock !== null;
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
  const liftedCells = useMemo(
    () => new Set(plan.lifted ? footprint(plan.lifted).cells : []),
    [plan.lifted]
  );
  const markers = useMemo(() => {
    const m = new Map<number, ToolKind>();
    // A picked-up tool keeps its icon on its old spot, highlighted, until it is placed again.
    const shown =
      plan.lifted === null
        ? plan.placements
        : [...plan.placements, plan.lifted];
    for (const p of shown) {
      if (p.tool === 'wind') continue;
      const first = footprint(p).cells[0];
      if (first !== undefined) m.set(first, p.tool);
    }
    return m;
  }, [plan.placements, plan.lifted]);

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
    // A tool already placed here: pick it up, so it can be moved.
    if (
      planning &&
      plan.placements.some(
        (p) => p.tool !== 'wind' && p.row === row && p.col === col
      )
    ) {
      setInspected(null);
      dispatch({ type: 'liftAt', row, col });
      return;
    }
    setInspected((prev) => (prev === index ? null : index));
  };

  const onPickTool = (tool: ToolKind) => {
    setInspected(null);
    setTipOpen(false);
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
        if (response.streak !== undefined) setStreak(response.streak);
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
    const runDay: Day =
      plan.dev && !plan.playerView ? { ...DAY, loadout: DEV_LOADOUT } : DAY;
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
    setView('result');
    setSharing(false);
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
    setTipOpen(false);
    // The day's own tools, for PLAYER VIEW. (Dev mode without it keeps all of them.)
    const picked = getDay(id);
    if (picked !== undefined) {
      dispatch({ type: 'setLoadout', loadout: picked.loadout });
    }
    backToPlan(true);
  };

  const onTitleTap = () => {
    const { counter, triggered } = registerTap(taps.current, Date.now());
    taps.current = counter;
    if (triggered) {
      dispatch({ type: 'toggleDev' });
      if (plan.dev) {
        // Leaving dev mode: back to the post's own day and tools.
        setDevDayId(null);
        dispatch({ type: 'setLoadout', loadout: postDay.loadout });
      }
      backToPlan(false);
    }
  };

  const info = (): Coach => {
    if (view === 'community' && phase === 'result') {
      // On the heatmap a tap shows how many players used the shown tool on that cell.
      return {
        title:
          inspected !== null && heatNumbers !== null
            ? heatCellLine(heatChoice, heatNumbers[inspected] ?? 0)
            : 'TAP A CELL TO SEE THE COUNT.',
      };
    }
    if (!planning) {
      if (inspected !== null && cells[inspected]) {
        return inspectCoach(cells[inspected], lots[inspected] ?? null);
      }
      return {
        title:
          phase === 'run' && run
            ? `PLAYING ${frameIdx}/${run.frames.length - 1}`
            : 'TAP A CELL TO INSPECT IT.',
      };
    }
    if (plan.tool === null && inspected !== null && cells[inspected]) {
      return inspectCoach(cells[inspected], lots[inspected] ?? null);
    }
    if (previewBlock !== null) return { title: SPARK_BLOCK_TEXT[previewBlock] };
    const line = coachLine({
      tool: plan.tool,
      previewing: preview !== null,
      placedCount: plan.placements.length,
      canGo: canGo(plan),
    });
    // Tips are optional: the hint and the mission tip only show after the player asks.
    // While it shows, the tip is the whole message, next to the TIP label.
    const tip = missionTip(DAY.mission) ?? DAY.hint;
    return tipOpen && plan.tool === null && tip !== undefined
      ? { title: tip }
      : line;
  };
  const canAskTip = planning && plan.tool === null && inspected === null;
  // The community view asks the server once it is opened (the server refuses until this user
  // has a scored result, so nothing leaks before playing).
  const loadCommunity = () => {
    setCommunity({ status: 'loading' });
    fetchCommunity().then(
      (data: CommunityResponse) => setCommunity({ status: 'ready', data }),
      (error: unknown) =>
        setCommunity({
          status: 'error',
          message:
            error instanceof Error ? error.message : 'Could not load it.',
        })
    );
  };
  const onTab = (next: ResultView) => {
    setView(next);
    if (next === 'community' && community.status !== 'ready') loadCommunity();
  };
  // The share text is built from the SCORED run, replayed locally, whatever is on screen.
  const shareOf = (scored: StoredResult): string => {
    const replay = simulate(DAY, scored.placements);
    return shareText({
      label: dayLabel(DAY.id, DAY.title),
      passed: scored.stats.mission.passed,
      score: scored.stats.score,
      streak,
      start: START_CELLS,
      end: replay.ok
        ? (replay.frames[replay.frames.length - 1]?.cells ?? [])
        : [],
    });
  };
  const inCommunity =
    view === 'community' && phase === 'result' && result !== null;
  const heatNumbers =
    inCommunity && community.status === 'ready'
      ? heatCounts(community.data, heatChoice)
      : null;
  const heat = heatNumbers === null ? null : heatLevels(heatNumbers);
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
          <div className="devbar">
            {plan.playerView
              ? "PLAYER VIEW: THE DAY'S OWN TOOLS. NOT SCORED."
              : 'DEV MODE: ALL TOOLS. NOT SCORED.'}
            <button
              type="button"
              className={`btn${plan.playerView ? ' sel' : ''}`}
              aria-pressed={plan.playerView}
              onClick={() => {
                dispatch({ type: 'togglePlayerView' });
                backToPlan(false);
              }}
            >
              PLAYER VIEW
            </button>
          </div>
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
              previewBad={previewBad}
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
                // A Spark with nothing to light is never placed: the tool stays picked.
                const aimed =
                  plan.tool === null || plan.tool === 'wind'
                    ? null
                    : fitPlacement(plan.tool, row, col, plan.orientation);
                if (sparkBlocked(plan, START_ELEMENTS, aimed)) {
                  dispatch({ type: 'aimOff' });
                  return;
                }
                dispatch({ type: 'place', row, col });
              }}
              placed={planning ? placedCells : new Set()}
              markers={planning ? markers : new Map()}
              lifted={planning ? liftedCells : new Set()}
              inspected={inspected}
              wind={wind}
              onTap={onCellTap}
              heat={heat}
            />
            {phase === 'result' && sharing && result !== null && (
              <ShareCard
                text={shareOf(result)}
                onCopy={copyText}
                onClose={() => setSharing(false)}
              />
            )}
            {phase === 'result' && run !== null && !inCommunity && !sharing && (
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
                streak={streak}
                {...(result !== null && save.status === 'saved'
                  ? { onTab, onShare: () => setSharing(true) }
                  : {})}
                // Mission done: try again from a clean board. Not done: keep the plan and fix it.
                onTryAgain={() =>
                  backToPlan(run?.stats.mission.passed === true)
                }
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
              {canAskTip && (
                <TipChip
                  open={tipOpen}
                  onToggle={() => setTipOpen((v) => !v)}
                />
              )}
              <div className="msg">
                <div className="coach">
                  {coach.flames !== undefined && coach.flames > 0 && (
                    <span
                      className="light-flames"
                      role="img"
                      aria-label={
                        coach.flames === 1 ? 'Easy to light' : 'Hard to light'
                      }
                    >
                      {Array.from({ length: coach.flames }, (_, n) => (
                        <span key={n} className="mini-flame" />
                      ))}
                    </span>
                  )}
                  {coach.title}
                </div>
                {coach.detail !== undefined && (
                  <div className="detail">{coach.detail}</div>
                )}
              </div>
            </div>
            {inCommunity && (
              <>
                <ResultTabs view="community" onPick={onTab} />
                <CommunityPanel
                  state={community}
                  choices={heatChoices(DAY.loadout)}
                  choice={heatChoice}
                  onChoice={setHeatChoice}
                  onRetry={loadCommunity}
                />
              </>
            )}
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
                  streak: response.streak ?? null,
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
