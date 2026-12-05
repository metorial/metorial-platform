import { createDatabase } from '@lowerdeck/prisma-pg';
import type * as Spec from '@mtsrc/telemetry-export-spec';
import { PrismaClient } from '../prisma/generated/client';

export * from '../prisma/generated/client';

export let { db, withTransaction, addAfterTransactionHook } = createDatabase({
  name: 'telemetry-export',
  url: ['TELEMETRY_EXPORT_DATABASE_URL', 'DATABASE_URL'],
  createClient: adapter =>
    new PrismaClient({
      adapter,
      transactionOptions: {
        maxWait: 10000,
        timeout: 12000
      }
    }),
  afterHookDelayMs: 5000
});

declare global {
  namespace PrismaJson {
    type DestinationConfigRedacted = { [key: string]: string };
    type SourceFilter = Spec.SourceFilter;
    type ExportEventDetails = { [key: string]: unknown };
  }
}
