import { ServiceError } from '@lowerdeck/error';
import { addHours, addMinutes } from 'date-fns';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let {
  mockDb,
  getOrCreateInstallationMock,
  issueInternalOAuthTokenMock,
  machineAccessCreateMock,
  getSystemActorMock,
  getOrCreateUserAuthorizationMock,
  getOrCreateConsumerAuthorizationMock,
  getMemberEffectiveAccessMock,
  getGrantedScopesMock
} = vi.hoisted(() => ({
  mockDb: {
    oAuthApplication: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      findUniqueOrThrow: vi.fn()
    },
    oAuthInstallation: {
      findFirst: vi.fn(),
      update: vi.fn()
    },
    oAuthAuthorization: {
      findFirst: vi.fn(),
      create: vi.fn()
    },
    internalOAuthToken: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      upsert: vi.fn()
    },
    oAuthToken: {
      findFirst: vi.fn()
    },
    organization: {
      findUniqueOrThrow: vi.fn()
    },
    organizationMember: {
      findFirst: vi.fn()
    },
    consumerProfile: {
      findFirst: vi.fn()
    }
  },
  getOrCreateInstallationMock: vi.fn(),
  issueInternalOAuthTokenMock: vi.fn(),
  machineAccessCreateMock: vi.fn(),
  getSystemActorMock: vi.fn(),
  getOrCreateUserAuthorizationMock: vi.fn(),
  getOrCreateConsumerAuthorizationMock: vi.fn(),
  getMemberEffectiveAccessMock: vi.fn(),
  getGrantedScopesMock: vi.fn()
}));

vi.mock('@metorial/db', () => ({
  db: mockDb,
  withTransaction: (fn: any) => fn(mockDb),
  addAfterTransactionHook: vi.fn((hook: any) => hook()),
  ID: {
    generateId: vi.fn(async (prefix: string) => `${prefix}-generated-id`)
  }
}));

vi.mock('@metorial/fabric', () => ({
  Fabric: {
    fire: vi.fn().mockResolvedValue(undefined)
  }
}));

vi.mock('@metorial/id', () => ({
  generateCustomId: vi.fn((prefix: string, length: number) => `${prefix}-${length}`)
}));

vi.mock('@lowerdeck/hash', () => ({
  Hash: {
    sha256: vi.fn(async (value: string) => `hash:${value}`)
  }
}));

vi.mock('@lowerdeck/service', () => ({
  Service: {
    create: (_: string, factory: any) => ({
      build: () => factory()
    })
  }
}));

vi.mock('./../src/services/oauthAuthorizationInstallation', () => ({
  oauthAuthorizationInstallationService: {
    getOrCreateInstallation: (...args: any[]) => getOrCreateInstallationMock(...args),
    getOrCreateUserAuthorization: (...args: any[]) =>
      getOrCreateUserAuthorizationMock(...args),
    getOrCreateConsumerAuthorization: (...args: any[]) =>
      getOrCreateConsumerAuthorizationMock(...args)
  }
}));

vi.mock('@metorial/module-organization/src/services/effectiveAccess', () => ({
  effectiveAccessService: {
    getMemberEffectiveAccess: (...args: any[]) => getMemberEffectiveAccessMock(...args),
    getGrantedScopes: (...args: any[]) => getGrantedScopesMock(...args)
  }
}));

vi.mock('./../src/services/oauthAuthorization', () => ({
  authorizationInclude: {},
  oauthAuthorizationService: {
    issueInternalOAuthToken: (...args: any[]) => issueInternalOAuthTokenMock(...args)
  }
}));

vi.mock('./../src/services/machineAccess', () => ({
  machineAccessService: {
    createMachineAccess: (...args: any[]) => machineAccessCreateMock(...args)
  }
}));

vi.mock('./../src/services/machineAccessAuth', () => ({
  machineAccessInclude: {}
}));

vi.mock('@metorial/module-organization/src/services/organizationActor', () => ({
  organizationActorService: {
    getSystemActor: (...args: any[]) => getSystemActorMock(...args)
  }
}));

import { consumerScopes, coreScopes } from '../../access/src/definitions';
import { normalizeScopes } from '../src/lib/oauthAuthorizationScopes';
import { internalOAuthService } from '../src/services/internalOAuth';

