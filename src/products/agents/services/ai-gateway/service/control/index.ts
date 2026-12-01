import {
  bunService,
  ciImage,
  ciSuite,
  dependency,
  dev,
  e2e,
  endpoint,
  fromEnv,
  mergeEnv,
  mongodb,
  objectStorage,
  postgres,
  project,
  redis,
  stackMember
} from '@metorial/control';
import { baseDevEnv, ownMigration } from '@metorial/control/presets';

let platformEnvNames = [
  'AI_GATEWAY_PLATFORM_OPENAI_API_KEY',
  'AI_GATEWAY_PLATFORM_ANTHROPIC_API_KEY',
  'AI_GATEWAY_PLATFORM_GOOGLE_API_KEY',
  'AI_GATEWAY_PLATFORM_XAI_API_KEY',
  'AI_GATEWAY_PLATFORM_MISTRAL_API_KEY',
  'AI_GATEWAY_PLATFORM_DEEPSEEK_API_KEY',
  'AI_GATEWAY_PLATFORM_AZURE_API_KEY',
  'AI_GATEWAY_PLATFORM_AZURE_RESOURCE_NAME',
  'AI_GATEWAY_PLATFORM_CLOUDFLARE_GATEWAY_ID',
  'AI_GATEWAY_PLATFORM_TYPESAFE_API_KEY'
];

// Dev reuses the Cloudflare credentials every other service reads from env.json.
let platformEnvAliases = {
  AI_GATEWAY_PLATFORM_CLOUDFLARE_API_TOKEN: 'CLOUDFLARE_AI_API_TOKEN',
  AI_GATEWAY_PLATFORM_CLOUDFLARE_ACCOUNT_ID: 'CLOUDFLARE_ACCOUNT_ID'
};

export default project({
  name: '@mtsrc/ai-gateway-service',
  stacks: {
    cloud: stackMember(),
    'on-prem': stackMember({ mode: 'oss' })
  },
  group: 'oss',
  endpoints: {
    api: endpoint(52160).health('/ping').listenEnv('AI_GATEWAY_API_PORT'),
    inference: endpoint(52161).health('/ping').listenEnv('AI_GATEWAY_INFERENCE_PORT'),
    health: endpoint(12121).listenEnv('AI_GATEWAY_HEALTH_PORT')
  },
  dependencies: [
    dependency('@mtsrc/secret-store-service').env(
      'api',
      'NEBULA_API_URL',
      'http://{{HOSTNAME}}:{{PORT}}/metorial-nebula'
    ),
    dependency('@metorial/object-storage')
      .noStart()
      .env('api', 'OBJECT_STORAGE_URL', 'http://{{HOSTNAME}}:{{PORT}}')
  ],
  resources: [redis({ REDIS_URL: 'redis://{{HOSTNAME}}:{{PORT}}/0' })],
  dev: dev({
    run: ['dev:start'],
    env: mergeEnv(baseDevEnv('oss'), {
      NEBULA_CONSUMER_TOKEN: 'local-dev-nebula-ai-gateway-registration-secret',
      ...Object.fromEntries(
        platformEnvNames.map(name => [name, fromEnv(name, { required: false })])
      ),
      ...Object.fromEntries(
        Object.entries(platformEnvAliases).map(([name, source]) => [
          name,
          fromEnv(source, { required: false })
        ])
      )
    }),
    databases: {
      main: postgres({
        package: '@mtsrc/ai-gateway-db',
        name: 'ai-gateway',
        env: 'AI_GATEWAY_DATABASE_URL'
      }),
      logs: mongodb({
        package: '@mtsrc/ai-gateway-db',
        name: 'ai-gateway-logs',
        env: 'AI_GATEWAY_MONGO_URL'
      })
    }
  }),
  e2e: e2e({
    start: ['e2e:start'],
    image: 'ai-gateway',
    tests: ['.'],
    env: {
      AI_GATEWAY_CATALOG_URL: 'http://localhost:52199',
      AI_GATEWAY_UPSTREAM_PROXY_URL: 'http://localhost:52198',
      AI_GATEWAY_PLATFORM_ANTHROPIC_API_KEY: 'e2e-platform-anthropic-key',
      AI_GATEWAY_PLATFORM_OPENAI_API_KEY: 'e2e-platform-openai-key',
      OBJECT_STORAGE_URL: 'http://services:52010'
    },
    resources: [objectStorage()]
  }),
  ci: {
    images: [
      ciImage({
        name: 'ai-gateway',
        group: 'oss',
        image: 'metorial/mte-ai-gateway',
        ecr: 'metorial-enterprise-saas/mte-ai-gateway',
        canonical: 'ghcr.io/metorial/ai-gateway',
        build: bunService({
          include: ['@mtsrc/ai-gateway-db'],
          ports: [52160, 52161],
          health: [
            { port: 52160, path: '/ping' },
            { port: 52161, path: '/ping' },
            { port: 12121, path: '/' }
          ],
          migrations: [
            ownMigration('ai-gateway', '@mtsrc/ai-gateway-db', { prefix: 'AI_GATEWAY' })
          ]
        })
      })
    ],
    suite: ciSuite({ name: 'ai-gateway', groups: 1 })
  }
});
