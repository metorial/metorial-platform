import {
  badRequestError,
  forbiddenError,
  notFoundError,
  ServiceError
} from '@lowerdeck/error';
import { generateCode, generateCustomId } from '@lowerdeck/id';
import { Service } from '@lowerdeck/service';
import { checkEdition, isBuilt } from '@metorial/editions';
import { addMinutes, subMinutes } from 'date-fns';
import type {
  Account,
  App,
  AuthDevice,
  AuthIntent,
  AuthIntentStep,
  AuthLoginMethod,
  SsoTenant,
  SsoUserProfile,
  User
} from '@mtsrc/auth-core-db';
import { db, withTransaction } from '@mtsrc/auth-core-db';
import { sendAuthCodeEmail } from '@mtsrc/auth-core-email';
import { successfulLoginVerification } from '@mtsrc/auth-core-email';
import { getId } from '@mtsrc/auth-core-db';
import {
  doesAuthAttemptMatchClient,
  getAccountEmailAuthFlow,
  isAccountDomainConnectionAllowed
} from '@mtsrc/auth-core-module-account';
import type { Context } from '@mtsrc/auth-core-runtime';
import { parseEmail } from '@mtsrc/auth-core-identity-utils';
import { withUserPasswordLock } from '@mtsrc/auth-core-security';
import type { OAuthCredentials } from '@mtsrc/auth-core-identity-utils';
import { socials } from '@mtsrc/auth-core-identity-utils';
import { turnstileVerifier } from '@mtsrc/auth-core-security';
import { markAresUserChanged } from '@mtsrc/auth-core-module-sync';
import { accessGroupService } from '@mtsrc/auth-core-module-app';
import { auditLogService } from '@mtsrc/auth-core-module-audit';
import { authBlockService } from './authBlock';
import { deviceService } from '@mtsrc/auth-core-module-session';
import {
  registeredDomainPolicyService,
  ssoDomainPolicyService
} from '@mtsrc/auth-core-module-account';
import {
  accessBlockService,
  accountDisabledError,
  userService
} from '@mtsrc/auth-core-module-user';
import {
  isValidPassword,
  passwordPolicyMessage,
  userPasswordService
} from '@mtsrc/auth-core-module-user';
import { userTwoFactorService } from '@mtsrc/auth-core-module-user';

let sendSuccessfulLoginEmail = async (d: {
  user: User;
  method: string;
  ip: string;
  ua?: string | null;
  createdAt?: Date;
}) => {
  await successfulLoginVerification.send({
    data: {
      user: d.user,
      method: d.method,
      ip: d.ip,
      ua: d.ua,
      createdAt: d.createdAt ?? new Date()
    },
    to: [d.user.email]
  });
};

let resolveAuthIntentLoginMethod = async (authIntent: AuthIntent) => {
  if (authIntent.type == 'email_code') return 'Email Code';
  if (authIntent.type == 'password') return 'Password';

  if (authIntent.userIdentityOid) {
    let identity = await db.userIdentity.findUnique({
      where: { oid: authIntent.userIdentityOid },
      include: { provider: true }
    });

    if (identity?.provider.name) return identity.provider.name;
  }

  return 'Social Login';
};

let emailCodesEnabled = () => checkEdition('cloud');

class AuthServiceImpl {
  async ensureEmailAuthEnabled(d: {
    app?: App;
    appOid?: bigint;
    account?: Account | null;
    accountOid?: bigint | null;
  }) {
    let app = d.app;

    if (!app) {
      if (!d.appOid) throw new Error('Must provide app or appOid');

      let r = await db.app.findUnique({
        where: { oid: d.appOid }
      });
      if (r) app = r;
    }

    if (!app) throw new ServiceError(notFoundError('app'));

    if (app.disableEmailAuth) {
      throw new ServiceError(
        forbiddenError({ message: 'Email authentication is disabled for this app' })
      );
    }

    let account = d.account;
    if (!account && d.accountOid) {
      account = await db.account.findUnique({ where: { oid: d.accountOid } });
    }
    if (d.accountOid && !account) {
      throw new ServiceError(forbiddenError({ message: 'Invalid account' }));
    }
    if (account && account.status != 'active') {
      throw new ServiceError(
        forbiddenError({ message: 'Email authentication is unavailable for this account' })
      );
    }

    return app;
  }

  async resolveAccountForEmail(d: {
    app: App;
    account?: Account | null;
    email: string;
    resolveLinkedUser?: boolean;
  }) {
    let { email, domain } = parseEmail(d.email);
    let accountDomain = await db.accountDomain.findUnique({
      where: { appOid_domain: { appOid: d.app.oid, domain } },
      include: {
        account: true,
        allowedTenants: true,
        allowedConnections: true
      }
    });

    if (d.account && accountDomain && accountDomain.accountOid != d.account.oid) {
      throw new ServiceError(
        forbiddenError({ message: 'Email domain does not belong to this account' })
      );
    }

    let linkedUser =
      d.resolveLinkedUser !== false && !d.account && !accountDomain
        ? await db.user.findFirst({
            where: {
              appOid: d.app.oid,
              OR: [
                { email },
                {
                  userEmails: {
                    some: {
                      email,
                      verifiedAt: { not: null }
                    }
                  }
                }
              ],
              account: { status: 'active' }
            },
            include: { account: true }
          })
        : null;
    let account = d.account ?? accountDomain?.account ?? linkedUser?.account ?? null;
    if (account && (account.appOid != d.app.oid || account.status != 'active')) {
      throw new ServiceError(forbiddenError({ message: 'Invalid account' }));
    }

    return { account, accountDomain };
  }

