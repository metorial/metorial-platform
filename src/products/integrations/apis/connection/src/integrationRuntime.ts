import {
  forbiddenError,
  notFoundError,
  paymentRequiredError,
  ServiceError
} from '@lowerdeck/error';
import { db, type Instance } from '@metorial/db';
import { flagService, getFlagDisabledReason, isFlagEnabled } from '@metorial/module-flags';
import { assertTenantAccessible, isTenantAccessible } from '@metorial/tenant-access';

let loadInstanceChain = async (instance: Pick<Instance, 'oid'>) =>
  await db.instance.findUniqueOrThrow({
    where: { oid: instance.oid },
    include: { organization: true, project: true }
  });

export let assertInstanceAccessible = async (instance: Pick<Instance, 'oid'>) => {
  let scope = await db.instance.findUnique({
    where: { oid: instance.oid },
    include: { organization: true, project: true }
  });
  if (!scope) throw new ServiceError(notFoundError('instance', String(instance.oid)));

  assertTenantAccessible({
    organization: scope.organization,
    project: scope.project,
    instance: scope
  });
};

export let isInstanceAccessible = async (instance: Pick<Instance, 'oid'>) => {
  let scope = await db.instance.findUnique({
    where: { oid: instance.oid },
    include: { organization: true, project: true }
  });

  return (
    !!scope &&
    isTenantAccessible({
      organization: scope.organization,
      project: scope.project,
      instance: scope
    })
  );
};

export let assertIntegrationRuntimeEnabled = async (instance: Pick<Instance, 'oid'>) => {
  let scope = await loadInstanceChain(instance);

  assertTenantAccessible({
    organization: scope.organization,
    project: scope.project,
    instance: scope
  });

  let flags = await flagService.getFlags({
    organization: scope.organization,
    project: scope.project
  });

  let flag = flags['paid-integration-runtime'];
  if (isFlagEnabled(flag)) return;

  let disabledReason = getFlagDisabledReason(flag);
  if (disabledReason) {
    throw new ServiceError(forbiddenError({ message: disabledReason }));
  }

  throw new ServiceError(
    paymentRequiredError({
      message: 'Please upgrade to a different plan to access this feature'
    })
  );
};