let baseContext = { ip: '203.0.113.10' } as any;
let baseOrg = { oid: 1n, id: 'org_1' } as any;
let baseActor = { oid: 10n, id: 'actor_1', organizationOid: 1n } as any;
let baseUser = { oid: 20n, id: 'usr_1' } as any;
let baseMember = {
  oid: 30n,
  id: 'mem_1',
  organizationOid: 1n,
  actor: baseActor,
  user: baseUser
} as any;
let baseApp = {
  oid: 40n,
  id: 'oauth_app_1',
  type: 'internal',
  status: 'active',
  accessLevel: 'organization',
  systemIdentifier: 'explorer',
  name: 'Explorer',
  description: undefined,
  redirectUris: [],
  scopes: ['organization:read', 'organization.instance:read'],
  image: { type: 'default' },
  allowClientSecretlessTokenExchange: false,
  organizationOid: 1n,
  scopedInstallationOid: 50n,
  scopedInstallation: null,
  organization: baseOrg,
  serverSideMachineAccess: null,
  serverSideMachineAccessOid: null
} as any;
let baseInstallation = {
  oid: 50n,
  id: 'oauth_installation_1',
  status: 'active',
  scopes: ['organization:read', 'organization.instance:read'],
  organization: baseOrg,
  organizationOid: 1n,
  oauthApplication: baseApp,
  appActor: baseActor,
  appActorOid: 10n
} as any;
let baseMachineAccess = {
  oid: 60n,
  id: 'macc_1',
  status: 'active',
  type: 'organization_management',
  actor: baseActor,
  organization: baseOrg
} as any;
let baseAuthorization = {
  oid: 70n,
  id: 'oauth_auth_1',
  status: 'active',
  type: 'user',
  scopes: ['organization:read'],
  oauthApplication: baseApp,
  oauthInstallation: baseInstallation,
  oauthInstallationOid: 50n,
  machineAccess: baseMachineAccess,
  machineAccessOid: 60n
} as any;
let baseToken = {
  oid: 80n,
  id: 'oauth_token_1',
  accessToken: 'access-token',
  refreshToken: null,
  accessTokenExpiresAt: addHours(new Date(), 24),
  oauthAuthorization: baseAuthorization
} as any;