  async getSsoConnections(d: {
    app: App;
    account?: Account | null;
    email?: string;
    includeHidden?: boolean;
    resolveLinkedUser?: boolean;
  }) {
    let resolved = d.email
      ? await this.resolveAccountForEmail({
          app: d.app,
          account: d.account,
          email: d.email,
          resolveLinkedUser: d.resolveLinkedUser
        })
      : { account: d.account ?? null, accountDomain: null };
    let account = resolved.account;

    let connections = await db.ssoConnection.findMany({
      where: {
        status: 'active',
        tenant: {
          status: 'completed',
          ...(d.includeHidden ? {} : { hideInUI: false }),
          appOid: d.app.oid,
          OR: [{ importedDelegationOid: null }, { importedDelegation: { status: 'active' } }],
          ...(account
            ? { enrollment: 'account', accountOid: account.oid }
            : { enrollment: 'app' })
        }
      },
      include: { tenant: true },
      orderBy: [{ tenantOid: 'asc' }, { oid: 'asc' }]
    });

    if (
      resolved.accountDomain &&
      (resolved.accountDomain.allowedTenants.length > 0 ||
        resolved.accountDomain.allowedConnections.length > 0)
    ) {
      let allowedTenantOids = resolved.accountDomain.allowedTenants.map(
        item => item.tenantOid
      );
      let allowedConnectionOids = resolved.accountDomain.allowedConnections.map(
        item => item.connectionOid
      );
      connections = connections.filter(connection =>
        isAccountDomainConnectionAllowed({
          tenantOid: connection.tenantOid,
          connectionOid: connection.oid,
          allowedTenantOids,
          allowedConnectionOids
        })
      );
    }

    return { account, accountDomain: resolved.accountDomain, connections };
  }

  async resolveSsoConnection(d: {
    app: App;
    account?: Account | null;
    tenantId: string;
    connectionId?: string;
    email?: string;
  }) {
    let { account, connections } = await this.getSsoConnections({
      ...d,
      includeHidden: true
    });
    let eligible = connections.filter(connection => connection.tenant.id == d.tenantId);
    let tenant = eligible[0]?.tenant;
    if (!tenant) {
      throw new ServiceError(
        badRequestError({ message: 'SSO tenant is not available for this client' })
      );
    }
    let connection = d.connectionId
      ? eligible.find(connection => connection.id == d.connectionId)
      : eligible.length == 1
        ? eligible[0]
        : null;
    if (d.connectionId && !connection) {
      throw new ServiceError(
        badRequestError({ message: 'SSO connection is not available for this client' })
      );
    }
    return { account, tenant, connection };
  }

  async getAuthOptions(d: { app: App; account?: Account | null }) {
    let options: (
      | { type: 'email' }
      | { type: 'oauth'; provider: 'github' | 'google' }
      | {
          type: 'sso';
          tenantId: string;
          tenantName: string;
          connectionId: string;
          connectionName: string;
        }
    )[] = [];

    if (!d.app.disableEmailAuth) {
      options.push({ type: 'email' });
    }

    let oauthProviders = await db.appOAuthProvider.findMany({
      where: {
        appOid: d.app.oid,
        enabled: true
      }
    });

    if (!d.account || d.account.allowSocialLogin) {
      for (let provider of oauthProviders) {
        options.push({ type: 'oauth', provider: provider.provider });
      }
    }

    let { connections } = await this.getSsoConnections(d);
    for (let connection of connections.reverse()) {
      options.unshift({
        type: 'sso',
        tenantId: connection.tenant.id,
        tenantName: connection.tenant.name,
        connectionId: connection.id,
        connectionName: connection.name
      });
    }

    return { options };
  }

  async getUserAuthOptions(d: { app: App; account?: Account | null; email: string }) {
    let fallback = async () => ({
      ...(await this.getAuthOptions({ app: d.app, account: d.account })),
      account: d.account ?? null
    });

    try {
      parseEmail(d.email);
    } catch {
      return await fallback();
    }

    let resolved: Awaited<ReturnType<typeof this.getSsoConnections>>;
    try {
      resolved = await this.getSsoConnections({
        app: d.app,
        account: d.account,
        email: d.email,
        includeHidden: false,
        resolveLinkedUser: false
      });
    } catch (error) {
      if (error instanceof ServiceError) return await fallback();
      throw error;
    }

    let { account, accountDomain, connections } = resolved;
    if (!accountDomain || connections.length === 0) return await fallback();
    let user = await userService.findByEmailSafe({ email: d.email, app: d.app });

    let options: (
      | { type: 'email' }
      | {
          type: 'sso';
          tenantId: string;
          tenantName: string;
          connectionId: string;
          connectionName: string;
        }
    )[] = connections.map(connection => ({
      type: 'sso' as const,
      tenantId: connection.tenant.id,
      tenantName: connection.tenant.name,
      connectionId: connection.id,
      connectionName: connection.name
    }));

    // A signup method of `unknown` belongs to a user an external writer created who has
    // never logged in here, and it reads like no user at all: the domain decides, so the
    // options stay limited to its SSO connections.
    if (
      !d.app.disableEmailAuth &&
      user?.status === 'active' &&
      user.signupMethod === 'email' &&
      account?.allowEmailLogin !== false
    ) {
      options.unshift({ type: 'email' });
    }

    return { options, account };
  }

