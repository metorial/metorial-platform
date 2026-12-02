import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import {
  aiGatewayConsumerService,
  aiGatewayInferenceLogService,
  aiGatewayTokenService
} from '@metorial/module-ai-gateway';
import { aiGatewayInferenceLogPresenter } from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import {
  aiGatewayInferenceLogReadScopes,
  aiGatewayInferenceLogWriteScopes,
  aiGatewayInstanceGroup
} from './_middleware';
import { toAiGatewayUsageFilter, usageFilterQueryFields } from './_usageFilter';
import { idFilter } from './_filters';
import { normalizeArrayParam } from '../../../lib/normalizeArrayParam';

export let aiGatewayInferenceLogController = Controller.create(
  {
    name: 'AI gateway inference logs',
    description:
      'A record of every request made through the AI gateway: the model and provider used, tokens, cost, timing and errors. Kept for the configured log retention.'
  },
  {
    list: aiGatewayInstanceGroup
      .get(instancePath('ai-gateway/inference-logs', 'aiGateway.inferenceLogs.list'), {
        name: 'List AI gateway inference logs',
        description:
          'Returns inference logs, newest first, without request and response content. after pages towards older logs and before towards newer ones.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayInferenceLogReadScopes] }))
      .outputList(aiGatewayInferenceLogPresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            ...usageFilterQueryFields,
            id: idFilter('Only requests with one of these inference log IDs.'),
            from: v.optional(
              v.date({
                description:
                  'Only requests received at or after this time. Defaults to the start of log retention.'
              })
            ),
            to: v.optional(
              v.date({
                description: 'Only requests received before this time. Defaults to now.'
              })
            ),
            request_id: v.optional(
              v.string({
                description:
                  "The request id the client sent in x-request-id, or an inference log's id. Every other filter is ignored when set.",
                modifiers: [v.maxLength(200)]
              })
            )
          })
        )
      )
      .do(async ctx => {
        let paginator = aiGatewayInferenceLogService.list({
          instance: ctx.instance,
          filter: {
            ...toAiGatewayUsageFilter(ctx.query),
            ids: normalizeArrayParam(ctx.query.id),
            from: ctx.query.from,
            to: ctx.query.to
          },
          requestId: ctx.query.request_id
        });
        let list = await paginator.run(ctx.query);
        let [consumers, gatewayTokens] = await Promise.all([
          aiGatewayConsumerService.findForRefs({
            instance: ctx.instance,
            refs: list.items.map(log => log.consumerRef)
          }),
          aiGatewayTokenService.findForIds({
            instance: ctx.instance,
            ids: list.items.map(log => log.token_id)
          })
        ]);

        return Paginator.present(list, log =>
          aiGatewayInferenceLogPresenter.present({
            log,
            consumer: consumers.get(log.consumerRef),
            gatewayToken: gatewayTokens.get(log.token_id)
          })
        );
      }),

    get: aiGatewayInstanceGroup
      .get(
        instancePath(
          'ai-gateway/inference-logs/:inferenceLogId',
          'aiGateway.inferenceLogs.get'
        ),
        {
          name: 'Get AI gateway inference log',
          description:
            'Retrieves an inference log by ID. Request and response content is only returned when include_content is set.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayInferenceLogReadScopes] }))
      .output(aiGatewayInferenceLogPresenter)
      .query(
        'default',
        v.object({
          include_content: v.optional(
            v.boolean({
              description:
                'Return the stored request and response bodies. They exist only for requests made while content logging was enabled, and until their retention ends.'
            })
          )
        })
      )
      .do(async ctx => {
        let log = await aiGatewayInferenceLogService.get({
          instance: ctx.instance,
          inferenceLogId: requireParam(ctx.params, 'inferenceLogId'),
          includeContent: ctx.query.include_content ?? false
        });

        let [consumers, gatewayTokens] = await Promise.all([
          aiGatewayConsumerService.findForRefs({
            instance: ctx.instance,
            refs: [log.consumerRef]
          }),
          aiGatewayTokenService.findForIds({ instance: ctx.instance, ids: [log.token_id] })
        ]);

        return aiGatewayInferenceLogPresenter.present({
          log,
          consumer: consumers.get(log.consumerRef),
          gatewayToken: gatewayTokens.get(log.token_id)
        });
      }),

    delete: aiGatewayInstanceGroup
      .delete(
        instancePath(
          'ai-gateway/inference-logs/:inferenceLogId',
          'aiGateway.inferenceLogs.delete'
        ),
        {
          name: 'Delete AI gateway inference log',
          description:
            'Permanently deletes an inference log and its stored request and response content. Usage totals computed from the log change accordingly.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayInferenceLogWriteScopes] }))
      .output(aiGatewayInferenceLogPresenter)
      .do(async ctx => {
        let log = await aiGatewayInferenceLogService.delete({
          instance: ctx.instance,
          inferenceLogId: requireParam(ctx.params, 'inferenceLogId'),
          auditScope: ctx.auditScope
        });

        let [consumers, gatewayTokens] = await Promise.all([
          aiGatewayConsumerService.findForRefs({
            instance: ctx.instance,
            refs: [log.consumerRef]
          }),
          aiGatewayTokenService.findForIds({ instance: ctx.instance, ids: [log.token_id] })
        ]);

        return aiGatewayInferenceLogPresenter.present({
          log,
          consumer: consumers.get(log.consumerRef),
          gatewayToken: gatewayTokens.get(log.token_id)
        });
      })
  }
);
