import { describe, expect, it, vi } from 'vitest';

vi.mock('./apiGroup', () => ({
  apiGroup: {
    createMiddleware: (handler: any) => () => (ctx: any) => handler(ctx)
  }
}));

vi.mock('./organizationGroup', () => ({
  organizationGroup: {
    createMiddleware: (handler: any) => () => (ctx: any) => handler(ctx)
  }
}));

vi.mock('@metorial/module-machine-access', () => ({
  DASHBOARD_AGENT_SYSTEM_IDENTIFIER: 'dashboard-agent'
}));

import { isDashboardGroup, isDashboardOrAgentGroup } from './isDashboard';

let machineAuth = (application: any, subjectType = 'organization_member') =>
  ({
    type: 'machine',
    oauthToken: { oauthAuthorization: { subjectType, oauthApplication: application } }
  }) as any;

let agentApplication = { type: 'internal', systemIdentifier: 'dashboard-agent' };

describe('isDashboardGroup', () => {
  it('accepts only plain user sessions', async () => {
    await expect(isDashboardGroup()({ auth: { type: 'user' } } as any)).resolves.toEqual({});

    await expect(
      isDashboardGroup()({ auth: machineAuth(agentApplication) } as any)
    ).rejects.toMatchObject({ data: { status: 403 } });
  });
});

describe('isDashboardOrAgentGroup', () => {
  let run = (auth: any) => isDashboardOrAgentGroup()({ auth } as any);

  it('accepts dashboard user sessions', async () => {
    await expect(run({ type: 'user' })).resolves.toEqual({});
  });

  it('accepts a member token of the dashboard-agent application', async () => {
    await expect(run(machineAuth(agentApplication))).resolves.toEqual({});
  });

  it('rejects consumer-subject tokens of the dashboard-agent application', async () => {
    await expect(run(machineAuth(agentApplication, 'consumer_profile'))).rejects.toMatchObject(
      { data: { status: 403 } }
    );
  });

  it('rejects other OAuth applications, including external ones reusing the identifier', async () => {
    await expect(
      run(machineAuth({ type: 'internal', systemIdentifier: 'other-app' }))
    ).rejects.toMatchObject({ data: { status: 403 } });
    await expect(
      run(machineAuth({ type: 'external', systemIdentifier: 'dashboard-agent' }))
    ).rejects.toMatchObject({ data: { status: 403 } });
  });

  it('rejects user sessions with machine access and non-OAuth machine auth', async () => {
    await expect(run({ type: 'user', machineAccess: {} })).rejects.toMatchObject({
      data: { status: 403 }
    });
    await expect(run({ type: 'machine' })).rejects.toMatchObject({ data: { status: 403 } });
    await expect(run({ type: 'fine_grained' })).rejects.toMatchObject({
      data: { status: 403 }
    });
  });
});
