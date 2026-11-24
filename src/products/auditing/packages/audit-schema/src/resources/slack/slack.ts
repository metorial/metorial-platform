import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let slackInstallationAuditResource = resource({
  name: 'slack_installation',
  payload: v.typedAny<{
    installationId: string;
    slackTeamId: string;
    slackTeamName: string;
    scopes: string[];
    reason?: 'disconnected' | 'uninstalled' | 'revoked';
  }>('slack_installation'),
  presenter: undefined,
  actions: {
    create: true,
    delete: true
  }
});

export let slackLinkAuditResource = resource({
  name: 'slack_link',
  payload: v.typedAny<{
    linkId: string;
    surface: 'member' | 'consumer';
    slackTeamId: string;
    slackUserId: string;
    instanceId: string;
    reason?: string;
  }>('slack_link'),
  presenter: undefined,
  actions: {
    create: true,
    delete: true
  }
});
