// The "how to play" card is shown automatically the first time only. Browser storage is
// optional: inside a webview it may be blocked, so every access is wrapped in try/catch.
// If it cannot be saved, the card is still shown at most once per page load.

import { ELEMENT_RULES, LOADOUT_SIZE } from '../../shared/sim';
import { count, lightFlames, pluralName } from './text';

const KEY = 'dtc-howto-seen';

let seenThisLoad = false;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStore(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function hasSeenHowTo(store: Store | null = defaultStore()): boolean {
  if (seenThisLoad) return true;
  try {
    return store?.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function markHowToSeen(store: Store | null = defaultStore()): void {
  seenThisLoad = true;
  try {
    store?.setItem(KEY, '1');
  } catch {
    // Storage is optional: ignore.
  }
}

/** For tests. */
export function resetHowToForTests(): void {
  seenThisLoad = false;
}

/** A piece of a how-to line. `hot` pieces are the key words, drawn in a second color. */
export interface HowToPart {
  readonly text: string;
  readonly hot?: boolean;
}

export interface HowToStep {
  /** The sprite drawn at the start of the step (a `--spr-<name>` sprite). */
  readonly icon: 'howTarget0' | 'flame0' | 'howBlast0' | 'bulldozer0';
  readonly parts: readonly HowToPart[];
}

const hot = (text: string): HowToPart => ({ text, hot: true });
const plain = (text: string): HowToPart => ({ text });

/**
 * The buildings that are hard to light, and how many burning neighbors they need at once, read
 * from the rules (the same fact the flame icons and the inspect lines show). Towers and
 * hospitals today; if a rule change makes one of them easy, it drops out of the sentence.
 */
export function hardToLight(): { names: string; needs: number } | null {
  const hard = (['tower', 'hospital'] as const).filter(
    (e) => lightFlames(e) === 2
  );
  if (hard.length === 0) return null;
  return {
    names: hard.map((e) => pluralName(e)).join(' AND '),
    needs: Math.max(...hard.map((e) => ELEMENT_RULES[e].igniteAt)),
  };
}

function fireStep(): HowToStep {
  const hard = hardToLight();
  const parts: HowToPart[] = [
    plain('FIRE JUMPS TO '),
    hot('TOUCHING BUILDINGS'),
    plain('. '),
  ];
  if (hard !== null) {
    parts.push(
      plain(`${hard.names} NEED `),
      hot(`${count(hard.needs, 'BURNING NEIGHBOR')} AT ONCE`),
      plain('.')
    );
  }
  return { icon: 'flame0', parts };
}

/** The four steps, in order. The text is built from the rules where it states a number. */
export function howToSteps(): readonly HowToStep[] {
  return [
    {
      icon: 'howTarget0',
      parts: [
        plain('YOUR GOAL IS THE '),
        hot('DAILY MISSION'),
        plain(' AT THE TOP. '),
        hot('DESTROY'),
        plain(' WHAT IT SAYS, '),
        hot('SAVE'),
        plain(' WHAT IT SAYS.'),
      ],
    },
    fireStep(),
    {
      icon: 'howBlast0',
      parts: [
        plain('TANKS '),
        hot('EXPLODE'),
        plain(' AFTER BURNING AND LIGHT THE CELLS AROUND THEM.'),
      ],
    },
    {
      icon: 'bulldozer0',
      parts: [
        hot('PICK A TOOL'),
        plain(', THEN '),
        hot('TOUCH THE MAP'),
        plain(` TO PLACE IT. USE UP TO ${LOADOUT_SIZE}, THEN PRESS `),
        hot('GO'),
        plain('.'),
      ],
    },
  ];
}

/** The line under the steps, all highlighted. */
export const HOW_TO_FOOTER: readonly HowToPart[] = [
  hot('ONE SCORED TRY PER DAY. AFTER THAT, PRACTICE AS MUCH AS YOU WANT.'),
];

/** A line without its highlights, for tests and screen readers. */
export function partsText(parts: readonly HowToPart[]): string {
  return parts.map((p) => p.text).join('');
}
