import { notFoundError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type {
  Instance,
  ProductAssistantConversation,
  ProductAssistantProject,
  Project,
  ResourceActor
} from '@metorial/db';
import { Prisma } from '@metorial/db';

export let productAssistantConversationParticipantInclude = {
  conversation: true,
  resourceActor: true
} satisfies Prisma.ProductAssistantConversationParticipantInclude;

export type ProductAssistantConversationParticipantWithRelations =
  Prisma.ProductAssistantConversationParticipantGetPayload<{
    include: typeof productAssistantConversationParticipantInclude;
  }>;

class ProductAssistantConversationParticipantServiceImpl {
  assertProjectInstanceScope(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
  }) {
    if (d.instance.projectOid !== d.project.oid) {
      throw new ServiceError(notFoundError('instance', d.instance.id));
    }

    if (d.actor.projectOid !== d.project.oid) {
      throw new ServiceError(notFoundError('actor', d.actor.id));
    }
  }

  ownerAccessWhere(d: { actor: ResourceActor }) {
    return {
      createdByResourceActorOid: d.actor.oid
    } satisfies Prisma.ProductAssistantConversationWhereInput;
  }

  hasConversationAccess(d: {
    project: Project;
    instance: Instance;
    conversation: Pick<
      ProductAssistantConversation,
      'projectOid' | 'instanceOid' | 'createdByResourceActorOid'
    >;
    actor: ResourceActor;
  }) {
    this.assertProjectInstanceScope(d);

    return (
      d.conversation.projectOid === d.project.oid &&
      d.conversation.instanceOid === d.instance.oid &&
      d.conversation.createdByResourceActorOid === d.actor.oid
    );
  }

  assertConversationAccess(d: {
    project: Project;
    instance: Instance;
    conversation: Pick<
      ProductAssistantConversation,
      'id' | 'projectOid' | 'instanceOid' | 'createdByResourceActorOid'
    >;
    actor: ResourceActor;
  }) {
    if (!this.hasConversationAccess(d)) {
      throw new ServiceError(notFoundError('assistant_conversation', d.conversation.id));
    }
  }
}

export let productAssistantConversationParticipantService = Service.create(
  'productAssistantConversationParticipantService',
  () => new ProductAssistantConversationParticipantServiceImpl()
).build();

class ProductAssistantProjectAccessServiceImpl {
  hasProjectAccess(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    assistantProject: Pick<
      ProductAssistantProject,
      'projectOid' | 'instanceOid' | 'createdByResourceActorOid' | 'status'
    >;
  }) {
    productAssistantConversationParticipantService.assertProjectInstanceScope(d);

    return (
      d.assistantProject.projectOid === d.project.oid &&
      d.assistantProject.instanceOid === d.instance.oid &&
      d.assistantProject.createdByResourceActorOid === d.actor.oid &&
      d.assistantProject.status === 'active'
    );
  }

  assertProjectAccess(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    assistantProject: Pick<
      ProductAssistantProject,
      'id' | 'projectOid' | 'instanceOid' | 'createdByResourceActorOid' | 'status'
    >;
  }) {
    if (!this.hasProjectAccess(d)) {
      throw new ServiceError(notFoundError('assistant_project', d.assistantProject.id));
    }
  }

  projectWhere(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    assistantProjectId?: string;
    includeDeleting?: boolean;
  }) {
    productAssistantConversationParticipantService.assertProjectInstanceScope(d);

    return {
      projectOid: d.project.oid,
      instanceOid: d.instance.oid,
      createdByResourceActorOid: d.actor.oid,
      status: d.includeDeleting ? undefined : 'active',
      id: d.assistantProjectId
    } satisfies Prisma.ProductAssistantProjectWhereInput;
  }
}

export let productAssistantProjectAccessService = Service.create(
  'productAssistantProjectAccessService',
  () => new ProductAssistantProjectAccessServiceImpl()
).build();
