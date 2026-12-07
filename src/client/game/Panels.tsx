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
import type { CardMode } from './session';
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
  /** Left out on the loading and error screens: the button is then only decoration. */
  onHelp?: () => void;
}) {
  return (
    <div className="titlebar" onClick={onTap}>
      <span className="flame-icon" aria-hidden />
      <span className="title">DESTROY_THE_CITY.EXE{dev ? ' [DEV]' : ''}</span>
      <span className="winbtn min" aria-hidden />
      {onHelp ? (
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
      ) : (
        <span className="winbtn help" aria-hidden>
          ?
        </span>
      )}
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
  label = 'DAILY MISSION',
}: {
  mission: Mission;
  progress: MissionProgress;
  /** The small line above the mission: the day number and its short title. */
  label?: string;
}) {
  return (
    <div className="mission">
      <div className="mission-label">{label}</div>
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

/** Dev mode only: pick any catalog day to practice. Nothing played here is ever scored. */
export function DayPicker({
  days,
  selected,
  onPick,
}: {
  days: readonly { id: string; title: string }[];
  selected: string;
  onPick: (id: string) => void;
}) {
  return (
    <div className="daypicker" role="group" aria-label="Practice day">
      {days.map((day) => (
        <button
          key={day.id}
          type="button"
          title={day.title}
          className={`btn${day.id === selected ? ' sel' : ''}`}
          onClick={() => onPick(day.id)}
        >
          {day.id}
        </button>
      ))}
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
            disabled={disabled}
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
  onCancel,
  onToggleOrientation,
  onWind,
}: {
  tool: ToolKind;
  orientation: 'h' | 'v';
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
            className="btn dir"
            aria-label={`Wind ${dir}`}
            onClick={() => onWind(dir)}
          >
            <span className={`dir-arrow ${dir}`} aria-hidden />
          </button>
        ))}
    </div>
  );
}

const CARD_TITLES: Readonly<Record<CardMode, string>> = {
  dev: 'DEV RUN',
  practice: 'PRACTICE RUN',
  saving: 'SAVING...',
  failed: 'NOT SAVED',
  scored: 'SCORED!',
  already: 'YOUR SCORED RUN',
};

/**
 * The result of a run. For a scored run the numbers are the SERVER's: `stats` is what the
 * server computed, never the local animation's own count.
 */
export function ResultCard({
  stats,
  mode,
  message,
  officialScore,
  onTryAgain,
  onClear,
  onRetry,
}: {
  /** Null while the server has not answered yet (mode 'saving') or could not (mode 'failed'). */
  stats: SimStats | null;
  mode: CardMode;
  /** Why saving failed, for mode 'failed'. */
  message?: string | undefined;
  /** In practice, the score the user already has on the server, if any. */
  officialScore?: number | null;
  onTryAgain: () => void;
  onClear: () => void;
  onRetry?: () => void;
}) {
  const waiting = mode === 'saving' || mode === 'failed';
  const passed = stats?.mission.passed ?? false;
  // After a scored run the only way on is practice, so the button says so.
  const scoredRun = mode === 'scored' || mode === 'already';
  return (
    <div className="result">
      <div className="card">
        <div className="bar">{CARD_TITLES[mode]}</div>
        {waiting || stats === null ? (
          <div className="rows">
            <div className="row">
              <span>
                {mode === 'failed'
                  ? (message ?? 'COULD NOT REACH THE SERVER.')
                  : 'SENDING YOUR RUN TO THE JUDGE...'}
              </span>
            </div>
            {mode === 'failed' && (
              <div className="row">
                <span>TAP RETRY TO SEND IT AGAIN.</span>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className={`verdict ${passed ? 'pass' : 'fail'}`}>
              {passed ? 'MISSION COMPLETE!' : 'MISSION FAILED'}
            </div>
            {mode === 'dev' ? (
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
                {mode === 'practice' && (
                  <div className="row">
                    <span>NOT SCORED</span>
                    <span>
                      {officialScore === null || officialScore === undefined
                        ? ''
                        : `YOURS: ${officialScore}`}
                    </span>
                  </div>
                )}
              </div>
            )}
          </>
        )}
        <div className="card-actions">
          {mode === 'failed' && onRetry && (
            <button type="button" className="btn primary" onClick={onRetry}>
              RETRY
            </button>
          )}
          {mode !== 'saving' && (
            <button
              type="button"
              className={`btn${mode === 'failed' ? '' : ' primary'}`}
              onClick={onTryAgain}
            >
              {scoredRun ? 'PRACTICE' : 'TRY AGAIN'}
            </button>
          )}
          {mode !== 'saving' && mode !== 'failed' && (
            <button type="button" className="btn" onClick={onClear}>
              CLEAR
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
