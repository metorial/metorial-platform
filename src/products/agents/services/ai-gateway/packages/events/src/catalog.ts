export type ScopeChange = 'upserted' | 'limits_changed' | 'restrictions_changed' | 'archived';

export type ConnectionChange = 'upserted' | 'status_changed' | 'archived';

export type LimitListOwner =
  | { scope: 'instance'; instanceOid: bigint }
  | { scope: 'token'; instanceOid: bigint; tokenOid: bigint }
  | { scope: 'consumer'; instanceOid: bigint; consumerOid: bigint };

export type AiGatewayEvents = {
  'scope.organization.changed:after': { organizationId: string; change: ScopeChange };
  'scope.project.changed:after': {
    organizationId: string;
    projectId: string;
    instanceIds: string[];
    change: ScopeChange;
  };
  'scope.instance.changed:after': {
    organizationId: string;
    instanceId: string;
    change: ScopeChange;
  };

  'credentials.connection.changed:after': {
    connectionId: string;
    instanceId: string;
    change: ConnectionChange;
  };

  'virtualModels.virtualModel.changed:after': {
    virtualModelId: string;
    instanceId: string;
    change: ScopeChange;
  };

  'catalog.synced:after': { fingerprint: string };

  // Fired inside the deleting transaction.
  'access.consumers.deleted:after': { consumerOids: bigint[] };

  // Fired inside the writing transaction; a listener that throws rejects the change.
  'limits.list.changed:after': {
    owner: LimitListOwner;
    previousLimits: { id: string; metric: string }[];
    limits: { id: string; metric: string }[];
  };
};
