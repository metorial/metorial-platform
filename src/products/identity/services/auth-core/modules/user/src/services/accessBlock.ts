import { forbiddenError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import { db, getId } from '@mtsrc/auth-core-db';
import { normalizeEmail } from '@mtsrc/auth-core-identity-utils';

export let accountDisabledCode = 'account_disabled';

export let accountDisabledError = () =>
  new ServiceError(
    forbiddenError({
      code: accountDisabledCode,
      message: 'This account has been disabled.'
    })
  );

let normalizeDomain = (domain: string) => domain.trim().toLowerCase().replace(/^@/, '');

let domainAndParents = (domain: string) => {
  let labels = normalizeDomain(domain).split('.');
  let candidates: string[] = [];
  for (let i = 0; i < labels.length - 1; i++) candidates.push(labels.slice(i).join('.'));
  return candidates;
};

class AccessBlockServiceImpl {
  normalizeValue(d: { kind: 'email' | 'domain'; value: string }) {
    return d.kind == 'email' ? normalizeEmail(d.value) : normalizeDomain(d.value);
  }

  async block(d: {
    kind: 'email' | 'domain';
    value: string;
    banRef: string;
    appOid?: bigint;
  }) {
    let value = this.normalizeValue(d);
    let appOid = d.appOid ?? null;

    let existing = await db.accessBlock.findFirst({
      where: { appOid, kind: d.kind, value, banRef: d.banRef }
    });
    if (existing) return existing;

    return await db.accessBlock.create({
      data: { ...getId('accessBlock'), appOid, kind: d.kind, value, banRef: d.banRef }
    });
  }

  async unblock(d: { banRef: string }) {
    let res = await db.accessBlock.deleteMany({ where: { banRef: d.banRef } });
    return { removed: res.count };
  }

  async list(d: { banRef?: string }) {
    return await db.accessBlock.findMany({
      where: d.banRef ? { banRef: d.banRef } : undefined,
      orderBy: { createdAt: 'asc' },
      take: 1000
    });
  }

  async isEmailBlocked(d: { email: string; appOid: bigint }) {
    let email = d.email.trim().toLowerCase();
    let domain = email.split('@')[1];
    if (!domain) return false;

    let hit = await db.accessBlock.findFirst({
      where: {
        OR: [{ appOid: d.appOid }, { appOid: null }],
        AND: [
          {
            OR: [
              { kind: 'email', value: normalizeEmail(email) },
              { kind: 'domain', value: { in: domainAndParents(domain) } }
            ]
          }
        ]
      },
      select: { oid: true }
    });

    return !!hit;
  }

  async assertEmailNotBlocked(d: { email: string; appOid: bigint }) {
    if (await this.isEmailBlocked(d)) throw accountDisabledError();
  }

  async assertUserAllowed(d: {
    user: { status: string; email: string; appOid: bigint };
    email?: string;
  }) {
    if (d.user.status == 'banned') throw accountDisabledError();

    for (let email of new Set([d.user.email, d.email].filter((e): e is string => !!e))) {
      await this.assertEmailNotBlocked({ email, appOid: d.user.appOid });
    }
  }
}

export let accessBlockService = Service.create(
  'AccessBlockService',
  () => new AccessBlockServiceImpl()
).build();
