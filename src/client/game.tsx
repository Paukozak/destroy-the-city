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
import { DAY_ONE } from '../shared/days';
import { evaluateMission, footprint, parseMap, simulate } from '../shared/sim';
import type {
  Cell,
  Day,
  Placement,
  SimStats,
  Frame,
  ToolKind,
} from '../shared/sim';
import { loadPixelFont } from './fonts';
import { Board } from './game/Board';
import type { WindArrow } from './game/Board';
import {
  ContextRow,
  FontMissing,
  HowToPlay,
  MissionBar,
  ResultCard,
  TitleBar,
  ToolBar,
} from './game/Panels';
import { hasSeenHowTo, markHowToSeen } from './game/howto';
import { SIDE_WIDTH, planLayout } from './game/layout';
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
import { coachLine, describeCell } from './game/text';
import type { Coach } from './game/text';
import type { CSSProperties } from 'react';

// One hardcoded day until the server exists.
const DAY: Day = DAY_ONE;

/** One column on phones, board plus side panel on a wide screen. See planLayout. */
function currentLayout() {
  return planLayout({
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: window.devicePixelRatio,
  });
}

const idle = simulate(DAY, []);
if (!idle.ok) throw new Error(idle.errors.join('; '));
const START_CELLS: readonly Cell[] = idle.frames[0]?.cells ?? [];
const parsed = parseMap(DAY.map);
if (!('elements' in parsed)) throw new Error(parsed.errors.join('; '));
const START_ELEMENTS = parsed.elements;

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

export const App = () => {
  const [plan, dispatch] = useReducer(
    planReducer,
    DAY.loadout,
    createPlanState
  );
  const [phase, setPhase] = useState<Phase>('plan');
  const [run, setRun] = useState<Run | null>(null);
  const [frameIdx, setFrameIdx] = useState(0);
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

  const placedWind = plan.placements.find((p) => p.tool === 'wind');
  const wind: WindArrow | null = planning
    ? preview?.tool === 'wind'
      ? { dir: preview.dir, kind: 'preview' }
      : placedWind?.tool === 'wind'
        ? { dir: placedWind.dir, kind: 'placed' }
        : null
    : placedWind?.tool === 'wind'
      ? { dir: placedWind.dir, kind: 'placed' }
      : null;

  const onCellTap = (row: number, col: number) => {
    if (planning && plan.tool !== null) {
      dispatch({ type: 'tapCell', row, col });
      return;
    }
    const index = row * 12 + col;
    setInspected((prev) => (prev === index ? null : index));
  };

  const onPickTool = (tool: ToolKind) => {
    setInspected(null);
    dispatch({ type: 'selectTool', tool });
  };

  const onGo = () => {
    // Dev runs are local practice: buildSubmission gives null for them, so they have no
    // payload that could ever be sent to a server.
    const submission = buildSubmission(plan);
    const placements: readonly Placement[] = submission ?? plan.placements;
    const day: Day = plan.dev ? { ...DAY, loadout: DEV_LOADOUT } : DAY;
    const result = simulate(day, placements);
    if (!result.ok) {
      setError(result.errors.join(' '));
      return;
    }
    setError(null);
    setInspected(null);
    setRun({ frames: result.frames, stats: result.stats });
    setFrameIdx(0);
    setPhase('run');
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
        return { title: describeCell(cells[inspected]) };
      }
      return {
        title:
          phase === 'run' && run
            ? `TICK ${frameIdx} OF ${run.frames.length - 1}`
            : 'TAP A CELL TO INSPECT IT.',
      };
    }
    if (plan.tool === null && inspected !== null && cells[inspected]) {
      return { title: describeCell(cells[inspected]) };
    }
    return coachLine({
      tool: plan.tool,
      previewing: preview !== null,
      placedCount: plan.placements.length,
      canGo: canGo(plan),
    });
  };
  const coach = info();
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
        <div className="layout">
          <div className="stage board-wrap">
            <Board
              cells={cells}
              events={planning ? null : (frame?.events ?? null)}
              tick={frameIdx}
              preview={previewCells}
              placed={planning ? placedCells : new Set()}
              markers={planning ? markers : new Map()}
              inspected={inspected}
              wind={wind}
              onTap={onCellTap}
            />
            {phase === 'result' && run !== null && (
              <ResultCard
                stats={run.stats}
                dev={plan.dev}
                onTryAgain={() => backToPlan(false)}
                onClear={() => backToPlan(true)}
              />
            )}
          </div>
          <div className="side">
            <MissionBar mission={DAY.mission} progress={progress} />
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
                windDir={plan.windDir}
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
