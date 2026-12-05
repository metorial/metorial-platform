import type {
  DelegatedOAuthConfig,
  DelegatedOAuthConnection,
  DelegatedOAuthConnectionAuthToken,
  RemoteOAuthAutoRegistration,
  RemoteOAuthConfig,
  RemoteOAuthConnection,
  RemoteOAuthConnectionAuthToken,
  RemoteOAuthConnectionProfile,
  Server,
  ServerAuthConfig,
  ServerOAuthCredentials,
  Tenant
} from '@mtsrc/mcp-runtime-db';
import { serverOAuthCredentialsPresenter } from './serverOAuthCredentials';

let presentProfile = (profile: RemoteOAuthConnectionProfile | null | undefined) =>
  profile
    ? {
        id: profile.sub,
        source: profile.source,
        email: profile.email,
        name: profile.name,
        imageUrl: profile.imageUrl,
        data: profile.rawProfile
      }
    : null;

export let serverAuthConfigPresenter = (
  serverAuthConfig: ServerAuthConfig & {
    server: Server;
    tenant: Tenant;

    credentials:
      | (ServerOAuthCredentials & {
          remoteConnection:
            | (RemoteOAuthConnection & {
                registration: RemoteOAuthAutoRegistration | null;
                config: RemoteOAuthConfig;
              })
            | null;

          delegatedConnection:
            | (DelegatedOAuthConnection & {
                config: DelegatedOAuthConfig;
              })
            | null;
        })
      | null;

    remoteOAuthConnectionAuthToken:
      | (RemoteOAuthConnectionAuthToken & {
          connectionProfile: RemoteOAuthConnectionProfile | null;
        })
      | null;

    delegatedOAuthConnectionAuthToken: DelegatedOAuthConnectionAuthToken | null;
  }
) => ({
  object: 'shuttle#server.auth_config',

  id: serverAuthConfig.id,
  type: serverAuthConfig.type,
  source: serverAuthConfig.remoteOAuthConnectionAuthToken?.source ?? 'oauth',

  authConfig: serverAuthConfig.delegatedOAuthConnectionAuthToken?.authConfigValue ?? {},

  credentials: serverAuthConfig.credentials
    ? serverOAuthCredentialsPresenter({
        ...serverAuthConfig.credentials,
        server: serverAuthConfig.server,
        tenant: serverAuthConfig.tenant
      })
    : null,

  profile: presentProfile(serverAuthConfig.remoteOAuthConnectionAuthToken?.connectionProfile),
  profileStatus: serverAuthConfig.remoteOAuthConnectionAuthToken?.connectionProfile
    ? ('resolved' as const)
    : ('unsupported' as const),

  serverId: serverAuthConfig.server.id,
  tenantId: serverAuthConfig.tenant.id,

  createdAt: serverAuthConfig.createdAt,
  updatedAt: serverAuthConfig.updatedAt
});
