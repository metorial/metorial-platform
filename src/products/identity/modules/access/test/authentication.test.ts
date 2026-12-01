import { accessibleInstanceWhere } from '@metorial/tenant-access';
import { ServiceError, unauthorizedError } from '@lowerdeck/error';
import { Context } from '@metorial/context';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  instancePublishableTokenScopes,
  instancePublishableTokenWithConsumerScopes,
  instanceSecretTokenScopes,
  orgManagementTokenScopes,
  scopes
} from '../src/definitions';
import { authenticationService } from '../src/services/authentication';

let mocks = vi.hoisted(() => ({
  db: {
    consumerSession: {
      findFirst: vi.fn(),
      update: vi.fn()
    },
    consumerGroup: {
      findMany: vi.fn()
    },
    consumerProfile: { findMany: vi.fn() },
    organizationMember: { findFirst: vi.fn() }
  },
  consumerTokens: {
    verify: vi.fn()
  },
  createAresInternalClient: vi.fn()
}));

// Mock external dependencies
vi.mock('@metorial/module-user', () => ({
  userAuthService: {
    authenticateWithSessionSecret: vi.fn(),
    DANGEROUSLY_authenticateWithUserId: vi.fn()
  }
}));

vi.mock('@metorial/module-machine-access', () => ({
  isIpAllowedByApiKeyFilters: vi.fn(() => true),
  machineAccessAuthService: {
    authenticateWithMachineAccessToken: vi.fn()
  }
}));

vi.mock('@metorial/api-keys', async importOriginal => {
  let actual = await importOriginal<typeof import('@metorial/api-keys')>();

  return {
    isPublicMcpToken: actual.isPublicMcpToken,
    UnifiedApiKey: {
      from: vi.fn()
    }
  };
});

vi.mock('../src/services/fineGrainedAuth', () => ({
  fineGrainedAuthService: {
    authenticateWithFineGrainedToken: vi.fn()
  }
}));

vi.mock('@metorial/config', () => ({
  getConfig: () => ({
    encryptionSecret: 'test-secret'
  })
}));

vi.mock('@lowerdeck/tokens', () => ({
  Tokens: vi.fn(function () {
    return mocks.consumerTokens;
  })
}));

vi.mock('@mtsrc/auth-core-client-internal', () => ({
  createAresInternalClient: mocks.createAresInternalClient
}));

vi.mock('@metorial/db', () => ({
  db: mocks.db
}));

vi.mock('@metorial/module-resource-actor', () => ({
  resourceActorService: {
    ensureOrganizationActor: vi.fn(async () => ({
      oid: 102n,
      id: 'rac-organization',
      projectOid: 100n,
      organizationActorOid: 1n
    })),
    getOrEnsureOrganizationActor: vi.fn(async () => ({
      oid: 102n,
      id: 'rac-organization',
      projectOid: 100n,
      organizationActorOid: 1n
    })),
    ensureConsumerProfileActor: vi.fn(async () => ({
      oid: 103n,
      id: 'rac-profile',
      projectOid: 100n,
      consumerProfileOid: 1n
    }))
  }
}));

import { UnifiedApiKey } from '@metorial/api-keys';
import { machineAccessAuthService } from '@metorial/module-machine-access';
import { userAuthService } from '@metorial/module-user';
import { fineGrainedAuthService } from '../src/services/fineGrainedAuth';