  async authWithEmail(d: {
    email: string;
    context: Context;
    redirectUrl: string;
    device: AuthDevice;
    captchaToken?: string;
    app: App;
    account?: Account | null;
  }) {
    if (d.captchaToken && !(await turnstileVerifier.verify({ token: d.captchaToken }))) {
      throw new ServiceError(forbiddenError({ message: 'Invalid captcha token' }));
    }

    let { email } = parseEmail(d.email);
    let { account, accountDomain, connections } = await this.getSsoConnections({
      app: d.app,
      account: d.account,
      email,
      includeHidden: true
    });
    let user = await userService.findByEmailSafe({ email, app: d.app });
    if (user) await accessBlockService.assertUserAllowed({ user, email });
    if (!user) {
      await registeredDomainPolicyService.assertSignupAllowed({
        app: d.app,
        email,
        context: d.context
      });
    }
    let canUseEmail =
      !d.app.disableEmailAuth &&
      user?.status === 'active' &&
      user.signupMethod === 'email' &&
      (!accountDomain || account?.allowEmailLogin !== false);
    let accountEmailAuthFlow = getAccountEmailAuthFlow(!!account, connections.length);
    if (!canUseEmail && accountEmailAuthFlow == 'sso_redirect') {
      return {
        type: 'hook' as const,
        authType: 'sso' as const,
        email,
        account,
        ssoTenant: connections[0]!.tenant,
        ssoConnection: connections[0]!
      };
    }

    if (!canUseEmail && accountEmailAuthFlow == 'sso_selection') {
      return {
        type: 'selection' as const,
        account,
        email,
        options: connections.map(connection => ({
          type: 'sso' as const,
          tenantId: connection.tenant.id,
          tenantName: connection.tenant.name,
          connectionId: connection.id,
          connectionName: connection.name
        }))
      };
    }

    await this.ensureEmailAuthEnabled({ app: d.app, account });

    await authBlockService.registerBlock({ email, context: d.context });

    auditLogService.log({
      appOid: d.app.oid,
      type: 'login.email',
      ip: d.context.ip,
      ua: d.context.ua,
      metadata: { email, accountId: account?.id ?? null }
    });

    let usePassword =
      !!user &&
      !!(await db.userPassword.findUnique({ where: { userOid: user.oid } })) &&
      (await userPasswordService.canManagePassword(user));

    let isSignup = !usePassword && !emailCodesEnabled() && !user;

    return await withTransaction(async tdb => {
      if (user) {
        let isLoggedIn = await deviceService.checkIfUserIsLoggedIn({
          user,
          device: d.device
        });

        if (isLoggedIn) {
          return {
            type: 'auth_attempt' as const,
            authAttempt: await this.createAuthAttempt({
              user,
              device: d.device,
              loginMethod: 'email',
              redirectUrl: d.redirectUrl,
              account
            })
          };
        }
      }

      if (!usePassword && !emailCodesEnabled() && user) {
        throw new ServiceError(
          forbiddenError({
            message:
              'No password is set for this account. Please ask your administrator to set one.'
          })
        );
      }

      let authIntent = await tdb.authIntent.create({
        data: {
          ...getId('authIntent'),
          clientSecret: generateCustomId('ait_sec_'),

          type: usePassword || isSignup ? 'password' : 'email_code',

          redirectUrl: d.redirectUrl,

          identifier: email,
          identifierType: 'email',

          userOid: user?.oid ?? null,
          deviceOid: d.device.oid,
          appOid: d.app.oid,
          accountOid: account?.oid ?? null,

          verifiedAt: isSignup ? new Date() : null,
          expiresAt: addMinutes(new Date(), 30),

          ip: d.context.ip,
          ua: d.context.ua
        }
      });

      if (!isSignup) {
        await this.createAuthIntentStep({
          type: usePassword ? 'password' : 'email_code',
          email,
          authIntent,
          index: 0
        });
      }

      return {
        type: 'auth_intent' as const,
        authIntent
      };
    });
  }

  async getSocialProviderAuthUrl(d: {
    provider: 'github' | 'google';
    state: string;
    app: App;
  }) {
    let oauthProvider = await db.appOAuthProvider.findFirst({
      where: {
        appOid: d.app.oid,
        provider: d.provider,
        enabled: true
      }
    });

    if (!oauthProvider) {
      throw new ServiceError(
        badRequestError({ message: `${d.provider} OAuth is not configured for this app` })
      );
    }

    let credentials: OAuthCredentials = {
      clientId: oauthProvider.clientId,
      clientSecret: oauthProvider.clientSecret,
      redirectUri: oauthProvider.redirectUri
    };

    return socials[d.provider].getAuthUrl(d.state, credentials);
  }

