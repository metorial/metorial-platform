import type { LogDrainWithRelations } from '@mtsrc/ai-gateway-module-drains';

export let logDrainPresenter = (logDrain: LogDrainWithRelations) => ({
  object: 'ai_gateway#log_drain',

  id: logDrain.id,
  name: logDrain.name,
  provider: logDrain.provider,

  organization: {
    id: logDrain.organization.id,
    ref: logDrain.organization.ref
  },
  instance: {
    id: logDrain.instance.id,
    ref: logDrain.instance.ref,
    projectId: logDrain.instance.project.id
  },

  config: logDrain.config,
  secretHint: logDrain.secretHint,
  filter: logDrain.filter,
  includeContent: logDrain.includeContent,

  status: logDrain.status,
  statusMessage: logDrain.statusMessage,
  lastDeliveredAt: logDrain.lastDeliveredAt,
  lagSeconds: logDrain.lagSeconds,

  deletedAt: logDrain.deletedAt,
  changedAt: logDrain.changedAt,
  createdAt: logDrain.createdAt,
  updatedAt: logDrain.updatedAt
});

export let logDrainWithSecretPresenter = (d: {
  logDrain: LogDrainWithRelations;
  signingSecret: string | null;
}) => ({
  ...logDrainPresenter(d.logDrain),
  signingSecret: d.signingSecret
});
