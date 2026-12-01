import type { ResourceDeletion } from '@metorial/db';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@metorial/db', () => ({ db: {} }));
vi.mock('@metorial-subspace/db', () => ({ db: {} }));

let { getDeletionTarget } = await import('../src/lib/scope');
let { assertFinalCascadeInScope } = await import('../src/handlers/integrationsDb');

let deletion = (data: Partial<ResourceDeletion>) =>
  ({
    id: 'rdel_test',
    resourceType: 'instance',
    organizationOid: 1n,
    projectOid: null,
    instanceOid: null,
    ...data
  }) as ResourceDeletion;

describe('getDeletionTarget', () => {
  it.each([
    [
      'instance',
      { instanceOid: 3n },
      { type: 'instance', organizationOid: 1n, instanceOid: 3n }
    ],
    ['project', { projectOid: 2n }, { type: 'project', organizationOid: 1n, projectOid: 2n }],
    ['organization', {}, { type: 'organization', organizationOid: 1n }]
  ] as const)('returns the %s target', (resourceType, ids, expected) => {
    expect(getDeletionTarget(deletion({ resourceType, ...ids }))).toEqual(expected);
  });

  it.each([
    ['instance', { instanceOid: null }],
    ['instance', { instanceOid: undefined }],
    ['instance', { instanceOid: 0n }],
    ['project', { projectOid: null }],
    ['project', { projectOid: -4n }],
    ['organization', { organizationOid: undefined }],
    ['organization', { organizationOid: 0n }],
    ['instance', { organizationOid: null, instanceOid: 3n }]
  ] as const)('refuses a %s deletion with %o', (resourceType, ids) => {
    expect(() =>
      getDeletionTarget(deletion({ resourceType, ...(ids as Partial<ResourceDeletion>) }))
    ).toThrow(/has no/);
  });

  it('refuses unknown resource types', () => {
    expect(() =>
      getDeletionTarget(
        deletion({ resourceType: 'tenant' as ResourceDeletion['resourceType'] })
      )
    ).toThrow(/unknown resource type/);
  });
});

describe('assertFinalCascadeInScope', () => {
  let client = (stray: (delegate: string, where: Record<string, unknown>) => boolean) => {
    let calls: { delegate: string; where: Record<string, unknown> }[] = [];
    let proxy = new Proxy(
      {},
      {
        get: (_, delegate: string) => ({
          findFirst: async ({ where }: { where: Record<string, unknown> }) => {
            calls.push({ delegate, where });
            return stray(delegate, where) ? { oid: 99n } : null;
          }
        })
      }
    );
    return { proxy, calls };
  };

  let doomed = {
    Environment: [10n],
    Tenant: [20n],
    Instance: [30n],
    Project: [40n]
  };

  it('passes when only the deleted mirrors reference the environments and tenants', async () => {
    let { proxy, calls } = client(() => false);

    await assertFinalCascadeInScope(proxy, doomed);

    expect(calls).toContainEqual({
      delegate: 'instance',
      where: { environmentOid: { in: [10n] }, oid: { notIn: [30n] } }
    });
    expect(calls).toContainEqual({
      delegate: 'project',
      where: { tenantOid: { in: [20n] }, oid: { notIn: [40n] } }
    });
    expect(calls).toContainEqual({
      delegate: 'environment',
      where: { tenantOid: { in: [20n] }, oid: { notIn: [10n] } }
    });
  });

  it("refuses when another customer's instance sits in a doomed environment", async () => {
    let { proxy } = client(delegate => delegate === 'instance');

    await expect(assertFinalCascadeInScope(proxy, doomed)).rejects.toThrow(
      /cascade into Instance rows/
    );
  });

  it('refuses when anything else still cascades from a doomed instance mirror', async () => {
    let { proxy, calls } = client(
      (delegate, where) => delegate === 'consumerProfile' && 'instanceOid' in where
    );

    await expect(assertFinalCascadeInScope(proxy, doomed)).rejects.toThrow(
      /outside the deletion/
    );
    expect(calls.some(call => call.delegate === 'consumerProfile')).toBe(true);
  });

  it('checks nothing when there is nothing to delete', async () => {
    let { proxy, calls } = client(() => true);

    await assertFinalCascadeInScope(proxy, {
      Environment: [],
      Tenant: [],
      Instance: [],
      Project: []
    });

    expect(calls).toEqual([]);
  });
});
