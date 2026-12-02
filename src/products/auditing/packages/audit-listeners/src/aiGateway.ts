import { Fabric, type FabricEvents } from '@metorial/fabric';
import { auditTrackerService } from '@metorial/module-audit-tracker';
import { recordAuditEventAfterCommit } from './record';

export let recordAiGatewayConfigUpdated = async (
  event: FabricEvents['ai_gateway.config.updated:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'ai_gateway_config', 'update', {
      payload: event.config,
      previousPayload: event.previousConfig,
      recordedAt
    });
  });
};

export let recordAiGatewayTokenCreated = async (
  event: FabricEvents['ai_gateway.token.created:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'ai_gateway_token', 'create', {
      payload: event.token,
      recordedAt
    });
  });
};

export let recordAiGatewayTokenUpdated = async (
  event: FabricEvents['ai_gateway.token.updated:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'ai_gateway_token', 'update', {
      payload: event.token,
      previousPayload: event.previousToken,
      recordedAt
    });
  });
};

export let recordAiGatewayTokenRevoked = async (
  event: FabricEvents['ai_gateway.token.revoked:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'ai_gateway_token', 'revoke', {
      payload: event.token,
      recordedAt
    });
  });
};

export let recordAiGatewayProviderConnectionCreated = async (
  event: FabricEvents['ai_gateway.provider_connection.created:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'ai_gateway_provider_connection',
      'create',
      { payload: event.connection, recordedAt }
    );
  });
};

export let recordAiGatewayProviderConnectionUpdated = async (
  event: FabricEvents['ai_gateway.provider_connection.updated:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'ai_gateway_provider_connection',
      'update',
      { payload: event.connection, previousPayload: event.previousConnection, recordedAt }
    );
  });
};

export let recordAiGatewayProviderConnectionArchived = async (
  event: FabricEvents['ai_gateway.provider_connection.archived:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'ai_gateway_provider_connection',
      'delete',
      { payload: event.connection, recordedAt }
    );
  });
};

export let recordAiGatewayVirtualModelCreated = async (
  event: FabricEvents['ai_gateway.virtual_model.created:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'ai_gateway_virtual_model',
      'create',
      {
        payload: event.virtualModel,
        recordedAt
      }
    );
  });
};

export let recordAiGatewayVirtualModelUpdated = async (
  event: FabricEvents['ai_gateway.virtual_model.updated:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'ai_gateway_virtual_model',
      'update',
      {
        payload: event.virtualModel,
        previousPayload: event.previousVirtualModel,
        recordedAt
      }
    );
  });
};

export let recordAiGatewayVirtualModelArchived = async (
  event: FabricEvents['ai_gateway.virtual_model.archived:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'ai_gateway_virtual_model',
      'delete',
      {
        payload: event.virtualModel,
        recordedAt
      }
    );
  });
};

export let recordAiGatewayExportCreated = async (
  event: FabricEvents['ai_gateway.export.created:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'ai_gateway_export', 'create', {
      payload: event.export,
      recordedAt
    });
  });
};

export let recordAiGatewayLimitCreated = async (
  event: FabricEvents['ai_gateway.limit.created:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'ai_gateway_limit', 'create', {
      payload: event.limit,
      recordedAt
    });
  });
};

export let recordAiGatewayLimitUpdated = async (
  event: FabricEvents['ai_gateway.limit.updated:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'ai_gateway_limit', 'update', {
      payload: event.limit,
      previousPayload: event.previousLimit,
      recordedAt
    });
  });
};

export let recordAiGatewayLimitDeleted = async (
  event: FabricEvents['ai_gateway.limit.deleted:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'ai_gateway_limit', 'delete', {
      payload: event.limit,
      recordedAt
    });
  });
};

export let recordAiGatewayLimitAlertCreated = async (
  event: FabricEvents['ai_gateway.limit_alert.created:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'ai_gateway_limit_alert',
      'create',
      {
        payload: event.limitAlert,
        recordedAt
      }
    );
  });
};

export let recordAiGatewayLimitAlertUpdated = async (
  event: FabricEvents['ai_gateway.limit_alert.updated:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'ai_gateway_limit_alert',
      'update',
      {
        payload: event.limitAlert,
        previousPayload: event.previousLimitAlert,
        recordedAt
      }
    );
  });
};

export let recordAiGatewayLimitAlertDeleted = async (
  event: FabricEvents['ai_gateway.limit_alert.deleted:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'ai_gateway_limit_alert',
      'delete',
      {
        payload: event.limitAlert,
        recordedAt
      }
    );
  });
};

export let recordAiGatewayAlertRecipientCreated = async (
  event: FabricEvents['ai_gateway.alert_recipient.created:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'ai_gateway_alert_recipient',
      'create',
      {
        payload: event.alertRecipient,
        recordedAt
      }
    );
  });
};

