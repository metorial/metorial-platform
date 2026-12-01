import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementOrganizationInstancesListOutput = {
  object: 'list';
  items: {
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
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapManagementOrganizationInstancesListOutput =
  /* @__PURE__ */ createMapper<ManagementOrganizationInstancesListOutput>(
    [
      7,
      [
        1,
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
              [
                'assistant_enabled',
                'organization_id',
                'created_at',
                'updated_at'
              ]
            ]
          ]
        ]
      ]
    ],
    1
  );

export type ManagementOrganizationInstancesListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {
  projectId?: string | string[] | undefined;
  type?: 'prod' | 'dev' | 'production' | 'development' | undefined;
};

export let mapManagementOrganizationInstancesListQuery =
  /* @__PURE__ */ createMapper<ManagementOrganizationInstancesListQuery>([
    3,
    [[0, [1, ['project_id']]]]
  ]);
