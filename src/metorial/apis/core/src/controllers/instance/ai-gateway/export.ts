import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import {
  aiGatewayExportFormats,
  aiGatewayExportGroupBys,
  aiGatewayExportIntervals,
  aiGatewayExportKinds,
  aiGatewayExportService
} from '@metorial/module-ai-gateway';
import { aiGatewayExportPresenter } from '@metorial/presenters';
import { Controller } from '@metorial/rest';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess, hasAccess } from '../../../middleware/checkAccess';
import { hasFlags } from '../../../middleware/hasFlags';
import { instancePath } from '../../../middleware/instanceGroup';
import {
  aiGatewayInferenceLogReadScopes,
  aiGatewayInstanceGroup,
  aiGatewayReadScopes
} from './_middleware';
import { toAiGatewayUsageFilter, usageFilterQueryFields } from './_usageFilter';

let aiGatewayExportGroup = aiGatewayInstanceGroup.use(hasFlags(['ai-gateway-exports']));

export let aiGatewayExportController = Controller.create(
  {
    name: 'AI gateway exports',
    description:
      'A download of inference logs or usage as CSV or JSONL. An export stores only its query and time range; the file is generated every time it is downloaded. Exports expire after 7 days.'
  },
  {
    create: aiGatewayExportGroup
      .post(instancePath('ai-gateway/exports', 'aiGateway.exports.create'), {
        name: 'Create AI gateway export',
        description:
          'Creates an export and returns its download URL right away. The time range is fixed now, so every download covers the same requests. Log exports and content need access to inference logs.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .body(
        'default',
        v.object({
          kind: v.enumOf(aiGatewayExportKinds, {
            description:
              'logs exports one row per request. usage exports totals per group, or per time bucket when interval is set.'
          }),
          format: v.enumOf(aiGatewayExportFormats, {
            description: 'csv or jsonl, which has one JSON object per line'
          }),
          from: v.optional(
            v.date({
              description:
                'Start of the range, inclusive. Defaults to 7 days before to, and is moved forward to the start of log retention.'
            })
          ),
          to: v.optional(
            v.date({
              description: 'End of the range, exclusive. Defaults to now and cannot be later.'
            })
          ),
          ...usageFilterQueryFields,
          group_by: v.optional(
            v.enumOf(aiGatewayExportGroupBys, {
              description:
                'Usage exports only. One row per value of this dimension; status and error_code cannot be combined with interval.'
            })
          ),
          interval: v.optional(
            v.enumOf(aiGatewayExportIntervals, {
              description:
                'Usage exports only. One row per time bucket of this width, aligned to UTC. Omit for totals over the whole range.'
            })
          ),
          include_content: v.optional(
            v.boolean({
              description:
                'JSONL log exports only. Adds the stored request and response bodies to each row, where content logging kept them.'
            })
          )
        })
      )
      .output(aiGatewayExportPresenter)
      .do(async ctx => {
        let aiGatewayExport = await aiGatewayExportService.create({
          instance: ctx.instance,
          auditScope: ctx.auditScope,
          canReadInferenceLogs: await hasAccess(ctx, {
            possibleScopes: [...aiGatewayInferenceLogReadScopes]
          }),
          input: {
            kind: ctx.body.kind,
            format: ctx.body.format,
            filter: {
              ...toAiGatewayUsageFilter(ctx.body),
              from: ctx.body.from,
              to: ctx.body.to
            },
            groupBy: ctx.body.group_by,
            interval: ctx.body.interval,
            includeContent: ctx.body.include_content
          }
        });

        return aiGatewayExportPresenter.present({ export: aiGatewayExport });
      }),

    list: aiGatewayExportGroup
      .get(instancePath('ai-gateway/exports', 'aiGateway.exports.list'), {
        name: 'List AI gateway exports',
        description: 'Returns the exports that have not expired yet, newest first.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayExportPresenter)
      .query('default', Paginator.validate(v.object({})))
      .do(async ctx => {
        let paginator = await aiGatewayExportService.list({ instance: ctx.instance });
        let list = await paginator.run({ ...ctx.query, order: ctx.query.order ?? 'desc' });

        return Paginator.present(list, aiGatewayExport =>
          aiGatewayExportPresenter.present({ export: aiGatewayExport })
        );
      }),

    get: aiGatewayExportGroup
      .get(instancePath('ai-gateway/exports/:exportId', 'aiGateway.exports.get'), {
        name: 'Get AI gateway export',
        description: 'Retrieves an export by ID, with a download URL until it expires.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .output(aiGatewayExportPresenter)
      .do(async ctx => {
        let aiGatewayExport = await aiGatewayExportService.get({
          instance: ctx.instance,
          exportId: requireParam(ctx.params, 'exportId')
        });

        return aiGatewayExportPresenter.present({ export: aiGatewayExport });
      })
  }
);
