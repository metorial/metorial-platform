import { Encryption } from '@lowerdeck/encryption';
import { Tokens } from '@lowerdeck/tokens';
import { getConfig } from '@metorial/config';

let botTokenEncryption = new Encryption(`${getConfig().encryptionSecret}:slack_bot`);

let hintTokens = new Tokens({
  secret: `${getConfig().encryptionSecret}:slack_hint`
});

let HINT_TTL_MS = 30 * 60 * 1000;

export let encryptBotToken = async (d: { installationId: string; token: string }) =>
  await botTokenEncryption.encrypt({ secret: d.token, entityId: d.installationId });

export let decryptBotToken = async (d: { installationId: string; encrypted: string }) =>
  (await botTokenEncryption.decrypt({
    encrypted: d.encrypted,
    entityId: d.installationId
  })) as string;

export type SlackConnectHint = {
  teamId: string;
  userId: string;
  channelId?: string;
  replay?: string;
};

/**
 * The hint only pre-fills the connect page and lets the bot answer the triggering message later.
 * It is never trusted for identity; the Slack user always comes from the verified id_token.
 */
export let signConnectHint = async (hint: SlackConnectHint) =>
  await hintTokens.sign({
    type: 'slack_hint',
    data: hint,
    expiresAt: new Date(Date.now() + HINT_TTL_MS)
  });

export let verifyConnectHint = async (token: string) => {
  let result = await hintTokens.verify({ token, expectedType: 'slack_hint' });
  if (!result.verified) return null;

  return result.data as SlackConnectHint;
};
