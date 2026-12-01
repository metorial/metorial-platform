import { mapObject } from '@metorial/util-resource-mapper/compact';

export type DashboardOrganizationsInstancesDeleteOutput = {
  object: 'organization.instance';
  id: string;
  status: 'active' | 'pending_deletion' | 'deleted';
  slug: string;
  name: string;
  organizationId: string;
  sandboxId: string | null;
  type: 'development' | 'production';
  createdAt: Date;
  updatedAt: Date;
  project: {
    object: 'organization.project';
    id: string;
    status: 'active' | 'pending_deletion' | 'deleted';
    slug: string;
    name: string;
    assistantEnabled: boolean;
    organizationId: string;
    createdAt: Date;
    updatedAt: Date;
  };
};

export let mapDashboardOrganizationsInstancesDeleteOutput =
  /* @__PURE__ */ mapObject<DashboardOrganizationsInstancesDeleteOutput>(
    [
      'organization_id',
      'sandbox_id',
      'created_at',
      'updated_at',
      [
        'project',
        0,
        [
          1,
          ['assistant_enabled', 'organization_id', 'created_at', 'updated_at']
        ]
      ]
    ],
    1
  );
