import { combineQueueProcessors } from '@metorial/queue';
import {
  createOrganizationNotificationDestinationProcessor,
  createOrganizationNotificationProcessor
} from './queues/createNotification';
import { organizationNotificationDigestProcessors } from './queues/createNotificationDigest';
import { instancePortalSetupQueueProcessor } from './queues/instancePortalSetup';
import {
  organizationDeletionEmailManyProcessor,
  organizationDeletionEmailSingleProcessor
} from './queues/organizationDeletionEmail';
import { organizationBackfillWatchdog } from './queues/organizationBackfillWatchdog';
import { reconcileAuthVersionProcessors } from './queues/reconcileAuthVersion';
import { reconcileDefaultPoliciesProcessors } from './queues/reconcileDefaultPolicies';
import { reconcileProjectInstancesProcessors } from './queues/reconcileProjectInstances';
import { reconcileProjectSubspaceConfigurationProcessors } from './queues/reconcileProjectSubspaceConfiguration';
import { sendOrganizationNotificationEmailProcessor } from './queues/sendNotificationEmail';
import {
  syncBrandOrganizationQueueProcessor,
  syncBrandQueueProcessor
} from './queues/syncBrand';
import { syncProfileQueueProcessor } from './queues/syncProfile';
import { syncSubspaceTenantProcessors } from './queues/syncSubspaceTenant';
export { syncSubspaceTenantQueue } from './queues/syncSubspaceTenant';

import './listeners/organizationDeletion';

export * from './definitions/config';
export * from './definitions/configRegistry';
export * from './definitions/layout';
export * from './definitions/navigationConfigs';
export * from './definitions/notifications';
export * from './definitions/skillConfigs';
export * from './definitions/userEmailVerification';
export * from './services';

export let organizationQueueProcessor = combineQueueProcessors([
  syncBrandQueueProcessor,
  syncBrandOrganizationQueueProcessor,

  syncProfileQueueProcessor,

  createOrganizationNotificationProcessor,
  createOrganizationNotificationDestinationProcessor,
  sendOrganizationNotificationEmailProcessor,
  organizationNotificationDigestProcessors,

  organizationDeletionEmailManyProcessor,
  organizationDeletionEmailSingleProcessor,

  reconcileAuthVersionProcessors,
  reconcileDefaultPoliciesProcessors,
  reconcileProjectInstancesProcessors,
  reconcileProjectSubspaceConfigurationProcessors,
  organizationBackfillWatchdog,

  syncSubspaceTenantProcessors,

  instancePortalSetupQueueProcessor
]);
