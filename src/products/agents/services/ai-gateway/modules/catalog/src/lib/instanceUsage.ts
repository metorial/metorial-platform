import { db } from '@mtsrc/ai-gateway-db';
import type { ModelListUsage } from './modelOrder';

export let getInstanceModelUsage = async (d: { instanceOid: bigint }) => {
  let rows = await db.instanceModelUsage.findMany({
    where: { instanceOid: d.instanceOid },
    select: { requests: true, model: { select: { id: true } } }
  });

  let usage: ModelListUsage = {};
  for (let row of rows) usage[row.model.id] = row.requests;

  return usage;
};
