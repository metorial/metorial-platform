import { preconditionFailedError, ServiceError } from '@lowerdeck/error';
import { getConfig } from '@metorial/config';
import { slackSettings } from '../env';
import { slackBotScopes, slackOidcScopes } from './app';
import { slackRoutePrefix } from './routes';

export { slackBotScopes, slackOidcScopes, slackRoutePrefix };

export let isSlackConfigured = () =>
  !!(slackSettings.clientId && slackSettings.clientSecret && slackSettings.signingSecret);

export let getSlackConfig = () => {
  if (!slackSettings.clientId || !slackSettings.clientSecret || !slackSettings.signingSecret) {
    throw new ServiceError(
      preconditionFailedError({
        message: 'Slack is not configured for this Metorial installation.'
      })
    );
  }

  let publicUrl = (slackSettings.publicUrl ?? getConfig().urls.apiUrl).replace(/\/+$/, '');

  return {
    appId: slackSettings.appId ?? null,
    clientId: slackSettings.clientId,
    clientSecret: slackSettings.clientSecret,
    signingSecret: slackSettings.signingSecret,
    publicUrl,
    installRedirectUrl: `${publicUrl}${slackRoutePrefix}/oauth/callback`,
    oidcRedirectUrl: `${publicUrl}${slackRoutePrefix}/oidc/callback`
  };
};

export let getAppUrl = () => getConfig().urls.appUrl.replace(/\/+$/, '');

export let slackDashboardPagePath = '/slack';

export let getInstancePageUrl = (instance: { slug: string }) =>
  `${getAppUrl()}/i/${instance.slug}${slackDashboardPagePath}`;

export let getCurrentInstancePageUrl = (query?: Record<string, string>) => {
  let path = slackDashboardPagePath;
  if (query) path += `?${new URLSearchParams(query).toString()}`;

  let url = new URL(`${getAppUrl()}/`);
  url.searchParams.set('path', path);
  return url.toString();
};

export let getOrganizationSettingsUrl = (organization: { slug: string }) =>
  `${getAppUrl()}/o/${organization.slug}/slack`;
