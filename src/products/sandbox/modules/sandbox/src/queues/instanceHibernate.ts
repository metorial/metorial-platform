import { isServiceError } from '@lowerdeck/error';
import { db } from '@metorial/db';
import { combineQueueProcessors, createQueue } from '@metorial/queue';
import { getRegional, sandboxTenantInclude } from '../lib/regional';

let PAGE_SIZE = 100;
let TOLERATED_CODES = ['not_found', 'conflict'];

type InstanceHibernateInput = {
  instanceId: string;
  cursor?: string;
};

let instanceHibernateQueue = createQueue<InstanceHibernateInput>({
  name: 'sbx/instance/hibernate',
  workerOpts: { concurrency: 2, limiter: { max: 5, duration: 1000 } }
});

export let hibernateInstanceMachines = async (d: { instanceId: string }) => {
  await instanceHibernateQueue.add({ instanceId: d.instanceId });
};

let instanceHibernateProcessor = instanceHibernateQueue.process(async data => {
  let machines = await db.sandboxMachine.findMany({
    where: {
      instance: { id: data.instanceId },
      status: 'active',
      ...(data.cursor ? { oid: { gt: BigInt(data.cursor) } } : {})
    },
    orderBy: { oid: 'asc' },
    take: PAGE_SIZE,
    include: { tenant: { include: sandboxTenantInclude } }
  });

  for (let machine of machines) {
    let { genesis, tenantId } = getRegional(machine.tenant);

    try {
      await genesis.machine.hibernate({ tenantId, machineId: machine.id });
    } catch (err) {
      if (isServiceError(err) && TOLERATED_CODES.includes(err.data.code)) continue;
      throw err;
    }
  }

  if (machines.length === PAGE_SIZE) {
    await instanceHibernateQueue.add({
      ...data,
      cursor: machines[machines.length - 1]!.oid.toString()
    });
  }
});

export let instanceHibernateProcessors = combineQueueProcessors([instanceHibernateProcessor]);