describe('internalOAuthService', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockDb.oAuthApplication.findFirst.mockResolvedValue(null);
    mockDb.oAuthApplication.create.mockImplementation(async ({ data }: any) => ({
      ...baseApp,
      ...data,
      oid: 40n
    }));
    mockDb.oAuthApplication.update.mockImplementation(async ({ data }: any) => ({
      ...baseApp,
      ...data
    }));
    mockDb.oAuthApplication.findUniqueOrThrow.mockResolvedValue(baseApp);
    mockDb.oAuthInstallation.findFirst.mockResolvedValue(baseInstallation);
    mockDb.oAuthInstallation.update.mockImplementation(async ({ data }: any) => ({
      ...baseInstallation,
      ...data
    }));
    mockDb.oAuthAuthorization.findFirst.mockResolvedValue(baseAuthorization);
    mockDb.oAuthAuthorization.create.mockResolvedValue(baseAuthorization);
    mockDb.internalOAuthToken.findFirst.mockResolvedValue({
      id: 'oit_1',
      organizationOid: 1n,
      oauthApplication: baseApp,
      oauthInstallation: baseInstallation,
      oauthAuthorization: baseAuthorization,
      oauthToken: baseToken,
      machineAccess: baseMachineAccess
    });
    mockDb.internalOAuthToken.findUnique.mockResolvedValue(null);
    mockDb.internalOAuthToken.upsert.mockImplementation(async ({ create, update }: any) => ({
      ...(create ?? update),
      oauthApplication: baseApp,
      oauthInstallation: baseInstallation,
      oauthAuthorization: baseAuthorization,
      oauthToken: baseToken,
      machineAccess: baseMachineAccess
    }));

    getOrCreateInstallationMock.mockResolvedValue(baseInstallation);
    issueInternalOAuthTokenMock.mockResolvedValue(baseToken);
    machineAccessCreateMock.mockResolvedValue(baseMachineAccess);
    getSystemActorMock.mockResolvedValue(baseActor);
  });

  it('creates an internal app and syncs its scoped installation', async () => {
    await internalOAuthService.ensureInternalOAuthApplication({
      organization: baseOrg,
      systemIdentifier: ' explorer ',
      performedBy: baseActor,
      context: baseContext,
      input: {
        name: 'Explorer',
        scopes: ['organization.instance:read', 'organization:read']
      }
    });

    expect(mockDb.oAuthApplication.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'internal',
          accessLevel: 'organization',
          systemIdentifier: 'explorer',
          scopes: ['organization.instance:read', 'organization:read'],
          redirectUris: [],
          allowClientSecretlessTokenExchange: false
        })
      })
    );
    expect(getOrCreateInstallationMock).toHaveBeenCalledWith({
      oauthApplication: expect.objectContaining({
        type: 'internal',
        systemIdentifier: 'explorer'
      }),
      organization: baseOrg
    });
  });

  it('updates internal app scopes and installation scopes', async () => {
    mockDb.oAuthApplication.findFirst.mockResolvedValue({
      ...baseApp,
      scopes: ['organization:read']
    });
    getOrCreateInstallationMock.mockResolvedValue({
      ...baseInstallation,
      scopes: ['organization:read']
    });

    await internalOAuthService.ensureInternalOAuthApplication({
      organization: baseOrg,
      systemIdentifier: 'explorer',
      performedBy: baseActor,
      context: baseContext,
      input: {
        name: 'Explorer',
        scopes: ['organization:read', 'organization.instance:read']
      }
    });

    expect(mockDb.oAuthApplication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          scopes: ['organization.instance:read', 'organization:read']
        })
      })
    );
    expect(mockDb.oAuthInstallation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          scopes: ['organization.instance:read', 'organization:read']
        }
      })
    );
  });

  it('links internal app installations to an existing organization actor', async () => {
    let appActor = {
      oid: 90n,
      id: 'actor_existing',
      organizationOid: 1n
    } as any;

    await internalOAuthService.ensureInternalOAuthApplication({
      organization: baseOrg,
      systemIdentifier: 'explorer',
      performedBy: baseActor,
      appActor,
      context: baseContext,
      input: {
        name: 'Explorer',
        scopes: ['organization:read', 'organization.instance:read']
      }
    });

    expect(getOrCreateInstallationMock).toHaveBeenCalledWith({
      oauthApplication: expect.any(Object),
      organization: baseOrg,
      appActor
    });
  });

  it('short circuits internal app updates when no changes are needed', async () => {
    mockDb.oAuthApplication.findFirst.mockResolvedValue({
      ...baseApp,
      scopedInstallation: baseInstallation
    });
    getOrCreateInstallationMock.mockResolvedValue(baseInstallation);

    await internalOAuthService.ensureInternalOAuthApplication({
      organization: baseOrg,
      systemIdentifier: 'explorer',
      performedBy: baseActor,
      context: baseContext,
      input: {
        name: 'Explorer',
        scopes: ['organization:read', 'organization.instance:read']
      }
    });

    expect(mockDb.oAuthApplication.update).not.toHaveBeenCalled();
    expect(mockDb.oAuthInstallation.update).not.toHaveBeenCalled();
  });

  it('rejects linking internal app installations to actors from another organization', async () => {
    await expect(
      internalOAuthService.ensureInternalOAuthApplication({
        organization: baseOrg,
        systemIdentifier: 'explorer',
        performedBy: baseActor,
        appActor: {
          oid: 91n,
          id: 'actor_other',
          organizationOid: 2n
        } as any,
        context: baseContext,
        input: {
          name: 'Explorer',
          scopes: ['organization:read']
        }
      })
    ).rejects.toBeInstanceOf(ServiceError);

    expect(mockDb.oAuthApplication.create).not.toHaveBeenCalled();
    expect(mockDb.oAuthApplication.update).not.toHaveBeenCalled();
  });

  it('retrieves internal apps and linked records individually by id', async () => {
    mockDb.oAuthApplication.findFirst.mockResolvedValueOnce(baseApp);

    await internalOAuthService.getInternalOAuthApplicationById({
      organization: baseOrg,
      oauthApplicationId: 'oauth_app_1'
    });
    await internalOAuthService.getInternalOAuthInstallationById({
      organization: baseOrg,
      oauthInstallationId: 'oauth_installation_1'
    });
    await internalOAuthService.getInternalOAuthAuthorizationById({
      organization: baseOrg,
      oauthAuthorizationId: 'oauth_auth_1'
    });
    await internalOAuthService.getInternalOAuthTokenById({
      organization: baseOrg,
      internalOAuthTokenId: 'oit_1'
    });

    expect(mockDb.oAuthApplication.findFirst).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          id: 'oauth_app_1',
          organizationOid: baseOrg.oid,
          type: 'internal'
        }
      })
    );
    expect(mockDb.oAuthInstallation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'oauth_installation_1',
          organizationOid: baseOrg.oid,
          oauthApplication: {
            type: 'internal'
          }
        }
      })
    );
    expect(mockDb.oAuthAuthorization.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'oauth_auth_1',
          organizationOid: baseOrg.oid,
          oauthApplication: {
            type: 'internal'
          }
        }
      })
    );
    expect(mockDb.internalOAuthToken.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'oit_1',
          organizationOid: baseOrg.oid,
          oauthApplication: {
            type: 'internal'
          }
        }
      })
    );
  });

  it('reuses a matching token when it expires in more than one hour', async () => {
    let internalOAuthToken = {
      cacheKeyHash: 'hash',
      expiresAt: addHours(new Date(), 2),
      oauthToken: {
        ...baseToken,
        accessTokenExpiresAt: addHours(new Date(), 2),
        oauthAuthorization: baseAuthorization
      },
      machineAccess: baseMachineAccess
    };
    mockDb.internalOAuthToken.findUnique.mockResolvedValue(internalOAuthToken);

    let result = await internalOAuthService.ensureToken({
      oauthApplication: baseApp,
      organization: baseOrg,
      subject: {
        type: 'member',
        member: baseMember
      },
      scope: {
        type: 'organization'
      },
      scopes: ['organization:read'],
      context: baseContext
    });

    expect(result.oauthToken.accessToken).toBe('access-token');
    expect(mockDb.oAuthAuthorization.create).not.toHaveBeenCalled();
    expect(issueInternalOAuthTokenMock).not.toHaveBeenCalled();
  });

  it('creates and caches a new member-linked token when the cached token expires soon', async () => {
    mockDb.internalOAuthToken.findUnique.mockResolvedValue({
      expiresAt: addMinutes(new Date(), 30),
      oauthToken: {
        ...baseToken,
        accessTokenExpiresAt: addMinutes(new Date(), 30),
        oauthAuthorization: baseAuthorization
      },
      machineAccess: baseMachineAccess
    });

    await internalOAuthService.ensureToken({
      oauthApplication: baseApp,
      organization: baseOrg,
      subject: {
        type: 'member',
        member: baseMember
      },
      scope: {
        type: 'organization'
      },
      scopes: ['organization:read'],
      context: baseContext
    });

    expect(machineAccessCreateMock).not.toHaveBeenCalled();
    expect(mockDb.oAuthAuthorization.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'user',
          scopes: ['organization:read'],
          machineAccessOid: 60n
        })
      })
    );
    let createCall = mockDb.oAuthAuthorization.create.mock.calls[0][0];
    expect(createCall.data).not.toHaveProperty('organizationMemberOid');
    expect(createCall.data).not.toHaveProperty('userOid');
    expect(issueInternalOAuthTokenMock).toHaveBeenCalledWith({
      oauthAuthorization: baseAuthorization,
      context: baseContext
    });
    expect(mockDb.internalOAuthToken.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          organizationMemberOid: 30n,
          machineAccessOid: 60n,
          scopes: ['organization:read']
        })
      })
    );
  });

  it('rejects token scopes outside the internal app scope range', async () => {
    await expect(
      internalOAuthService.ensureToken({
        oauthApplication: baseApp,
        organization: baseOrg,
        subject: {
          type: 'member',
          member: baseMember
        },
        scope: {
          type: 'organization'
        },
        scopes: ['organization:write'],
        context: baseContext
      })
    ).rejects.toBeInstanceOf(ServiceError);

    expect(mockDb.oAuthAuthorization.create).not.toHaveBeenCalled();
  });

  describe('agent tokens', () => {
    let agentScopes = normalizeScopes([...coreScopes, ...consumerScopes]);
    let agentApp = {
      ...baseApp,
      systemIdentifier: 'dashboard-agent',
      name: 'Metorial Agent',
      scopes: agentScopes
    } as any;
    let v2Org = { oid: 1n, id: 'org_1', authVersion: 'v2' } as any;
    let instance = { oid: 90n, id: 'ins_1', organizationOid: 1n, projectOid: 95n } as any;
    let memberResourceActor = {
      oid: 100n,
      projectOid: 95n,
      organizationActorOid: 10n,
      consumerProfileOid: null
    } as any;
    let consumerResourceActor = {
      oid: 101n,
      projectOid: 95n,
      organizationActorOid: null,
      consumerProfileOid: 110n
    } as any;
    let consumerProfile = {
      oid: 110n,
      organizationOid: 1n,
      instanceOid: 90n,
      status: 'active',
      consumer: { isServiceAccount: false, user: { oid: 21n, type: 'user', status: 'active' } }
    } as any;
    let issuedToken = {
      ...baseToken,
      accessToken: 'agent-access-token',
      accessTokenExpiresAt: addHours(new Date(), 1)
    };

    beforeEach(() => {
      mockDb.organization.findUniqueOrThrow.mockResolvedValue(v2Org);
      mockDb.oAuthApplication.findFirst.mockResolvedValue(agentApp);
      mockDb.organizationMember.findFirst.mockResolvedValue({
        ...baseMember,
        status: 'active',
        user: { oid: 20n, type: 'user', status: 'active' }
      });
      mockDb.consumerProfile.findFirst.mockResolvedValue(consumerProfile);
      mockDb.oAuthToken.findFirst.mockResolvedValue(null);
      getMemberEffectiveAccessMock.mockResolvedValue({});
      getGrantedScopesMock.mockReturnValue([
        'organization:read',
        'organization.project:read',
        'organization.project:manage'
      ]);
      getOrCreateUserAuthorizationMock.mockResolvedValue(baseAuthorization);
      getOrCreateConsumerAuthorizationMock.mockResolvedValue(baseAuthorization);
      issueInternalOAuthTokenMock.mockResolvedValue(issuedToken);
    });

    it('issues a one hour member token limited to the member effective scopes', async () => {
      let result = await internalOAuthService.ensureAgentTokenForMember({
        resourceActor: memberResourceActor,
        instance,
        requestedScopes: [
          'organization:read',
          'organization.project:read',
          'organization:write'
        ]
      });

      expect(result).toEqual({
        token: 'agent-access-token',
        expiresAt: issuedToken.accessTokenExpiresAt
      });
      expect(getOrCreateUserAuthorizationMock).toHaveBeenCalledWith(
        expect.objectContaining({
          oauthApplication: agentApp,
          member: expect.objectContaining({ oid: 30n }),
          scopes: ['organization.project:read', 'organization:read']
        })
      );
      expect(issueInternalOAuthTokenMock).toHaveBeenCalledWith(
        expect.objectContaining({ accessTokenLifetimeSeconds: 3600 })
      );
    });

    it('requests all core scopes by default and never consumer scopes for members', async () => {
      await internalOAuthService.ensureAgentTokenForMember({
        resourceActor: memberResourceActor,
        instance
      });

      let call = getOrCreateUserAuthorizationMock.mock.calls[0][0];
      expect(call.scopes).toEqual([
        'organization.project:manage',
        'organization.project:read',
        'organization:read'
      ]);
      expect(call.scopes.some((scope: string) => scope.startsWith('consumer#'))).toBe(false);
    });

    it('bootstraps the dashboard-agent app on first use', async () => {
      mockDb.oAuthApplication.findFirst.mockResolvedValue(null);
      mockDb.oAuthApplication.findUniqueOrThrow.mockResolvedValue(agentApp);

      await internalOAuthService.ensureAgentTokenForMember({
        resourceActor: memberResourceActor,
        instance
      });

      expect(mockDb.oAuthApplication.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'internal',
            accessLevel: 'organization',
            systemIdentifier: 'dashboard-agent',
            name: 'Metorial Agent',
            scopes: agentScopes
          })
        })
      );
    });

    it('reuses a token with enough remaining lifetime', async () => {
      mockDb.oAuthToken.findFirst.mockResolvedValue({
        accessToken: 'existing-token',
        accessTokenExpiresAt: addMinutes(new Date(), 50)
      });

      let result = await internalOAuthService.ensureAgentTokenForMember({
        resourceActor: memberResourceActor,
        instance
      });

      expect(result.token).toBe('existing-token');
      expect(issueInternalOAuthTokenMock).not.toHaveBeenCalled();
    });

    it('rejects inactive members, foreign project actors and a disabled agent app', async () => {
      mockDb.organizationMember.findFirst.mockResolvedValue(null);
      await expect(
        internalOAuthService.ensureAgentTokenForMember({
          resourceActor: memberResourceActor,
          instance
        })
      ).rejects.toBeInstanceOf(ServiceError);

      await expect(
        internalOAuthService.ensureAgentTokenForMember({
          resourceActor: { ...memberResourceActor, projectOid: 999n },
          instance
        })
      ).rejects.toBeInstanceOf(ServiceError);

      await expect(
        internalOAuthService.ensureAgentTokenForMember({
          resourceActor: consumerResourceActor,
          instance
        })
      ).rejects.toBeInstanceOf(ServiceError);

      mockDb.organizationMember.findFirst.mockResolvedValue({
        ...baseMember,
        status: 'active',
        user: { oid: 20n, type: 'user', status: 'active' }
      });
      mockDb.oAuthApplication.findFirst.mockResolvedValue({ ...agentApp, status: 'inactive' });
      await expect(
        internalOAuthService.ensureAgentTokenForMember({
          resourceActor: memberResourceActor,
          instance
        })
      ).rejects.toBeInstanceOf(ServiceError);

      expect(getOrCreateUserAuthorizationMock).not.toHaveBeenCalled();
      expect(issueInternalOAuthTokenMock).not.toHaveBeenCalled();
    });

    it('issues a consumer token with consumer scopes only', async () => {
      let result = await internalOAuthService.ensureAgentTokenForConsumer({
        resourceActor: consumerResourceActor,
        instance
      });

      expect(result.token).toBe('agent-access-token');
      expect(getOrCreateConsumerAuthorizationMock).toHaveBeenCalledWith(
        expect.objectContaining({
          oauthApplication: agentApp,
          consumerProfile,
          user: consumerProfile.consumer.user,
          scopes: normalizeScopes(consumerScopes)
        })
      );
      expect(getOrCreateUserAuthorizationMock).not.toHaveBeenCalled();
    });

    it('rejects consumers that are inactive, service accounts, user-less or on another instance', async () => {
      let rejected = [
        null,
        {
          ...consumerProfile,
          consumer: { ...consumerProfile.consumer, isServiceAccount: true }
        },
        { ...consumerProfile, consumer: { ...consumerProfile.consumer, user: null } },
        {
          ...consumerProfile,
          consumer: {
            ...consumerProfile.consumer,
            user: { oid: 21n, type: 'user', status: 'deleted' }
          }
        }
      ];

      for (let profile of rejected) {
        mockDb.consumerProfile.findFirst.mockResolvedValue(profile);
        await expect(
          internalOAuthService.ensureAgentTokenForConsumer({
            resourceActor: consumerResourceActor,
            instance
          })
        ).rejects.toBeInstanceOf(ServiceError);
      }

      await expect(
        internalOAuthService.ensureAgentTokenForConsumer({
          resourceActor: memberResourceActor,
          instance
        })
      ).rejects.toBeInstanceOf(ServiceError);

      expect(mockDb.consumerProfile.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ instanceOid: 90n, status: 'active' })
        })
      );
      expect(getOrCreateConsumerAuthorizationMock).not.toHaveBeenCalled();
    });
  });
});
