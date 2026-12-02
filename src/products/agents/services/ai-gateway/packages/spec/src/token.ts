import { v } from '@lowerdeck/validation';
import type { GatewayLimit } from './limits';

export let maxTokenMetadataEntries = 20;

export type GatewayTokenLimits = GatewayLimit[];

export let gatewayTokenMetadataSchema = v.record(v.string({ modifiers: [v.maxLength(256)] }));

export type GatewayTokenMetadata = Record<string, string>;

export let gatewayTokenStatuses = ['active', 'expired', 'revoked'] as const;

export type GatewayTokenStatus = (typeof gatewayTokenStatuses)[number];
