import type { Instance, Project, ResourceActor } from '@metorial/db';
import { describe, expect, it } from 'vitest';
import {
  productAssistantConversationParticipantService as service,
  productAssistantProjectAccessService as projectAccess
} from './participant';

let project = { oid: 1n } as Project;
let instance = { oid: 2n, projectOid: 1n } as Instance;
let owner = { oid: 10n, projectOid: 1n } as ResourceActor;
let other = { oid: 11n, projectOid: 1n } as ResourceActor;
let conversation = {
  id: 'conv',
  projectOid: 1n,
  instanceOid: 2n,
  createdByResourceActorOid: owner.oid
};

describe('productAssistantConversationParticipantService', () => {
  it('only grants access to the owning actor', () => {
    expect(
      service.hasConversationAccess({ project, instance, conversation, actor: owner })
    ).toBe(true);
    expect(
      service.hasConversationAccess({ project, instance, conversation, actor: other })
    ).toBe(false);
    expect(() =>
      service.assertConversationAccess({ project, instance, conversation, actor: other })
    ).toThrow();
  });

  it('rejects conversations from another instance', () => {
    expect(
      service.hasConversationAccess({
        project,
        instance,
        conversation: { ...conversation, instanceOid: 3n },
        actor: owner
      })
    ).toBe(false);
  });

  it('scopes queries to the owner only', () => {
    expect(service.ownerAccessWhere({ actor: owner })).toEqual({
      createdByResourceActorOid: owner.oid
    });
  });
});

describe('productAssistantProjectAccessService', () => {
  let assistantProject = {
    id: 'proj',
    projectOid: 1n,
    instanceOid: 2n,
    createdByResourceActorOid: owner.oid,
    status: 'active' as const
  };

  it('only grants access to the owning actor of an active project', () => {
    expect(() =>
      projectAccess.assertProjectAccess({ project, instance, actor: owner, assistantProject })
    ).not.toThrow();
    expect(() =>
      projectAccess.assertProjectAccess({ project, instance, actor: other, assistantProject })
    ).toThrow();
  });

  it('hides projects that are being deleted and projects from another instance', () => {
    expect(
      projectAccess.hasProjectAccess({
        project,
        instance,
        actor: owner,
        assistantProject: { ...assistantProject, status: 'deleting' }
      })
    ).toBe(false);
    expect(
      projectAccess.hasProjectAccess({
        project,
        instance,
        actor: owner,
        assistantProject: { ...assistantProject, instanceOid: 3n }
      })
    ).toBe(false);
  });

  it('scopes queries to the owner and active projects', () => {
    expect(
      projectAccess.projectWhere({
        project,
        instance,
        actor: owner,
        assistantProjectId: 'proj'
      })
    ).toEqual({
      projectOid: 1n,
      instanceOid: 2n,
      createdByResourceActorOid: owner.oid,
      status: 'active',
      id: 'proj'
    });
    expect(
      projectAccess.projectWhere({ project, instance, actor: owner, includeDeleting: true })
        .status
    ).toBeUndefined();
  });
});
