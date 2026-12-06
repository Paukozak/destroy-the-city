import { DIRECTIONS } from '../../shared/sim';
import type {
  Direction,
  Mission,
  MissionProgress,
  SimStats,
  ToolKind,
} from '../../shared/sim';
import { FONT_FOLDER } from '../fonts';
import { HOW_TO_STEPS } from './howto';
import { missionChips, missionTitle, scoreRows, TOOL_NAMES } from './text';

export function FontMissing() {
  return (
    <div className="font-missing" role="alert">
      Pixel font missing. Put a .woff2 or .ttf file in {FONT_FOLDER}
    </div>
  );
}

export function TitleBar({
  dev,
  onTap,
  onHelp,
}: {
  dev: boolean;
  onTap: () => void;
  onHelp: () => void;
}) {
  return (
    <div className="titlebar" onClick={onTap}>
      <span className="flame-icon" aria-hidden />
      <span className="title">DESTROY_THE_CITY.EXE{dev ? ' [DEV]' : ''}</span>
      <span className="winbtn min" aria-hidden />
      <button
        type="button"
        className="winbtn help"
        aria-label="How to play"
        onClick={(e) => {
          // Not a title-bar tap: it must not count towards the hidden dev gesture.
          e.stopPropagation();
          onHelp();
        }}
      >
        ?
      </button>
      <span className="winbtn close" aria-hidden>
        X
      </span>
    </div>
  );
}

/** Three short steps. One tap anywhere closes it. */
export function HowToPlay({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="howto"
      role="dialog"
      aria-label="How to play"
      onClick={onClose}
    >
      <div className="card">
        <div className="bar">HOW TO PLAY</div>
        <ol className="steps">
          {HOW_TO_STEPS.map((text, i) => (
            <li key={text}>
              <span className="num">{i + 1}</span>
              <span>{text}</span>
            </li>
          ))}
        </ol>
        <div className="card-actions">
          <button type="button" className="btn primary">
            GOT IT
          </button>
        </div>
      </div>
    </div>
  );
}

export function MissionBar({
  mission,
  progress,
}: {
  mission: Mission;
  progress: MissionProgress;
}) {
  return (
    <div className="mission">
      <div className="mission-label">DAILY MISSION</div>
      <div className="mission-title">{missionTitle(mission)}</div>
      <div className="chips">
        {missionChips(mission, progress).map((chip) => (
          <span key={chip.label} className={`chip ${chip.state}`}>
            {chip.label} {chip.value}
          </span>
        ))}
      </div>
    </div>
  );
}

export function ToolBar({
  slots,
  selected,
  disabled,
  onPick,
}: {
  slots: { tool: ToolKind; placed: boolean }[];
  selected: ToolKind | null;
  disabled: boolean;
  onPick: (tool: ToolKind) => void;
}) {
  return (
    <div className={`tools${slots.length <= 3 ? ' few' : ''}`}>
      {slots.map((slot, i) => {
        const classes = ['tool'];
        if (slot.placed) classes.push('used');
        if (selected === slot.tool) classes.push('sel');
        return (
          <button
            key={`${slot.tool}-${i}`}
            type="button"
            className={classes.join(' ')}
            disabled={disabled || slot.placed}
            onClick={() => onPick(slot.tool)}
          >
            <span className={`icon i-${slot.tool}`} />
            <span>{slot.placed ? 'PLACED' : TOOL_NAMES[slot.tool]}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Shown while a tool is picked: cancel, dozer rotation, or the wind arrows. */
export function ContextRow({
  tool,
  orientation,
  windDir,
  onCancel,
  onToggleOrientation,
  onWind,
}: {
  tool: ToolKind;
  orientation: 'h' | 'v';
  windDir: Direction | null;
  onCancel: () => void;
  onToggleOrientation: () => void;
  onWind: (dir: Direction) => void;
}) {
  return (
    <div className="context">
      <button type="button" className="btn" onClick={onCancel}>
        CANCEL
      </button>
      {tool === 'bulldozer' && (
        <button type="button" className="btn" onClick={onToggleOrientation}>
          LINE: {orientation === 'h' ? 'ACROSS' : 'DOWN'}
        </button>
      )}
      {tool === 'wind' &&
        DIRECTIONS.map((dir) => (
          <button
            key={dir}
            type="button"
            className={`btn dir${windDir === dir ? ' sel' : ''}`}
            aria-label={`Wind ${dir}`}
            onClick={() => onWind(dir)}
          >
            <span className={`dir-arrow ${dir}`} aria-hidden />
          </button>
        ))}
    </div>
  );
}

export function ResultCard({
  stats,
  dev,
  onTryAgain,
  onClear,
}: {
  stats: SimStats;
  dev: boolean;
  onTryAgain: () => void;
  onClear: () => void;
}) {
  const passed = stats.mission.passed;
  return (
    <div className="result">
      <div className="card">
        <div className="bar">{dev ? 'DEV RUN' : 'RESULT'}</div>
        <div className={`verdict ${passed ? 'pass' : 'fail'}`}>
          {passed ? 'MISSION COMPLETE!' : 'MISSION FAILED'}
        </div>
        {dev ? (
          <div className="rows">
            <div className="row">
              <span>NOT SCORED</span>
            </div>
            <div className="row">
              <span>CELLS DESTROYED</span>
              <span>{stats.cellsDestroyed}</span>
            </div>
          </div>
        ) : (
          <div className="rows">
            {scoreRows(stats).map((row) => (
              <div className="row" key={row.label}>
                <span>{row.label}</span>
                <span>+{row.points}</span>
              </div>
            ))}
            {stats.cellsDestroyed === 0 && (
              <div className="row">
                <span>NOTHING DESTROYED</span>
                <span>0</span>
              </div>
            )}
            <div className="row total">
              <span>TOTAL</span>
              <span>{stats.score}</span>
            </div>
          </div>
        )}
        <div className="card-actions">
          <button type="button" className="btn primary" onClick={onTryAgain}>
            TRY AGAIN
          </button>
          <button type="button" className="btn" onClick={onClear}>
            CLEAR
          </button>
        </div>
      </div>
    </div>
  );
}