  async authWithSocialProviderToken(d: {
    code: string;
    provider: 'github' | 'google';
    context: Context;
    redirectUrl: string;
    device: AuthDevice;
    app: App;
    account?: Account | null;
  }) {
    if (d.account && (!d.account.allowSocialLogin || d.account.status != 'active')) {
      return {
        type: 'social_disabled' as const,
        account: d.account,
        email: null
      };
    }

    let oauthProvider = await db.appOAuthProvider.findFirst({
      where: {
        appOid: d.app.oid,
        provider: d.provider,
        enabled: true
      }
    });

    if (!oauthProvider) {
      throw new ServiceError(
        badRequestError({ message: `${d.provider} OAuth is not configured for this app` })
      );
    }

    let credentials: OAuthCredentials = {
      clientId: oauthProvider.clientId,
      clientSecret: oauthProvider.clientSecret,
      redirectUri: oauthProvider.redirectUri
    };

    let socialRes = await socials[d.provider].exchangeCodeForData(d.code, credentials);

    if (!socialRes.email) {
      throw new ServiceError(
        badRequestError({ message: 'Social provider did not return email address' })
      );
    }

    let { account, accountDomain, connections } = await this.getSsoConnections({
      app: d.app,
      account: d.account,
      email: socialRes.email,
      includeHidden: true
    });
    if (
      account &&
      (!account.allowSocialLogin || (accountDomain != null && connections.length > 0))
    ) {
      return {
        type: 'social_disabled' as const,
        account,
        email: socialRes.email
      };
    }

    auditLogService.log({
      appOid: d.app.oid,
      type: 'login.oauth',
      ip: d.context.ip,
      ua: d.context.ua,
      metadata: { provider: d.provider, accountId: account?.id ?? null }
    });

    let identityProvider = await db.userIdentityProvider.findFirst({
      where: { oauthProviderOid: oauthProvider.oid }
    });
    if (!identityProvider) {
      identityProvider = await db.userIdentityProvider.create({
        data: {
          ...getId('userIdentityProvider'),
          oauthProviderOid: oauthProvider.oid,
          name: d.provider.charAt(0).toUpperCase() + d.provider.slice(1)
        }
      });
    }

    let userIdentity = await db.userIdentity.findFirst({
      where: {
        providerOid: identityProvider.oid,
        uid: socialRes.id
      }
    });

    if (!userIdentity) {
      let name = socialRes.name || socialRes.email.split('@')[0]!;
      let nameParts = name.split(' ');
      let firstName = nameParts[0]!;
      let lastName = nameParts.slice(1).join(' ');

      userIdentity = await db.userIdentity.create({
        data: {
          ...getId('userIdentity'),
          uid: socialRes.id,
          email: socialRes.email,
          firstName,
          lastName,
          name,
          photoUrl: socialRes.photoUrl ?? null,
          providerOid: identityProvider.oid,
          userOid: null
        }
      });
    } else {
      let name = socialRes.name || socialRes.email.split('@')[0]!;
      let nameParts = name.split(' ');
      userIdentity = await db.userIdentity.update({
        where: { oid: userIdentity.oid },
        data: {
          email: socialRes.email,
          name,
          firstName: nameParts[0]!,
          lastName: nameParts.slice(1).join(' '),
          photoUrl: socialRes.photoUrl ?? null
        }
      });
    }

    let matchedUser = userIdentity.userOid
      ? null
      : await userService.findByEmailSafe({
          email: socialRes.email,
          app: d.app
        });

    if (!userIdentity.userOid && socialRes.emailVerified === true && matchedUser) {
      userIdentity = await db.userIdentity.update({
        where: { oid: userIdentity.oid },
        data: { userOid: matchedUser.oid }
      });
    }

    let requiresEmailVerification = !userIdentity.userOid && socialRes.emailVerified !== true;
    if (requiresEmailVerification && !emailCodesEnabled()) {
      throw new ServiceError(
        forbiddenError({
          message: 'The email address of this social account is not verified.'
        })
      );
    }

    let user = userIdentity.userOid
      ? await db.user.findUnique({ where: { oid: userIdentity.userOid } })
      : null;
    let existingUser = user ?? matchedUser;
    if (existingUser) {
      await accessBlockService.assertUserAllowed({
        user: existingUser,
        email: socialRes.email
      });
    } else if (
      !requiresEmailVerification &&
      (await accessBlockService.isEmailBlocked({
        email: socialRes.email,
        appOid: d.app.oid
      }))
    ) {
      throw accountDisabledError();
    }

    if (user) {
      user = await userService.linkToAccount({ user });
      await markAresUserChanged({ userId: user.id });
    }

    if (
      user &&
      (await deviceService.checkIfUserIsLoggedIn({
        user,
        device: d.device
      }))
    ) {
      return {
        type: 'auth_attempt' as const,
        authAttempt: await this.createAuthAttempt({
          user,
          device: d.device,
          loginMethod: 'oauth',
          redirectUrl: d.redirectUrl,
          account
        })
      };
    }

    if (!user && !matchedUser) {
      await registeredDomainPolicyService.assertSignupAllowed({
        app: d.app,
        email: socialRes.email,
        context: d.context
      });
    }

    if (requiresEmailVerification) {
      await authBlockService.registerBlock({ email: socialRes.email, context: d.context });
    }

    let authIntent = await db.authIntent.create({
      data: {
        ...getId('authIntent'),
        clientSecret: generateCustomId('ait_sec_'),

        type: 'oauth',
        userIdentityOid: userIdentity.oid,
        userOid: user?.oid ?? matchedUser?.oid ?? null,
        deviceOid: d.device.oid,
        appOid: d.app.oid,
        accountOid: account?.oid ?? null,

        redirectUrl: d.redirectUrl,

        identifier: socialRes.email,
        identifierType: 'email',

        ip: d.context.ip,
        ua: d.context.ua,

        verifiedAt: requiresEmailVerification ? null : new Date(),
        captchaVerifiedAt: new Date(),
        expiresAt: addMinutes(new Date(), 30)
      }
    });

    if (requiresEmailVerification) {
      await this.createAuthIntentStep({
        type: 'email_code',
        email: socialRes.email,
        authIntent,
        index: 0
      });
    }

    return {
      type: 'auth_intent' as const,
      authIntent
    };
  }

