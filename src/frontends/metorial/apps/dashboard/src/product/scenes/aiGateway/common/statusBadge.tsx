import { Cases } from '@lowerdeck/case';
import { Badge, type ColorType } from '@metorial/ui';
import React from 'react';

export type GatewayStatusDescriptor = { color: ColorType; label: string; loading?: boolean };

let statuses: Record<string, GatewayStatusDescriptor> = {
  valid: { color: 'green', label: 'Valid' },
  pending: { color: 'yellow', label: 'Checking', loading: true },
  invalid: { color: 'red', label: 'Invalid' },
  unreachable: { color: 'orange', label: 'Unreachable' },
  disabled: { color: 'gray', label: 'Disabled' },

  succeeded: { color: 'green', label: 'Succeeded' },
  failed: { color: 'red', label: 'Failed' },
  rejected: { color: 'orange', label: 'Rejected' },
  cancelled: { color: 'gray', label: 'Cancelled' },

  active: { color: 'green', label: 'Active' },
  expired: { color: 'yellow', label: 'Expired' },
  revoked: { color: 'red', label: 'Revoked' },

  preview: { color: 'purple', label: 'Preview' },
  deprecated: { color: 'orange', label: 'Deprecated' },
  retired: { color: 'gray', label: 'Retired' },

  paused_by_user: { color: 'gray', label: 'Paused' },
  paused_by_error: { color: 'red', label: 'Paused by Error' },

  queued: { color: 'gray', label: 'Queued' },
  running: { color: 'blue', label: 'Running', loading: true },
  completed: { color: 'green', label: 'Completed' },

  enabled: { color: 'green', label: 'Enabled' }
};

export let getGatewayStatus = (status: string): GatewayStatusDescriptor =>
  statuses[status] ?? { color: 'gray', label: Cases.toTitleCase(status.replace(/_/g, ' ')) };

export type GatewayTokenStatus = 'active' | 'expired' | 'revoked';

export let getTokenStatus = (
  token: { revokedAt: Date | string | null; expiresAt: Date | string | null },
  now: Date | number = Date.now()
): GatewayTokenStatus => {
  if (token.revokedAt) return 'revoked';
  if (token.expiresAt && new Date(token.expiresAt).getTime() <= new Date(now).getTime()) {
    return 'expired';
  }
  return 'active';
};

export let GatewayStatusBadge = ({
  status,
  label,
  size = '2'
}: {
  status: string | boolean;
  label?: string;
  size?: '1' | '2' | '3';
}) => {
  let key = typeof status == 'boolean' ? (status ? 'enabled' : 'disabled') : status;
  let descriptor = getGatewayStatus(key);

  return (
    <Badge color={descriptor.color} size={size} loading={descriptor.loading}>
      {label ?? descriptor.label}
    </Badge>
  );
};
