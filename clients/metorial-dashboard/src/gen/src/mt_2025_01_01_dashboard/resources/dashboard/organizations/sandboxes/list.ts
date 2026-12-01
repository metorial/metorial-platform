import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardOrganizationsSandboxesListOutput = {
  object: 'list';
  items: {
    object: 'organization.sandbox';
    id: string;
    name: string;
    organizationId: string;
    instance: {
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
    creatorActor: {
      object: 'organization.actor';
      id: string;
      type: 'member' | 'machine_access';
      organizationId: string;
      name: string;
      email: string | null;
      imageUrl: string;
      member: {
        object: 'organization.member#preview';
        id: string;
        status: 'active' | 'deleted';
        role: 'member' | 'admin';
      } | null;
      teams: {
        id: string;
        name: string;
        slug: string;
        assignmentId: string;
        createdAt: Date;
        updatedAt: Date;
      }[];
      createdAt: Date;
      updatedAt: Date;
    };
    createdAt: Date;
    updatedAt: Date;
  }[];
  pagination: {
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
    before?: string | undefined;
    after?: string | undefined;
  };
};

export let mapDashboardOrganizationsSandboxesListOutput =
  /* @__PURE__ */ createMapper<DashboardOrganizationsSandboxesListOutput>(
    [
      7,
      [
        1,
        [
          'organization_id',
          [
            'instance',
            0,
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
          [
            'creator_actor',
            1,
            [
              1,
              [
                'organization_id',
                'image_url',
                [
                  'teams',
                  0,
                  [2, [1, ['assignment_id', 'created_at', 'updated_at']]]
                ],
                'created_at',
                'updated_at'
              ]
            ]
          ],
          'created_at',
          'updated_at'
        ]
      ]
    ],
    1
  );

export type DashboardOrganizationsSandboxesListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & { projectId?: string | string[] | undefined };

export let mapDashboardOrganizationsSandboxesListQuery =
  /* @__PURE__ */ createMapper<DashboardOrganizationsSandboxesListQuery>([
    3,
    [[0, [1, ['project_id']]]]
  ]);
