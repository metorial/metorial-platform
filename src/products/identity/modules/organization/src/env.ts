import { perEdition } from '@metorial/editions';
import { defineSettings, setting } from '@metorial/settings';
import { v } from '@lowerdeck/validation';

export let env = defineSettings({
  service: {
    METORIAL_REGION: v.optional(v.enumOf(['us1', 'eu1', 'dev']))
  }
});

export let resourceDeletionSettings = defineSettings('resourceDeletion', {
  gracePeriodHours: setting(v.number({ modifiers: [v.integer()] }), {
    env: 'RESOURCE_DELETION_GRACE_PERIOD_HOURS',
    default: perEdition({ cloud: 7 * 24, 'on-prem': 24 }),
    description:
      'How long a deleted organization, project or instance stays disabled and restorable before its data is purged'
  }),
  completeAfterDays: setting(v.number({ modifiers: [v.integer()] }), {
    env: 'RESOURCE_DELETION_COMPLETE_AFTER_DAYS',
    default: 30,
    description:
      'Days after the delete request by which every purge step, including the final verification sweep, has run'
  })
});