  async authWithSso(d: {
    ssoUser: { email: string; firstName: string; lastName: string };
    ssoConnectionId: string;
    ssoUid: string;
    ssoTenant: SsoTenant;
    ssoUserProfile: SsoUserProfile;
    context: Context;
    redirectUrl: string;
    device: AuthDevice;
    app: App;
    account?: Account | null;
  }) {
    if (
      d.ssoTenant.appOid != d.app.oid ||
      (d.ssoTenant.enrollment == 'account' &&
        (!d.account || d.ssoTenant.accountOid != d.account.oid))
    ) {
      throw new ServiceError(
        forbiddenError({ message: 'SSO tenant is not available for this account' })
      );
    }

    await ssoDomainPolicyService.assertEmailAllowed({
      tenant: d.ssoTenant,
      connection: { oid: d.ssoUserProfile.connectionOid, id: d.ssoConnectionId },
      account: d.account,
      email: d.ssoUser.email,
      context: d.context
    });

    await accessBlockService.assertEmailNotBlocked({
      email: d.ssoUser.email,
      appOid: d.app.oid
    });

    let identityProvider = await db.userIdentityProvider.findFirst({
      where: { ssoTenantOid: d.ssoTenant.oid }
    });
    if (!identityProvider) {
      identityProvider = await db.userIdentityProvider.create({
        data: {
          ...getId('userIdentityProvider'),
          ssoTenantOid: d.ssoTenant.oid,
          name: d.ssoTenant.name
        }
      });
    }

    let userIdentity = await db.userIdentity.findFirst({
      where: {
        providerOid: identityProvider.oid,
        uid: d.ssoUid
      }
    });

    if (userIdentity) {
      userIdentity = await db.userIdentity.update({
        where: { oid: userIdentity.oid },
        data: {
          email: d.ssoUser.email,
          firstName: d.ssoUser.firstName,
          lastName: d.ssoUser.lastName,
          name: `${d.ssoUser.firstName} ${d.ssoUser.lastName}`.trim(),
          ssoUserProfileOid: d.ssoUserProfile.oid
        }
      });
    } else {
      userIdentity = await db.userIdentity.create({
        data: {
          ...getId('userIdentity'),
          uid: d.ssoUid,
          email: d.ssoUser.email,
          firstName: d.ssoUser.firstName,
          lastName: d.ssoUser.lastName,
          name: `${d.ssoUser.firstName} ${d.ssoUser.lastName}`.trim(),
          photoUrl: null,
          providerOid: identityProvider.oid,
          ssoUserProfileOid: d.ssoUserProfile.oid,
          userOid: null
        }
      });
    }

    if (!userIdentity.userOid) {
      await registeredDomainPolicyService.assertSignupAllowed({
        app: d.app,
        email: d.ssoUser.email,
        context: d.context
      });

      let { user } = await userService.resolveOrCreateUser({
        email: d.ssoUser.email,
        firstName: d.ssoUser.firstName,
        lastName: d.ssoUser.lastName,
        acceptedTerms: true,
        type: 'standard_user',
        signupMethod: 'sso',
        context: d.context,
        app: d.app
      });

      userIdentity = await db.userIdentity.update({
        where: { oid: userIdentity.oid },
        data: { userOid: user.oid }
      });
    }

    let user = await db.user.findUnique({ where: { oid: userIdentity.userOid! } });
    if (!user) throw new Error('User not found after SSO identity linking');
    await accessBlockService.assertUserAllowed({ user, email: d.ssoUser.email });
    user = await userService.linkToAccount({ user });
    await markAresUserChanged({ userId: user.id });

    auditLogService.log({
      appOid: d.app.oid,
      type: 'login.sso',
      userOid: user.oid,
      ip: d.context.ip,
      ua: d.context.ua,
      metadata: {
        accountId: d.account?.id ?? null,
        ssoTenantId: d.ssoTenant.id,
        ssoConnectionId: d.ssoConnectionId
      }
    });

    await sendSuccessfulLoginEmail({
      user,
      method: `SSO (${d.ssoTenant.name})`,
      ip: d.context.ip,
      ua: d.context.ua
    });

    return await this.createAuthAttempt({
      user,
      device: d.device,
      loginMethod: 'sso',
      redirectUrl: d.redirectUrl,
      account: d.account
    });
  }

  async createAuthIntentStep(i: {
    type: 'email_code' | 'password';
    email: string;
    authIntent: AuthIntent;
    index: number;
  }) {
    if (i.type == 'email_code' && !emailCodesEnabled()) {
      throw new ServiceError(forbiddenError({ message: 'Email codes are not available.' }));
    }

    await this.ensureEmailAuthEnabled({
      appOid: i.authIntent.appOid,
      accountOid: i.authIntent.accountOid
    });

    return await withTransaction(async tdb => {
      let step = await tdb.authIntentStep.create({
        data: {
          ...getId('authIntentStep'),
          authIntentOid: i.authIntent.oid,
          type: i.type,
          index: i.index,
          email: i.email
        }
      });

      if (i.type == 'email_code') {
        await this.createAuthIntentCode({ step, appOid: i.authIntent.appOid });
      }

      return step;
    });
  }

  async createAuthIntentCode(d: { step: AuthIntentStep; appOid: bigint }) {
    if (!d.step.email) throw new Error('Invalid step for code sending');

    let isBlocked = await accessBlockService.isEmailBlocked({
      email: d.step.email,
      appOid: d.appOid
    });

    return await withTransaction(async tdb => {
      let code = await tdb.authIntentCode.create({
        data: {
          ...getId('authIntentCode'),
          authIntentOid: d.step.authIntentOid,
          stepOid: d.step.oid,
          email: d.step.email!,
          code:
            !isBuilt() &&
            (process.env.NODE_ENV == 'development' ||
              process.env.METORIAL_ENV == 'development')
              ? '111111'
              : generateCode(6)
        }
      });

      if (!isBlocked) {
        await sendAuthCodeEmail.send({
          to: [d.step.email!],
          data: { code: code.code }
        });
      }

      return code;
    });
  }

  async getAuthIntent(d: { authIntentId: string; clientSecret: string }) {
    let authIntent = await db.authIntent.findUnique({
      where: {
        id: d.authIntentId,
        clientSecret: d.clientSecret,
        expiresAt: { gt: new Date() },
        consumedAt: null
      },
      include: {
        steps: { include: { codes: true } },
        userIdentity: true
      }
    });
    if (!authIntent) throw new ServiceError(notFoundError('auth_intent', d.authIntentId));
    if (authIntent.accountOid) {
      let account = await db.account.findUnique({ where: { oid: authIntent.accountOid } });
      if (!account || account.status != 'active' || account.appOid != authIntent.appOid) {
        throw new ServiceError(notFoundError('auth_intent', d.authIntentId));
      }
    }

    return authIntent;
  }

  async resendAuthIntentCode(d: { authIntent: AuthIntent; step: AuthIntentStep }) {
    if (!emailCodesEnabled()) {
      throw new ServiceError(forbiddenError({ message: 'Email codes are not available.' }));
    }

    if (
      d.step.type != 'email_code' ||
      d.step.verifiedAt ||
      d.authIntent.verifiedAt ||
      d.authIntent.consumedAt ||
      d.authIntent.expiresAt <= new Date()
    ) {
      throw new ServiceError(forbiddenError({ message: 'Invalid authentication step.' }));
    }

    await this.ensureEmailAuthEnabled({
      appOid: d.authIntent.appOid,
      accountOid: d.authIntent.accountOid
    });

    let codes = await db.authIntentCode.findMany({
      where: { authIntentOid: d.authIntent.oid },
      orderBy: { createdAt: 'desc' }
    });
    if (codes.length >= 10)
      throw new ServiceError(
        forbiddenError({
          message:
            'You have reached the maximum number of code requests. Please try again later.'
        })
      );

    let last = codes[0];
    if (last && Date.now() - last.createdAt.getTime() < 30 * 1000)
      throw new ServiceError(
        forbiddenError({
          message: 'Please wait a moment before requesting a new code.'
        })
      );

    await this.createAuthIntentCode({ step: d.step, appOid: d.authIntent.appOid });
  }

