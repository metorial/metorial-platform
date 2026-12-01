import { mapObject } from '@metorial/util-resource-mapper/compact';

export type ManagementInstanceScmProvidersGetOutput = {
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
};

export let mapManagementInstanceScmProvidersGetOutput =
  /* @__PURE__ */ mapObject<ManagementInstanceScmProvidersGetOutput>(
    [
      'api_url',
      'web_url',
      'is_default',
      'is_managed',
      'created_at',
      'updated_at'
    ],
    1
  );
