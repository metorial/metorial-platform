import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type ManagementOrganizationTeamsCreateOutput = {
  object: 'management.team';
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  description: string | null;
  policies: {
    object: 'management.access_policy#preview';
    id: string;
    type: 'everyone' | 'admin' | 'custom';
    name: string;
    slug: string;
  }[];
  projects: {
    id: string;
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
  createdAt: Date;
  updatedAt: Date;
};

export let mapManagementOrganizationTeamsCreateOutput =
  /* @__PURE__ */ mapObject<ManagementOrganizationTeamsCreateOutput>(
    [
      'organization_id',
      [
        'projects',
        0,
        [
          2,
          [
            1,
            [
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
        ]
      ],
      'created_at',
      'updated_at'
    ],
    1
  );

export type ManagementOrganizationTeamsCreateBody = {
  name: string;
  description?: string | undefined;
};

export let mapManagementOrganizationTeamsCreateBody =
  /* @__PURE__ */ createMapper<ManagementOrganizationTeamsCreateBody>(0);
