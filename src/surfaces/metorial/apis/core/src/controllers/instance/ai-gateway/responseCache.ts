import { v } from '@lowerdeck/validation';
import { aiGatewayResponseCacheService } from '@metorial/module-ai-gateway';
import { aiGatewayResponseCachePurgePresenter } from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { checkAccess } from '../../../middleware/checkAccess';
import { hasFlags } from '../../../middleware/hasFlags';
import { instancePath } from '../../../middleware/instanceGroup';
import { aiGatewayInstanceGroup, aiGatewayWriteScopes } from './_middleware';

export let aiGatewayResponseCacheController = Controller.create(
  {
    name: 'AI Gateway Response Cache',
    description:
      'The response cache holds model responses the AI gateway stored while response caching is enabled. Repeated identical requests are answered from it without calling the model.'
  },
  {
    purge: aiGatewayInstanceGroup
      .post(instancePath('ai-gateway/cache/purge', 'aiGateway.cache.purge'), {
        name: 'Purge AI gateway response cache',
        description:
          'Removes stored responses, so the next matching requests call the model again. Removes every stored response in the instance unless a token is given.'
      })
      .use(hasFlags(['ai-gateway-caching']))
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          token_id: v.optional(
            v.string({
              description:
                'Only remove responses stored for requests made with this gateway token. With the `instance` cache scope, responses are shared across tokens and attributed to the token that first stored them.'
            })
          )
        })
      )
      .output(aiGatewayResponseCachePurgePresenter)
      .do(async ctx => {
        let result = await aiGatewayResponseCacheService.purge({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          tokenId: ctx.body.token_id
        });

        return aiGatewayResponseCachePurgePresenter.present({
          purge: { tokenId: ctx.body.token_id ?? null, purged: result.purged }
        });
      })
  }
);
