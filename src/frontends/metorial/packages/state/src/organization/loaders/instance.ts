import { createLoader } from '@metorial/data-hooks';
import { autoPaginate } from '../../lib/autoPaginate';
import { withAuth, withVerification } from '../../user';
import { bootLoader } from './boot';

export let instancesLoader = createLoader({
  name: 'instances',
  parents: [bootLoader],
  fetch: (i: {
    organizationId: string;
    projectId?: string;
    type?: 'development' | 'production';
  }) =>
    withAuth(sdk =>
      autoPaginate(
        cursor =>
          sdk.instances.list(i.organizationId, {
            ...cursor,
            limit: 100,
            projectId: i.projectId,
            type: i.type
          }),
        (item: { id: string }) => item.id
      )
    ),
  mutators: {}
});

export let useInstances = (
  organizationId: string | null | undefined,
  opts?: {
    projectId?: string;
    type?: 'development' | 'production';
  }
) => {
  let instances = instancesLoader.use(organizationId ? { organizationId, ...opts } : null);

  return {
    ...instances
  };
};

export let instanceLoader = createLoader({
  name: 'instance',
  parents: [instancesLoader, bootLoader],
  fetch: (i: { organizationId: string; instanceId: string }) =>
    withAuth(sdk => sdk.instances.get(i.organizationId, i.instanceId)),
  mutators: {
    update: (
      i: {
        name?: string;
      },
      { output: { id, organizationId } }
    ) =>
      withAuth(sdk =>
        sdk.instances.update(organizationId, id, {
          name: i.name
        })
      ),

    delete: (_, { output: { id, organizationId } }) =>
      withAuth(sdk => withVerification(opts => sdk.instances.delete(organizationId, id, opts)))
  }
});

export let useInstance = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined
) => {
  let instance = instanceLoader.use(
    instanceId && organizationId ? { instanceId, organizationId } : null
  );

  return {
    ...instance,
    updateMutator: instance.useMutator('update'),
    deleteMutator: instance.useMutator('delete')
  };
};
