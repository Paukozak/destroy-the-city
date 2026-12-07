import { DIRECTIONS } from '../../shared/sim';
import type {
  Direction,
  Mission,
  MissionProgress,
  SimStats,
  ToolKind,
} from '../../shared/sim';
import type { CommunityResponse } from '../../shared/api';
import type { Streak } from '../../shared/streak';
import { useState } from 'react';
import { FONT_FOLDER } from '../fonts';
import {
  HEAT_LABELS,
  HEAT_LEGEND,
  communityLines,
  streakChip,
} from './community';
import type { HeatChoice } from './community';
import { HOW_TO_FOOTER, howToSteps, partsText } from './howto';
import type { HowToPart } from './howto';
import type { CardMode } from './session';
import {
  SCORE_NOTE,
  happenedLine,
  missionChips,
  missionTitle,
  scoreRows,
  TOOL_NAMES,
} from './text';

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
    </div>
  );
}

function Parts({ parts }: { parts: readonly HowToPart[] }) {
  return (
    <>
      {parts.map((p, n) =>
        p.hot ? (
          <b key={n} className="hot">
            {p.text}
          </b>
        ) : (
          <span key={n}>{p.text}</span>
        )
      )}
    </>
  );
}

/** Four short steps with an icon each, and a footer line. One tap anywhere closes it. */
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
          {howToSteps().map((step) => (
            <li key={partsText(step.parts)}>
              <span
                className="how-icon"
                style={{ backgroundImage: `var(--spr-${step.icon})` }}
                aria-hidden
              />
              <span className="how-text">
                <Parts parts={step.parts} />
              </span>
            </li>
          ))}
        </ol>
        <div className="how-footer">
          <Parts parts={HOW_TO_FOOTER} />
        </div>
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
      <div className="mission-title">
        <span className="mission-tag">MISSION:</span> {missionTitle(mission)}
      </div>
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

/**
 * The TIP label, inline at the start of the message line. It looks like a label (a chip), not
 * a button; tapping it is how the player asks for the optional tip, and it lights up while the
 * tip is shown.
 */
export function TipChip({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`tip-chip${open ? ' on' : ''}`}
      aria-pressed={open}
      onClick={onToggle}
    >
      TIP
    </button>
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
  streak,
  onTab,
  onShare,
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
  /** The player's streak, shown as a chip on a scored card. */
  streak?: Streak | null;
  /** Given only for a scored card: shows the RESULT / COMMUNITY tabs. */
  onTab?: (view: ResultView) => void;
  /** Given only for a scored card: shows the SHARE button. */
  onShare?: () => void;
  onTryAgain: () => void;
  onClear: () => void;
  onRetry?: () => void;
}) {
  const waiting = mode === 'saving' || mode === 'failed';
  const passed = stats?.mission.passed ?? false;
  const scoredRun = mode === 'scored' || mode === 'already';
  return (
    <div className="result">
      <div className="card">
        <div className="bar">{CARD_TITLES[mode]}</div>
        {scoredRun && onTab !== undefined && !waiting && (
          <ResultTabs view="result" onPick={onTab} />
        )}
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
                {happenedLine(stats) !== null && (
                  <div className="row note">
                    <span>{happenedLine(stats)}</span>
                  </div>
                )}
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
                {scoredRun && streakChip(streak) !== null && (
                  <div className="row">
                    <span className="chip done">{streakChip(streak)}</span>
                    <span>BEST {streak?.best}</span>
                  </div>
                )}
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
            <div className="score-note">{SCORE_NOTE}</div>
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
              TRY AGAIN
            </button>
          )}
          {scoredRun && onShare !== undefined && !waiting && (
            <button type="button" className="btn" onClick={onShare}>
              SHARE
            </button>
          )}
          {/* Mission done: TRY AGAIN already starts on a clean board, so CLEAR is not needed. */}
          {mode !== 'saving' && mode !== 'failed' && !passed && (
            <button type="button" className="btn" onClick={onClear}>
              CLEAR
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** The two views of a scored result: the card, and the community heatmap. */
export type ResultView = 'result' | 'community';

export function ResultTabs({
  view,
  onPick,
}: {
  view: ResultView;
  onPick: (view: ResultView) => void;
}) {
  return (
    <div className="tabs" role="tablist">
      {(['result', 'community'] as const).map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={view === tab}
          className={`tab${view === tab ? ' sel' : ''}`}
          onClick={() => onPick(tab)}
        >
          {tab === 'result' ? 'RESULT' : 'COMMUNITY'}
        </button>
      ))}
    </div>
  );
}

export type CommunityState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'ready'; readonly data: CommunityResponse };

/**
 * The community view. The heatmap itself is drawn on the board; this is the toggle and the
 * numbers under it. Only aggregates, nothing about any one player.
 */
export function CommunityPanel({
  state,
  choices,
  choice,
  onChoice,
  onRetry,
}: {
  state: CommunityState;
  choices: readonly HeatChoice[];
  choice: HeatChoice;
  onChoice: (choice: HeatChoice) => void;
  onRetry: () => void;
}) {
  return (
    <div className="community">
      {state.status === 'loading' && <div className="row">LOADING...</div>}
      {state.status === 'error' && (
        <>
          <div className="row">{state.message.toUpperCase()}</div>
          <button type="button" className="btn primary" onClick={onRetry}>
            RETRY
          </button>
        </>
      )}
      {state.status === 'ready' && (
        <>
          <div className="heat-toggle" role="group" aria-label="Heatmap tool">
            {choices.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={choice === c}
                className={`chip pick${choice === c ? ' on' : ''}`}
                onClick={() => onChoice(c)}
              >
                {HEAT_LABELS[c]}
              </button>
            ))}
          </div>
          <div className="heat-legend">{HEAT_LEGEND}</div>
          <div className="heat-lines">
            {communityLines(state.data).map((line, n) => (
              <div key={line} className={n === 3 ? 'row total' : 'row'}>
                {line}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * The share card: the text on screen, a COPY button, and the text in a field that selects
 * itself on tap, for the webviews that refuse to copy by themselves.
 */
export function ShareCard({
  text,
  onCopy,
  onClose,
}: {
  text: string;
  /** Resolves true if the text reached the clipboard. */
  onCopy: (text: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [note, setNote] = useState<string | null>(null);
  return (
    <div className="result">
      <div className="card">
        <div className="bar">SHARE YOUR RESULT</div>
        <div className="rows">
          <textarea
            className="share-text"
            readOnly
            rows={15}
            value={text}
            aria-label="Result card text"
            onFocus={(e) => e.currentTarget.select()}
          />
          {note !== null && <div className="row">{note}</div>}
        </div>
        <div className="card-actions">
          <button
            type="button"
            className="btn primary"
            onClick={() =>
              onCopy(text).then((ok) =>
                setNote(ok ? 'COPIED!' : 'TAP THE TEXT, THEN COPY IT.')
              )
            }
          >
            COPY
          </button>
          <button type="button" className="btn" onClick={onClose}>
            BACK
          </button>
        </div>
      </div>
    </div>
  );
}
