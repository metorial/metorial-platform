import {
  expectAuthMatrix,
  expectError,
  expectOk,
  expectPresented,
  useMember,
  useOrganization
} from '@metorial/e2e';
import { agentTrackingPath, agentTrackingSettingsPaths } from '@metorial/agent-tracking-e2e';
import { describe, expect, it } from 'vitest';
import { adminOnly, adminOnlyClients } from '../_agentTracking';

let paths = ['/tools/skills', '/tools/mcp-servers'];

describe('api-core dashboard: agent tracking tools', () => {
  let org = useOrganization();
  let otherOrg = useOrganization();
  let member = useMember(org);

  it('lets only admins read', async () => {
    for (let path of paths) {
      await expectAuthMatrix(
        adminOnlyClients(org, member, otherOrg),
        client => client.get(agentTrackingPath(org, path)),
        adminOnly
      );
    }
  });

  it('answers 404 for an instance of another organization', async () => {
    for (let path of paths) {
      expectError(await org.clients.rest.get(agentTrackingPath(otherOrg, path)), 404);
    }
  });

  it('presents empty skill and MCP server usage', async () => {
    let skills = expectPresented(
      expectOk(
        await org.clients.rest.get(agentTrackingPath(org, '/tools/skills'), {
          query: { range: 'last_7_days', time_zone: 'Europe/Berlin' }
        })
      ),
      'agent_tracking.skill_usage'
    );
    expect(skills).toMatchObject({
      range: { preset: 'last_7_days', time_zone: 'Europe/Berlin' },
      tool_details: false,
      summary: { activations: 0, named_activations: 0, members: 0, counts_capped: false },
      items: [],
      truncated: false
    });

    let servers = expectPresented(
      expectOk(await org.clients.rest.get(agentTrackingPath(org, '/tools/mcp-servers'))),
      'agent_tracking.mcp_server_usage'
    );
    expect(servers).toMatchObject({
      range: { preset: 'last_30_days', time_zone: 'UTC' },
      summary: { calls: 0, named_calls: 0, error_rate: null, last_used_at: null },
      items: [],
      truncated: false
    });
  });

  it('validates the range', async () => {
    let read = (query: Record<string, string>) =>
      org.clients.rest.get(agentTrackingPath(org, '/tools/skills'), { query });

    expectError(await read({ range: 'last_year' }), 400, 'invalid_data');
    expectError(await read({ from: '2026-11-01T00:00:00.000Z' }), 400);
    expectError(
      await read({ from: '2026-06-01T00:00:00.000Z', to: '2026-10-01T00:00:00.000Z' }),
      400
    );
  });

  it('refuses while the organization hides individuals', async () => {
    let settings = agentTrackingSettingsPaths(org.ids).organization;
    expectOk(await org.clients.rest.patch(settings, { privacy: { hide_individuals: true } }));

    try {
      for (let path of paths) {
        expectError(
          await org.clients.rest.get(agentTrackingPath(org, path)),
          403,
          'agent_tracking_individuals_hidden'
        );
      }
    } finally {
      expectOk(
        await org.clients.rest.patch(settings, { privacy: { hide_individuals: false } })
      );
    }
  });
});
