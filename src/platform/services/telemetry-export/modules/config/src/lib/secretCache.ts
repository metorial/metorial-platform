let ttlMs = 5 * 60_000;
let maxEntries = 2000;

type Config = Record<string, unknown>;

type Entry = { config: Config; expiresAt: number };

let entries = new Map<string, Entry>();
let inFlight = new Map<string, Promise<Config>>();

// Keyed by `updatedAt` as well as the id, so a config change on another replica produces a new key
// and nobody holding a fresh row reads stale credentials. Plaintext only lives in this process.
let keyOf = (d: { id: string; updatedAt: Date }) => `${d.id}:${d.updatedAt.getTime()}`;

export let getCachedConfig = async (
  destination: { id: string; updatedAt: Date },
  load: () => Promise<Config>
) => {
  let key = keyOf(destination);

  let cached = entries.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.config;

  let pending = inFlight.get(key);
  if (pending) return await pending;

  let read = (async () => {
    let config = await load();

    if (entries.size >= maxEntries) entries.delete(entries.keys().next().value!);
    entries.set(key, { config, expiresAt: Date.now() + ttlMs });

    return config;
  })();

  inFlight.set(key, read);

  try {
    return await read;
  } finally {
    inFlight.delete(key);
  }
};

export let forgetCachedConfig = (destinationId: string) => {
  for (let key of entries.keys()) {
    if (key.startsWith(`${destinationId}:`)) entries.delete(key);
  }
};
