import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDefaultStarPromptState,
  dismissStarPromptForever,
  LEGACY_STORAGE_STAR_DISMISSED,
  loadStarPromptState,
  recordActiveUsage,
  recordCompletedTask,
  saveStarPromptState,
  shouldShowStarPrompt,
  snoozeStarPrompt,
  STAR_MAX_TICK_DELTA_MS,
  STAR_PROMPT_INITIAL_ACTIVE_MS,
  STAR_PROMPT_SNOOZE_ACTIVE_MS,
  type StorageLike,
} from './star-prompt.ts';

function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

test('does not trigger before 2 hours of cumulative active usage even after tasks complete', () => {
  let st = createDefaultStarPromptState();
  st = recordCompletedTask(st);
  st = recordActiveUsage(st, 30_000, true);
  assert.equal(
    shouldShowStarPrompt(st, { running: false, hasPendingApproval: false, alreadyOpen: false }),
    false,
  );
});

test('clamps laptop sleep gaps so sleeping does not falsely trigger the popup', () => {
  let st = createDefaultStarPromptState();
  // Simulate 8 hours elapsed while laptop was asleep
  st = recordActiveUsage(st, 8 * 60 * 60 * 1000, true);
  assert.equal(st.activeMs, STAR_MAX_TICK_DELTA_MS);
  assert.equal(
    shouldShowStarPrompt(st, { running: false, hasPendingApproval: false, alreadyOpen: false }),
    false,
  );
  // Hidden window receives zero credit
  const stHidden = recordActiveUsage(st, 30_000, false);
  assert.equal(stHidden.activeMs, st.activeMs);
});

test('triggers after 2 hours of active usage only when idle and not awaiting approval', () => {
  const st = {
    ...createDefaultStarPromptState(),
    activeMs: STAR_PROMPT_INITIAL_ACTIVE_MS,
  };
  assert.equal(
    shouldShowStarPrompt(st, { running: true, hasPendingApproval: false, alreadyOpen: false }),
    false,
  );
  assert.equal(
    shouldShowStarPrompt(st, { running: false, hasPendingApproval: true, alreadyOpen: false }),
    false,
  );
  assert.equal(
    shouldShowStarPrompt(st, { running: false, hasPendingApproval: false, alreadyOpen: false }),
    true,
  );
});

test('snoozing via Later waits an additional 3 hours of active usage', () => {
  let st = {
    ...createDefaultStarPromptState(),
    activeMs: STAR_PROMPT_INITIAL_ACTIVE_MS,
  };
  st = snoozeStarPrompt(st);
  assert.equal(
    shouldShowStarPrompt(st, { running: false, hasPendingApproval: false, alreadyOpen: false }),
    false,
  );
  // +2h59m still snoozed
  st = { ...st, activeMs: STAR_PROMPT_INITIAL_ACTIVE_MS + STAR_PROMPT_SNOOZE_ACTIVE_MS - 60_000 };
  assert.equal(
    shouldShowStarPrompt(st, { running: false, hasPendingApproval: false, alreadyOpen: false }),
    false,
  );
  // +3h triggers again
  st = { ...st, activeMs: STAR_PROMPT_INITIAL_ACTIVE_MS + STAR_PROMPT_SNOOZE_ACTIVE_MS };
  assert.equal(
    shouldShowStarPrompt(st, { running: false, hasPendingApproval: false, alreadyOpen: false }),
    true,
  );
});

test('persists state and respects permanent dismissal and legacy dismissed key', () => {
  const store = memoryStorage({ [LEGACY_STORAGE_STAR_DISMISSED]: '1' });
  const loadedLegacy = loadStarPromptState(store);
  assert.equal(loadedLegacy.dismissedForever, true);

  const store2 = memoryStorage();
  let st = {
    ...createDefaultStarPromptState(),
    activeMs: STAR_PROMPT_INITIAL_ACTIVE_MS + 10_000,
  };
  st = dismissStarPromptForever(st);
  saveStarPromptState(st, store2);
  const reloaded = loadStarPromptState(store2);
  assert.equal(reloaded.dismissedForever, true);
  assert.equal(
    shouldShowStarPrompt(reloaded, { running: false, hasPendingApproval: false, alreadyOpen: false }),
    false,
  );
});
