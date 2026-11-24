import { Service } from '@lowerdeck/service';
import { db, ID } from '@metorial/db';
import { syncLinkToGlobal, type SlackLinkWithRelations } from '@metorial/module-slack';

class AssistantSlackLinkSettingsServiceImpl {
  async get(d: { link: { oid: bigint } }) {
    return await db.productAssistantSlackLinkSettings.upsert({
      where: { linkOid: d.link.oid },
      create: {
        id: await ID.generateId('productAssistantSlackLinkSettings'),
        linkOid: d.link.oid
      },
      update: {}
    });
  }

  async find(d: { link: { oid: bigint } }) {
    return await db.productAssistantSlackLinkSettings.findUnique({
      where: { linkOid: d.link.oid }
    });
  }

  async setImplicitFollowUps(d: { link: SlackLinkWithRelations; enabled: boolean }) {
    let settings = await db.productAssistantSlackLinkSettings.upsert({
      where: { linkOid: d.link.oid },
      create: {
        id: await ID.generateId('productAssistantSlackLinkSettings'),
        linkOid: d.link.oid,
        implicitFollowUps: d.enabled
      },
      update: { implicitFollowUps: d.enabled }
    });

    await syncLinkToGlobal(d.link);
    return settings;
  }

  async markImplicitNoticeShown(d: { link: { oid: bigint } }) {
    await db.productAssistantSlackLinkSettings.upsert({
      where: { linkOid: d.link.oid },
      create: {
        id: await ID.generateId('productAssistantSlackLinkSettings'),
        linkOid: d.link.oid,
        implicitNoticeShown: true
      },
      update: { implicitNoticeShown: true }
    });
  }

  async markDisabledNoticeSent(d: { link: { oid: bigint } }) {
    let disabledNoticeAt = new Date();

    await db.productAssistantSlackLinkSettings.upsert({
      where: { linkOid: d.link.oid },
      create: {
        id: await ID.generateId('productAssistantSlackLinkSettings'),
        linkOid: d.link.oid,
        disabledNoticeAt
      },
      update: { disabledNoticeAt }
    });
  }
}

export let assistantSlackLinkSettingsService = Service.create(
  'assistantSlackLinkSettingsService',
  () => new AssistantSlackLinkSettingsServiceImpl()
).build();
