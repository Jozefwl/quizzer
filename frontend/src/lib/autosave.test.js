import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createAutosave } from './autosave.js';
import { ApiError } from './api.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(save) {
  const statuses = [];
  const spy = vi.fn(save);
  const autosave = createAutosave({ save: spy, delay: 1000, onStatus: (status) => statuses.push(status) });
  return { autosave, save: spy, statuses };
}

test('waits for a second of quiet and saves only the last version', async () => {
  const { autosave, save, statuses } = setup(async () => {});
  autosave.change('a');
  await vi.advanceTimersByTimeAsync(900);
  autosave.change('ab');
  await vi.advanceTimersByTimeAsync(999);
  expect(save).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(save.mock.calls).toEqual([['ab']]);
  expect(statuses.at(-1)).toBe('saved');
});

test('never runs two saves at once', async () => {
  let running = 0;
  let most = 0;
  const { autosave, save, statuses } = setup(async () => {
    most = Math.max(most, ++running);
    await new Promise((resolve) => setTimeout(resolve, 3000));
    running--;
  });
  autosave.change(1);
  await vi.advanceTimersByTimeAsync(1000);
  autosave.change(2);
  await vi.advanceTimersByTimeAsync(2500);
  expect(statuses.at(-1)).toBe('saving');
  await vi.advanceTimersByTimeAsync(10_000);
  expect(most).toBe(1);
  expect(save.mock.calls).toEqual([[1], [2]]);
  expect(statuses.at(-1)).toBe('saved');
});

test('tries again after a lost connection', async () => {
  let online = false;
  const { autosave, save, statuses } = setup(async () => { if (!online) throw new ApiError(0, 'network'); });
  autosave.change('x');
  await vi.advanceTimersByTimeAsync(1000);
  expect(statuses.at(-1)).toBe('unsaved');
  expect(autosave.isPending()).toBe(true);
  online = true;
  await vi.advanceTimersByTimeAsync(5000);
  expect(save).toHaveBeenLastCalledWith('x');
  expect(statuses.at(-1)).toBe('saved');
  expect(autosave.isPending()).toBe(false);
});

test('a conflict stops saving until somebody decides', async () => {
  const { autosave, save, statuses } = setup(async () => { throw new ApiError(409, 'revision_conflict', {}); });
  autosave.change('x');
  await vi.advanceTimersByTimeAsync(1000);
  expect(statuses.at(-1)).toBe('conflict');
  await vi.advanceTimersByTimeAsync(60_000);
  expect(save).toHaveBeenCalledTimes(1);
});

test('text the server refuses is not sent again and again', async () => {
  const { autosave, save, statuses } = setup(async () => { throw new ApiError(400, 'invalid_input'); });
  autosave.change('too long');
  await vi.advanceTimersByTimeAsync(60_000);
  expect(save).toHaveBeenCalledTimes(1);
  expect(statuses.at(-1)).toBe('invalid');
});

test('flush saves right now and says whether it worked', async () => {
  const { autosave, save } = setup(async () => {});
  autosave.change('now');
  await expect(autosave.flush()).resolves.toBe(true);
  expect(save).toHaveBeenCalledWith('now');
  await expect(autosave.flush()).resolves.toBe(true);
  expect(save).toHaveBeenCalledTimes(1);
  const broken = setup(async () => { throw new ApiError(0, 'network'); });
  broken.autosave.change('x');
  await expect(broken.autosave.flush()).resolves.toBe(false);
  broken.autosave.stop();
});