describe('AuthenticationService', () => {
  let mockContext: Context;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(UnifiedApiKey.from).mockReturnValue(null);
    mocks.consumerTokens.verify.mockResolvedValue({
      verified: true,
      data: {
        sessionId: 'csn_1',
        nonce: 'nonce-1',
        surfaceId: 'csf_1'
      }
    });
    mocks.db.consumerSession.update.mockResolvedValue({});
    mocks.db.consumerGroup.findMany.mockResolvedValue([]);
    mocks.createAresInternalClient.mockReturnValue({
      session: {
        getLoggedInUsers: vi.fn()
      },
      user: {
        listIdentities: vi.fn()
      },
      sso: {
        listTenants: vi.fn()
      }
    });
    mockContext = {
      requestId: 'test-request-id',
      ip: '127.0.0.1'
    } as Context;
  });

  describe('instance publishable consumer scopes', () => {
    it('retains every publishable scope when consumer access is attached', () => {
      expect(instancePublishableTokenWithConsumerScopes).toEqual(
        expect.arrayContaining(instancePublishableTokenScopes)
      );
    });

    it('adds consumer cargo scopes without the regular file scopes', () => {
      expect(instancePublishableTokenWithConsumerScopes).toContain(
        'consumer#organization:read'
      );
      expect(instancePublishableTokenWithConsumerScopes).toContain('consumer#project:read');
      expect(instancePublishableTokenWithConsumerScopes).toContain('consumer#instance:read');
      expect(instancePublishableTokenWithConsumerScopes).toContain(
        'consumer#instance.portal:read'
      );
      expect(instancePublishableTokenWithConsumerScopes).toContain(
        'consumer#instance.profile:read'
      );
      expect(instancePublishableTokenWithConsumerScopes).toContain(
        'consumer#instance.file:read'
      );
      expect(instancePublishableTokenWithConsumerScopes).toContain(
        'consumer#instance.file:write'
      );
      expect(instancePublishableTokenWithConsumerScopes).toContain(
        'consumer#instance.file_link:read'
      );
      expect(instancePublishableTokenWithConsumerScopes).toContain(
        'consumer#instance.file_link:write'
      );
      expect(instancePublishableTokenWithConsumerScopes).toContain(
        'consumer#instance.document:read'
      );
      expect(instancePublishableTokenWithConsumerScopes).toContain(
        'consumer#instance.document:write'
      );
      expect(instancePublishableTokenWithConsumerScopes).toContain(
        'consumer#instance.store:read'
      );
      expect(instancePublishableTokenWithConsumerScopes).toContain(
        'consumer#instance.store:write'
      );
      expect(instancePublishableTokenWithConsumerScopes).not.toContain('instance.file:read');
      expect(instancePublishableTokenWithConsumerScopes).not.toContain('instance.file:write');
      expect(instancePublishableTokenWithConsumerScopes).not.toContain(
        'instance.file_link:read'
      );
      expect(instancePublishableTokenWithConsumerScopes).not.toContain(
        'instance.file_link:write'
      );
    });
  });

  describe('authenticate', () => {
    it('should authenticate with user session when type is user_session', async () => {
      let mockUser = { id: 'user-1', email: 'test@example.com' };
      let mockSession = { id: 'session-1', userId: 'user-1' };

      vi.mocked(userAuthService.authenticateWithSessionSecret).mockResolvedValue({
        user: mockUser,
        session: mockSession
      } as any);

      let result = await authenticationService.authenticate({
        type: 'user_session',
        sessionClientSecret: 'secret-123',
        context: mockContext
      });

      expect(result).toEqual({
        type: 'user',
        user: mockUser,
        userSession: mockSession,
        orgScopes: scopes
      });

      expect(userAuthService.authenticateWithSessionSecret).toHaveBeenCalledWith({
        sessionClientSecret: 'secret-123',
        context: mockContext
      });
    });

    it('should authenticate with api key when type is api_key', async () => {
      let mockOrg = { id: 'org-1', slug: 'test-org' };
      let mockActor = { id: 'actor-1' };
      let mockMachineAccess = {
        type: 'organization_management',
        organization: mockOrg,
        actor: mockActor
      };
      let mockApiKey = { id: 'key-1', oid: 55n, machineAccess: mockMachineAccess };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          type: 'api_key',
          apiKey: mockApiKey
        } as any
      );

      let result = await authenticationService.authenticate({
        type: 'api_key',
        apiKey: 'pk_test_123',
        context: mockContext
      });

      expect(result.type).toBe('machine');
      expect(machineAccessAuthService.authenticateWithMachineAccessToken).toHaveBeenCalledWith(
        {
          token: 'pk_test_123',
          context: mockContext
        }
      );
    });

    it('should authenticate with fine grained token when token type is fine_grained_token', async () => {
      vi.mocked(UnifiedApiKey.from).mockReturnValue({
        type: 'fine_grained_token'
      } as any);

      vi.mocked(fineGrainedAuthService.authenticateWithFineGrainedToken).mockResolvedValue({
        orgScopes: ['instance.provider.session:read'],
        accessTagGrants: [
          {
            resourceType: 'subspace.session',
            resourceId: 'ses_1',
            roles: ['instance.provider.session:read']
          },
          {
            resourceType: 'subspace.session',
            resourceId: 'ses_2',
            roles: ['instance.provider.session:read']
          }
        ],
        fineGrainedKey: {
          id: 'fgk_1',
          instance: {
            id: 'ins_1',
            oid: 2n,
            project: { id: 'prj_1', oid: 21n },
            organization: { id: 'org_1', oid: 1n }
          }
        }
      } as any);

      let result = await authenticationService.authenticate({
        type: 'api_key',
        apiKey: 'metorial_fk_abc',
        context: mockContext
      });

      expect(result.type).toBe('fine_grained');
      expect(result.auditScope).toEqual({
        organizationOid: 1n,
        instanceOid: 2n,
        organizationActorOid: undefined,
        actor: {
          type: 'fine_grained_token',
          id: 'fgk_1',
          metadata: {
            sessionIds: ['ses_1', 'ses_2']
          }
        },
        context: mockContext
      });
      expect(fineGrainedAuthService.authenticateWithFineGrainedToken).toHaveBeenCalledWith({
        token: 'metorial_fk_abc',
        context: mockContext
      });
      expect(
        machineAccessAuthService.authenticateWithMachineAccessToken
      ).not.toHaveBeenCalled();
    });

    it('should throw error for invalid authentication type', async () => {
      await expect(
        authenticationService.authenticate({
          type: 'invalid_type',
          context: mockContext
        } as any)
      ).rejects.toThrow('Invalid authentication type');
    });
  });

  describe('authenticateUserSession', () => {
    it('should return user auth info with all scopes', async () => {
      let mockUser = { id: 'user-1', email: 'test@example.com', name: 'Test User' };
      let mockSession = { id: 'session-1', userId: 'user-1', createdAt: new Date() };

      vi.mocked(userAuthService.authenticateWithSessionSecret).mockResolvedValue({
        user: mockUser,
        session: mockSession
      } as any);

      let result = await authenticationService.authenticate({
        type: 'user_session',
        sessionClientSecret: 'valid-secret',
        context: mockContext
      });

      expect(result.type).toBe('user');
      if (result.type === 'user') {
        expect(result.user).toEqual(mockUser);
        expect(result.userSession).toEqual(mockSession);
        expect(result.orgScopes).toEqual(scopes);
        expect(result.orgScopes.length).toBeGreaterThan(0);
      }
    });

    it('should handle authentication failure', async () => {
      vi.mocked(userAuthService.authenticateWithSessionSecret).mockRejectedValue(
        new ServiceError(unauthorizedError({ message: 'Invalid session' }))
      );

      await expect(
        authenticationService.authenticate({
          type: 'user_session',
          sessionClientSecret: 'invalid-secret',
          context: mockContext
        })
      ).rejects.toThrow();
    });

    it('should pass context correctly', async () => {
      let customContext = { requestId: 'custom-id', userId: 'user-123' } as any;
      vi.mocked(userAuthService.authenticateWithSessionSecret).mockResolvedValue({
        user: { id: 'user-1' },
        session: { id: 'session-1' }
      } as any);

      await authenticationService.authenticate({
        type: 'user_session',
        sessionClientSecret: 'secret',
        context: customContext
      });

      expect(userAuthService.authenticateWithSessionSecret).toHaveBeenCalledWith({
        sessionClientSecret: 'secret',
        context: customContext
      });
    });
  });

  describe('DANGEROUSLY_authenticateWithUserId', () => {
    it('should authenticate user by ID without session', async () => {
      let mockUser = { id: 'user-1', email: 'dangerous@example.com' };

      vi.mocked(userAuthService.DANGEROUSLY_authenticateWithUserId).mockResolvedValue({
        user: mockUser
      } as any);

      let result = await authenticationService.DANGEROUSLY_authenticateWithUserId({
        userId: 'user-1',
        context: mockContext
      });

      expect(result.type).toBe('user');
      if (result.type === 'user') {
        expect(result.user).toEqual(mockUser);
        expect(result.userSession).toBeUndefined();
        expect(result.orgScopes).toEqual(scopes);
      }

      expect(userAuthService.DANGEROUSLY_authenticateWithUserId).toHaveBeenCalledWith({
        userId: 'user-1',
        context: mockContext
      });
    });

    it('should return full scopes even without session', async () => {
      vi.mocked(userAuthService.DANGEROUSLY_authenticateWithUserId).mockResolvedValue({
        user: { id: 'user-1' }
      } as any);

      let result = await authenticationService.DANGEROUSLY_authenticateWithUserId({
        userId: 'user-1',
        context: mockContext
      });

      expect(result.type).toBe('user');
      if (result.type === 'user') {
        expect(result.orgScopes).toEqual(scopes);
      }
    });

    it('should handle non-existent user', async () => {
      vi.mocked(userAuthService.DANGEROUSLY_authenticateWithUserId).mockRejectedValue(
        new Error('User not found')
      );

      await expect(
        authenticationService.DANGEROUSLY_authenticateWithUserId({
          userId: 'non-existent',
          context: mockContext
        })
      ).rejects.toThrow('User not found');
    });
  });

  describe('authenticateApiKey - instance tokens', () => {
    it('should authenticate instance_publishable token with restricted scopes', async () => {
      let mockOrg = { id: 'org-1', oid: 1n, slug: 'test-org', name: 'Test Org' };
      let mockActor = { id: 'actor-1', oid: 11n, organizationId: 'org-1' };
      let mockProject = { id: 'proj-1', oid: 21n, name: 'Test Project' };
      let mockInstance = {
        id: 'inst-1',
        oid: 2n,
        slug: 'test-instance',
        project: mockProject
      };
      let mockMachineAccess = {
        type: 'instance_publishable',
        organization: mockOrg,
        actor: mockActor,
        instance: mockInstance
      };
      let mockApiKey = { id: 'key-1', oid: 55n, machineAccess: mockMachineAccess };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: mockApiKey
        } as any
      );

      let result = await authenticationService.authenticate({
        type: 'api_key',
        apiKey: 'pk_pub_123',
        context: mockContext
      });

      expect(result.type).toBe('machine');
      if (result.type === 'machine') {
        expect(result.apiKey).toEqual(mockApiKey);
        expect(result.machineAccess).toEqual(mockMachineAccess);
        expect(result.orgScopes).toEqual(instancePublishableTokenScopes);
        expect(result.auditScope).toEqual({
          organizationOid: 1n,
          instanceOid: 2n,
          organizationActorOid: 11n,
          actor: {
            type: 'org_actor',
            id: 'actor-1'
          },
          context: mockContext
        });
        expect(result.restrictions.type).toBe('instance');
        if (result.restrictions.type === 'instance') {
          expect(result.restrictions.organization).toEqual(mockOrg);
          expect(result.restrictions.actor).toEqual(mockActor);
          expect(result.restrictions.instance).toEqual(mockInstance);
        }
      }
    });

    it('should attach consumer context to instance_publishable tokens', async () => {
      let mockOrg = { id: 'org-1', oid: 1n, slug: 'test-org', name: 'Test Org' };
      let mockActor = { id: 'actor-1', oid: 11n, organizationId: 'org-1' };
      let mockProject = { id: 'proj-1', oid: 21n, name: 'Test Project' };
      let mockInstance = {
        id: 'inst-1',
        oid: 2n,
        slug: 'test-instance',
        project: mockProject
      };
      let mockMachineAccess = {
        type: 'instance_publishable',
        organization: mockOrg,
        actor: mockActor,
        instance: mockInstance
      };
      let mockApiKey = { id: 'key-1', oid: 55n, machineAccess: mockMachineAccess };
      let mockConsumerProfile = {
        oid: 88n,
        id: 'cop_1',
        email: 'test@example.com',
        surfaceOid: 22n,
        accessTagOid: 11n,
        personalConsumerGroupOid: 99n
      };
      let mockConsumerSession = {
        oid: 77n,
        id: 'csn_1',
        tokenNonce: 'nonce-1',
        aresSessionId: null
      };
      let mockConsumerSurface = {
        id: 'csf_1',
        oid: 22n,
        status: 'active',
        instanceOid: 2n,
        publishableApiKeyOid: 55n,
        aresAppId: null
      };
      let mockConsumerGroups = [
        {
          oid: 101n,
          id: 'cog_1',
          accessTagOid: 12n,
          isDefault: true,
          ssoGroupIds: [],
          assignedVia: 'default'
        }
      ];

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: mockApiKey
        } as any
      );
      mocks.db.consumerSession.findFirst.mockResolvedValue({
        ...mockConsumerSession,
        consumerProfile: {
          ...mockConsumerProfile,
          surface: mockConsumerSurface
        }
      });
      mocks.db.consumerGroup.findMany.mockResolvedValue([
        {
          oid: 101n,
          id: 'cog_1',
          accessTagOid: 12n,
          isDefault: true,
          ssoGroupIds: []
        }
      ]);

      let result = await authenticationService.authenticate({
        type: 'api_key',
        apiKey: 'pk_pub_123',
        context: mockContext,
        consumerSessionClientSecret: 'consumer-token'
      });

      expect(result.type).toBe('machine');
      if (result.type === 'machine' && result.restrictions.type === 'instance') {
        expect(result.orgScopes).toEqual(instancePublishableTokenWithConsumerScopes);
        expect(result.auditScope).toEqual({
          organizationOid: 1n,
          instanceOid: 2n,
          organizationActorOid: undefined,
          actor: {
            type: 'consumer_profile',
            id: 'cop_1'
          },
          context: mockContext
        });
        expect(result.restrictions.consumer).toEqual(
          expect.objectContaining({
            consumerSurface: mockConsumerSurface,
            consumerSession: expect.objectContaining(mockConsumerSession),
            consumerProfile: expect.objectContaining(mockConsumerProfile),
            consumerGroups: mockConsumerGroups,
            accessTags: [12n]
          })
        );
      }

      expect(mocks.consumerTokens.verify).toHaveBeenCalledWith({
        token: 'consumer-token',
        expectedType: 'consumer_token'
      });
      expect(mocks.db.consumerSession.findFirst).toHaveBeenCalledWith({
        where: {
          id: 'csn_1',
          tokenNonce: 'nonce-1',
          expiresAt: {
            gt: expect.any(Date)
          },
          loggedOutAt: null,
          consumerProfile: {
            organizationOid: 1n,
            status: 'active',
            surface: {
              id: 'csf_1',
              status: 'active',
              instance: accessibleInstanceWhere
            }
          }
        },
        include: expect.any(Object)
      });
    });

    it('should reject consumer tokens that belong to a different instance', async () => {
      let mockOrg = { id: 'org-1', oid: 1n, slug: 'test-org', name: 'Test Org' };
      let mockActor = { id: 'actor-1', organizationId: 'org-1' };
      let mockProject = { id: 'proj-1', name: 'Test Project' };
      let mockInstance = {
        id: 'inst-1',
        oid: 2n,
        slug: 'test-instance',
        project: mockProject
      };
      let mockMachineAccess = {
        type: 'instance_publishable',
        organization: mockOrg,
        actor: mockActor,
        instance: mockInstance
      };
      let mockApiKey = { id: 'key-1', oid: 55n, machineAccess: mockMachineAccess };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: mockApiKey
        } as any
      );
      mocks.db.consumerSession.findFirst.mockResolvedValue({
        oid: 77n,
        id: 'csn_1',
        tokenNonce: 'nonce-1',
        aresSessionId: null,
        consumerProfile: {
          oid: 88n,
          id: 'cop_1',
          email: 'test@example.com',
          surfaceOid: 22n,
          accessTagOid: 11n,
          personalConsumerGroupOid: 99n,
          surface: {
            id: 'csf_1',
            oid: 22n,
            status: 'active',
            instanceOid: 99n,
            publishableApiKeyOid: 55n,
            aresAppId: null
          }
        }
      });

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'pk_pub_123',
          context: mockContext,
          consumerSessionClientSecret: 'consumer-token'
        })
      ).rejects.toThrow(ServiceError);
    });

    it('should reject consumer tokens that belong to a different publishable key', async () => {
      let mockOrg = { id: 'org-1', oid: 1n, slug: 'test-org', name: 'Test Org' };
      let mockActor = { id: 'actor-1', organizationId: 'org-1' };
      let mockProject = { id: 'proj-1', name: 'Test Project' };
      let mockInstance = {
        id: 'inst-1',
        oid: 2n,
        slug: 'test-instance',
        project: mockProject
      };
      let mockMachineAccess = {
        type: 'instance_publishable',
        organization: mockOrg,
        actor: mockActor,
        instance: mockInstance
      };
      let mockApiKey = { id: 'key-1', oid: 55n, machineAccess: mockMachineAccess };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: mockApiKey
        } as any
      );
      mocks.db.consumerSession.findFirst.mockResolvedValue({
        oid: 77n,
        id: 'csn_1',
        tokenNonce: 'nonce-1',
        aresSessionId: null,
        consumerProfile: {
          oid: 88n,
          id: 'cop_1',
          email: 'test@example.com',
          surfaceOid: 22n,
          accessTagOid: 11n,
          personalConsumerGroupOid: 99n,
          surface: {
            id: 'csf_1',
            oid: 22n,
            status: 'active',
            instanceOid: 2n,
            publishableApiKeyOid: 99n,
            aresAppId: null
          }
        }
      });

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'pk_pub_123',
          context: mockContext,
          consumerSessionClientSecret: 'consumer-token'
        })
      ).rejects.toThrow(ServiceError);
    });

    it('should reject consumer tokens when used with secret instance keys', async () => {
      let mockOrg = { id: 'org-1', oid: 1n, slug: 'test-org' };
      let mockActor = { id: 'actor-1' };
      let mockProject = { id: 'proj-1' };
      let mockInstance = {
        id: 'inst-1',
        oid: 2n,
        slug: 'test-instance',
        project: mockProject
      };
      let mockMachineAccess = {
        type: 'instance_secret',
        organization: mockOrg,
        actor: mockActor,
        instance: mockInstance
      };
      let mockApiKey = { id: 'key-1', machineAccess: mockMachineAccess };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: mockApiKey
        } as any
      );

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'pk_sec_123',
          context: mockContext,
          consumerSessionClientSecret: 'consumer-token'
        })
      ).rejects.toThrow(ServiceError);
      expect(mocks.consumerTokens.verify).not.toHaveBeenCalled();
      expect(mocks.db.consumerSession.findFirst).not.toHaveBeenCalled();
    });

    it('should authenticate instance_secret token with broader scopes', async () => {
      let mockOrg = { id: 'org-1', oid: 1n, slug: 'test-org' };
      let mockActor = { id: 'actor-1', oid: 11n };
      let mockProject = { id: 'proj-1', oid: 21n };
      let mockInstance = {
        id: 'inst-1',
        oid: 2n,
        slug: 'test-instance',
        project: mockProject
      };
      let mockMachineAccess = {
        type: 'instance_secret',
        organization: mockOrg,
        actor: mockActor,
        instance: mockInstance
      };
      let mockApiKey = { id: 'key-1', machineAccess: mockMachineAccess };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: mockApiKey
        } as any
      );

      let result = await authenticationService.authenticate({
        type: 'api_key',
        apiKey: 'pk_sec_123',
        context: mockContext
      });

      expect(result.type).toBe('machine');
      if (result.type === 'machine') {
        expect(result.orgScopes).toEqual(instanceSecretTokenScopes);
        expect(result.orgScopes.length).toBeGreaterThan(instancePublishableTokenScopes.length);
        expect(result.auditScope).toEqual({
          organizationOid: 1n,
          instanceOid: 2n,
          organizationActorOid: 11n,
          actor: {
            type: 'org_actor',
            id: 'actor-1'
          },
          context: mockContext
        });
      }
    });

    it('should throw error if instance token is missing required fields', async () => {
      let mockMachineAccess = {
        type: 'instance_secret',
        organization: { id: 'org-1' },
        // Missing actor and instance
        actor: null,
        instance: null
      };
      let mockApiKey = { id: 'key-1', machineAccess: mockMachineAccess };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: mockApiKey
        } as any
      );

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'pk_invalid_123',
          context: mockContext
        })
      ).rejects.toThrow(ServiceError);
    });
  });

  describe('authenticateApiKey - instance consumer oauth tokens', () => {
    let mockOrg = { id: 'org-1', oid: 1n, slug: 'test-org', name: 'Test Org' };
    let mockActor = { id: 'actor-consumer', oid: 12n, organizationId: 'org-1' };
    let mockProject = { id: 'proj-1', oid: 21n, name: 'Test Project' };
    let mockInstance = { id: 'inst-1', oid: 2n, slug: 'test-instance', project: mockProject };
    let mockPortal = { id: 'portal-1', oid: 33n, status: 'active' };
    let mockUser = { id: 'user-1' };

    let createConsumerSession = (
      overrides: {
        session?: Record<string, unknown>;
        profile?: Record<string, unknown>;
        surface?: Record<string, unknown>;
      } = {}
    ) => ({
      oid: 77n,
      id: 'csn_oauth',
      tokenNonce: 'nonce-oauth',
      expiresAt: new Date(Date.now() + 60_000),
      loggedOutAt: null,
      ...overrides.session,
      consumerProfile: {
        oid: 88n,
        id: 'cop_1',
        status: 'active',
        email: 'consumer@example.com',
        instanceOid: 2n,
        surfaceOid: 22n,
        accessTagOid: 11n,
        personalConsumerGroupOid: 99n,
        ssoGroupIds: [],
        resourceActors: [],
        ...overrides.profile,
        surface: {
          id: 'csf_1',
          oid: 22n,
          type: 'portal',
          status: 'active',
          instanceOid: 2n,
          isInternal: false,
          portal: mockPortal,
          ...overrides.surface
        }
      }
    });

    let mockConsumerOAuthToken = (consumerSession: unknown) => {
      let mockMachineAccess = {
        type: 'instance_consumer',
        organization: mockOrg,
        actor: mockActor,
        instance: mockInstance,
        user: null
      };
      let oauthToken = {
        id: 'oauth-token-consumer',
        oauthAuthorization: {
          subjectType: 'consumer',
          consumerProfileOid: 88n,
          scopes: ['consumer#instance.profile:read', 'organization.instance:read'],
          user: mockUser,
          machineAccess: mockMachineAccess,
          consumerSession
        }
      };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          type: 'oauth_token',
          oauthToken
        } as any
      );

      return { oauthToken, mockMachineAccess };
    };

    it('attaches the linked consumer session as restrictions.consumer', async () => {
      let consumerSession = createConsumerSession();
      let { oauthToken, mockMachineAccess } = mockConsumerOAuthToken(consumerSession);
      mocks.db.consumerGroup.findMany.mockResolvedValue([
        { oid: 101n, id: 'cog_1', accessTagOid: 12n, isDefault: true, ssoGroupIds: [] }
      ]);

      let result = await authenticationService.authenticate({
        type: 'api_key',
        apiKey: 'metorial_oa_consumer',
        context: mockContext
      });

      expect(result.type).toBe('machine');
      if (result.type !== 'machine' || result.restrictions.type !== 'instance') {
        throw new Error('Expected instance machine auth');
      }

      expect(result.oauthToken).toEqual(oauthToken);
      expect(result.machineAccess).toEqual(mockMachineAccess);
      expect(result.user).toEqual(mockUser);
      expect(result.auditScope).toEqual({
        organizationOid: 1n,
        instanceOid: 2n,
        organizationActorOid: undefined,
        actor: {
          type: 'consumer_profile',
          id: 'cop_1'
        },
        context: mockContext
      });
      expect(result.restrictions.resourceActor).toEqual(
        expect.objectContaining({ id: 'rac-profile' })
      );
      expect(result.restrictions.consumer).toEqual(
        expect.objectContaining({
          consumerSurface: consumerSession.consumerProfile.surface,
          consumerSession,
          consumerProfile: consumerSession.consumerProfile,
          accessTags: [12n],
          portal: mockPortal
        })
      );
      expect(result.orgScopes).toEqual(
        expect.arrayContaining([
          ...instancePublishableTokenScopes,
          'consumer#instance.profile:read'
        ])
      );
      expect(new Set(result.orgScopes).size).toBe(result.orgScopes.length);
      expect(mocks.db.consumerSession.update).toHaveBeenCalledWith({
        where: { oid: 77n },
        data: { lastUsedAt: expect.any(Date) }
      });
    });

    it('rejects tokens whose consumer session has been logged out', async () => {
      mockConsumerOAuthToken(createConsumerSession({ session: { loggedOutAt: new Date() } }));

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'metorial_oa_consumer',
          context: mockContext
        })
      ).rejects.toThrow(ServiceError);
      expect(mocks.db.consumerSession.update).not.toHaveBeenCalled();
    });

    it('rejects tokens without a linked consumer session', async () => {
      mockConsumerOAuthToken(null);

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'metorial_oa_consumer',
          context: mockContext
        })
      ).rejects.toThrow(ServiceError);
    });

    it('rejects sessions on non-portal surfaces', async () => {
      mockConsumerOAuthToken(createConsumerSession({ surface: { type: 'cli' } }));

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'metorial_oa_consumer',
          context: mockContext
        })
      ).rejects.toThrow(ServiceError);
    });

    it('authenticates an internal CLI consumer only for its active organization member', async () => {
      let { oauthToken } = mockConsumerOAuthToken(
        createConsumerSession({
          profile: {
            organizationOid: 1n,
            organizationMemberOid: 3n,
            consumerOid: 4n,
            consumer: { userOid: 5n }
          },
          surface: {
            type: 'organization_members',
            isInternal: true,
            internalSurfaceUniqueIdentifier: 'cli',
            portal: null
          }
        })
      );
      Object.assign(oauthToken.oauthAuthorization, {
        oauthApplication: { type: 'cli_auth' },
        user: { oid: 5n, type: 'user', status: 'active' }
      });
      mocks.db.organizationMember.findFirst.mockResolvedValueOnce({ oid: 3n });
      mocks.db.consumerProfile.findMany.mockResolvedValue([]);

      let authenticate = () =>
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'metorial_oa_consumer',
          context: mockContext
        });

      await expect(authenticate()).resolves.toMatchObject({
        restrictions: { consumer: { consumerProfile: { id: 'cop_1' } } }
      });
      expect(mocks.db.organizationMember.findFirst).toHaveBeenCalledWith({
        where: { oid: 3n, organizationOid: 1n, userOid: 5n, status: 'active' },
        select: { oid: true }
      });
      mocks.db.organizationMember.findFirst.mockResolvedValueOnce(null);
      await expect(authenticate()).rejects.toThrow(ServiceError);
    });

    it('rejects sessions for a surface in another instance', async () => {
      mockConsumerOAuthToken(createConsumerSession({ surface: { instanceOid: 99n } }));

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'metorial_oa_consumer',
          context: mockContext
        })
      ).rejects.toThrow(ServiceError);
    });

    it('rejects deleted consumer profiles', async () => {
      mockConsumerOAuthToken(createConsumerSession({ profile: { status: 'deleted' } }));

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'metorial_oa_consumer',
          context: mockContext
        })
      ).rejects.toThrow(ServiceError);
    });

    it('rejects an additional consumer session client secret', async () => {
      mockConsumerOAuthToken(createConsumerSession());

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'metorial_oa_consumer',
          context: mockContext,
          consumerSessionClientSecret: 'consumer-token'
        })
      ).rejects.toThrow(ServiceError);
      expect(mocks.consumerTokens.verify).not.toHaveBeenCalled();
    });

    it('rejects instance consumer machine access used through an api key', async () => {
      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          type: 'api_key',
          secret: {
            apiKey: {
              id: 'key-1',
              machineAccess: {
                type: 'instance_consumer',
                organization: mockOrg,
                actor: mockActor,
                instance: mockInstance
              }
            }
          }
        } as any
      );

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'metorial_sk_consumer',
          context: mockContext
        })
      ).rejects.toThrow(ServiceError);
    });
  });

  describe('authenticateApiKey - organization tokens', () => {
    it('should authenticate organization_management token', async () => {
      let mockOrg = { id: 'org-1', oid: 1n, slug: 'test-org', name: 'Test Org' };
      let mockActor = { id: 'actor-1', oid: 11n, organizationId: 'org-1' };
      let mockMachineAccess = {
        type: 'organization_management',
        organization: mockOrg,
        actor: mockActor
      };
      let mockApiKey = { id: 'key-1', machineAccess: mockMachineAccess };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: mockApiKey
        } as any
      );

      let result = await authenticationService.authenticate({
        type: 'api_key',
        apiKey: 'pk_org_123',
        context: mockContext
      });

      expect(result.type).toBe('machine');
      if (result.type === 'machine') {
        expect(result.apiKey).toEqual(mockApiKey);
        expect(result.machineAccess).toEqual(mockMachineAccess);
        expect(result.orgScopes).toEqual(orgManagementTokenScopes);
        expect(result.auditScope).toEqual({
          organizationOid: 1n,
          instanceOid: undefined,
          organizationActorOid: 11n,
          actor: {
            type: 'org_actor',
            id: 'actor-1'
          },
          context: mockContext
        });
        expect(result.restrictions.type).toBe('organization');
        if (result.restrictions.type === 'organization') {
          expect(result.restrictions.organization).toEqual(mockOrg);
          expect(result.restrictions.actor).toEqual(mockActor);
        }
      }
    });

    it('uses machine access user fallback for oauth organization tokens', async () => {
      let mockOrg = { id: 'org-1', oid: 1n, slug: 'test-org', name: 'Test Org' };
      let mockActor = { id: 'actor-1', oid: 11n, organizationId: 'org-1' };
      let mockUser = { id: 'user-1' };
      let mockMachineAccess = {
        type: 'organization_management',
        organization: mockOrg,
        actor: mockActor,
        user: mockUser
      };
      let mockOAuthToken = {
        id: 'oauth-token-1',
        oauthAuthorization: {
          scopes: ['organization:read'],
          user: null,
          machineAccess: mockMachineAccess
        }
      };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          type: 'oauth_token',
          oauthToken: mockOAuthToken
        } as any
      );

      let result = await authenticationService.authenticate({
        type: 'api_key',
        apiKey: 'metorial_oa_123',
        context: mockContext
      });

      expect(result.type).toBe('machine');
      if (result.type === 'machine') {
        expect(result.oauthToken).toEqual(mockOAuthToken);
        expect(result.user).toEqual(mockUser);
        expect(result.orgScopes).toEqual(['organization:read']);
      }
    });

    it('should throw error if organization token is missing required fields', async () => {
      let mockMachineAccess = {
        type: 'organization_management',
        organization: { id: 'org-1' },
        actor: null // Missing actor
      };
      let mockApiKey = { id: 'key-1', machineAccess: mockMachineAccess };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: mockApiKey
        } as any
      );

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'pk_invalid_123',
          context: mockContext
        })
      ).rejects.toThrow(ServiceError);
    });

    it('should not include user scopes in organization_management token', async () => {
      let mockOrg = { id: 'org-1', oid: 1n, slug: 'test-org' };
      let mockActor = { id: 'actor-1', oid: 11n };
      let mockMachineAccess = {
        type: 'organization_management',
        organization: mockOrg,
        actor: mockActor
      };
      let mockApiKey = { id: 'key-1', machineAccess: mockMachineAccess };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: mockApiKey
        } as any
      );

      let result = await authenticationService.authenticate({
        type: 'api_key',
        apiKey: 'pk_org_123',
        context: mockContext
      });

      if (result.type === 'machine') {
        expect(result.orgScopes).not.toContain('user:read');
        expect(result.orgScopes).not.toContain('user:write');
      }
    });

    it('should reject consumer tokens on organization management keys', async () => {
      let mockOrg = { id: 'org-1', slug: 'test-org', name: 'Test Org' };
      let mockActor = { id: 'actor-1', organizationId: 'org-1' };
      let mockMachineAccess = {
        type: 'organization_management',
        organization: mockOrg,
        actor: mockActor
      };
      let mockApiKey = { id: 'key-1', machineAccess: mockMachineAccess };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: mockApiKey
        } as any
      );

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'pk_org_123',
          context: mockContext,
          consumerSessionClientSecret: 'consumer-token'
        })
      ).rejects.toThrow(ServiceError);
    });
  });

  describe('authenticateApiKey - fine grained tokens', () => {
    it('should reject consumer tokens on fine grained keys', async () => {
      vi.mocked(UnifiedApiKey.from).mockReturnValue({
        type: 'fine_grained_token'
      } as any);

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'metorial_fk_abc',
          context: mockContext,
          consumerSessionClientSecret: 'consumer-token'
        })
      ).rejects.toThrow(ServiceError);

      expect(fineGrainedAuthService.authenticateWithFineGrainedToken).not.toHaveBeenCalled();
    });
  });

  describe('authenticateApiKey - invalid tokens', () => {
    it.each(['metorial_pma_abc123', 'metorial_pmr_abc123'])(
      'should reject public MCP token %s before any lookup',
      async apiKey => {
        await expect(
          authenticationService.authenticate({
            type: 'api_key',
            apiKey,
            context: mockContext
          })
        ).rejects.toThrow(/Public MCP access tokens can only be used/);

        expect(UnifiedApiKey.from).not.toHaveBeenCalled();
        expect(
          machineAccessAuthService.authenticateWithMachineAccessToken
        ).not.toHaveBeenCalled();
      }
    );

    it('should throw error for unknown token type', async () => {
      let mockMachineAccess = {
        type: 'unknown_type',
        organization: { id: 'org-1' },
        actor: { id: 'actor-1' }
      };
      let mockApiKey = { id: 'key-1', machineAccess: mockMachineAccess };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: mockApiKey
        } as any
      );

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'pk_unknown_123',
          context: mockContext
        })
      ).rejects.toThrow(ServiceError);
    });

    it('should throw unauthorized error with appropriate message', async () => {
      let mockMachineAccess = {
        type: 'invalid_type',
        organization: null,
        actor: null
      };
      let mockApiKey = { id: 'key-1', machineAccess: mockMachineAccess };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: mockApiKey
        } as any
      );

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'pk_invalid_123',
          context: mockContext
        })
      ).rejects.toThrow(ServiceError);
    });

    it('should handle authentication service rejection', async () => {
      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockRejectedValue(
        new ServiceError(unauthorizedError({ message: 'Invalid API key' }))
      );

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'pk_invalid_123',
          context: mockContext
        })
      ).rejects.toThrow();
    });
  });

  describe('edge cases', () => {
    it('should handle empty session secret', async () => {
      vi.mocked(userAuthService.authenticateWithSessionSecret).mockRejectedValue(
        new Error('Invalid session secret')
      );

      await expect(
        authenticationService.authenticate({
          type: 'user_session',
          sessionClientSecret: '',
          context: mockContext
        })
      ).rejects.toThrow();
    });

    it('should handle empty api key', async () => {
      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockRejectedValue(
        new Error('Invalid API key')
      );

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: '',
          context: mockContext
        })
      ).rejects.toThrow();
    });

    it('should preserve context through authentication chain', async () => {
      let customContext = {
        requestId: 'req-123',
        timestamp: Date.now(),
        custom: 'data'
      } as any;

      vi.mocked(userAuthService.authenticateWithSessionSecret).mockResolvedValue({
        user: { id: 'user-1' },
        session: { id: 'session-1' }
      } as any);

      await authenticationService.authenticate({
        type: 'user_session',
        sessionClientSecret: 'secret',
        context: customContext
      });

      expect(userAuthService.authenticateWithSessionSecret).toHaveBeenCalledWith(
        expect.objectContaining({
          context: customContext
        })
      );
    });

    it('should handle machine access with partial data', async () => {
      let mockMachineAccess = {
        type: 'instance_publishable',
        organization: { id: 'org-1' },
        actor: { id: 'actor-1' },
        instance: null // Missing instance
      };
      let mockApiKey = { id: 'key-1', machineAccess: mockMachineAccess };

      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: mockApiKey
        } as any
      );

      await expect(
        authenticationService.authenticate({
          type: 'api_key',
          apiKey: 'pk_partial_123',
          context: mockContext
        })
      ).rejects.toThrow();
    });
  });

  describe('scope verification', () => {
    it('should assign correct scopes for each token type', async () => {
      // Test instance_publishable
      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: {
            id: 'key-1',
            machineAccess: {
              type: 'instance_publishable',
              organization: { id: 'org-1' },
              actor: { id: 'actor-1' },
              instance: { id: 'inst-1', slug: 'inst', project: { id: 'proj-1' } }
            }
          }
        } as any
      );

      let result1 = await authenticationService.authenticate({
        type: 'api_key',
        apiKey: 'pk_pub',
        context: mockContext
      });

      expect(result1.type).toBe('machine');
      if (result1.type === 'machine') {
        expect(result1.orgScopes).toEqual(instancePublishableTokenScopes);
      }

      // Test instance_secret
      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: {
            id: 'key-2',
            machineAccess: {
              type: 'instance_secret',
              organization: { id: 'org-1' },
              actor: { id: 'actor-1' },
              instance: { id: 'inst-1', slug: 'inst', project: { id: 'proj-1' } }
            }
          }
        } as any
      );

      let result2 = await authenticationService.authenticate({
        type: 'api_key',
        apiKey: 'pk_sec',
        context: mockContext
      });

      if (result2.type === 'machine') {
        expect(result2.orgScopes).toEqual(instanceSecretTokenScopes);
      }

      // Test organization_management
      vi.mocked(machineAccessAuthService.authenticateWithMachineAccessToken).mockResolvedValue(
        {
          apiKey: {
            id: 'key-3',
            machineAccess: {
              type: 'organization_management',
              organization: { id: 'org-1' },
              actor: { id: 'actor-1' }
            }
          }
        } as any
      );

      let result3 = await authenticationService.authenticate({
        type: 'api_key',
        apiKey: 'pk_org',
        context: mockContext
      });

      if (result3.type === 'machine') {
        expect(result3.orgScopes).toEqual(orgManagementTokenScopes);
      }
    });
  });
});
