import { ServiceError } from '@lowerdeck/error';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Mock external dependencies
vi.mock('@metorial/queue', () => ({
  createQueue: vi.fn().mockImplementation(config => ({
    name: config.name,
    add: vi.fn(),
    addMany: vi.fn(),
    process: vi.fn(handler => ({ handler }))
  })),
  combineQueueProcessors: vi.fn(processors => processors),
  QueueRetryError: class QueueRetryError extends Error {
    constructor(message?: string) {
      super(message);
      this.name = 'QueueRetryError';
    }
  }
}));

vi.mock('@metorial/db', () => ({
  db: {
    organization: {
      create: vi.fn(),
      update: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn()
    },
    fileReference: {
      deleteMany: vi.fn()
    },
    organizationMember: {
      update: vi.fn()
    },
    namespaceProperty: {
      findMany: vi.fn().mockResolvedValue([])
    },
    project: {
      findMany: vi.fn().mockResolvedValue([])
    }
  },
  ID: {
    generateId: vi.fn()
  },
  addAfterTransactionHook: vi.fn(async callback => await callback()),
  addAwaitedAfterTransactionHook: vi.fn(async callback => await callback()),
  withTransaction: vi.fn(callback =>
    callback({
      organization: {
        create: vi.fn(),
        update: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn()
      },
      fileReference: {
        deleteMany: vi.fn()
      },
      organizationMember: {
        update: vi.fn()
      }
    })
  )
}));

vi.mock('@metorial/fabric', () => ({
  Fabric: {
    fire: vi.fn()
  }
}));

vi.mock('@lowerdeck/pagination', () => ({
  Paginator: {
    create: vi.fn(fn => fn)
  }
}));

vi.mock('@lowerdeck/service', () => ({
  Service: {
    create: vi.fn((name, factory) => ({
      build: () => factory()
    }))
  }
}));

vi.mock('@lowerdeck/slugify', () => ({
  createSlugGenerator: vi.fn(() => vi.fn().mockResolvedValue('test-org-slug'))
}));

vi.mock('date-fns', () => ({
  differenceInMinutes: vi.fn()
}));

vi.mock('@metorial/config', () => ({
  getConfig: vi.fn(() => ({
    urls: {
      filesUrl: 'https://files.example.com'
    }
  }))
}));

vi.mock('@metorial/module-file', () => ({
  fileService: {
    getFileById: vi.fn()
  },
  fileLinkService: {
    createFileLink: vi.fn()
  },
  fileReferenceService: {
    upsertFileReference: vi.fn(),
    deleteFileReferenceByIdAndCleanup: vi.fn()
  },
  resolveOwnerScope: vi.fn()
}));

// Mock organizationActorService
vi.mock('../src/services/organizationActor', () => ({
  organizationActorService: {
    createOrganizationActor: vi.fn()
  }
}));

// Mock organizationMemberService
vi.mock('../src/services/organizationMember', () => ({
  organizationMemberService: {
    createOrganizationMember: vi.fn()
  }
}));

// Mock projectService
vi.mock('../src/services/project', () => ({
  projectService: {
    getAllProjects: vi.fn()
  }
}));

vi.mock('../src/services/authBootstrap', () => ({
  authBootstrapService: {
    ensureOrganizationAuthVersionV2: vi.fn()
  }
}));

// Mock syncProfileQueue
vi.mock('../src/queues/syncProfile', () => ({
  syncProfileQueue: {
    add: vi.fn()
  }
}));

vi.mock('../src/queues/syncBrand', () => ({
  syncBrandQueue: {
    add: vi.fn(),
    addMany: vi.fn()
  },
  syncBrandOrganizationQueue: {
    add: vi.fn()
  }
}));

vi.mock('@metorial-subspace/module-tenant', () => ({
  metorialResourceService: {
    syncOrganization: vi.fn(),
    syncProject: vi.fn(),
    syncInstance: vi.fn()
  },
  terminateTenantScope: vi.fn(),
  setTenantScopeSuspended: vi.fn()
}));

vi.mock('../src/internal/resourceDeletionLedger', () => ({
  scheduleResourceDeletion: vi.fn(),
  cancelResourceDeletion: vi.fn()
}));

import { db, ID, withTransaction } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { fileReferenceService } from '@metorial/module-file';
import { differenceInMinutes } from 'date-fns';
import { syncProfileQueue } from '../src/queues/syncProfile';
import { organizationService } from '../src/services/organization';
import { organizationActorService } from '../src/services/organizationActor';
import { authBootstrapService } from '../src/services/authBootstrap';
import { organizationMemberService } from '../src/services/organizationMember';
import {
  metorialResourceService,
  setTenantScopeSuspended,
  terminateTenantScope
} from '@metorial-subspace/module-tenant';
import { scheduleResourceDeletion } from '../src/internal/resourceDeletionLedger';

