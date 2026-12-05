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
import { idFilter } from './_filters';
import { normalizeArrayParam } from '../../../lib/normalizeArrayParam';

let aiGatewayExportGroup = aiGatewayInstanceGroup.use(hasFlags(['ai-gateway-exports']));

export let aiGatewayExportController = Controller.create(
  {
    name: 'AI gateway exports',
    description:
      'An AI gateway export is a CSV or JSONL file of inference logs or usage for a fixed time range. The file is written in the background and deleted with the export after 7 days.'
  },
  {
    create: aiGatewayExportGroup
      .post(instancePath('ai-gateway/exports', 'aiGateway.exports.create'), {
        name: 'Create AI gateway export',
        description:
          'Creates an export and starts writing its file. Poll the export until it is `completed`, then create a file link for its file to download it. Log exports need access to inference logs. At most 3 exports per instance can be in progress.'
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

        return aiGatewayExportPresenter.present(aiGatewayExport);
      }),

    list: aiGatewayExportGroup
      .get(instancePath('ai-gateway/exports', 'aiGateway.exports.list'), {
        name: 'List AI gateway exports',
        description: 'Returns the exports that have not expired yet, newest first.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .outputList(aiGatewayExportPresenter)
      .query(
        'default',
        Paginator.validate(v.object({ id: idFilter('Only exports with one of these IDs.') }))
      )
      .do(async ctx => {
        let paginator = aiGatewayExportService.list({
          instance: ctx.instance,
          ids: normalizeArrayParam(ctx.query.id)
        });
        let list = await paginator.run({ ...ctx.query, order: ctx.query.order ?? 'desc' });

        return Paginator.present(list, aiGatewayExport =>
          aiGatewayExportPresenter.present(aiGatewayExport)
        );
      }),

    get: aiGatewayExportGroup
      .get(instancePath('ai-gateway/exports/:exportId', 'aiGateway.exports.get'), {
        name: 'Get AI gateway export',
        description: 'Retrieves an AI gateway export.'
      })
      .use(checkAccess({ possibleScopes: [...aiGatewayReadScopes] }))
      .output(aiGatewayExportPresenter)
      .do(async ctx => {
        let aiGatewayExport = await aiGatewayExportService.get({
          instance: ctx.instance,
          exportId: requireParam(ctx.params, 'exportId')
        });

        return aiGatewayExportPresenter.present(aiGatewayExport);
      })
  }
);
