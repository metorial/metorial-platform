import {
  eventually,
  expectOk,
  expectServiceError,
  uniqueId,
  useOrganization
} from '@metorial/e2e';
import {
  agentTracking,
  agentTrackingPath,
  expectIngested,
  sendClaudeCodeHook,
  serviceSessions,
  trackedInstance,
  useAgentTrackingFlag
} from '@metorial/agent-tracking-e2e';
import { db, loadOrganizationFixture, type OrganizationFixture } from '@metorial/e2e/db';
import { describe, expect, it } from 'vitest';
import { agentTrackingIngestSourceService } from '../src';

let waitOptions = { timeoutMs: 60_000, intervalMs: 1_000 };

let settleOptions = { timeoutMs: 120_000, intervalMs: 1_000 };

let sessionHooks = [
  { event: 'SessionStart', extra: { source: 'startup' }, type: 'session.start' },
  {
    event: 'UserPromptSubmit',
    extra: { prompt: 'fix the failing test' },
    type: 'prompt.submitted'
  },
  { event: 'Stop', extra: {}, type: 'turn.completed' }
];

let createIngestSource = async (fixture: OrganizationFixture) =>
  await agentTrackingIngestSourceService.createIngestSource({
    organization: fixture.organization,
    project: fixture.project,
    instance: fixture.instance,
    auditScope: fixture.auditScope,
    input: { name: uniqueId('Hooks'), clientFamily: 'claude_code' }
  });

type IssuedKey = Awaited<ReturnType<typeof createIngestSource>>;

let sendHook = (
  key: IssuedKey,
  sessionId: string,
  event: string,
  extra: Record<string, unknown> = {}
) =>
  sendClaudeCodeHook(
    { ingestUrl: key.ingestUrl, secret: key.secret },
    { session_id: sessionId, hook_event_name: event, ...extra }
  );

let recordsOf = async (key: IssuedKey) =>
  (await agentTracking().records.list({ instanceId: key.ingestSource.instance.id })).items
    .map(item => item.record)
    .filter(record => record.ingest.credential_id == key.ingestSource.serviceIngestSourceId);

describe('module-agent-tracking-access hooks sent with a Metorial key', () => {
  let org = useOrganization();

  it('accepts hooks and files them under the organization and instance of the key', async () => {
    let key = await createIngestSource(await loadOrganizationFixture(org.ids));
    let sessionId = uniqueId('session');

    for (let hook of sessionHooks) {
      await expectIngested(await sendHook(key, sessionId, hook.event, hook.extra));
    }

    let records = await eventually(async () => {
      let records = await recordsOf(key);
      expect(records.map(record => record.type)).toEqual(
        expect.arrayContaining(sessionHooks.map(hook => hook.type))
      );

      return records;
    }, waitOptions);
    for (let record of records) {
      expect(record.client.family).toBe('claude-code');
      expect(record.ingest).toMatchObject({
        organization_id: org.ids.organizationId,
        project_id: org.ids.projectId,
        instance_id: org.ids.instanceId,
        credential_kind: 'source',
        route: 'hook'
      });
    }

    let [remote] = await eventually(async () => {
      let sessions = await serviceSessions(org.ids);
      expect(sessions).toHaveLength(1);
      expect(sessions[0]!.summary?.prompts).toBe(1);
      expect(sessions[0]!.summaryStale).toBe(false);

      return sessions;
    }, settleOptions);

    let listed = expectOk(await org.clients.rest.get(agentTrackingPath(org, '/sessions')));
    expect(listed.items).toHaveLength(1);
    expect(listed.items[0]).toMatchObject({
      id: `atse_${remote!.sessionKey}`,
      client: { family: 'claude_code' },
      member: null,
      requests: 0,
      summary_pending: false
    });
  }, 240_000);

  it('refuses hooks once the Metorial key is revoked', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    let key = await createIngestSource(fixture);
    let sessionId = uniqueId('session');

    await expectIngested(await sendHook(key, sessionId, 'SessionStart'));

    await agentTrackingIngestSourceService.revokeIngestSource({
      ingestSource: key.ingestSource,
      auditScope: fixture.auditScope
    });
    await eventually(async () => {
      let row = await db.agentTrackingIngestSource.findUniqueOrThrow({
        where: { id: key.ingestSource.id }
      });
      expect(row.serviceRevokedAt).not.toBeNull();
    }, waitOptions);
    await eventually(
      async () => expect((await sendHook(key, sessionId, 'Stop')).status).toBe(401),
      waitOptions
    );

    let refused = await sendHook(key, sessionId, 'UserPromptSubmit', { prompt: 'hello' });
    expect(refused.status).toBe(401);
    expect(((await refused.json()) as { code: string }).code).toBe('invalid_credential');
  }, 120_000);
});

describe('module-agent-tracking-access hooks for an organization without agent tracking', () => {
  let org = useOrganization();
  let flag = useAgentTrackingFlag();

  it('issues no key and creates nothing in agent tracking', async () => {
    let fixture = await loadOrganizationFixture(org.ids);
    flag.turnOff();

    await expectServiceError(createIngestSource(fixture), 'not_found');

    expect(
      await db.agentTrackingIngestSource.count({
        where: { instanceOid: fixture.instance.oid }
      })
    ).toBe(0);
    await expect(trackedInstance(org.ids)).rejects.toMatchObject({ data: { status: 404 } });
  });
});
