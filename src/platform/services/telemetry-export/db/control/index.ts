import { dev, postgres, project } from '@metorial/control';

export default project({
  name: '@mtsrc/telemetry-export-db',
  group: 'oss',
  dev: dev({
    databases: {
      main: postgres({
        package: '@mtsrc/telemetry-export-db',
        name: 'telemetry-export',
        env: 'TELEMETRY_EXPORT_DATABASE_URL'
      })
    }
  })
});
