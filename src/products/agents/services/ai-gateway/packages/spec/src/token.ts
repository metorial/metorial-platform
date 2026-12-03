import { v } from '@lowerdeck/validation';

export let maxTokenMetadataEntries = 20;

export let gatewayTokenMetadataSchema = v.record(v.string({ modifiers: [v.maxLength(256)] }));

export type GatewayTokenMetadata = Record<string, string>;

export let gatewayTokenStatuses = ['active', 'expired', 'revoked'] as const;

export type GatewayTokenStatus = (typeof gatewayTokenStatuses)[number];