  async requestAuthIntentEmailCode(d: { authIntent: AuthIntent; step: AuthIntentStep }) {
    if (!emailCodesEnabled()) {
      throw new ServiceError(forbiddenError({ message: 'Email codes are not available.' }));
    }

    if (!d.authIntent.userOid)
      throw new ServiceError(forbiddenError({ message: 'Invalid authentication step.' }));

    let user = await db.user.findUnique({ where: { oid: d.authIntent.userOid } });
    if (!user) throw new ServiceError(notFoundError('user'));

    return withUserPasswordLock(user.id, async () => {
      let intent = await this.getAuthIntent({
        authIntentId: d.authIntent.id,
        clientSecret: d.authIntent.clientSecret
      });
      let step = intent.steps.find(step => step.id == d.step.id);
      if (!step || step.verifiedAt || intent.verifiedAt) {
        throw new ServiceError(forbiddenError({ message: 'Invalid authentication step.' }));
      }
      if (step.type == 'email_code') return;
      if (step.type != 'password' || !(await userPasswordService.canManagePassword(user))) {
        throw new ServiceError(
          forbiddenError({ message: 'Email login is unavailable for this account.' })
        );
      }

      await this.ensureEmailAuthEnabled({
        appOid: intent.appOid,
        accountOid: intent.accountOid
      });
      await withTransaction(async tdb => {
        let switched = await tdb.authIntentStep.update({
          where: { oid: step.oid },
          data: { type: 'email_code' }
        });
        await tdb.authIntent.update({
          where: { oid: intent.oid },
          data: { type: 'email_code' }
        });
        await this.createAuthIntentCode({ step: switched, appOid: intent.appOid });
      });
    });
  }

  async verifyAuthIntentStep(d: {
    step: AuthIntentStep;
    input: { type: 'email_code'; code: string } | { type: 'password'; password: string };
  }) {
    if (d.input.type == 'password') {
      let intent = await db.authIntent.findUnique({ where: { oid: d.step.authIntentOid } });
      if (!intent) throw new ServiceError(notFoundError('auth_intent'));

      return userPasswordService.verify({
        authIntentId: intent.id,
        stepId: d.step.id,
        password: d.input.password
      });
    }

    if (!emailCodesEnabled()) {
      throw new ServiceError(forbiddenError({ message: 'Email codes are not available.' }));
    }

    let authIntent = await db.authIntent.findUnique({
      where: { oid: d.step.authIntentOid }
    });
    if (!authIntent) throw new ServiceError(notFoundError('auth_intent'));
    if (authIntent.consumedAt || authIntent.expiresAt <= new Date() || d.step.verifiedAt) {
      throw new ServiceError(forbiddenError({ message: 'Invalid authentication step.' }));
    }

    await this.ensureEmailAuthEnabled({
      appOid: authIntent.appOid,
      accountOid: authIntent.accountOid
    });

    if (d.step.type != 'email_code' || d.input.type != 'email_code') {
      throw new ServiceError(forbiddenError({ message: 'Invalid step type' }));
    }

    let isCurrentStep =
      (await db.authIntentStep.count({
        where: {
          authIntentOid: d.step.authIntentOid,
          index: { lt: d.step.index },
          verifiedAt: null
        }
      })) == 0;
    if (!isCurrentStep) {
      throw new ServiceError(
        forbiddenError({ message: 'Must complete previous steps first' })
      );
    }

    let code = await db.authIntentCode.findFirst({
      where: {
        stepOid: d.step.oid,
        code: d.input.code
      }
    });
    let success =
      !!code &&
      !(await accessBlockService.isEmailBlocked({
        email: d.step.email ?? authIntent.identifier,
        appOid: authIntent.appOid
      }));

    await db.authIntentVerificationAttempt.create({
      data: {
        ...getId('authIntentVerificationAttempt'),
        authIntentOid: d.step.authIntentOid,
        stepId: d.step.id,
        status: success ? 'success' : 'failure'
      }
    });

    let failedAttempts = await db.authIntentVerificationAttempt.count({
      where: { authIntentOid: d.step.authIntentOid, status: 'failure' }
    });
    if (failedAttempts > 15) {
      throw new ServiceError(
        forbiddenError({
          message: 'You have entered the wrong code too many times. Please try again later.'
        })
      );
    }

    if (success) {
      await db.authIntentStep.update({
        where: { oid: d.step.oid },
        data: { verifiedAt: new Date() }
      });

      await withTransaction(() => userTwoFactorService.afterPrimary(authIntent));
      let unverifiedSteps = await db.authIntentStep.count({
        where: {
          authIntentOid: d.step.authIntentOid,
          verifiedAt: null
        }
      });
      if (unverifiedSteps == 0) {
        await db.authIntent.update({
          where: { oid: d.step.authIntentOid },
          data: { verifiedAt: new Date(), expiresAt: addMinutes(new Date(), 30) }
        });
      }
    } else {
      throw new ServiceError(
        badRequestError({
          message:
            'The code you entered is incorrect. Please enter the code from the email we sent you.'
        })
      );
    }
  }

  async verifyCaptcha(d: { token: string; authIntent: AuthIntent }) {
    if (!turnstileVerifier.enabled) return;

    if (!(await turnstileVerifier.verify({ token: d.token }))) {
      throw new ServiceError(forbiddenError({ message: 'Invalid captcha token' }));
    }

    await db.authIntent.update({
      where: { oid: d.authIntent.oid },
      data: { captchaVerifiedAt: new Date() }
    });
  }

