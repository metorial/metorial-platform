import { gatewayMetadataHeader, gatewayTokenEnvVar } from '../common/codeTabs';
import { getGatewayEndpoints } from '../common/endpointCopy';
import type { GatewayDialect } from './content';

let dialectPaths: Record<GatewayDialect, string> = {
  openai_chat: '/v1/chat/completions',
  anthropic_messages: '/v1/messages',
  open_responses: '/v1/responses'
};

let shellQuote = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`;

export let buildGatewayCurl = (opts: {
  dialect: GatewayDialect;
  body: Record<string, unknown>;
  inferenceUrl: string | null | undefined;
  metadata?: Record<string, string> | null;
}) => {
  let endpoints = getGatewayEndpoints(opts.inferenceUrl);
  if (!endpoints) return null;

  let metadata = opts.metadata && Object.keys(opts.metadata).length ? opts.metadata : null;
  let metadataHeader = metadata
    ? [`  -H ${shellQuote(`${gatewayMetadataHeader}: ${JSON.stringify(metadata)}`)} \\`]
    : [];

  return [
    `curl ${endpoints.baseUrl}${dialectPaths[opts.dialect]} \\`,
    `  -H "Authorization: Bearer $${gatewayTokenEnvVar}" \\`,
    `  -H "Content-Type: application/json" \\`,
    ...metadataHeader,
    `  -d ${shellQuote(JSON.stringify(opts.body, null, 2))}`
  ].join('\n');
};
