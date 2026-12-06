// The "how to play" card is shown automatically the first time only. Browser storage is
// optional: inside a webview it may be blocked, so every access is wrapped in try/catch.
// If it cannot be saved, the card is still shown at most once per page load.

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

export const HOW_TO_STEPS: readonly string[] = [
  'FIRE SPREADS TO NEIGHBORS. TREES AND HOUSES BURN.',
  'TANKS EXPLODE AFTER BURNING AND LIGHT THE CELLS AROUND THEM.',
  'YOU GET 3 TOOLS, ONE USE EACH. PLAN THE CHAIN REACTION, THEN PRESS GO.',
];
