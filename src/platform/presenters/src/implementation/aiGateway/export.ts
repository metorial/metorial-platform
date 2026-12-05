import { v } from '@lowerdeck/validation';
import {
  aiGatewayExportFilterSources,
  aiGatewayExportFilterStatuses,
  aiGatewayExportFormats,
  aiGatewayExportGroupBys,
  aiGatewayExportIntervals,
  aiGatewayExportKinds,
  aiGatewayExportStatuses
} from '@metorial/module-ai-gateway';
import { Presenter } from '@metorial/presenter';
import { aiGatewayExportType } from '../../types';
import { v1FilePresenter } from '../files/file';

let filterValues = (description: string) => v.array(v.string(), { description });

export let v1AiGatewayExportPresenter = Presenter.create(aiGatewayExportType)
  .presenter(async ({ export: aiGatewayExport, file }, opts) => {
    let { filter } = aiGatewayExport;

    return {
      object: 'ai_gateway.export' as const,

      id: aiGatewayExport.id,
      status: aiGatewayExport.status,
      kind: aiGatewayExport.kind,
      format: aiGatewayExport.format,

      from: aiGatewayExport.from,
      to: aiGatewayExport.to,
      filter: {
        token_id: filter.tokenIds ?? [],
        consumer_id: filter.consumerRefs ?? [],
        model: filter.modelSlugs ?? [],
        virtual_model_id: filter.virtualModelIds ?? [],
        rule_id: filter.ruleIds ?? [],
        provider: filter.providerSlugs ?? [],
        provider_connection_id: filter.connectionIds ?? [],
        status: filter.statuses ?? [],
        source: filter.sources ?? []
      },
      group_by: aiGatewayExport.groupBy,
      interval: aiGatewayExport.interval,
      include_content: aiGatewayExport.includeContent,

      rows: aiGatewayExport.rows,
      bytes: aiGatewayExport.bytes,
      truncated: aiGatewayExport.truncated,
      error: aiGatewayExport.error,

      file: file ? await v1FilePresenter.present({ file }, opts).run() : null,

      created_by: {
        type: aiGatewayExport.createdBy.type,
        id: aiGatewayExport.createdBy.id
      },

      created_at: aiGatewayExport.createdAt,
      completed_at: aiGatewayExport.completedAt,
      expires_at: aiGatewayExport.expiresAt
    };
  })
  .schema(
    v.object({
      object: v.literal('ai_gateway.export', {
        description: 'String representing the object’s type.'
      }),

      id: v.string({ description: 'Unique ID.', examples: ['agex_9jKlMnPqRsTuVwXy'] }),
      status: v.enumOf(aiGatewayExportStatuses, {
        description:
          '`queued` and `running` while the file is written. The file can be downloaded once the export is `completed`. `failed` and `cancelled` exports have no content.'
      }),
      kind: v.enumOf(aiGatewayExportKinds, {
        description:
          'What the export contains: one row per inference log, or usage totals per group or time bucket'
      }),
      format: v.enumOf(aiGatewayExportFormats, {
        description: 'The file format. JSONL has one JSON object per line.'
      }),

      from: v.date({ description: 'Start of the exported range, inclusive.' }),
      to: v.date({ description: 'End of the exported range, exclusive.' }),
      filter: v.object(
        {
          token_id: filterValues('Only requests made with these AI gateway tokens'),
          consumer_id: filterValues('Only requests made with tokens of these consumers'),
          model: filterValues('Only requests served by these models, by slug'),
          virtual_model_id: filterValues('Only requests routed by these virtual models'),
          rule_id: filterValues('Only requests routed by these virtual model rules'),
          provider: filterValues('Only requests served by these providers, by slug'),
          provider_connection_id: filterValues(
            'Only requests served through these provider connections. `metorial` stands for connections billed by Metorial.'
          ),
          status: v.array(v.enumOf(aiGatewayExportFilterStatuses), {
            description: 'Only requests that ended this way'
          }),
          source: v.array(v.enumOf(aiGatewayExportFilterSources), {
            description: 'Only requests from these sources'
          })
        },
        { description: 'The filters the export applies. An empty list does not filter.' }
      ),
      group_by: v.nullable(
        v.enumOf(aiGatewayExportGroupBys, {
          description: 'What usage is grouped by. Null for log exports and ungrouped usage.'
        })
      ),
      interval: v.nullable(
        v.enumOf(aiGatewayExportIntervals, {
          description:
            'The width of each time bucket of a usage export. Null for log exports and for usage totals over the whole range.'
        })
      ),
      include_content: v.boolean({
        description:
          'Whether each log row carries its stored request and response bodies. Rows whose content has expired export without it.'
      }),

      rows: v.number({
        description:
          'Rows written so far, not counting the CSV header or the truncation marker.'
      }),
      bytes: v.number({ description: 'Bytes written to the file so far.' }),
      truncated: v.boolean({
        description:
          '`true` when the export stopped at 10 million rows or 5 GB. The last line of the file then says so.'
      }),
      error: v.nullable(
        v.string({ description: 'Why the export failed. `null` unless `failed`.' })
      ),

      file: v.nullable(v1FilePresenter.schema, {
        description:
          'File the export is written to. Create a file link for it to download the export once it is `completed`. The file expires with the export. `null` if the file was deleted.'
      }),

      created_by: v.object(
        {
          type: v.string({
            description: 'The kind of actor, for example a member or an API key'
          }),
          id: v.string({ description: "The actor's ID" })
        },
        { description: 'Who created the export' }
      ),

      created_at: v.date({ description: 'Creation time.' }),
      completed_at: v.nullable(
        v.date({ description: 'When the file was finished. `null` until `completed`.' })
      ),
      expires_at: v.date({ description: 'When the export and its file are deleted.' })
    })
  )
  .build();
