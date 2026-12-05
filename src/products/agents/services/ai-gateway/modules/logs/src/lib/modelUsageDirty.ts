import { db } from '@mtsrc/ai-gateway-db';

let recheckMs = 10 * 60 * 1000;

let recentlyMarked = new Map<string, number>();

// Called for every logged request, so only the first one per instance and interval touches the
// database. A mark that is lost only delays the instance's model usage until its next request.
export let markModelUsageDirty = (instanceId: string) => {
  let now = Date.now();
  if ((recentlyMarked.get(instanceId) ?? 0) > now) return;

  recentlyMarked.set(instanceId, now + recheckMs);

  if (recentlyMarked.size > 10_000) {
    for (let [id, expiresAt] of recentlyMarked)
      if (expiresAt <= now) recentlyMarked.delete(id);
  }

  void db.instance
    .updateMany({
      where: { id: instanceId, modelUsageDirtyAt: null },
      data: { modelUsageDirtyAt: new Date() }
    })
    .catch(error => {
      recentlyMarked.delete(instanceId);
      console.error('[ai-gateway] Failed to mark model usage dirty', error);
    });
};
