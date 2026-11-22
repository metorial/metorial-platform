import { forbiddenError, ServiceError } from '@lowerdeck/error';
import { DASHBOARD_AGENT_SYSTEM_IDENTIFIER } from '@metorial/module-machine-access';
import { apiGroup } from './apiGroup';
import { organizationGroup } from './organizationGroup';

export let isDashboardGroup = apiGroup.createMiddleware(async ctx => {
  if (ctx.auth.type != 'user' || ctx.auth.machineAccess) {
    throw new ServiceError(
      forbiddenError({
        message: 'This endpoint is only for the dashboard :)'
      })
    );
  }

  return {};
});

export let isDashboardOrAgentGroup = apiGroup.createMiddleware(async ctx => {
  if (ctx.auth.type == 'user' && !ctx.auth.machineAccess) return {};

  let oauthAuthorization =
    ctx.auth.type == 'machine' ? ctx.auth.oauthToken?.oauthAuthorization : undefined;

  if (
    oauthAuthorization &&
    oauthAuthorization.subjectType == 'organization_member' &&
    oauthAuthorization.oauthApplication.type == 'internal' &&
    oauthAuthorization.oauthApplication.systemIdentifier == DASHBOARD_AGENT_SYSTEM_IDENTIFIER
  ) {
    return {};
  }

  throw new ServiceError(
    forbiddenError({
      message: 'This endpoint is only for the dashboard :)'
    })
  );
});

export let isAdminGroup = organizationGroup.createMiddleware(async ctx => {
  if (ctx.auth.type != 'user' || !ctx.member || ctx.member.role != 'admin') {
    throw new ServiceError(
      forbiddenError({
        message: 'You must be an organization admin to access this endpoint'
      })
    );
  }

  return {};
});
