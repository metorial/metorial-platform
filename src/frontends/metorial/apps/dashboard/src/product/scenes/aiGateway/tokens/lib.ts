import type { KeyValueEntry } from '@metorial/ui';
import type { GatewayLimit } from '../common/format';
import { getUsageRatio } from '../common/limitUsageBar';

let DAY = 24 * 60 * 60 * 1000;

export let maxAllowedModels = 200;

export let maxMetadataValueLength = 256;

export type TokenExpiryPreset = 'never' | '7d' | '30d' | '90d' | 'custom';

export let tokenExpiryPresets: { id: TokenExpiryPreset; label: string; days?: number }[] = [
  { id: 'never', label: 'Never' },
  { id: '7d', label: 'In 7 Days', days: 7 },
  { id: '30d', label: 'In 30 Days', days: 30 },
  { id: '90d', label: 'In 90 Days', days: 90 },
  { id: 'custom', label: 'Custom Date' }
];

export let tokenStatusOptions = [
  { id: 'active', label: 'Active' },
  { id: 'expired', label: 'Expired' },
  { id: 'revoked', label: 'Revoked' }
] as const;

export let defaultTokenStatuses: ('active' | 'expired' | 'revoked')[] = ['active'];

export type TokenType = 'standalone' | 'consumer';

export let tokenTypeOptions = [
  { id: 'standalone', label: 'Standalone', description: 'Tokens without a consumer' },
  { id: 'consumer', label: 'Consumer', description: 'Tokens created for a consumer' }
] as const;

// Without an explicit type filter, only standalone tokens are listed.
export let toTokenTypeQuery = (types: TokenType[] | undefined) => {
  if (!types?.length) return false;
  return types.length == 1 ? types[0] == 'consumer' : undefined;
};

export let resolveTokenExpiry = (
  preset: TokenExpiryPreset,
  customDate: Date | null | undefined,
  now: Date = new Date()
): Date | null | undefined => {
  if (preset == 'never') return null;
  if (preset == 'custom') return customDate ?? undefined;

  let days = tokenExpiryPresets.find(item => item.id == preset)?.days ?? 0;
  return new Date(now.getTime() + days * DAY);
};

export let isModelPattern = (value: string) => value.includes('*');

export let normalizeAllowedModels = (values: string[]) => [
  ...new Set(values.map(value => value.trim()).filter(Boolean))
];

export let getMetadataError = (entries: KeyValueEntry[]) => {
  let filled = entries.filter(entry => entry.key.trim() || entry.value);
  let keys = new Set<string>();

  for (let entry of filled) {
    let key = entry.key.trim();
    if (!key) return 'Every value needs a key.';
    if (keys.has(key)) return `The key "${key}" is used twice.`;
    if (entry.value.length > maxMetadataValueLength) {
      return `Values can be at most ${maxMetadataValueLength} characters.`;
    }

    keys.add(key);
  }

  return null;
};

type LimitWithUsage = Pick<GatewayLimit, 'amount' | 'used'>;

export let rankLimitsByUsage = <T extends LimitWithUsage>(limits: T[], max = 5) =>
  limits
    .map(limit => ({ limit, ratio: getUsageRatio(limit.used, limit.amount) }))
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, max)
    .map(entry => entry.limit);
