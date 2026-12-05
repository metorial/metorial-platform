import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let telemetryExportDestinationResource = resource({
  name: 'telemetry_export_destination',
  payload: v.typedAny<{
    id: string;
    provider: string;
    name: string;
    description: string | null;
    status: string;
    configRedacted: Record<string, unknown>;
  }>('telemetry_export_destination'),
  presenter: undefined,
  actions: {
    create: true,
    update: true,
    delete: true,
    resume: true
  }
});

export let telemetryExportSourceResource = resource({
  name: 'telemetry_export_source',
  payload: v.typedAny<{
    kind: string;
    status: string;
    filter: Record<string, unknown>;
    destinationIds: string[];
  }>('telemetry_export_source'),
  presenter: undefined,
  actions: {
    update: true
  }
});

export let telemetryExportResource = resource({
  name: 'telemetry_export',
  payload: v.typedAny<{
    auditLogStreamIds: string[];
    destinationIds: string[];
  }>('telemetry_export'),
  presenter: undefined,
  actions: {
    migrate: true
  }
});
