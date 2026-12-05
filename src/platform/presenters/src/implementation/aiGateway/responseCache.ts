import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { aiGatewayResponseCachePurgeType } from '../../types';

export let v1AiGatewayResponseCachePurgePresenter = Presenter.create(
  aiGatewayResponseCachePurgeType
)
  .presenter(async ({ purge }) => ({
    object: 'ai_gateway.response_cache.purge' as const,

    token_id: purge.tokenId,
    purged_count: purge.purged
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.response_cache.purge', {
        description: "String representing the object's type"
      }),

      token_id: v.nullable(
        v.string({
          description:
            'The gateway token whose stored responses were removed. Null if every stored response in the instance was removed.'
        })
      ),
      purged_count: v.number({ description: 'How many stored responses were removed' })
    })
  )
  .build();
