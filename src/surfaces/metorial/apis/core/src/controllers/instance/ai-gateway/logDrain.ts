import { Paginator } from '@lowerdeck/pagination';
import { v, type ValidationTypeValue } from '@lowerdeck/validation';
import { aiGatewayLogDrainService } from '@metorial/module-ai-gateway';
import { aiGatewayLogDrainPresenter } from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { normalizeArrayParam } from '../../../lib/normalizeArrayParam';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess, hasAccess } from '../../../middleware/checkAccess';
import { hasFlags } from '../../../middleware/hasFlags';
import { instancePath } from '../../../middleware/instanceGroup';
import {
  aiGatewayInferenceLogReadScopes,
  aiGatewayInstanceGroup,
  aiGatewayReadScopes,
  aiGatewayWriteScopes
} from './_middleware';
import { idFilter } from './_filters';

let providers = ['webhook', 'otlp', 'datadog', 'splunk', 's3'] as const;
let statuses = ['active', 'paused_by_user', 'paused_by_error'] as const;

let aiGatewayLogDrainsGroup = aiGatewayInstanceGroup.use(hasFlags(['ai-gateway-log-drains']));

export let aiGatewayLogDrainGroup = aiGatewayLogDrainsGroup.use(async ctx => {
  let logDrain = await aiGatewayLogDrainService.get({
    instance: ctx.instance,
    logDrainId: requireParam(ctx.params, 'logDrainId')
  });

  return { logDrain };
});

let nameValidator = v.string({
  description: 'A name for the drain',
  modifiers: [v.minLength(1), v.maxLength(200)]
});

let configValidator = v.record(v.any(), {
  description:
    'Provider-specific settings that are not secret. webhook: { "url" }. otlp: { "endpoint", "protocol": "http/protobuf" | "http/json" }. datadog: { "site", "service"?, "tags"? }. splunk: { "url", "index"?, "source"? } with the HEC endpoint as url. s3: { "bucket", "region", "prefix"?, "endpoint"? }, with endpoint for S3-compatible stores such as R2. URLs must be publicly reachable.'
});

let secretValidator = v.record(v.any(), {
  description:
    'Credentials for the destination, never returned. otlp: { "headers": { "<name>": "<value>" } }. datadog: { "apiKey" }. splunk: { "token" }. s3: { "accessKeyId", "secretAccessKey" } or { "roleArn", "externalId"? }. Webhook drains generate their own signing secret and take none.'
});

let idsValidator = (description: string) =>
  v.optional(v.array(v.string(), { description, modifiers: [v.maxLength(50)] }));

let filterValidator = v.object(
  {
    token_ids: idsValidator('Only requests made with these AI gateway tokens'),
    consumer_ids: idsValidator('Only requests made with tokens of these consumers'),
    models: idsValidator('Only requests for these models, by slug'),
    virtual_model_ids: idsValidator('Only requests routed by these virtual models'),
    rule_ids: idsValidator('Only requests routed by these virtual model rules'),
    providers: idsValidator('Only requests served by these providers, by slug'),
    provider_connection_ids: idsValidator(
      'Only requests served through these provider connections'
    ),
    connection_owner: v.optional(
      v.enumOf(['customer', 'platform'], {
        description:
          'Only requests served through your own provider connections (customer) or through Metorial (platform)'
      })
    ),
    statuses: v.optional(
      v.array(v.enumOf(['succeeded', 'failed', 'cancelled', 'rejected']), {
        description: 'Only requests that ended with these statuses'
      })
    ),
    sources: v.optional(
      v.array(v.enumOf(['api', 'playground']), {
        description: 'Only requests from these sources'
      })
    ),
    cache_hit: v.optional(
      v.boolean({ description: 'Only requests that were, or were not, served from the cache' })
    ),
    guardrail: v.optional(
      v.object(
        {
          check: v.optional(
            v.string({
              description: 'The guardrail check that ran',
              modifiers: [v.maxLength(100)]
            })
          ),
          action: v.optional(
            v.enumOf(['block', 'redact', 'flag'], { description: 'What the guardrail did' })
          )
        },
        { description: 'Only requests where a guardrail took action' }
      )
    )
  },
  {
    description:
      'Which requests the drain receives. Omitted fields do not narrow the selection. Replaces the existing filter when updated.'
  }
);

let includeContentValidator = v.boolean({
  description:
    'Whether the drain receives prompts and completions, where content logging kept them. Turning it on requires access to inference logs.'
});

let toGatewayFilter = (filter: ValidationTypeValue<typeof filterValidator> | undefined) =>
  filter && {
    tokenIds: filter.token_ids,
    consumerRefs: filter.consumer_ids,
    modelSlugs: filter.models,
    virtualModelIds: filter.virtual_model_ids,
    ruleIds: filter.rule_ids,
    providerSlugs: filter.providers,
    connectionIds: filter.provider_connection_ids,
    connectionOwner: filter.connection_owner,
    statuses: filter.statuses,
    sources: filter.sources,
    cacheHit: filter.cache_hit,
    guardrail: filter.guardrail
  };

