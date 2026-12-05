import {
  type DestinationProvider,
  type ExportRecord,
  getExportSource
} from '@mtsrc/telemetry-export-spec';
import { encodeEntry, planBatches, type EncodedEntry } from './batch';
import { getDestination } from './registry';

export type DeliveryProgress<Meta> = { sent: EncodedEntry<Meta>[] };

export let encodeRecords = <Meta>(d: {
  provider: DestinationProvider;
  config: unknown;
  records: { record: ExportRecord; meta: Meta }[];
}) => {
  let definition = getDestination(d.provider);

  let entries = d.records.map(({ record, meta }) =>
    encodeEntry(
      definition.encode({ record, source: getExportSource(record.source), config: d.config }),
      meta
    )
  );

  return planBatches(entries, definition.limits);
};

export let sendBatch = async <Meta>(d: {
  provider: DestinationProvider;
  config: unknown;
  batch: EncodedEntry<Meta>[];
}) => {
  let definition = getDestination(d.provider);
  await definition.send({ config: d.config, entries: d.batch.map(entry => entry.json) });
};

export let sendBatches = async <Meta>(d: {
  provider: DestinationProvider;
  config: unknown;
  batches: EncodedEntry<Meta>[][];
  onBatchSent?: (batch: EncodedEntry<Meta>[]) => Promise<void> | void;
}) => {
  for (let batch of d.batches) {
    await sendBatch({ provider: d.provider, config: d.config, batch });
    await d.onBatchSent?.(batch);
  }
};

export let createTestRecord = (d: { organizationId: string; now?: Date }): ExportRecord => {
  let now = d.now ?? new Date();

  return {
    id: `test_${now.getTime()}`,
    source: 'audit_logs',
    type: 'telemetry_export.test',
    signal: 'log',
    timestamp: now.toISOString(),
    message: 'telemetry_export.test',
    organizationId: d.organizationId,
    sourceKey: String(now.getTime()),
    attributes: {
      id: `test_${now.getTime()}`,
      resource: 'telemetry_export',
      action: 'test',
      organizationId: d.organizationId,
      payload: {
        message: 'This is a test event sent by Metorial to verify your destination.'
      },
      recordedAt: now.toISOString()
    }
  };
};
