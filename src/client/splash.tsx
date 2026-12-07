import './splash.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { DayResponse } from '../shared/api';
import { getDay } from '../shared/days';
import { fetchDay } from './api';
import { FONT_FOLDER, loadPixelFont } from './fonts';
import { injectSprites } from './game/sprites';
import {
  FLAMES,
  SCENE_H,
  SCENE_W,
  SMOKES,
  buildScene,
  flameFrames,
  scenePaths,
  smokeFrames,
} from './game/splash-scene';
import {
  splashChip,
  splashDayLine,
  splashStatusLine,
} from './game/splash-text';

// The title bar flame is a CSS variable (--spr-flame0) that injectSprites() defines.
injectSprites();
const fontOk = loadPixelFont();

type State =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly day: DayResponse }
  // The request failed: the card still works, it just has no day title or result.
  | { readonly kind: 'offline' };

type Rows = readonly string[];

/** One animation frame of every spot: the same frame everywhere, so they flicker together. */
function frameGroup(
  key: string,
  className: string,
  rows: Rows,
  spots: readonly { x: number; y: number }[]
) {
  return (
    <g key={key} className={className}>
      {spots.flatMap((s, i) =>
        scenePaths(rows, s.x, s.y).map((p) => (
          <path key={`${i}-${p.color}`} fill={p.color} d={p.d} />
        ))
      )}
    </g>
  );
}

function Scene() {
  const art = useMemo(() => {
    return {
      still: scenePaths(buildScene()),
      flames: flameFrames(),
      smokes: smokeFrames(),
    };
  }, []);
  return (
    <svg
      className="scene"
      viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
      shapeRendering="crispEdges"
      aria-hidden
    >
      {art.still.map((p) => (
        <path key={p.color} fill={p.color} d={p.d} />
      ))}
      {art.smokes.map((rows, i) =>
        frameGroup(`sm${i}`, `anim sm sm${i}`, rows, SMOKES)
      )}
      {art.flames.map((rows, i) =>
        frameGroup(`fl${i}`, `anim fl fl${i}`, rows, FLAMES)
      )}
    </svg>
  );
}

export const Splash = () => {
  const [state, setState] = useState<State>({ kind: 'loading' });
  useEffect(() => {
    fetchDay()
      .then((day) => setState({ kind: 'ready', day }))
      .catch(() => setState({ kind: 'offline' }));
  }, []);

  const day = state.kind === 'ready' ? state.day : null;
  const catalogDay = day === null ? undefined : getDay(day.dayId);
  const dayLine =
    catalogDay === undefined
      ? null
      : splashDayLine(catalogDay.id, catalogDay.title);
  const played = day?.result ?? null;
  const chip = splashChip(played, day?.streak);

  return (
    <div className="splash">
      <div className="splash-window">
        <div className="splash-bar">
          <span className="flame" aria-hidden />
          <span className="name">DESTROY_THE_CITY.EXE</span>
          <span className="sq min" aria-hidden />
          <span className="sq max" aria-hidden />
          <span className="sq close" aria-hidden>
            X
          </span>
        </div>
        {!fontOk && (
          <div className="splash-font" role="alert">
            Pixel font missing. Put a .woff2 or .ttf file in {FONT_FOLDER}
          </div>
        )}
        <div className="stage">
          <Scene />
          <h1 className="stage-title">
            <span className="t1">DESTROY</span>
            <span className="t2">THE CITY</span>
          </h1>
          {dayLine !== null && <div className="stage-day">{dayLine}</div>}
        </div>
        <div className="splash-band">
          <div className="splash-info">
            {state.kind === 'loading' ? (
              <div className="splash-loading">LOADING...</div>
            ) : (
              <>
                <div className="splash-line">
                  {splashStatusLine(played, day?.streak)}
                </div>
                {chip !== null && <div className="splash-chip">{chip}</div>}
              </>
            )}
          </div>
          <button
            type="button"
            className="splash-play"
            onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
          >
            PLAY
          </button>
        </div>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
