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

export type TokenStatusFilter = 'active' | 'expired' | 'revoked' | 'all';

export let tokenStatusFilters: { id: TokenStatusFilter; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'expired', label: 'Expired' },
  { id: 'revoked', label: 'Revoked' },
  { id: 'all', label: 'All' }
];

export let parseTokenStatusFilter = (value: string | null | undefined): TokenStatusFilter =>
  tokenStatusFilters.some(filter => filter.id == value)
    ? (value as TokenStatusFilter)
    : 'active';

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

export let getHighestLimitRatio = (limits: LimitWithUsage[]) =>
  limits.reduce((max, limit) => Math.max(max, getUsageRatio(limit.used, limit.amount)), 0);

export let rankTokensByLimitUsage = <T extends { limits: LimitWithUsage[] }>(
  tokens: T[],
  max = 5
) =>
  tokens
    .filter(token => token.limits.length > 0)
    .map(token => ({ token, ratio: getHighestLimitRatio(token.limits) }))
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, max)
    .map(entry => entry.token);

export let getClosestLimit = <T extends LimitWithUsage>(limits: T[]) =>
  limits.reduce<T | undefined>(
    (closest, limit) =>
      !closest ||
      getUsageRatio(limit.used, limit.amount) > getUsageRatio(closest.used, closest.amount)
        ? limit
        : closest,
    undefined
  );
