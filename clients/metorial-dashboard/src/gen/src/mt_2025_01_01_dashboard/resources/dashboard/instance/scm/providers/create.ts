import {
  createMapper,
  mapObject
} from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceScmProvidersCreateOutput = {
  object: 'scm.provider.setup_session';
  id: string;
  type:
    | 'github'
    | 'github_enterprise'
    | 'gitlab'
    | 'gitlab_selfhosted'
    | 'bitbucket'
    | 'bitbucket_data_center';
  url: string;
  status: 'pending' | 'completed' | 'expired';
  provider: {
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
  } | null;
  createdAt: Date;
  expiresAt: Date;
};

export let mapDashboardInstanceScmProvidersCreateOutput =
  /* @__PURE__ */ mapObject<DashboardInstanceScmProvidersCreateOutput>(
    [
      [
        'provider',
        0,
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
      'created_at',
      'expires_at'
    ],
    1
  );

export type DashboardInstanceScmProvidersCreateBody = {
  type: 'github_enterprise' | 'gitlab_selfhosted' | 'bitbucket_data_center';
};

export let mapDashboardInstanceScmProvidersCreateBody =
  /* @__PURE__ */ createMapper<DashboardInstanceScmProvidersCreateBody>(0);
