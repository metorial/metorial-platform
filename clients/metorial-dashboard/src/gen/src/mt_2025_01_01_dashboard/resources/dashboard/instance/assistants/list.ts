import { createMapper } from '@metorial/util-resource-mapper/compact';

export type DashboardInstanceAssistantsListOutput = {
  object: 'list';
  items: {
    object: 'assistant';
    id: string;
    slug: string;
    name: string;
    ownerType: 'metorial' | 'organization';
    organizationId: string | null;
    defaultModel: {
      object: 'assistant.model';
      id: string;
      slug: string;
      name: string;
      contextWindow: number;
      provider: {
        object: 'assistant.model_provider';
        id: string;
        slug: string;
        name: string;
        imageUrl: string;
      };
    } | null;
    availableModels: {
      object: 'assistant.model';
      id: string;
      slug: string;
      name: string;
      contextWindow: number;
      provider: {
        object: 'assistant.model_provider';
        id: string;
        slug: string;
        name: string;
        imageUrl: string;
      };
    }[];
    capabilities: {
      todos: boolean;
      questions: boolean;
      handoffTargets: string[];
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

export let mapDashboardInstanceAssistantsListOutput =
  /* @__PURE__ */ createMapper<DashboardInstanceAssistantsListOutput>(
    [
      7,
      [
        1,
        [
          'owner_type',
          'organization_id',
          [
            'default_model',
            1,
            [1, ['context_window', ['provider', 0, [1, ['image_url']]]]]
          ],
          [
            'available_models',
            1,
            [2, [1, ['context_window', ['provider', 0, [1, ['image_url']]]]]]
          ],
          ['capabilities', 0, [1, ['handoff_targets']]],
          'created_at',
          'updated_at'
        ]
      ]
    ],
    1
  );

export type DashboardInstanceAssistantsListQuery = {
  limit?: number | undefined;
  after?: string | undefined;
  before?: string | undefined;
  cursor?: string | undefined;
  order?: 'asc' | 'desc' | undefined;
} & {};

export let mapDashboardInstanceAssistantsListQuery =
  /* @__PURE__ */ createMapper<DashboardInstanceAssistantsListQuery>(0);
