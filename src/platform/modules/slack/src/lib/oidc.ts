import { badRequestError, ServiceError } from '@lowerdeck/error';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { getSlackConfig } from './config';
import { createSlackClient, getSlackErrorCode } from './slack';

let slackIssuer = 'https://slack.com';
let slackJwks = createRemoteJWKSet(new URL('https://slack.com/openid/connect/keys'));

export type SlackIdentity = {
  teamId: string;
  userId: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
};

let invalid = (message: string) =>
  new ServiceError(badRequestError({ message, code: 'invalid_slack_authorization' }));

export let buildSlackOidcAuthorizeUrl = (d: {
  state: string;
  nonce: string;
  teamId?: string;
  scopes: string[];
}) => {
  let config = getSlackConfig();
  let url = new URL('https://slack.com/openid/connect/authorize');

  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', d.scopes.join(' '));
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('state', d.state);
  url.searchParams.set('nonce', d.nonce);
  url.searchParams.set('redirect_uri', config.oidcRedirectUrl);
  if (d.teamId) url.searchParams.set('team', d.teamId);

  return url.toString();
};

export let buildSlackInstallUrl = (d: {
  state: string;
  scopes: string[];
  teamId?: string;
}) => {
  let config = getSlackConfig();
  let url = new URL('https://slack.com/oauth/v2/authorize');

  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('scope', d.scopes.join(','));
  url.searchParams.set('state', d.state);
  url.searchParams.set('redirect_uri', config.installRedirectUrl);
  if (d.teamId) url.searchParams.set('team', d.teamId);

  return url.toString();
};

export let exchangeSlackOidcCode = async (d: { code: string; nonce: string }) => {
  let config = getSlackConfig();

  let response: { id_token?: string };
  try {
    response = (await createSlackClient().openid.connect.token({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code: d.code,
      redirect_uri: config.oidcRedirectUrl
    })) as { id_token?: string };
  } catch (error) {
    throw invalid(
      `Slack rejected the sign-in (${getSlackErrorCode(error) ?? 'unknown error'}). Please try again.`
    );
  }

  if (!response.id_token) throw invalid('Slack did not return an identity token.');

  let payload: Record<string, unknown>;
  try {
    let verified = await jwtVerify(response.id_token, slackJwks, {
      issuer: slackIssuer,
      audience: config.clientId
    });
    payload = verified.payload as Record<string, unknown>;
  } catch {
    throw invalid('The Slack identity token could not be verified.');
  }

  if (payload.nonce !== d.nonce)
    throw invalid('The Slack sign-in does not match this request.');

  let teamId = payload['https://slack.com/team_id'];
  let userId = payload['https://slack.com/user_id'];
  if (typeof teamId != 'string' || typeof userId != 'string') {
    throw invalid('The Slack identity token is missing the workspace or user.');
  }

  return {
    teamId,
    userId,
    email: typeof payload.email == 'string' ? payload.email : null,
    emailVerified: payload.email_verified === true,
    name: typeof payload.name == 'string' ? payload.name : null
  } satisfies SlackIdentity;
};

export let exchangeSlackInstallCode = async (d: { code: string }) => {
  let config = getSlackConfig();

  try {
    let response = await createSlackClient().oauth.v2.access({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code: d.code,
      redirect_uri: config.installRedirectUrl
    });

    if (!response.access_token || !response.team?.id || !response.bot_user_id) {
      throw invalid('Slack did not return a bot token for this workspace.');
    }

    return {
      botToken: response.access_token,
      botUserId: response.bot_user_id,
      appId: response.app_id ?? config.appId ?? '',
      scopes: (response.scope ?? '').split(',').filter(Boolean),
      teamId: response.team.id,
      teamName: response.team.name ?? response.team.id,
      enterpriseId: response.enterprise?.id ?? null,
      isEnterpriseInstall: response.is_enterprise_install === true
    };
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    throw invalid(
      `Slack rejected the installation (${getSlackErrorCode(error) ?? 'unknown error'}). Please try again.`
    );
  }
};