export let recordAiGatewayAlertRecipientDeleted = async (
  event: FabricEvents['ai_gateway.alert_recipient.deleted:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'ai_gateway_alert_recipient',
      'delete',
      {
        payload: event.alertRecipient,
        recordedAt
      }
    );
  });
};

export let recordAiGatewayLogDrainCreated = async (
  event: FabricEvents['ai_gateway.log_drain.created:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'ai_gateway_log_drain', 'create', {
      payload: event.logDrain,
      recordedAt
    });
  });
};

export let recordAiGatewayLogDrainUpdated = async (
  event: FabricEvents['ai_gateway.log_drain.updated:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'ai_gateway_log_drain', 'update', {
      payload: event.logDrain,
      previousPayload: event.previousLogDrain,
      recordedAt
    });
  });
};

export let recordAiGatewayLogDrainSecretRotated = async (
  event: FabricEvents['ai_gateway.log_drain.secret_rotated:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'ai_gateway_log_drain',
      'rotate_secret',
      { payload: event.logDrain, recordedAt }
    );
  });
};

export let recordAiGatewayLogDrainDeleted = async (
  event: FabricEvents['ai_gateway.log_drain.deleted:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(event.auditScope, 'ai_gateway_log_drain', 'delete', {
      payload: event.logDrain,
      recordedAt
    });
  });
};

export let recordAiGatewayInferenceLogDeleted = async (
  event: FabricEvents['ai_gateway.inference_log.deleted:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'ai_gateway_inference_log',
      'delete',
      { payload: event.inferenceLog, recordedAt }
    );
  });
};

export let recordAiGatewayCachePurged = async (
  event: FabricEvents['ai_gateway.cache.purged:after']
) => {
  await recordAuditEventAfterCommit(async recordedAt => {
    await auditTrackerService.recordEvent(
      event.auditScope,
      'ai_gateway_response_cache',
      'purge',
      { payload: { tokenId: event.tokenId, purged: event.purged }, recordedAt }
    );
  });
};

Fabric.listen('ai_gateway.config.updated:after', recordAiGatewayConfigUpdated);
Fabric.listen('ai_gateway.cache.purged:after', recordAiGatewayCachePurged);
Fabric.listen('ai_gateway.token.created:after', recordAiGatewayTokenCreated);
Fabric.listen('ai_gateway.token.updated:after', recordAiGatewayTokenUpdated);
Fabric.listen('ai_gateway.token.revoked:after', recordAiGatewayTokenRevoked);
Fabric.listen(
  'ai_gateway.provider_connection.created:after',
  recordAiGatewayProviderConnectionCreated
);
Fabric.listen(
  'ai_gateway.provider_connection.updated:after',
  recordAiGatewayProviderConnectionUpdated
);
Fabric.listen(
  'ai_gateway.provider_connection.archived:after',
  recordAiGatewayProviderConnectionArchived
);
Fabric.listen('ai_gateway.virtual_model.created:after', recordAiGatewayVirtualModelCreated);
Fabric.listen('ai_gateway.virtual_model.updated:after', recordAiGatewayVirtualModelUpdated);
Fabric.listen('ai_gateway.virtual_model.archived:after', recordAiGatewayVirtualModelArchived);
Fabric.listen('ai_gateway.export.created:after', recordAiGatewayExportCreated);
Fabric.listen('ai_gateway.limit.created:after', recordAiGatewayLimitCreated);
Fabric.listen('ai_gateway.limit.updated:after', recordAiGatewayLimitUpdated);
Fabric.listen('ai_gateway.limit.deleted:after', recordAiGatewayLimitDeleted);
Fabric.listen('ai_gateway.limit_alert.created:after', recordAiGatewayLimitAlertCreated);
Fabric.listen('ai_gateway.limit_alert.updated:after', recordAiGatewayLimitAlertUpdated);
Fabric.listen('ai_gateway.limit_alert.deleted:after', recordAiGatewayLimitAlertDeleted);
Fabric.listen(
  'ai_gateway.alert_recipient.created:after',
  recordAiGatewayAlertRecipientCreated
);
Fabric.listen(
  'ai_gateway.alert_recipient.deleted:after',
  recordAiGatewayAlertRecipientDeleted
);
Fabric.listen('ai_gateway.log_drain.created:after', recordAiGatewayLogDrainCreated);
Fabric.listen('ai_gateway.log_drain.updated:after', recordAiGatewayLogDrainUpdated);
Fabric.listen(
  'ai_gateway.log_drain.secret_rotated:after',
  recordAiGatewayLogDrainSecretRotated
);
Fabric.listen('ai_gateway.log_drain.deleted:after', recordAiGatewayLogDrainDeleted);
Fabric.listen(
  'ai_gateway.inference_log.deleted:after',
  recordAiGatewayInferenceLogDeleted
);
