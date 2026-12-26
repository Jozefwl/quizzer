const RETRY_MS = 5000;

/**
 * Saves the last version after a moment of quiet.
 * Statuses: saving | saved | unsaved (will retry) | invalid (waits for a change) | conflict (waits for a decision)
 */
export function createAutosave({ save, delay = 1000, onStatus }) {
  let pending = null; // { value } waiting to be saved
  let running = null; // promise of the save in progress
  let timer = null;

  const plan = (ms) => {
    clearTimeout(timer);
    timer = setTimeout(run, ms);
  };

  async function attempt() {
    const job = pending;
    pending = null;
    onStatus('saving');
    try {
      await save(job.value);
    } catch (error) {
      // Keep the text, unless something newer was typed in the meantime.
      pending ??= job;
      if (error.status === 409) onStatus('conflict');
      else if (error.status === 400 || error.status === 413) onStatus('invalid');
      else {
        onStatus('unsaved');
        plan(RETRY_MS);
      }
      return false;
    }
    if (pending) plan(delay);
    else onStatus('saved');
    return true;
  }

  function run() {
    clearTimeout(timer);
    if (!running && pending) running = attempt().finally(() => { running = null; });
    return running;
  }

  return {
    change(value) {
      pending = { value };
      onStatus('saving');
      plan(delay);
    },
    /** Save now. Resolves to true when everything is safely on the server. */
    async flush() {
      if (running) await running;
      if (pending) await run();
      return !pending;
    },
    /** Forget the change that is waiting. */
    discard() {
      clearTimeout(timer);
      pending = null;
      onStatus('saved');
    },
    isPending: () => Boolean(pending || running),
    stop: () => clearTimeout(timer),
  };
}
