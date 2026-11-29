export const STORAGE_STAR_STATE_KEY = 'cage.desktop.starPrompt.state.v2';
export const LEGACY_STORAGE_STAR_DISMISSED = 'cage.desktop.starPrompt.dismissed.v1';

/** Show the GitHub Star prompt after 2 hours of cumulative active app usage. */
export const STAR_PROMPT_INITIAL_ACTIVE_MS = 2 * 60 * 60 * 1000;

/** If the user clicks "Later", wait an additional 3 hours of active usage before asking again. */
export const STAR_PROMPT_SNOOZE_ACTIVE_MS = 3 * 60 * 60 * 1000;

/** Active usage heartbeat interval (30 seconds). */
export const STAR_USAGE_TICK_MS = 30 * 1000;

/**
 * Maximum credit per tick (60 seconds) so laptop sleep / lid-closed gaps
 * are never counted as active usage time.
 */
export const STAR_MAX_TICK_DELTA_MS = 60 * 1000;

export interface StarPromptState {
  activeMs: number;
  completedTasks: number;
  dismissedForever: boolean;
  /** Next cumulative `activeMs` threshold at which auto-prompting is allowed. */
  nextPromptAtActiveMs: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function createDefaultStarPromptState(): StarPromptState {
  return {
    activeMs: 0,
    completedTasks: 0,
    dismissedForever: false,
    nextPromptAtActiveMs: STAR_PROMPT_INITIAL_ACTIVE_MS,
  };
}

export function loadStarPromptState(storage?: StorageLike | null): StarPromptState {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  const fallback = createDefaultStarPromptState();
  if (!store) return fallback;

  try {
    const legacyDismissed = store.getItem(LEGACY_STORAGE_STAR_DISMISSED) === '1';
    const raw = store.getItem(STORAGE_STAR_STATE_KEY);
    if (!raw) {
      return { ...fallback, dismissedForever: legacyDismissed };
    }
    const parsed = JSON.parse(raw) as Partial<StarPromptState>;
    const activeMs =
      typeof parsed.activeMs === 'number' && Number.isFinite(parsed.activeMs) && parsed.activeMs >= 0
        ? parsed.activeMs
        : 0;
    const completedTasks =
      typeof parsed.completedTasks === 'number' &&
      Number.isFinite(parsed.completedTasks) &&
      parsed.completedTasks >= 0
        ? Math.floor(parsed.completedTasks)
        : 0;
    const nextPromptAtActiveMs =
      typeof parsed.nextPromptAtActiveMs === 'number' &&
      Number.isFinite(parsed.nextPromptAtActiveMs) &&
      parsed.nextPromptAtActiveMs >= STAR_PROMPT_INITIAL_ACTIVE_MS
        ? parsed.nextPromptAtActiveMs
        : STAR_PROMPT_INITIAL_ACTIVE_MS;

    return {
      activeMs,
      completedTasks,
      dismissedForever: Boolean(parsed.dismissedForever) || legacyDismissed,
      nextPromptAtActiveMs,
    };
  } catch {
    return fallback;
  }
}

export function saveStarPromptState(
  state: StarPromptState,
  storage?: StorageLike | null,
): void {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return;
  try {
    store.setItem(STORAGE_STAR_STATE_KEY, JSON.stringify(state));
    if (state.dismissedForever) {
      store.setItem(LEGACY_STORAGE_STAR_DISMISSED, '1');
    }
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Record active usage delta (clamped to STAR_MAX_TICK_DELTA_MS so sleep gaps don't inflate usage).
 */
export function recordActiveUsage(
  state: StarPromptState,
  elapsedWallMs: number,
  isVisible: boolean,
): StarPromptState {
  if (!isVisible || elapsedWallMs <= 0 || !Number.isFinite(elapsedWallMs)) {
    return state;
  }
  const credit = Math.min(elapsedWallMs, STAR_MAX_TICK_DELTA_MS);
  return {
    ...state,
    activeMs: state.activeMs + credit,
  };
}

export function recordCompletedTask(state: StarPromptState): StarPromptState {
  return {
    ...state,
    completedTasks: state.completedTasks + 1,
  };
}

export function snoozeStarPrompt(state: StarPromptState): StarPromptState {
  return {
    ...state,
    nextPromptAtActiveMs: Math.max(
      state.activeMs + STAR_PROMPT_SNOOZE_ACTIVE_MS,
      STAR_PROMPT_INITIAL_ACTIVE_MS,
    ),
  };
}

export function dismissStarPromptForever(state: StarPromptState): StarPromptState {
  return {
    ...state,
    dismissedForever: true,
  };
}

export function shouldShowStarPrompt(
  state: StarPromptState,
  opts: { running: boolean; hasPendingApproval: boolean; alreadyOpen: boolean },
): boolean {
  if (state.dismissedForever || opts.alreadyOpen || opts.running || opts.hasPendingApproval) {
    return false;
  }
  return state.activeMs >= state.nextPromptAtActiveMs;
}
