import { createMapper } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceScmProvidersListOutput = {
  object: 'list';
  items: {
    object: 'scm.provider';
    id: string;
    type:
      | 'github'
      | 'github_enterprise'
      | 'gitlab'
      | 'gitlab_selfhosted'
      | 'bitbucket'
      | 'bitbucket_data_center';
    name: string;
    description: string | null;
    apiUrl: string | null;
    webUrl: string | null;
    isDefault: boolean;
    isManaged: boolean;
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

export let mapManagementInstanceScmProvidersListOutput =
  /* @__PURE__ */ createMapper<ManagementInstanceScmProvidersListOutput>(
    [
      7,
      [
        1,
        [
          'api_url',
          'web_url',
          'is_default',
          'is_managed',
          'created_at',
          'updated_at'
        ]
      ]
    ],
    1
  );

export type ManagementInstanceScmProvidersListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {};

export let mapManagementInstanceScmProvidersListQuery =
  /* @__PURE__ */ createMapper<ManagementInstanceScmProvidersListQuery>(0);
