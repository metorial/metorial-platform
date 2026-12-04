import {
  bunService,
  ciImage,
  ciSuite,
  dependency,
  dev,
  e2e,
  endpoint,
  mergeEnv,
  postgres,
  project,
  redis,
  stackMember
} from '@metorial/control';
import { baseDevEnv, ownMigration } from '@metorial/control/presets';

export default project({
  name: '@mtsrc/telemetry-export-service',
  stacks: {
    cloud: stackMember(),
    'on-prem': stackMember({ mode: 'oss' })
  },
  group: 'oss',
  endpoints: {
    api: endpoint(52190).health('/ping').listenEnv('TELEMETRY_EXPORT_API_PORT'),
    health: endpoint(12191).listenEnv('TELEMETRY_EXPORT_HEALTH_PORT')
  },
  dependencies: [
    dependency('@mtsrc/secret-store-service').env(
      'api',
      'NEBULA_API_URL',
      'http://{{HOSTNAME}}:{{PORT}}/metorial-nebula'
    )
  ],
  resources: [redis({ REDIS_URL: 'redis://{{HOSTNAME}}:{{PORT}}/0' })],
  dev: dev({
    env: mergeEnv(baseDevEnv('oss'), {
      NEBULA_CONSUMER_TOKEN: 'local-dev-nebula-telemetry-export-registration-secret'
    }),
    databases: {
      main: postgres({
        package: '@mtsrc/telemetry-export-db',
        name: 'telemetry-export',
        env: 'TELEMETRY_EXPORT_DATABASE_URL'
      })
    }
  }),
  e2e: e2e({
    start: ['e2e:start'],
    image: 'telemetry-export',
    tests: ['.'],
    env: {
      TELEMETRY_EXPORT_UPSTREAM_PROXY_URL: 'http://localhost:52192'
    }
  }),
  ci: {
    images: [
      ciImage({
        name: 'telemetry-export',
        group: 'oss',
        image: 'metorial/mte-telemetry-export',
        ecr: 'metorial-enterprise-saas/mte-telemetry-export',
        canonical: 'ghcr.io/metorial/telemetry-export',
        build: bunService({
          include: ['@mtsrc/telemetry-export-db'],
          ports: [52190],
          health: [
            { port: 52190, path: '/ping' },
            { port: 12191, path: '/' }
          ],
          migrations: [
            ownMigration('telemetry-export', '@mtsrc/telemetry-export-db', {
              prefix: 'TELEMETRY_EXPORT'
            })
          ]
        })
      })
    ],
    suite: ciSuite({ name: 'telemetry-export', groups: 1 })
  }
});
