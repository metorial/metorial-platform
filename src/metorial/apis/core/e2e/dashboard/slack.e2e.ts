import {
  expectError,
  expectOk,
  expectPresented,
  metorialEndpoints,
  rest,
  uniqueId,
  useOrganization
} from '@metorial/e2e';
import { describe, expect, it } from 'vitest';

describe('api-core dashboard: slack', () => {
  let org = useOrganization();
  let otherOrg = useOrganization();

  let instancePath = (path: string, instanceId = org.ids.instanceId) =>
    `/dashboard/instances/${instanceId}/slack${path}`;

  let orgPath = (path: string, organizationId = org.ids.organizationId) =>
    `/dashboard/organizations/${organizationId}/slack${path}`;

  let outsider = () => rest(metorialEndpoints().api, { session: otherOrg.session });

  it('reports whether Slack is configured', async () => {
    for (let path of [instancePath('/status'), orgPath('/status')]) {
      let status = expectOk(await org.clients.rest.get(path));
      expectPresented(status);
      expect(status.object).toBe('slack.status');
      expect(typeof status.configured).toBe('boolean');
    }

    expectError(await outsider().get(instancePath('/status')), 404, 'not_found');
  });

  it('lists no installations or connections for a new organization', async () => {
    for (let path of [instancePath('/installations'), orgPath('/installations')]) {
      let installations = expectOk(await org.clients.rest.get(path));
      expect(installations.items).toEqual([]);
    }

    let links = expectOk(await org.clients.rest.get(instancePath('/links')));
    expect(links.items).toEqual([]);

    expectError(await outsider().get(orgPath('/installations')), 404, 'not_found');
  });

  it('validates the body of the connection endpoints', async () => {
    expectError(
      await org.clients.rest.post(instancePath('/links/complete'), {}),
      400,
      'invalid_data'
    );
    expectError(
      await org.clients.rest.post(orgPath('/installations/complete'), {}),
      400,
      'invalid_data'
    );
  });

  it('returns not found for unknown connections and installations', async () => {
    expectError(
      await org.clients.rest.patch(instancePath(`/links/${uniqueId('slklink')}`), {
        assistant: { implicit_follow_ups: true }
      }),
      404,
      'not_found'
    );
    expectError(
      await org.clients.rest.delete(instancePath(`/links/${uniqueId('slklink')}`)),
      404,
      'not_found'
    );
    expectError(
      await org.clients.rest.delete(orgPath(`/installations/${uniqueId('slkins')}`)),
      404,
      'not_found'
    );
  });
});
