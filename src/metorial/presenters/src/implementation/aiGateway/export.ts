import { v } from '@lowerdeck/validation';
import { getConfig } from '@metorial/config';
import {
  aiGatewayExportFormats,
  aiGatewayExportGroupBys,
  aiGatewayExportIntervals,
  aiGatewayExportKinds,
  aiGatewayExportSources,
  aiGatewayExportStatuses
} from '@metorial/module-ai-gateway';
import { Presenter } from '@metorial/presenter';
import { aiGatewayExportType } from '../../types';

let filterValues = (description: string) => v.array(v.string(), { description });

export let v1AiGatewayExportPresenter = Presenter.create(aiGatewayExportType)
  .presenter(async ({ export: aiGatewayExport }) => {
    let { filter, groupBy, interval } = aiGatewayExport.query;

    return {
      object: 'ai_gateway.export' as const,

      id: aiGatewayExport.id,
      kind: aiGatewayExport.kind,
      format: aiGatewayExport.format,

      from: filter.from,
      to: filter.to,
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
      group_by: groupBy ?? null,
      interval: interval ?? null,
      include_content: aiGatewayExport.includeContent,

      download_url: aiGatewayExport.fileLink
        ? `${getConfig().urls.filesUrl}/files/${aiGatewayExport.id}/${aiGatewayExport.fileLink.key}`
        : null,

      created_by: {
        type: aiGatewayExport.createdBy.type,
        id: aiGatewayExport.createdBy.id
      },

      expires_at: aiGatewayExport.expiresAt,
      created_at: aiGatewayExport.createdAt
    };
  })
  .schema(
    v.object({
      object: v.literal('ai_gateway.export', {
        description: "String representing the object's type"
      }),

      id: v.string({
        description: "The export's unique identifier. It is also the ID of its file."
      }),
      kind: v.enumOf(aiGatewayExportKinds, {
        description:
          'What the export contains: one row per inference log, or usage totals per group or time bucket'
      }),
      format: v.enumOf(aiGatewayExportFormats, {
        description: 'The file format. JSONL has one JSON object per line.'
      }),

      from: v.date({
        description:
          'Start of the exported range, inclusive. Fixed when the export is created, so every download covers the same range.'
      }),
      to: v.date({ description: 'End of the exported range, exclusive' }),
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
          status: v.array(v.enumOf(aiGatewayExportStatuses), {
            description: 'Only requests that ended this way'
          }),
          source: v.array(v.enumOf(aiGatewayExportSources), {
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

      download_url: v.nullable(
        v.string({
          description:
            'URL that generates and downloads the file. Every download runs the export again. Stops working at expires_at.'
        })
      ),

      created_by: v.object(
        {
          type: v.string({
            description: 'The kind of actor, for example a member or an API key'
          }),
          id: v.string({ description: "The actor's ID" })
        },
        { description: 'Who created the export' }
      ),

      expires_at: v.date({
        description: 'When the export and its download URL are deleted'
      }),
      created_at: v.date()
    })
  )
  .build();