  async createUserForAuthIntent(d: {
    authIntent: AuthIntent;
    input: {
      firstName: string;
      lastName: string;
      acceptedTerms: boolean;
      password?: string;
    };
    app: App;
  }) {
    let account = d.authIntent.accountOid
      ? await db.account.findUnique({ where: { oid: d.authIntent.accountOid } })
      : null;
    if (d.authIntent.accountOid && (!account || account.status != 'active')) {
      throw new ServiceError(forbiddenError({ message: 'Invalid account' }));
    }

    if (d.authIntent.type == 'email_code' || d.authIntent.type == 'password') {
      await this.ensureEmailAuthEnabled({
        app: d.app,
        account
      });
    }

    let isPasswordSignup =
      d.authIntent.type == 'password' && !emailCodesEnabled() && !d.authIntent.userOid;

    if (
      (d.authIntent.type == 'password' && !isPasswordSignup) ||
      !d.authIntent.verifiedAt ||
      d.authIntent.userOid
    ) {
      throw new ServiceError(forbiddenError({ message: 'Invalid auth intent state' }));
    }

    if (isPasswordSignup) {
      if (!d.input.password || !isValidPassword(d.input.password)) {
        throw new ServiceError(badRequestError({ message: passwordPolicyMessage }));
      }

      if (await userService.findByEmailSafe({ email: d.authIntent.identifier, app: d.app })) {
        throw new ServiceError(
          forbiddenError({ message: 'An account with this email already exists.' })
        );
      }
    }

    if (!d.input.acceptedTerms) {
      throw new ServiceError(
        forbiddenError({
          message: 'You must accept the terms of service to continue'
        })
      );
    }

    if (!d.authIntent.identifier) {
      throw new ServiceError(
        badRequestError({
          message: 'Cannot create user without email identifier'
        })
      );
    }

    let context = { ip: d.authIntent.ip, ua: d.authIntent.ua ?? '' };

    await accessBlockService.assertEmailNotBlocked({
      email: d.authIntent.identifier,
      appOid: d.app.oid
    });

    await registeredDomainPolicyService.assertSignupAllowed({
      app: d.app,
      email: d.authIntent.identifier,
      context
    });

    // Resolved ahead of the transaction below so that losing the create race
    // can be recovered from -- see userService.resolveOrCreateUser.
    let { user, created } = await userService.resolveOrCreateUser({
      email: d.authIntent.identifier,
      firstName: d.input.firstName,
      lastName: d.input.lastName,
      acceptedTerms: d.input.acceptedTerms,
      type: 'standard_user',
      signupMethod: d.authIntent.type == 'oauth' ? 'oauth' : 'email',
      context,
      app: d.app
    });

    if (isPasswordSignup) {
      if (!created) {
        throw new ServiceError(
          forbiddenError({ message: 'An account with this email already exists.' })
        );
      }

      await userPasswordService.set({
        appId: d.app.id,
        userId: user.id,
        password: d.input.password!,
        context
      });
    }

    return await withTransaction(async tdb => {
      if (!created) {
        user = await userService.linkToAccount({ user });
        user = await userService.updateUser({
          user,
          input: {
            firstName: d.input.firstName,
            lastName: d.input.lastName
          },
          context
        });
      }

      let credential = isPasswordSignup
        ? await tdb.userPassword.findUnique({ where: { userOid: user.oid } })
        : null;

      await tdb.authIntent.update({
        where: { oid: d.authIntent.oid },
        data: { userOid: user.oid, passwordVersion: credential?.version ?? undefined }
      });

      return user;
    });
  }

  async createAuthAttempt(d: {
    user: User;
    device: AuthDevice;
    authIntent?: AuthIntent;
    loginMethod: AuthLoginMethod;
    redirectUrl: string;
    account?: Account | null;
  }) {
    await accessBlockService.assertUserAllowed({ user: d.user });

    let user = await userService.linkToAccount({ user: d.user });
    let hasAccess = await accessGroupService.checkAppAccess({
      user,
      appOid: user.appOid
    });
    if (!hasAccess) {
      throw new ServiceError(
        forbiddenError({ message: 'You do not have access to this application' })
      );
    }

    return withTransaction(async tdb => {
      return await tdb.authAttempt.create({
        data: {
          ...getId('authAttempt'),
          clientSecret: generateCustomId('aat_sec_'),

          status: 'pending',
          loginMethod: d.loginMethod,

          userOid: user.oid,
          deviceOid: d.device.oid,
          appOid: user.appOid,
          accountOid: d.account?.oid ?? d.authIntent?.accountOid ?? user.accountOid,

          redirectUrl: d.redirectUrl,
          authIntentOid: d.authIntent?.oid ?? null,

          ip: d.device.ip,
          ua: d.device.ua ?? ''
        }
      });
    });
  }

