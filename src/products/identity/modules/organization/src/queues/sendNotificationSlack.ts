import { getConfig } from '@metorial/config';
import {
  db,
  type Organization,
  type OrganizationMember,
  type OrganizationNotification,
  type OrganizationNotificationSetting
} from '@metorial/db';
import { createQueue, QueueRetryError } from '@metorial/queue';
import {
  isSlackConfigured,
  notificationBlocks,
  slackMessageService
} from '@metorial/module-slack';
import { getOrCreateOrganizationNotificationSetting } from '../lib/notificationSettings';

let RETRY_WINDOW_MS = 60 * 60 * 1000;

export let sendOrganizationNotificationSlackQueue = createQueue<{
  destinationId: string;
}>({
  name: 'org/notification/slack',
  driver: 'bullmq',
  workerOpts: { concurrency: 5, limiter: { max: 20, duration: 1000 } }
});

let isExpired = (notification: Pick<OrganizationNotification, 'validUntil'>) =>
  !!notification.validUntil && notification.validUntil <= new Date();

export let enqueueOrganizationNotificationSlack = async (destinationId: string) =>
  sendOrganizationNotificationSlackQueue.add({ destinationId }, { id: `slack-${destinationId}` });

export let scheduleOrganizationNotificationSlack = async (i: {
  destinationId: string;
  organization: Organization;
  notification: OrganizationNotification;
  member: OrganizationMember;
  setting: Pick<OrganizationNotificationSetting, 'slackEnabled'>;
}) => {
  if (
    !isSlackConfigured() ||
    i.notification.suppressSlack ||
    !i.setting.slackEnabled ||
    isExpired(i.notification)
  ) {
    return;
  }

  let connected = await slackMessageService.hasMemberLink({
    organization: i.organization,
    member: i.member
  });
  if (!connected) return;

  await db.organizationNotificationDestination.update({
    where: { id: i.destinationId },
    data: { slackStatus: 'pending' }
  });
  await enqueueOrganizationNotificationSlack(i.destinationId);
};

export let sendOrganizationNotificationSlackProcessor =
  sendOrganizationNotificationSlackQueue.process(async ({ destinationId }) => {
    let destination = await db.organizationNotificationDestination.findUnique({
      where: { id: destinationId },
      include: {
        member: true,
        notification: { include: { type: true, organization: true } }
      }
    });
    if (!destination) throw new QueueRetryError();
    if (destination.slackStatus != 'pending') return;

    let { member, notification } = destination;
    let { organization } = notification;

    let setting =
      member.status == 'active'
        ? await getOrCreateOrganizationNotificationSetting({
            member,
            organization,
            type: notification.type
          })
        : null;

    if (
      !setting?.slackEnabled ||
      notification.suppressSlack ||
      isExpired(notification) ||
      (notification.onlyForMemberRoles.length &&
        !notification.onlyForMemberRoles.includes(member.role))
    ) {
      await db.organizationNotificationDestination.update({
        where: { id: destination.id },
        data: { slackStatus: 'disabled' }
      });
      return;
    }

    let appUrl = getConfig().urls.appUrl;
    let actions = notification.actions.flatMap((action, index) =>
      action.action.type == 'navigate'
        ? [
            {
              text: action.text,
              url: new URL(action.action.path, appUrl).toString(),
              primary: index == 0 && action.variant != 'secondary'
            }
          ]
        : []
    );

    let result = await slackMessageService.sendToMember({
      organization,
      member,
      text: `${notification.title}\n${notification.message}`,
      blocks: notificationBlocks({
        title: notification.title,
        message: notification.message,
        actions,
        footer: `Metorial · ${organization.name}`
      })
    });

    if (result.status == 'sent') {
      await db.organizationNotificationDestination.update({
        where: { id: destination.id },
        data: {
          slackStatus: 'sent',
          slackSentAt: new Date(),
          slackChannelId: result.channelId,
          slackMessageTs: result.ts,
          slackError: null
        }
      });
      return;
    }

    if (
      result.status == 'failed' &&
      result.retryable &&
      Date.now() - destination.createdAt.getTime() < RETRY_WINDOW_MS
    ) {
      throw new QueueRetryError();
    }

    await db.organizationNotificationDestination.update({
      where: { id: destination.id },
      data:
        result.status == 'failed'
          ? { slackStatus: 'failed', slackError: result.error }
          : { slackStatus: 'disabled' }
    });
  });