describe('OrganizationService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authBootstrapService.ensureOrganizationAuthVersionV2).mockResolvedValue(
      {} as any
    );
  });

  describe('createOrganization', () => {
    it('should create organization with system actor and admin member', async () => {
      let mockUser = {
        id: 'user-1',
        oid: 1,
        name: 'John Doe',
        email: 'john@example.com'
      };
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        status: 'active',
        type: 'default',
        slug: 'test-org',
        name: 'Test Org',
        image: { type: 'default' }
      };
      let mockSystemActor = {
        id: 'actor-system',
        oid: 1,
        type: 'system',
        name: 'Metorial',
        isSystem: true
      };
      let mockMember = {
        id: 'member-1',
        oid: 1,
        status: 'active',
        role: 'admin',
        userId: 'user-1',
        organizationId: 'org-1'
      };
      let mockMemberActor = {
        id: 'actor-member',
        oid: 2,
        type: 'member'
      };

      vi.mocked(ID.generateId).mockResolvedValue('org-1');
      vi.mocked(organizationActorService.createOrganizationActor).mockResolvedValue(
        mockSystemActor as any
      );
      vi.mocked(authBootstrapService.ensureOrganizationAuthVersionV2).mockResolvedValue(
        {} as any
      );
      vi.mocked(organizationMemberService.createOrganizationMember).mockResolvedValue({
        ...mockMember,
        actor: mockMemberActor
      } as any);
      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            create: vi.fn().mockResolvedValue(mockOrg)
          }
        };
        return callback(mockDb as any);
      });

      let result = await organizationService.createOrganization({
        input: {
          name: 'Test Org'
        },
        context: {} as any,
        performedBy: mockUser as any
      });

      expect(result.organization).toEqual(mockOrg);
      expect(result.member).toMatchObject(mockMember);
      expect(result.actor).toEqual(mockMemberActor);
      expect(ID.generateId).toHaveBeenCalledWith('organization');
      expect(Fabric.fire).toHaveBeenCalledWith(
        'organization.created:before',
        expect.any(Object)
      );
      expect(Fabric.fire).toHaveBeenCalledWith(
        'organization.created:after',
        expect.objectContaining({
          organization: mockOrg,
          performedBy: mockUser
        })
      );
      expect(Fabric.fire).toHaveBeenCalledWith('organization.initialized:after', {
        organization: mockOrg,
        auditScope: expect.objectContaining({
          organizationOid: mockOrg.oid,
          organizationActorOid: mockMemberActor.oid,
          actor: {
            type: 'org_actor',
            id: mockMemberActor.id
          }
        })
      });
      expect(authBootstrapService.ensureOrganizationAuthVersionV2).toHaveBeenCalledWith(
        expect.objectContaining({
          organization: mockOrg,
          auditScope: expect.objectContaining({
            organizationOid: mockOrg.oid,
            organizationActorOid: mockSystemActor.oid,
            actor: {
              type: 'org_actor',
              id: mockSystemActor.id
            }
          })
        })
      );
      expect(metorialResourceService.syncOrganization).toHaveBeenCalledWith(mockOrg);
    });

    it('should create organization with custom image', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let customImage = { type: 'url', url: 'https://example.com/logo.png' };
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        image: customImage
      };
      let mockSystemActor = { id: 'actor-system', oid: 1 };
      let mockMember = { id: 'member-1', oid: 1, actor: { id: 'actor-member' } };

      vi.mocked(ID.generateId).mockResolvedValue('org-1');
      vi.mocked(organizationActorService.createOrganizationActor).mockResolvedValue(
        mockSystemActor as any
      );
      vi.mocked(organizationMemberService.createOrganizationMember).mockResolvedValue(
        mockMember as any
      );
      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            create: vi.fn().mockResolvedValue(mockOrg)
          }
        };
        return callback(mockDb as any);
      });

      let result = await organizationService.createOrganization({
        input: {
          name: 'Test Org',
          image: customImage as any
        },
        context: {} as any,
        performedBy: mockUser as any
      });

      expect(result.organization.image).toEqual(customImage);
    });

    it('should use default image when not provided', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        image: { type: 'default' }
      };
      let mockSystemActor = { id: 'actor-system', oid: 1 };
      let mockMember = { id: 'member-1', oid: 1, actor: { id: 'actor-member' } };

      vi.mocked(ID.generateId).mockResolvedValue('org-1');
      vi.mocked(organizationActorService.createOrganizationActor).mockResolvedValue(
        mockSystemActor as any
      );
      vi.mocked(organizationMemberService.createOrganizationMember).mockResolvedValue(
        mockMember as any
      );
      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            create: vi.fn().mockResolvedValue(mockOrg)
          }
        };
        return callback(mockDb as any);
      });

      let result = await organizationService.createOrganization({
        input: {
          name: 'Test Org'
        },
        context: {} as any,
        performedBy: mockUser as any
      });

      expect(result.organization.image).toEqual({ type: 'default' });
    });

    it('should create system actor with correct properties', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1 };
      let mockSystemActor = { id: 'actor-system', oid: 1 };
      let mockMember = { id: 'member-1', oid: 1, actor: { id: 'actor-member' } };

      vi.mocked(ID.generateId).mockResolvedValue('org-1');
      vi.mocked(organizationActorService.createOrganizationActor).mockResolvedValue(
        mockSystemActor as any
      );
      vi.mocked(organizationMemberService.createOrganizationMember).mockResolvedValue(
        mockMember as any
      );
      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            create: vi.fn().mockResolvedValue(mockOrg)
          }
        };
        return callback(mockDb as any);
      });

      await organizationService.createOrganization({
        input: {
          name: 'Test Org'
        },
        context: {} as any,
        performedBy: mockUser as any
      });

      expect(organizationActorService.createOrganizationActor).toHaveBeenCalledWith({
        input: {
          type: 'primary_system',
          name: 'Metorial',
          image: {
            type: 'url',
            url: 'https://cdn.metorial.com/2025-06-13--14-59-55/logos/metorial/primary_logo/raw.svg'
          }
        },
        organization: mockOrg,
        auditScope: expect.objectContaining({
          organizationOid: mockOrg.oid,
          actor: {
            type: 'system',
            id: 'organization_creation',
            metadata: { userId: mockUser.id }
          }
        })
      });
    });

    it('should create admin member with correct properties', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1 };
      let mockSystemActor = { id: 'actor-system', oid: 1 };
      let mockMember = { id: 'member-1', oid: 1, actor: { id: 'actor-member' } };

      vi.mocked(ID.generateId).mockResolvedValue('org-1');
      vi.mocked(organizationActorService.createOrganizationActor).mockResolvedValue(
        mockSystemActor as any
      );
      vi.mocked(organizationMemberService.createOrganizationMember).mockResolvedValue(
        mockMember as any
      );
      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            create: vi.fn().mockResolvedValue(mockOrg)
          }
        };
        return callback(mockDb as any);
      });

      await organizationService.createOrganization({
        input: {
          name: 'Test Org'
        },
        context: {} as any,
        performedBy: mockUser as any
      });

      expect(organizationMemberService.createOrganizationMember).toHaveBeenCalledWith({
        user: mockUser,
        organization: mockOrg,
        input: { role: 'admin' },
        auditScope: expect.objectContaining({
          organizationOid: mockOrg.oid,
          organizationActorOid: mockSystemActor.oid,
          actor: {
            type: 'org_actor',
            id: mockSystemActor.id
          }
        })
      });
    });

    it('should queue profile sync with 5000ms delay', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1 };
      let mockSystemActor = { id: 'actor-system', oid: 1 };
      let mockMember = { id: 'member-1', oid: 1, actor: { id: 'actor-member' } };

      vi.mocked(ID.generateId).mockResolvedValue('org-1');
      vi.mocked(organizationActorService.createOrganizationActor).mockResolvedValue(
        mockSystemActor as any
      );
      vi.mocked(organizationMemberService.createOrganizationMember).mockResolvedValue(
        mockMember as any
      );
      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            create: vi.fn().mockResolvedValue(mockOrg)
          }
        };
        return callback(mockDb as any);
      });

      await organizationService.createOrganization({
        input: {
          name: 'Test Org'
        },
        context: {} as any,
        performedBy: mockUser as any
      });

      expect(syncProfileQueue.add).toHaveBeenCalledWith(
        { organizationId: 'org-1' },
        { delay: 5000 }
      );
    });

    it('should handle transaction failures', async () => {
      vi.mocked(withTransaction).mockRejectedValue(new Error('Transaction failed'));

      await expect(
        organizationService.createOrganization({
          input: {
            name: 'Test Org'
          },
          context: {} as any,
          performedBy: { id: 'user-1', oid: 1 } as any
        })
      ).rejects.toThrow('Transaction failed');
    });

    it('should create organization with status active', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1, status: 'active' };
      let mockSystemActor = { id: 'actor-system', oid: 1 };
      let mockMember = { id: 'member-1', oid: 1, actor: { id: 'actor-member' } };

      vi.mocked(ID.generateId).mockResolvedValue('org-1');
      vi.mocked(organizationActorService.createOrganizationActor).mockResolvedValue(
        mockSystemActor as any
      );
      vi.mocked(organizationMemberService.createOrganizationMember).mockResolvedValue(
        mockMember as any
      );
      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            create: vi.fn().mockResolvedValue(mockOrg)
          }
        };
        return callback(mockDb as any);
      });

      let result = await organizationService.createOrganization({
        input: {
          name: 'Test Org'
        },
        context: {} as any,
        performedBy: mockUser as any
      });

      expect(result.organization.status).toBe('active');
    });

    it('should create organization with type default', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1, type: 'default' };
      let mockSystemActor = { id: 'actor-system', oid: 1 };
      let mockMember = { id: 'member-1', oid: 1, actor: { id: 'actor-member' } };

      vi.mocked(ID.generateId).mockResolvedValue('org-1');
      vi.mocked(organizationActorService.createOrganizationActor).mockResolvedValue(
        mockSystemActor as any
      );
      vi.mocked(organizationMemberService.createOrganizationMember).mockResolvedValue(
        mockMember as any
      );
      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            create: vi.fn().mockResolvedValue(mockOrg)
          }
        };
        return callback(mockDb as any);
      });

      let result = await organizationService.createOrganization({
        input: {
          name: 'Test Org'
        },
        context: {} as any,
        performedBy: mockUser as any
      });

      expect(result.organization.type).toBe('default');
    });
  });

  describe('updateOrganization', () => {
    it('should update organization name', async () => {
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        status: 'active',
        name: 'Old Name'
      };
      let updatedOrg = {
        ...mockOrg,
        name: 'New Name'
      };
      let mockPerformedBy = { id: 'actor-1', oid: 1 };

      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            update: vi.fn().mockResolvedValue(updatedOrg)
          }
        };
        return callback(mockDb as any);
      });

      let result = await organizationService.updateOrganization({
        input: {
          name: 'New Name'
        },
        organization: mockOrg as any,
        auditScope: {} as any
      });

      expect(result.name).toBe('New Name');
      expect(Fabric.fire).toHaveBeenCalledWith(
        'organization.updated:before',
        expect.any(Object)
      );
      expect(Fabric.fire).toHaveBeenCalledWith(
        'organization.updated:after',
        expect.objectContaining({
          organization: updatedOrg,
          previousOrganization: mockOrg
        })
      );
      expect(metorialResourceService.syncOrganization).toHaveBeenCalledWith(updatedOrg);
    });

    it('should normalize and persist a custom magic MCP origin', async () => {
      let mockOrg = { id: 'org-1', oid: 1, status: 'active' };
      let updatedOrg = { ...mockOrg, magicMcpOrigin: 'https://mcp.acme.com' };

      let updateMock = vi.fn().mockResolvedValue(updatedOrg);
      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = { organization: { update: updateMock } };
        return callback(mockDb as any);
      });

      let result = await organizationService.updateOrganization({
        input: {
          // extra path/query should be stripped down to just the origin
          magicMcpOrigin: 'https://mcp.acme.com/some/path?x=1'
        },
        organization: mockOrg as any,
        auditScope: {} as any
      });

      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ magicMcpOrigin: 'https://mcp.acme.com' })
        })
      );
      expect(result.magicMcpOrigin).toBe('https://mcp.acme.com');
    });

    it('should clear the magic MCP origin when given an empty string', async () => {
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        status: 'active',
        magicMcpOrigin: 'https://old.com'
      };
      let updateMock = vi.fn().mockResolvedValue({ ...mockOrg, magicMcpOrigin: null });
      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = { organization: { update: updateMock } };
        return callback(mockDb as any);
      });

      await organizationService.updateOrganization({
        input: { magicMcpOrigin: '' },
        organization: mockOrg as any,
        auditScope: {} as any
      });

      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ magicMcpOrigin: null }) })
      );
    });

    it('should reject an invalid magic MCP origin', async () => {
      let mockOrg = { id: 'org-1', oid: 1, status: 'active' };

      await expect(
        organizationService.updateOrganization({
          input: { magicMcpOrigin: 'not-a-url' },
          organization: mockOrg as any,
          auditScope: {} as any
        })
      ).rejects.toThrow();
    });

    it('should reject a non-http(s) magic MCP origin', async () => {
      let mockOrg = { id: 'org-1', oid: 1, status: 'active' };

      await expect(
        organizationService.updateOrganization({
          input: { magicMcpOrigin: 'ftp://mcp.acme.com' },
          organization: mockOrg as any,
          auditScope: {} as any
        })
      ).rejects.toThrow();
    });

    it('should leave magic MCP origin untouched when not provided', async () => {
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        status: 'active',
        magicMcpOrigin: 'https://mcp.acme.com'
      };
      let updateMock = vi.fn().mockResolvedValue(mockOrg);
      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = { organization: { update: updateMock } };
        return callback(mockDb as any);
      });

      await organizationService.updateOrganization({
        input: { name: 'New Name' },
        organization: mockOrg as any,
        auditScope: {} as any
      });

      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ magicMcpOrigin: undefined })
        })
      );
    });

    it('should update organization image', async () => {
      let mockOrg = { id: 'org-1', oid: 1, status: 'active' };
      let newImage = { type: 'url', url: 'https://example.com/new-logo.png' };
      let updatedOrg = {
        ...mockOrg,
        image: newImage
      };
      let mockPerformedBy = { id: 'actor-1', oid: 1 };

      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            update: vi.fn().mockResolvedValue(updatedOrg)
          }
        };
        return callback(mockDb as any);
      });

      let result = await organizationService.updateOrganization({
        input: {
          image: newImage as any
        },
        organization: mockOrg as any,
        auditScope: {} as any
      });

      expect(result.image).toEqual(newImage);
    });

    it('should release the previous file reference when image changes', async () => {
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        status: 'active',
        image: {
          type: 'file',
          fileId: 'fil_old',
          fileLinkId: 'flk_old',
          fileReferenceId: 'frf_old',
          fileUrl: 'https://files.example.com/files/fil_old/key'
        }
      };
      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            update: vi.fn().mockResolvedValue({
              ...mockOrg,
              image: { type: 'default' }
            })
          }
        };
        return callback(mockDb as any);
      });

      await organizationService.updateOrganization({
        input: {
          image: { type: 'default' } as any
        },
        organization: mockOrg as any,
        auditScope: {} as any
      });

      expect(fileReferenceService.deleteFileReferenceByIdAndCleanup).toHaveBeenCalledWith({
        fileReferenceId: 'frf_old'
      });
    });

    it('should update both name and image', async () => {
      let mockOrg = { id: 'org-1', oid: 1, status: 'active' };
      let newImage = { type: 'url', url: 'https://example.com/logo.png' };
      let updatedOrg = {
        ...mockOrg,
        name: 'Updated Org',
        image: newImage
      };
      let mockPerformedBy = { id: 'actor-1', oid: 1 };

      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            update: vi.fn().mockResolvedValue(updatedOrg)
          }
        };
        return callback(mockDb as any);
      });

      let result = await organizationService.updateOrganization({
        input: {
          name: 'Updated Org',
          image: newImage as any
        },
        organization: mockOrg as any,
        auditScope: {} as any
      });

      expect(result.name).toBe('Updated Org');
      expect(result.image).toEqual(newImage);
    });

    it('should queue profile sync with 5000ms delay', async () => {
      let mockOrg = { id: 'org-1', oid: 1, status: 'active' };
      let updatedOrg = { ...mockOrg, name: 'Updated' };
      let mockPerformedBy = { id: 'actor-1', oid: 1 };

      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            update: vi.fn().mockResolvedValue(updatedOrg)
          }
        };
        return callback(mockDb as any);
      });

      await organizationService.updateOrganization({
        input: {
          name: 'Updated'
        },
        organization: mockOrg as any,
        auditScope: {} as any
      });

      expect(syncProfileQueue.add).toHaveBeenCalledWith(
        { organizationId: 'org-1' },
        { delay: 5000 }
      );
    });

    it('should reject slug updates when another organization has the current slug', async () => {
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        status: 'active',
        slug: 'old-slug',
        previousSlugs: []
      };
      let update = vi.fn();

      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            findFirst: vi.fn().mockResolvedValue({ id: 'org-2' }),
            update
          },
          cellOrganization: {
            findFirst: vi.fn().mockResolvedValue(null)
          }
        };
        return callback(mockDb as any);
      });

      await expect(
        organizationService.updateOrganization({
          input: {
            slug: 'new-slug'
          },
          organization: mockOrg as any,
          auditScope: {} as any
        })
      ).rejects.toThrow(ServiceError);

      expect(update).not.toHaveBeenCalled();
    });

    it('should reclaim previous slug conflicts and keep slug history on update', async () => {
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        status: 'active',
        slug: 'old-slug',
        previousSlugs: ['older-slug', 'new-slug']
      };
      let updatedOrg = {
        ...mockOrg,
        slug: 'new-slug',
        previousSlugs: ['older-slug', 'old-slug']
      };
      let update = vi
        .fn()
        .mockResolvedValueOnce({ oid: 2, previousSlugs: ['kept-slug'] })
        .mockResolvedValueOnce(updatedOrg);

      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            findFirst: vi.fn().mockResolvedValue(null),
            findMany: vi.fn().mockResolvedValue([
              {
                oid: 2,
                previousSlugs: ['new-slug', 'kept-slug']
              }
            ]),
            update
          },
          cellOrganization: {
            findFirst: vi.fn().mockResolvedValue(null)
          }
        };
        return callback(mockDb as any);
      });

      let result = await organizationService.updateOrganization({
        input: {
          slug: 'new-slug'
        },
        organization: mockOrg as any,
        auditScope: {} as any
      });

      expect(result).toEqual(updatedOrg);
      expect(update).toHaveBeenCalledWith({
        where: { oid: 2 },
        data: {
          previousSlugs: ['kept-slug']
        }
      });
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'org-1' },
          data: expect.objectContaining({
            slug: 'new-slug',
            previousSlugs: ['older-slug', 'old-slug']
          })
        })
      );
    });

    it('should throw forbidden error when organization is deleted', async () => {
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        status: 'deleted'
      };
      let mockPerformedBy = { id: 'actor-1', oid: 1 };

      await expect(
        organizationService.updateOrganization({
          input: {
            name: 'New Name'
          },
          organization: mockOrg as any,
          auditScope: {} as any
        })
      ).rejects.toThrow(ServiceError);
    });

    it('should throw forbidden error when organization is inactive', async () => {
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        status: 'inactive'
      };
      let mockPerformedBy = { id: 'actor-1', oid: 1 };

      await expect(
        organizationService.updateOrganization({
          input: {
            name: 'New Name'
          },
          organization: mockOrg as any,
          auditScope: {} as any
        })
      ).rejects.toThrow(ServiceError);
    });

    it('should handle empty input', async () => {
      let mockOrg = { id: 'org-1', oid: 1, status: 'active' };
      let updatedOrg = { ...mockOrg };
      let mockPerformedBy = { id: 'actor-1', oid: 1 };

      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            update: vi.fn().mockResolvedValue(updatedOrg)
          }
        };
        return callback(mockDb as any);
      });

      let result = await organizationService.updateOrganization({
        input: {},
        organization: mockOrg as any,
        auditScope: {} as any
      });

      expect(result).toEqual(updatedOrg);
    });

    it('should handle transaction failures', async () => {
      let mockOrg = { id: 'org-1', oid: 1, status: 'active' };
      let mockPerformedBy = { id: 'actor-1', oid: 1 };

      vi.mocked(withTransaction).mockRejectedValue(new Error('Transaction failed'));

      await expect(
        organizationService.updateOrganization({
          input: {
            name: 'New Name'
          },
          organization: mockOrg as any,
          auditScope: {} as any
        })
      ).rejects.toThrow('Transaction failed');
    });
  });

  describe('deleteOrganization', () => {
    let setupDeleteTransaction = (updateCount: number) => {
      let pendingOrg = {
        id: 'org-1',
        oid: 1,
        name: 'Test Org',
        status: 'pending_deletion',
        type: 'default'
      };
      let updateMany = vi.fn().mockResolvedValue({ count: updateCount });
      let findUniqueOrThrow = vi.fn().mockResolvedValue(pendingOrg);
      vi.mocked(withTransaction).mockImplementation(async callback =>
        callback({ organization: { updateMany, findUniqueOrThrow } } as any)
      );
      return { pendingOrg, updateMany, findUniqueOrThrow };
    };

    it('should schedule a grace-period deletion for an active organization', async () => {
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        name: 'Test Org',
        status: 'active',
        type: 'default'
      };
      let auditScope = { organizationActorOid: 7n } as any;
      let { pendingOrg, updateMany } = setupDeleteTransaction(1);
      let deletion = { oid: 99n };
      vi.mocked(scheduleResourceDeletion).mockResolvedValue(deletion as any);

      let result = await organizationService.deleteOrganization({
        organization: mockOrg as any,
        auditScope
      });

      expect(result).toEqual({ organization: pendingOrg, deletion });
      expect(Fabric.fire).toHaveBeenCalledWith('organization.deleted:before', {
        organization: mockOrg,
        source: 'dashboard',
        auditScope
      });
      expect(updateMany).toHaveBeenCalledWith({
        where: { oid: 1, status: 'active' },
        data: { status: 'pending_deletion', deletedAt: expect.any(Date) }
      });
      expect(scheduleResourceDeletion).toHaveBeenCalledWith({
        resourceType: 'organization',
        resourceId: 'org-1',
        nameSnapshot: 'Test Org',
        organizationOid: 1,
        source: 'dashboard',
        reason: undefined,
        immediate: undefined,
        requestedByActorOid: 7n,
        requestedByAdminId: undefined
      });
      expect(terminateTenantScope).toHaveBeenCalledWith({ organizationId: 'org-1' });
      expect(setTenantScopeSuspended).toHaveBeenCalledWith({
        organizationId: 'org-1',
        suspended: true
      });
      expect(Fabric.fire).toHaveBeenCalledWith('organization.deleted:after', {
        organization: pendingOrg,
        auditScope
      });
      expect(metorialResourceService.syncOrganization).toHaveBeenCalledWith(pendingOrg);
    });

    it('should pass through source, reason and requester overrides', async () => {
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        name: 'Test Org',
        status: 'active',
        type: 'default'
      };
      setupDeleteTransaction(1);
      vi.mocked(scheduleResourceDeletion).mockResolvedValue({ oid: 99n } as any);

      await organizationService.deleteOrganization({
        organization: mockOrg as any,
        auditScope: { organizationActorOid: 7n } as any,
        source: 'admin',
        reason: 'abuse',
        immediate: true,
        requestedByActorOid: 8n,
        requestedByAdminId: 'admin-1'
      } as any);

      expect(Fabric.fire).toHaveBeenCalledWith(
        'organization.deleted:before',
        expect.objectContaining({ source: 'admin' })
      );
      expect(scheduleResourceDeletion).toHaveBeenCalledWith(
        expect.objectContaining({
          source: 'admin',
          reason: 'abuse',
          immediate: true,
          requestedByActorOid: 8n,
          requestedByAdminId: 'admin-1'
        })
      );
    });

    it('should allow deleting a banned organization', async () => {
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        name: 'Test Org',
        status: 'banned',
        type: 'default'
      };
      let { updateMany } = setupDeleteTransaction(1);
      vi.mocked(scheduleResourceDeletion).mockResolvedValue({ oid: 99n } as any);

      await organizationService.deleteOrganization({
        organization: mockOrg as any,
        auditScope: {} as any
      });

      expect(updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { oid: 1, status: 'banned' } })
      );
    });

    it('should reject deleting a personal organization', async () => {
      let mockOrg = { id: 'org-1', oid: 1, name: 'Me', status: 'active', type: 'user' };

      await expect(
        organizationService.deleteOrganization({
          organization: mockOrg as any,
          auditScope: {} as any
        })
      ).rejects.toThrow('Personal organizations cannot be deleted');
      expect(Fabric.fire).not.toHaveBeenCalled();
      expect(scheduleResourceDeletion).not.toHaveBeenCalled();
    });

    it('should reject an organization already pending deletion', async () => {
      let mockOrg = { id: 'org-1', oid: 1, status: 'pending_deletion', type: 'default' };

      await expect(
        organizationService.deleteOrganization({
          organization: mockOrg as any,
          auditScope: {} as any
        })
      ).rejects.toThrow('already scheduled for deletion');
      expect(scheduleResourceDeletion).not.toHaveBeenCalled();
    });

    it('should throw a conflict when the compare-and-set update matches no row', async () => {
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        name: 'Test Org',
        status: 'active',
        type: 'default'
      };
      setupDeleteTransaction(0);

      await expect(
        organizationService.deleteOrganization({
          organization: mockOrg as any,
          auditScope: {} as any
        })
      ).rejects.toThrow('changed concurrently');
      expect(scheduleResourceDeletion).not.toHaveBeenCalled();
      expect(terminateTenantScope).not.toHaveBeenCalled();
      expect(metorialResourceService.syncOrganization).not.toHaveBeenCalled();
    });

    it('should throw forbidden error when organization is deleted', async () => {
      let mockOrg = { id: 'org-1', oid: 1, status: 'deleted' };
      let mockPerformedBy = { id: 'actor-1', oid: 1 };

      await expect(
        organizationService.deleteOrganization({
          organization: mockOrg as any,
          auditScope: {} as any
        })
      ).rejects.toThrow(ServiceError);
    });

    it('should throw forbidden error when organization is inactive', async () => {
      let mockOrg = { id: 'org-1', oid: 1, status: 'inactive' };
      let mockPerformedBy = { id: 'actor-1', oid: 1 };

      await expect(
        organizationService.deleteOrganization({
          organization: mockOrg as any,
          auditScope: {} as any
        })
      ).rejects.toThrow(ServiceError);
    });
  });

  describe('getOrganizationByIdForUser', () => {
    it('should return organization by ID', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1, slug: 'test-org' };
      let mockActor = { id: 'actor-1', oid: 1 };
      let mockMember = {
        id: 'member-1',
        oid: 1,
        lastActiveAt: new Date('2024-01-01')
      };

      vi.mocked(db.organization.findFirst).mockResolvedValue({
        ...mockOrg,
        members: [{ ...mockMember, actor: mockActor, user: mockUser }]
      } as any);
      vi.mocked(differenceInMinutes).mockReturnValue(60);

      let result = await organizationService.getOrganizationByIdForUser({
        organizationId: 'org-1',
        user: mockUser
      });

      expect(result.organization).toMatchObject(mockOrg);
      expect(result.member).toMatchObject(mockMember);
      expect(result.actor).toEqual(mockActor);
      expect(db.organization.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [{ id: 'org-1' }, { slug: 'org-1' }, { previousSlugs: { has: 'org-1' } }],
          status: 'active',
          members: {
            some: {
              user: { id: 'user-1' },
              status: 'active'
            }
          }
        },
        include: {
          members: {
            where: {
              user: { id: 'user-1' },
              status: 'active'
            },
            include: {
              actor: true,
              user: true
            }
          }
        }
      });
    });

    it('should return organization by slug', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1, slug: 'test-org' };
      let mockActor = { id: 'actor-1', oid: 1 };
      let mockMember = {
        id: 'member-1',
        oid: 1,
        lastActiveAt: new Date()
      };

      vi.mocked(db.organization.findFirst).mockResolvedValue({
        ...mockOrg,
        members: [{ ...mockMember, actor: mockActor, user: mockUser }]
      } as any);
      vi.mocked(differenceInMinutes).mockReturnValue(10);

      let result = await organizationService.getOrganizationByIdForUser({
        organizationId: 'test-org',
        user: mockUser
      });

      expect(result.organization).toMatchObject(mockOrg);
      expect(db.organization.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [
            { id: 'test-org' },
            { slug: 'test-org' },
            { previousSlugs: { has: 'test-org' } }
          ],
          status: 'active',
          members: {
            some: {
              user: { id: 'user-1' },
              status: 'active'
            }
          }
        },
        include: expect.any(Object)
      });
    });

    it('should return organization by previous slug', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        slug: 'current-org',
        previousSlugs: ['old-org']
      };
      let mockActor = { id: 'actor-1', oid: 1 };
      let mockMember = {
        id: 'member-1',
        oid: 1,
        lastActiveAt: new Date()
      };

      vi.mocked(db.organization.findFirst).mockResolvedValue({
        ...mockOrg,
        members: [{ ...mockMember, actor: mockActor, user: mockUser }]
      } as any);
      vi.mocked(differenceInMinutes).mockReturnValue(10);

      let result = await organizationService.getOrganizationByIdForUser({
        organizationId: 'old-org',
        user: mockUser
      });

      expect(result.organization).toMatchObject(mockOrg);
      expect(db.organization.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [{ id: 'old-org' }, { slug: 'old-org' }, { previousSlugs: { has: 'old-org' } }]
          })
        })
      );
    });

    it('should update lastActiveAt when more than 30 minutes', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1 };
      let mockActor = { id: 'actor-1', oid: 1 };
      let oldDate = new Date('2024-01-01T10:00:00');
      let mockMember = {
        id: 'member-1',
        oid: 1,
        lastActiveAt: oldDate
      };

      vi.mocked(db.organization.findFirst).mockResolvedValue({
        ...mockOrg,
        members: [{ ...mockMember, actor: mockActor, user: mockUser }]
      } as any);
      vi.mocked(differenceInMinutes).mockReturnValue(60);

      await organizationService.getOrganizationByIdForUser({
        organizationId: 'org-1',
        user: mockUser
      });

      expect(db.organizationMember.update).toHaveBeenCalledWith({
        where: { id: 'member-1' },
        data: { lastActiveAt: expect.any(Date) }
      });
    });

    it('should update lastActiveAt when null', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1 };
      let mockActor = { id: 'actor-1', oid: 1 };
      let mockMember = {
        id: 'member-1',
        oid: 1,
        lastActiveAt: null
      };

      vi.mocked(db.organization.findFirst).mockResolvedValue({
        ...mockOrg,
        members: [{ ...mockMember, actor: mockActor, user: mockUser }]
      } as any);

      await organizationService.getOrganizationByIdForUser({
        organizationId: 'org-1',
        user: mockUser
      });

      expect(db.organizationMember.update).toHaveBeenCalledWith({
        where: { id: 'member-1' },
        data: { lastActiveAt: expect.any(Date) }
      });
    });

    it('should not update lastActiveAt when less than 30 minutes', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1 };
      let mockActor = { id: 'actor-1', oid: 1 };
      let recentDate = new Date();
      let mockMember = {
        id: 'member-1',
        oid: 1,
        lastActiveAt: recentDate
      };

      vi.mocked(db.organization.findFirst).mockResolvedValue({
        ...mockOrg,
        members: [{ ...mockMember, actor: mockActor, user: mockUser }]
      } as any);
      vi.mocked(differenceInMinutes).mockReturnValue(15);

      await organizationService.getOrganizationByIdForUser({
        organizationId: 'org-1',
        user: mockUser
      });

      expect(db.organizationMember.update).not.toHaveBeenCalled();
    });

    it('should update lastActiveAt when exactly 31 minutes', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1 };
      let mockActor = { id: 'actor-1', oid: 1 };
      let mockMember = {
        id: 'member-1',
        oid: 1,
        lastActiveAt: new Date('2024-01-01T10:00:00')
      };

      vi.mocked(db.organization.findFirst).mockResolvedValue({
        ...mockOrg,
        members: [{ ...mockMember, actor: mockActor, user: mockUser }]
      } as any);
      vi.mocked(differenceInMinutes).mockReturnValue(31);

      await organizationService.getOrganizationByIdForUser({
        organizationId: 'org-1',
        user: mockUser
      });

      expect(db.organizationMember.update).toHaveBeenCalled();
    });

    it('should not update lastActiveAt when exactly 30 minutes', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1 };
      let mockActor = { id: 'actor-1', oid: 1 };
      let mockMember = {
        id: 'member-1',
        oid: 1,
        lastActiveAt: new Date('2024-01-01T10:00:00')
      };

      vi.mocked(db.organization.findFirst).mockResolvedValue({
        ...mockOrg,
        members: [{ ...mockMember, actor: mockActor, user: mockUser }]
      } as any);
      vi.mocked(differenceInMinutes).mockReturnValue(30);

      await organizationService.getOrganizationByIdForUser({
        organizationId: 'org-1',
        user: mockUser
      });

      expect(db.organizationMember.update).not.toHaveBeenCalled();
    });

    it('should throw not found error when organization does not exist', async () => {
      let mockUser = { id: 'user-1', oid: 1 };

      vi.mocked(db.organization.findFirst).mockResolvedValue(null);

      await expect(
        organizationService.getOrganizationByIdForUser({
          organizationId: 'org-999',
          user: mockUser
        })
      ).rejects.toThrow(ServiceError);
    });

    it('should throw not found error when user is not a member', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1, members: [] };

      vi.mocked(db.organization.findFirst).mockResolvedValue(mockOrg as any);

      await expect(
        organizationService.getOrganizationByIdForUser({
          organizationId: 'org-1',
          user: mockUser
        })
      ).rejects.toThrow(ServiceError);
    });

    it('should throw not found error when member is inactive', async () => {
      let mockUser = { id: 'user-1', oid: 1 };

      vi.mocked(db.organization.findFirst).mockResolvedValue(null);

      await expect(
        organizationService.getOrganizationByIdForUser({
          organizationId: 'org-1',
          user: mockUser
        })
      ).rejects.toThrow(ServiceError);
    });

    it('should include actor and user in member', async () => {
      let mockUser = { id: 'user-1', oid: 1, name: 'John Doe' };
      let mockOrg = { id: 'org-1', oid: 1 };
      let mockActor = { id: 'actor-1', oid: 1, name: 'John Doe' };
      let mockMember = {
        id: 'member-1',
        oid: 1,
        lastActiveAt: new Date()
      };

      vi.mocked(db.organization.findFirst).mockResolvedValue({
        ...mockOrg,
        members: [{ ...mockMember, actor: mockActor, user: mockUser }]
      } as any);
      vi.mocked(differenceInMinutes).mockReturnValue(10);

      let result = await organizationService.getOrganizationByIdForUser({
        organizationId: 'org-1',
        user: mockUser
      });

      expect(result.member.actor).toEqual(mockActor);
      expect(result.member.user).toEqual(mockUser);
    });

    it('should handle empty organization ID', async () => {
      let mockUser = { id: 'user-1', oid: 1 };

      vi.mocked(db.organization.findFirst).mockResolvedValue(null);

      await expect(
        organizationService.getOrganizationByIdForUser({
          organizationId: '',
          user: mockUser
        })
      ).rejects.toThrow(ServiceError);
    });
  });

  describe('listOrganizations', () => {
    it('should list organizations for user', async () => {
      let mockUser = { id: 'user-1', oid: 1 };

      let result = await organizationService.listOrganizations({
        filter: { type: 'user', user: mockUser as any }
      });

      expect(result).toBeDefined();
      expect(typeof result).toBe('function');
    });

    it('should list organizations for actor', async () => {
      let mockActor = { id: 'actor-1', oid: 1 };

      let result = await organizationService.listOrganizations({
        filter: { type: 'actor', actor: mockActor as any }
      });

      expect(result).toBeDefined();
      expect(typeof result).toBe('function');
    });

    it('should filter by user with active membership', async () => {
      let mockUser = { id: 'user-1', oid: 1 };

      let result = await organizationService.listOrganizations({
        filter: { type: 'user', user: mockUser as any }
      });

      expect(result).toBeDefined();
    });

    it('should filter by actor oid', async () => {
      let mockActor = { id: 'actor-1', oid: 1 };

      let result = await organizationService.listOrganizations({
        filter: { type: 'actor', actor: mockActor as any }
      });

      expect(result).toBeDefined();
    });

    it('should only return active organizations', async () => {
      let mockUser = { id: 'user-1', oid: 1 };

      let result = await organizationService.listOrganizations({
        filter: { type: 'user', user: mockUser as any }
      });

      expect(result).toBeDefined();
    });

    it('should return paginated results', async () => {
      let mockUser = { id: 'user-1', oid: 1 };

      let result = await organizationService.listOrganizations({
        filter: { type: 'user', user: mockUser as any }
      });

      expect(result).toBeDefined();
      expect(typeof result).toBe('function');
    });
  });

  describe('bootUser', () => {
    it('should return user organizations, projects, and instances', async () => {
      let mockUser = { id: 'user-1', oid: 1, name: 'John Doe' };
      let mockOrg1 = {
        id: 'org-1',
        oid: 1,
        name: 'Org 1',
        members: [
          {
            id: 'member-1',
            oid: 1,
            actor: { id: 'actor-1', oid: 1, teams: [] }
          }
        ]
      };
      let mockOrg2 = {
        id: 'org-2',
        oid: 2,
        name: 'Org 2',
        members: [
          {
            id: 'member-2',
            oid: 2,
            actor: { id: 'actor-2', oid: 2, teams: [] }
          }
        ]
      };
      let mockProjects1 = [
        {
          id: 'proj-1',
          oid: 1,
          name: 'Project 1',
          instances: [
            {
              id: 'inst-1',
              oid: 1,
              name: 'Instance 1'
            }
          ]
        }
      ];
      let mockProjects2 = [
        {
          id: 'proj-2',
          oid: 2,
          name: 'Project 2',
          instances: [
            {
              id: 'inst-2',
              oid: 2,
              name: 'Instance 2'
            }
          ]
        }
      ];

      vi.mocked(db.organization.findMany).mockResolvedValue([mockOrg1, mockOrg2] as any);
      vi.mocked(db.project.findMany).mockResolvedValueOnce([
        ...mockProjects1.map(project => ({ ...project, organizationOid: mockOrg1.oid })),
        ...mockProjects2.map(project => ({ ...project, organizationOid: mockOrg2.oid }))
      ] as any);

      let result = await organizationService.bootUser({
        user: mockUser as any
      });

      expect(result.user).toEqual(mockUser);
      expect(result.organizations).toHaveLength(2);
      expect(result.organizations[0]).toMatchObject({
        ...mockOrg1,
        member: mockOrg1.members[0]
      });
      expect(result.projects).toHaveLength(2);
      expect(result.instances).toHaveLength(2);
      expect(result.projects[0].organization).toBeDefined();
      expect(result.instances[0].organization).toBeDefined();
    });

    it('should filter by user oid and active status', async () => {
      let mockUser = { id: 'user-1', oid: 1 };

      vi.mocked(db.organization.findMany).mockResolvedValue([]);

      await organizationService.bootUser({
        user: mockUser as any
      });

      expect(db.organization.findMany).toHaveBeenCalledWith({
        where: {
          status: 'active',
          members: {
            some: {
              userOid: 1,
              status: 'active'
            }
          }
        },
        orderBy: { id: 'asc' },
        include: {
          members: {
            where: {
              userOid: 1,
              status: 'active'
            },
            include: {
              actor: {
                include: {
                  teams: {
                    include: {
                      team: true
                    }
                  }
                }
              }
            }
          }
        }
      });
    });

    it('should return empty arrays when user has no organizations', async () => {
      let mockUser = { id: 'user-1', oid: 1 };

      vi.mocked(db.organization.findMany).mockResolvedValue([]);

      let result = await organizationService.bootUser({
        user: mockUser as any
      });

      expect(result.user).toEqual(mockUser);
      expect(result.organizations).toEqual([]);
      expect(result.projects).toEqual([]);
      expect(result.instances).toEqual([]);
      expect(db.project.findMany).not.toHaveBeenCalled();
    });

    it('should flatten projects from all organizations', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg1 = {
        id: 'org-1',
        oid: 1,
        members: [{ id: 'member-1', oid: 1, actor: { id: 'actor-1', teams: [] } }]
      };
      let mockOrg2 = {
        id: 'org-2',
        oid: 2,
        members: [{ id: 'member-2', oid: 2, actor: { id: 'actor-2', teams: [] } }]
      };
      let mockProjects1 = [
        { id: 'proj-1', oid: 1, instances: [] },
        { id: 'proj-2', oid: 2, instances: [] }
      ];
      let mockProjects2 = [{ id: 'proj-3', oid: 3, instances: [] }];

      vi.mocked(db.organization.findMany).mockResolvedValue([mockOrg1, mockOrg2] as any);
      vi.mocked(db.project.findMany).mockResolvedValueOnce([
        ...mockProjects1.map(project => ({ ...project, organizationOid: mockOrg1.oid })),
        ...mockProjects2.map(project => ({ ...project, organizationOid: mockOrg2.oid }))
      ] as any);

      let result = await organizationService.bootUser({
        user: mockUser as any
      });

      expect(result.projects).toHaveLength(3);
      expect(result.projects[0].organization).toBeDefined();
      expect(result.projects[1].organization).toBeDefined();
      expect(result.projects[2].organization).toBeDefined();
    });

    it('should flatten instances from all organizations', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg1 = {
        id: 'org-1',
        oid: 1,
        members: [{ id: 'member-1', oid: 1, actor: { id: 'actor-1', teams: [] } }]
      };
      let mockOrg2 = {
        id: 'org-2',
        oid: 2,
        members: [{ id: 'member-2', oid: 2, actor: { id: 'actor-2', teams: [] } }]
      };
      let mockProjects1 = [
        {
          id: 'proj-1',
          oid: 1,
          instances: [
            { id: 'inst-1', oid: 1 },
            { id: 'inst-2', oid: 2 }
          ]
        }
      ];
      let mockProjects2 = [
        {
          id: 'proj-2',
          oid: 2,
          instances: [{ id: 'inst-3', oid: 3 }]
        }
      ];

      vi.mocked(db.organization.findMany).mockResolvedValue([mockOrg1, mockOrg2] as any);
      vi.mocked(db.project.findMany).mockResolvedValueOnce([
        ...mockProjects1.map(project => ({ ...project, organizationOid: mockOrg1.oid })),
        ...mockProjects2.map(project => ({ ...project, organizationOid: mockOrg2.oid }))
      ] as any);

      let result = await organizationService.bootUser({
        user: mockUser as any
      });

      expect(result.instances).toHaveLength(3);
      expect(result.instances[0].organization).toBeDefined();
      expect(result.instances[0].project).toBeDefined();
      expect(result.instances[2].organization).toBeDefined();
    });

    it('should order organizations by id ascending', async () => {
      let mockUser = { id: 'user-1', oid: 1 };

      vi.mocked(db.organization.findMany).mockResolvedValue([]);

      await organizationService.bootUser({
        user: mockUser as any
      });

      expect(db.organization.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { id: 'asc' }
        })
      );
    });

    it('should order projects by id ascending', async () => {
      let mockUser = { id: 'user-1', oid: 1 };

      vi.mocked(db.organization.findMany).mockResolvedValue([]);

      await organizationService.bootUser({
        user: mockUser as any
      });

      expect(db.organization.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.anything()
        })
      );
    });

    it('should order instances by id ascending', async () => {
      let mockUser = { id: 'user-1', oid: 1 };

      vi.mocked(db.organization.findMany).mockResolvedValue([]);

      await organizationService.bootUser({
        user: mockUser as any
      });

      expect(db.organization.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { id: 'asc' },
          include: expect.objectContaining({
            members: expect.objectContaining({
              include: expect.objectContaining({
                actor: expect.any(Object)
              })
            })
          })
        })
      );
    });

    it('should include member actor for each organization', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        members: [
          {
            id: 'member-1',
            oid: 1,
            actor: { id: 'actor-1', oid: 1, name: 'John Doe', teams: [] }
          }
        ]
      };

      vi.mocked(db.organization.findMany).mockResolvedValue([mockOrg] as any);
      vi.mocked(db.project.findMany).mockResolvedValueOnce([]);

      let result = await organizationService.bootUser({
        user: mockUser as any
      });

      expect(result.organizations[0].member.actor).toEqual(mockOrg.members[0].actor);
    });

    it('should handle organizations with no projects or instances', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        members: [{ id: 'member-1', oid: 1, actor: { id: 'actor-1', teams: [] } }]
      };

      vi.mocked(db.organization.findMany).mockResolvedValue([mockOrg] as any);
      vi.mocked(db.project.findMany).mockResolvedValueOnce([]);

      let result = await organizationService.bootUser({
        user: mockUser as any
      });

      expect(result.organizations).toHaveLength(1);
      expect(result.projects).toEqual([]);
      expect(result.instances).toEqual([]);
    });

    it('loads the projects of all organizations in one query', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg1 = {
        id: 'org-1',
        oid: 1,
        members: [{ id: 'member-1', oid: 1, actor: { id: 'actor-1', teams: [] } }]
      };
      let mockOrg2 = {
        id: 'org-2',
        oid: 2,
        members: [{ id: 'member-2', oid: 2, actor: { id: 'actor-2', teams: [] } }]
      };

      vi.mocked(db.organization.findMany).mockResolvedValue([mockOrg1, mockOrg2] as any);
      vi.mocked(db.project.findMany).mockResolvedValueOnce([
        { id: 'proj-2', oid: 2, organizationOid: 2, instances: [] },
        { id: 'proj-1', oid: 1, organizationOid: 1, instances: [] }
      ] as any);

      let result = await organizationService.bootUser({
        user: mockUser as any
      });

      expect(db.project.findMany).toHaveBeenCalledTimes(1);
      expect(db.project.findMany).toHaveBeenCalledWith({
        where: { organizationOid: { in: [1, 2] }, status: 'active' },
        include: { instances: { where: { status: 'active' } } }
      });
      expect(result.organizations[0].projects.map(project => project.id)).toEqual(['proj-1']);
      expect(result.organizations[1].projects.map(project => project.id)).toEqual(['proj-2']);
      expect(result.organizations[0].projects[0]!.organization).toEqual({
        id: 'org-1',
        oid: 1
      });
    });
  });

  describe('edge cases', () => {
    it('should handle organization with special characters in name', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = {
        id: 'org-1',
        oid: 1,
        name: 'Test & Co. "Org"',
        status: 'active'
      };
      let mockSystemActor = { id: 'actor-system', oid: 1 };
      let mockMember = { id: 'member-1', oid: 1, actor: { id: 'actor-member' } };

      vi.mocked(ID.generateId).mockResolvedValue('org-1');
      vi.mocked(organizationActorService.createOrganizationActor).mockResolvedValue(
        mockSystemActor as any
      );
      vi.mocked(organizationMemberService.createOrganizationMember).mockResolvedValue(
        mockMember as any
      );
      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            create: vi.fn().mockResolvedValue(mockOrg)
          }
        };
        return callback(mockDb as any);
      });

      let result = await organizationService.createOrganization({
        input: {
          name: 'Test & Co. "Org"'
        },
        context: {} as any,
        performedBy: mockUser as any
      });

      expect(result.organization.name).toBe('Test & Co. "Org"');
    });

    it('should handle database errors in findFirst', async () => {
      let mockUser = { id: 'user-1', oid: 1 };

      vi.mocked(db.organization.findFirst).mockRejectedValue(new Error('Database error'));

      await expect(
        organizationService.getOrganizationByIdForUser({
          organizationId: 'org-1',
          user: mockUser
        })
      ).rejects.toThrow('Database error');
    });

    it('should handle database errors in findMany', async () => {
      let mockUser = { id: 'user-1', oid: 1 };

      vi.mocked(db.organization.findMany).mockRejectedValue(new Error('Database error'));

      await expect(
        organizationService.bootUser({
          user: mockUser as any
        })
      ).rejects.toThrow('Database error');
    });

    it('should handle actor creation failure in createOrganization', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1 };

      vi.mocked(ID.generateId).mockResolvedValue('org-1');
      vi.mocked(organizationActorService.createOrganizationActor).mockRejectedValue(
        new Error('Actor creation failed')
      );
      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            create: vi.fn().mockResolvedValue(mockOrg)
          }
        };
        return callback(mockDb as any);
      });

      await expect(
        organizationService.createOrganization({
          input: {
            name: 'Test Org'
          },
          context: {} as any,
          performedBy: mockUser as any
        })
      ).rejects.toThrow('Actor creation failed');
    });

    it('should handle member creation failure in createOrganization', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1 };
      let mockSystemActor = { id: 'actor-system', oid: 1 };

      vi.mocked(ID.generateId).mockResolvedValue('org-1');
      vi.mocked(organizationActorService.createOrganizationActor).mockResolvedValue(
        mockSystemActor as any
      );
      vi.mocked(organizationMemberService.createOrganizationMember).mockRejectedValue(
        new Error('Member creation failed')
      );
      vi.mocked(withTransaction).mockImplementation(async callback => {
        let mockDb = {
          organization: {
            create: vi.fn().mockResolvedValue(mockOrg)
          }
        };
        return callback(mockDb as any);
      });

      await expect(
        organizationService.createOrganization({
          input: {
            name: 'Test Org'
          },
          context: {} as any,
          performedBy: mockUser as any
        })
      ).rejects.toThrow('Member creation failed');
    });

    it('should handle null user in getOrganizationByIdForUser', async () => {
      vi.mocked(db.organization.findFirst).mockResolvedValue(null);

      await expect(
        organizationService.getOrganizationByIdForUser({
          organizationId: 'org-1',
          user: null as any
        })
      ).rejects.toThrow();
    });

    it('should handle organization with multiple members (should return first)', async () => {
      let mockUser = { id: 'user-1', oid: 1 };
      let mockOrg = { id: 'org-1', oid: 1 };
      let mockActor1 = { id: 'actor-1', oid: 1 };
      let mockActor2 = { id: 'actor-2', oid: 2 };
      let mockMember1 = {
        id: 'member-1',
        oid: 1,
        lastActiveAt: new Date(),
        actor: mockActor1,
        user: mockUser
      };
      let mockMember2 = {
        id: 'member-2',
        oid: 2,
        lastActiveAt: new Date(),
        actor: mockActor2,
        user: mockUser
      };

      vi.mocked(db.organization.findFirst).mockResolvedValue({
        ...mockOrg,
        members: [mockMember1, mockMember2]
      } as any);
      vi.mocked(differenceInMinutes).mockReturnValue(10);

      let result = await organizationService.getOrganizationByIdForUser({
        organizationId: 'org-1',
        user: mockUser
      });

      expect(result.member).toEqual(mockMember1);
      expect(result.actor).toEqual(mockActor1);
    });
  });
});
