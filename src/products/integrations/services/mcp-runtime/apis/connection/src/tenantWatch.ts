import { tenantService } from '@mtsrc/mcp-runtime-module-tenants';

let CHECK_INTERVAL_MS = 15_000;

let closers = new Map<bigint, Set<() => void>>();
let timer: ReturnType<typeof setInterval> | undefined;

let closeInactiveTenants = async () => {
  let inactive = await tenantService.listInactiveTenantOids({
    tenantOids: [...closers.keys()]
  });

  for (let tenantOid of inactive) {
    for (let close of closers.get(tenantOid) ?? []) close();
    closers.delete(tenantOid);
  }
};

// Suspend and delete only flip the tenant status, so each process closes its own live
// connections (and with them the Holopod containers) on the next check.
export let watchTenantConnection = (tenantOid: bigint, close: () => void) => {
  let set = closers.get(tenantOid) ?? new Set();
  set.add(close);
  closers.set(tenantOid, set);

  timer ??= setInterval(() => {
    closeInactiveTenants().catch(err =>
      console.error('Unable to close connections of inactive tenants', err)
    );
  }, CHECK_INTERVAL_MS);

  return () => {
    set.delete(close);
    if (!set.size && closers.get(tenantOid) === set) closers.delete(tenantOid);
  };
};
