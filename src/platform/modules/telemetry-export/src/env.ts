import { v } from '@lowerdeck/validation';
import { defineSettings, setting } from '@metorial/settings';

export let telemetryExportSettings = defineSettings('telemetryExport', {
  apiUrl: setting(v.optional(v.string({ modifiers: [v.url()] })), {
    env: 'TELEMETRY_EXPORT_API_URL',
    audience: 'deployment',
    description:
      'Internal URL of the telemetry export RPC API, including its /metorial-telemetry-export path. While unset, every organization keeps using the legacy audit log streams.'
  })
});
