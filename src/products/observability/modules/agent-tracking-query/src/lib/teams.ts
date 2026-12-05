import { listEntitiesByIds, unique } from './entities';
import type { ReadScope } from './scope';
import type { AgentTrackingTeam } from './types';

let lookupStatuses = ['managed', 'discovered', 'merged', 'archived'] as const;

export let lookupTeams = async (d: {
  scope: Pick<ReadScope, 'organization'>;
  ids: (string | null | undefined)[];
}) => {
  let ids = unique(d.ids);
  if (!ids.length) return new Map<string, AgentTrackingTeam>();

  let entities = await listEntitiesByIds({
    organizationId: d.scope.organization.id,
    kind: 'team',
    statuses: [...lookupStatuses],
    ids
  });

  return new Map(
    entities.map(entity => [entity.id, { id: entity.id, name: entity.name ?? null }] as const)
  );
};
