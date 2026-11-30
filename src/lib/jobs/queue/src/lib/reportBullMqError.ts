let errorLogWindowMs = 60_000;
let maxErrorsPerWindow = 5;
let maxMessageLength = 512;

let windowEndsAt = 0;
let loggedErrors = 0;
let suppressedErrors = 0;

export let reportBullMqError = (operation: string, error: unknown) => {
  let now = Date.now();

  if (now >= windowEndsAt) {
    if (suppressedErrors > 0) {
      console.warn('[BullMQ] Suppressed repeated errors', { count: suppressedErrors });
    }

    windowEndsAt = now + errorLogWindowMs;
    loggedErrors = 0;
    suppressedErrors = 0;
  }

  if (loggedErrors >= maxErrorsPerWindow) {
    suppressedErrors++;
    return;
  }

  loggedErrors++;
  let message = error instanceof Error ? error.message : String(error);
  console.error(
    '[BullMQ]',
    operation,
    message.split(/\r?\n/, 1)[0]?.slice(0, maxMessageLength)
  );
};