  async completeAuthIntent(d: { authIntent: AuthIntent; app: App }) {
    if (d.authIntent.type == 'email_code' || d.authIntent.type == 'password') {
      await this.ensureEmailAuthEnabled({
        app: d.app,
        accountOid: d.authIntent.accountOid
      });
    }

    if (
      (turnstileVerifier.enabled && !d.authIntent.captchaVerifiedAt) ||
      !d.authIntent.verifiedAt ||
      !d.authIntent.userOid ||
      d.authIntent.consumedAt ||
      d.authIntent.expiresAt <= new Date()
    ) {
      throw new ServiceError(forbiddenError({ message: 'Invalid auth intent state' }));
    }

    let [user, device] = await Promise.all([
      db.user.findUnique({ where: { oid: d.authIntent.userOid } }),
      db.authDevice.findUnique({ where: { oid: d.authIntent.deviceOid } })
    ]);
    if (!user || !device) throw new Error('WTF - Invalid auth intent state');
    if (
      d.authIntent.type == 'password' &&
      !(await userPasswordService.canManagePassword(user))
    ) {
      throw new ServiceError(
        forbiddenError({ message: 'Password login is unavailable for this account.' })
      );
    }
    let account = d.authIntent.accountOid
      ? await db.account.findUnique({ where: { oid: d.authIntent.accountOid } })
      : null;
    if (d.authIntent.accountOid && (!account || account.status != 'active')) {
      throw new ServiceError(forbiddenError({ message: 'Invalid account' }));
    }

    let attempt = await withTransaction(async tdb => {
      await userTwoFactorService.assertVerified({
        userOid: user.oid,
        authIntentOid: d.authIntent.oid,
        loginMethod:
          d.authIntent.type === 'oauth'
            ? 'oauth'
            : d.authIntent.type === 'password'
              ? 'password'
              : 'email'
      });
      if (d.authIntent.type == 'password') {
        await userPasswordService.assertVerifiedPassword({
          userOid: user.oid,
          authIntentOid: d.authIntent.oid
        });
      }

      if (d.authIntent.userIdentityOid) {
        let identity = await tdb.userIdentity.findUnique({
          where: { oid: d.authIntent.userIdentityOid }
        });
        if (!identity || (identity.userOid && identity.userOid != user.oid)) {
          throw new ServiceError(forbiddenError({ message: 'Invalid auth intent state' }));
        }

        if (!identity.userOid) {
          let linked = await tdb.userIdentity.updateMany({
            where: { oid: identity.oid, userOid: null },
            data: { userOid: user.oid }
          });
          if (linked.count == 0) {
            let racedIdentity = await tdb.userIdentity.findUnique({
              where: { oid: identity.oid }
            });
            if (racedIdentity?.userOid != user.oid) {
              throw new ServiceError(forbiddenError({ message: 'Invalid auth intent state' }));
            }
          }

          await markAresUserChanged({ userId: user.id, db: tdb });
        }
      }

      let consumed = await tdb.authIntent.updateMany({
        where: {
          oid: d.authIntent.oid,
          consumedAt: null,
          verifiedAt: { not: null },
          expiresAt: { gt: new Date() }
        },
        data: { consumedAt: new Date(), expiresAt: new Date() }
      });
      if (!consumed.count)
        throw new ServiceError(forbiddenError({ message: 'Invalid auth intent state' }));

      return await this.createAuthAttempt({
        authIntent: d.authIntent,
        loginMethod:
          d.authIntent.type == 'oauth'
            ? 'oauth'
            : d.authIntent.type == 'password'
              ? 'password'
              : 'email',
        redirectUrl: d.authIntent.redirectUrl,
        user,
        device,
        account
      });
    });

    try {
      await sendSuccessfulLoginEmail({
        user,
        method: await resolveAuthIntentLoginMethod(d.authIntent),
        ip: d.authIntent.ip,
        ua: d.authIntent.ua,
        createdAt: d.authIntent.createdAt
      });
    } catch {
      console.error('Unable to send the successful login email.');
    }

    return attempt;
  }

  async getAuthAttempt(d: { authAttemptId: string; clientSecret: string }) {
    let authAttempt = await db.authAttempt.findUnique({
      where: {
        id: d.authAttemptId,
        clientSecret: d.clientSecret,
        createdAt: { gt: subMinutes(new Date(), 1) }
      }
    });
    if (!authAttempt) throw new ServiceError(notFoundError('auth_attempt', d.authAttemptId));
    if (authAttempt.accountOid) {
      let account = await db.account.findUnique({ where: { oid: authAttempt.accountOid } });
      if (!account || account.status != 'active' || account.appOid != authAttempt.appOid) {
        throw new ServiceError(notFoundError('auth_attempt', d.authAttemptId));
      }
    }

    return authAttempt;
  }

  async dangerouslyGetAuthAttemptOnlyById(d: { authAttemptId: string }) {
    let authAttempt = await db.authAttempt.findUnique({
      where: {
        id: d.authAttemptId,
        createdAt: { gt: subMinutes(new Date(), 1) }
      }
    });
    if (!authAttempt) throw new ServiceError(notFoundError('auth_attempt', d.authAttemptId));
    if (authAttempt.accountOid) {
      let account = await db.account.findUnique({ where: { oid: authAttempt.accountOid } });
      if (!account || account.status != 'active' || account.appOid != authAttempt.appOid) {
        throw new ServiceError(notFoundError('auth_attempt', d.authAttemptId));
      }
    }

    return authAttempt;
  }

  async exchangeAuthorizationCode(d: {
    app: App;
    account?: Account | null;
    authorizationCode: string;
  }) {
    let authAttempt = await db.authAttempt.findUnique({
      where: { authorizationCode: d.authorizationCode }
    });

    if (!authAttempt || authAttempt.status !== 'consumed') {
      throw new ServiceError(badRequestError({ message: 'Invalid authorization code' }));
    }

    if (
      !doesAuthAttemptMatchClient({
        attemptAppOid: authAttempt.appOid,
        attemptAccountOid: authAttempt.accountOid,
        clientAppOid: d.app.oid,
        clientAccountOid: d.account?.oid ?? null
      })
    ) {
      throw new ServiceError(badRequestError({ message: 'Invalid authorization code' }));
    }

    await db.authAttempt.update({
      where: { oid: authAttempt.oid },
      data: { authorizationCode: null }
    });

    let [user, session] = await Promise.all([
      db.user.findUnique({
        where: { oid: authAttempt.userOid },
        include: { userEmails: true }
      }),
      db.authDeviceUserSession.findFirst({
        where: {
          deviceOid: authAttempt.deviceOid,
          userOid: authAttempt.userOid,
          loggedOutAt: null,
          expiresAt: { gte: new Date() }
        },
        include: { device: true }
      })
    ]);

    if (!user || !session) {
      throw new ServiceError(notFoundError('user'));
    }

    await accessBlockService.assertUserAllowed({ user });

    return {
      user,
      session,
      authAttempt
    };
  }
}

export let authService = Service.create('AuthService', () => new AuthServiceImpl()).build();
