import { createBackfill, createBackfillWatchdog } from '@lowerdeck/backfill';
import { createQueueCheckpoint } from '@lowerdeck/queue-checkpoint';
import { getConfig } from '@metorial/config';
import { db } from '@metorial/db';
import { storeParticipantService } from '@metorial/module-store';
import { combineQueueProcessors } from '@metorial/queue';
import { consumerSkillService } from '../services/consumerSkill';

// Skills created before owners existed made their consumer creator an editor with manage access.
// Only skills older than this cutoff are touched, and there is no remaining() check, so an owner
// an admin later removes is never re-promoted.
let SKILL_CREATOR_OWNERSHIP_CUTOFF = new Date('2026-11-28T00:00:00.000Z');

// The previous cron-based run recorded its completion here; deployments where it already
// finished must not run the backfill again.
let legacyCheckpoint = createQueueCheckpoint({
  db,
  queue: 'cons/skill/creator-ownership'
});

export let skillCreatorOwnershipBackfill = createBackfill({
  db,
  key: 'cons/skill/creator-ownership/v1',
  redisUrl: getConfig().redisUrl,
  scan: async ({ cursor, take }) => {
    if (await legacyCheckpoint.since()) return { items: [] };

    return {
      items: await db.skill.findMany({
        where: {
          status: 'active',
          storeOid: { not: null },
          createdByConsumerProfileOid: { not: null },
          createdByResourceActorOid: { not: null },
          createdAt: { lt: SKILL_CREATOR_OWNERSHIP_CUTOFF },
          id: cursor ? { gt: cursor } : undefined
        },
        orderBy: { id: 'asc' },
        take,
        select: { id: true }
      })
    };
  },
  process: async item => {
    let skill = await db.skill.findUnique({ where: { id: item.id } });
    if (
      !skill?.storeOid ||
      !skill.createdByConsumerProfileOid ||
      !skill.createdByResourceActorOid
    ) {
      return 'skipped';
    }

    let creatorProfile = await db.consumerProfile.findFirst({
      where: { oid: skill.createdByConsumerProfileOid, status: 'active' },
      select: { oid: true }
    });
    if (!creatorProfile) return 'skipped';

    let creatorRole = await storeParticipantService.getActorAccessRole({
      store: { oid: skill.storeOid },
      actor: { oid: skill.createdByResourceActorOid }
    });
    if (creatorRole != 'editor') return 'skipped';

    await consumerSkillService.grantConsumerSkillOwnership({
      consumerProfileOid: creatorProfile.oid,
      skill
    });
  }
});

let skillCreatorOwnershipWatchdog = createBackfillWatchdog({
  name: 'cons/entities/backfill/watchdog',
  redisUrl: getConfig().redisUrl,
  backfills: [skillCreatorOwnershipBackfill]
});

export let skillCreatorOwnershipProcessors = combineQueueProcessors([
  skillCreatorOwnershipBackfill.processor,
  skillCreatorOwnershipWatchdog
]);