export let aiGatewayLogDrainController = Controller.create(
  {
    name: 'AI gateway log drains',
    description:
      'Destinations the AI gateway streams inference logs to as requests complete: an HTTPS webhook, an OpenTelemetry collector, Datadog, Splunk or an S3 bucket. A drain receives requests made after it was created; use exports for earlier logs. An instance can have up to 5 drains.'
  },
  {
    list: aiGatewayLogDrainsGroup
      .get(instancePath('ai-gateway/log-drains', 'aiGateway.logDrains.list'), {
        name: 'List AI gateway log drains',
        description: 'Returns a paginated list of log drains. Deleted drains are not included.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayLogDrainPresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            id: idFilter('Only drains with one of these IDs.'),
            provider: v.optional(
              v.union([v.enumOf(providers), v.array(v.enumOf(providers))]),
              {
                description: 'Only drains to one of these providers'
              }
            ),
            status: v.optional(v.union([v.enumOf(statuses), v.array(v.enumOf(statuses))]), {
              description: 'Only drains with one of these statuses'
            })
          })
        )
      )
      .do(async ctx => {
        let paginator = aiGatewayLogDrainService.list({
          instance: ctx.instance,
          ids: normalizeArrayParam(ctx.query.id),
          providers: normalizeArrayParam(ctx.query.provider),
          statuses: normalizeArrayParam(ctx.query.status)
        });
        let list = await paginator.run(ctx.query);

        return Paginator.present(list, logDrain =>
          aiGatewayLogDrainPresenter.present({ logDrain })
        );
      }),

    get: aiGatewayLogDrainGroup
      .get(instancePath('ai-gateway/log-drains/:logDrainId', 'aiGateway.logDrains.get'), {
        name: 'Get AI gateway log drain',
        description: 'Retrieves a log drain by ID. Its secret is never returned.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .output(aiGatewayLogDrainPresenter)
      .do(async ctx => aiGatewayLogDrainPresenter.present({ logDrain: ctx.logDrain })),

    create: aiGatewayLogDrainsGroup
      .post(instancePath('ai-gateway/log-drains', 'aiGateway.logDrains.create'), {
        name: 'Create AI gateway log drain',
        description:
          'Creates a log drain. Webhook drains generate a signing secret, which is only returned in this response.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          name: nameValidator,
          provider: v.enumOf(providers, {
            description: 'Where the drain sends inference logs'
          }),
          config: configValidator,
          secret: v.optional(secretValidator),
          filter: v.optional(filterValidator),
          include_content: v.optional(includeContentValidator)
        })
      )
      .output(aiGatewayLogDrainPresenter)
      .do(async ctx => {
        let { signingSecret, ...logDrain } = await aiGatewayLogDrainService.create({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          canReadInferenceLogs: await hasAccess(ctx, {
            possibleScopes: [...aiGatewayInferenceLogReadScopes]
          }),
          input: {
            name: ctx.body.name,
            provider: ctx.body.provider,
            config: ctx.body.config,
            secret: ctx.body.secret,
            filter: toGatewayFilter(ctx.body.filter),
            includeContent: ctx.body.include_content
          }
        });

        return aiGatewayLogDrainPresenter.present({ logDrain, signingSecret });
      }),

    update: aiGatewayLogDrainGroup
      .patch(instancePath('ai-gateway/log-drains/:logDrainId', 'aiGateway.logDrains.update'), {
        name: 'Update AI gateway log drain',
        description:
          'Updates a log drain, pauses it or resumes it. Resuming also restarts a drain that was paused because delivery kept failing.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .body(
        'default',
        v.object({
          name: v.optional(nameValidator),
          config: v.optional(configValidator),
          secret: v.optional(secretValidator, {
            description:
              'A new secret that replaces the stored one, never returned. Not for webhook drains; rotate their signing secret instead.'
          }),
          filter: v.optional(filterValidator),
          include_content: v.optional(includeContentValidator),
          status: v.optional(
            v.enumOf(['active', 'paused'], {
              description: 'paused stops delivery until the drain is set back to active'
            })
          )
        })
      )
      .output(aiGatewayLogDrainPresenter)
      .do(async ctx => {
        let logDrain = await aiGatewayLogDrainService.update({
          instance: ctx.instance,
          logDrain: ctx.logDrain,
          auditScope: ctx.auditScope,
          canReadInferenceLogs: await hasAccess(ctx, {
            possibleScopes: [...aiGatewayInferenceLogReadScopes]
          }),
          input: {
            name: ctx.body.name,
            config: ctx.body.config,
            secret: ctx.body.secret,
            filter: toGatewayFilter(ctx.body.filter),
            includeContent: ctx.body.include_content,
            status: ctx.body.status
          }
        });

        return aiGatewayLogDrainPresenter.present({ logDrain });
      }),

    rotateSecret: aiGatewayLogDrainGroup
      .post(
        instancePath(
          'ai-gateway/log-drains/:logDrainId/rotate-secret',
          'aiGateway.logDrains.rotateSecret'
        ),
        {
          name: 'Rotate AI gateway log drain signing secret',
          description:
            'Replaces the signing secret of a webhook drain. The new secret is only returned in this response, and the old one stops working immediately.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .output(aiGatewayLogDrainPresenter)
      .do(async ctx => {
        let { signingSecret, ...logDrain } = await aiGatewayLogDrainService.rotateSecret({
          instance: ctx.instance,
          logDrain: ctx.logDrain,
          auditScope: ctx.auditScope
        });

        return aiGatewayLogDrainPresenter.present({ logDrain, signingSecret });
      }),

    delete: aiGatewayLogDrainGroup
      .delete(
        instancePath('ai-gateway/log-drains/:logDrainId', 'aiGateway.logDrains.delete'),
        {
          name: 'Delete AI gateway log drain',
          description: 'Deletes a log drain. Delivery stops and its secret is discarded.'
        }
      )
      .use(checkAccess({ possibleScopes: [...aiGatewayWriteScopes] }))
      .output(aiGatewayLogDrainPresenter)
      .do(async ctx => {
        let logDrain = await aiGatewayLogDrainService.delete({
          instance: ctx.instance,
          logDrain: ctx.logDrain,
          auditScope: ctx.auditScope
        });

        return aiGatewayLogDrainPresenter.present({ logDrain });
      })
  }
);
