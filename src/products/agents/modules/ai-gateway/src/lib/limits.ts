import type { GatewayLimit } from '@mtsrc/ai-gateway-spec';

export type AiGatewayLimitInput = Omit<GatewayLimit, 'id'> & { id?: string };

let idAlphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';

let generateLimitId = () =>
  `lim_${Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => idAlphabet[byte % idAlphabet.length]).join('')}`;

export let withLimitIds = (limits: AiGatewayLimitInput[]): GatewayLimit[] =>
  limits.map(limit => ({ ...limit, id: limit.id ?? generateLimitId() }));

export let withOptionalLimitIds = (limits: AiGatewayLimitInput[] | undefined) =>
  limits && withLimitIds(limits);
