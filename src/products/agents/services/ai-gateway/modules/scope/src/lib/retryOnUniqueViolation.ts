let isUniqueViolation = (e: any) => e?.code === 'P2002';

// Concurrent upserts of the same ref can both miss the row and race on insert.
export let retryOnUniqueViolation = async <T>(
  fn: () => Promise<T>,
  attempts = 3
): Promise<T> => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt >= attempts || !isUniqueViolation(e)) throw e;
    }
  }
};
