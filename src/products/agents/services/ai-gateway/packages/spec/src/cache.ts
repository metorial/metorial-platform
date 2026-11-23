export let cacheHeader = 'x-metorial-cache';

export let cacheTtlHeader = 'x-metorial-cache-ttl';

export let cacheAgeHeader = 'x-metorial-cache-age';

export type CacheMode = 'default' | 'skip' | 'refresh';

export type CacheControl = { mode: CacheMode; ttlSeconds?: number };

export let parseCacheControl = (headers: {
  mode: string | undefined;
  ttl: string | undefined;
}): { control: CacheControl } | { error: string } => {
  let mode = headers.mode?.trim().toLowerCase() || undefined;
  if (mode && mode != 'skip' && mode != 'refresh') {
    return { error: `The ${cacheHeader} header must be "skip" or "refresh".` };
  }

  let ttl = headers.ttl?.trim() || undefined;
  if (ttl !== undefined && !/^[1-9][0-9]{0,8}$/.test(ttl)) {
    return { error: `The ${cacheTtlHeader} header must be a whole number of seconds.` };
  }

  return {
    control: {
      mode: (mode as CacheMode | undefined) ?? 'default',
      ...(ttl ? { ttlSeconds: Number(ttl) } : {})
    }
  };
};
