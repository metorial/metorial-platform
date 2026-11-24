import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { Service } from '@lowerdeck/service';
import type { AuditScope } from '@metorial/audit-scope';
import type {
  Instance,
  ProductAssistantConversation,
  ProductAssistantConversationOrigin,
  ProductAssistantProject,
  ProductAssistantWriteApproval,
  Project,
  ResourceActor
} from '@metorial/db';
import { db, ID, Prisma, withTransaction } from '@metorial/db';
import { Fabric } from '@metorial/fabric';
import { resourceActorPresentationInclude } from '@metorial/module-resource-actor';
import {
  deleteRegisteredFileQuietly,
  releaseFileReference
} from '../lib/attachments/register';
import { getAssistantDefinition } from '../lib/definitions/assistantDefinition';
import { resolveAssistantConversationInput } from '../lib/definitions/conversationInput';
import type { AssistantAccess } from '../lib/definitions/implementation';
import { createProjectDeletionAuditScope } from '../lib/projectDeletionAuditScope';
import { assertAiChatAllowed } from '../lib/reducedSubprocessors';
import type { State } from '../types';
import type { AvailableProductAssistant } from './assistant';
import { productAssistantService } from './assistant';
import { attachmentReferenceEntityType } from './attachment';
import { productAssistantConversationSkillService } from './conversationSkill';
import {
  productAssistantConversationParticipantInclude,
  productAssistantConversationParticipantService,
  productAssistantProjectAccessService
} from './participant';

export let productAssistantConversationInclude = {
  assistant: {
    include: {
      implementation: true
    }
  },
  assistantInstance: true,
  createdByResourceActor: {
    include: resourceActorPresentationInclude
  },
  instance: true,
  project: true,
  assistantProject: true,
  rootMessage: true,
  assistantConversationParticipants: {
    include: productAssistantConversationParticipantInclude
  }
} satisfies Prisma.ProductAssistantConversationInclude;

export type ProductAssistantConversationWithRelations =
  Prisma.ProductAssistantConversationGetPayload<{
    include: typeof productAssistantConversationInclude;
  }>;

export type ProductAssistantConversationWithAssistant =
  ProductAssistantConversationWithRelations & {
    availableAssistant: AvailableProductAssistant;
  };

let emptySerializedMessage = {
  b: 'ai-sdk-1',
  messages: []
} satisfies PrismaJson.ProductAssistantMessageSerializedContent;

let hasOwn = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key);

let toNullableJson = (value: unknown) => {
  if (value === undefined) return undefined;
  if (value === null) return Prisma.JsonNull;

  return value as Prisma.InputJsonValue;
};

class ProductAssistantConversationServiceImpl {
  private async enrichConversations(d: {
    project: Project;
    conversations: ProductAssistantConversationWithRelations[];
  }): Promise<ProductAssistantConversationWithAssistant[]> {
    let assistants = await productAssistantService.getMany({
      project: d.project,
      assistantIds: d.conversations.map(conversation => conversation.assistant.id)
    });
    let assistantsById = new Map(assistants.map(assistant => [assistant.id, assistant]));

    return d.conversations.map(conversation => {
      let availableAssistant = assistantsById.get(conversation.assistant.id);
      if (!availableAssistant) {
        throw new ServiceError(notFoundError('assistant', conversation.assistant.id));
      }

      return {
        ...conversation,
        availableAssistant
      };
    });
  }

  private async enrichConversation(d: {
    project: Project;
    conversation: ProductAssistantConversationWithRelations;
  }) {
    return (
      await this.enrichConversations({
        project: d.project,
        conversations: [d.conversation]
      })
    )[0]!;
  }

  private ensureScope(d: { project: Project; instance: Instance; actor: ResourceActor }) {
    productAssistantConversationParticipantService.assertProjectInstanceScope(d);
  }

  private conversationWhere(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversationId?: string;
    assistantId?: string;
    assistantIds?: string[];
    assistantProjectId?: string;
    origins?: ProductAssistantConversationOrigin[];
  }) {
    return {
      projectOid: d.project.oid,
      instanceOid: d.instance.oid,
      id: d.conversationId,
      origin: d.origins ? { in: d.origins } : undefined,
      ...productAssistantConversationParticipantService.ownerAccessWhere({
        actor: d.actor
      }),
      AND: [
        { OR: [{ assistantProjectOid: null }, { assistantProject: { status: 'active' } }] },
        ...(d.assistantProjectId ? [{ assistantProject: { id: d.assistantProjectId } }] : [])
      ],
      assistant:
        d.assistantId || d.assistantIds
          ? {
              OR: [
                ...(d.assistantId
                  ? [
                      { id: d.assistantId },
                      { slug: d.assistantId },
                      { systemIdentifier: d.assistantId }
                    ]
                  : []),
                ...(d.assistantIds
                  ? [
                      { id: { in: d.assistantIds } },
                      { slug: { in: d.assistantIds } },
                      { systemIdentifier: { in: d.assistantIds } }
                    ]
                  : [])
              ]
            }
          : undefined
    } satisfies Prisma.ProductAssistantConversationWhereInput;
  }

  private async findAccessibleProject(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    assistantProjectId: string;
  }) {
    let assistantProject = await db.productAssistantProject.findFirst({
      where: productAssistantProjectAccessService.projectWhere(d)
    });
    if (!assistantProject) {
      throw new ServiceError(notFoundError('assistant_project', d.assistantProjectId));
    }

    productAssistantProjectAccessService.assertProjectAccess({ ...d, assistantProject });

    return assistantProject;
  }

  async getAssistantConversationById(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversationId: string;
  }) {
    this.ensureScope(d);

    let conversation = await db.productAssistantConversation.findFirst({
      where: this.conversationWhere(d),
      include: productAssistantConversationInclude
    });
    if (!conversation) {
      throw new ServiceError(notFoundError('assistant_conversation', d.conversationId));
    }

    return await this.enrichConversation({
      project: d.project,
      conversation
    });
  }

  async listAssistantConversations(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    assistantIds?: string[];
    assistantProjectId?: string;
    origins?: ProductAssistantConversationOrigin[];
  }) {
    this.ensureScope(d);

    return Paginator.create(({ prisma }) =>
      prisma(async opts =>
        this.enrichConversations({
          project: d.project,
          conversations: await db.productAssistantConversation.findMany({
            ...opts,
            where: this.conversationWhere({ ...d, origins: d.origins ?? ['dashboard'] }),
            include: productAssistantConversationInclude
          })
        })
      )
    );
  }

  async createAssistantConversation(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    access?: AssistantAccess;
    auditScope?: AuditScope;
    skillIds?: string[];
    input: {
      assistantId: string;
      assistantProjectId?: string;
      title?: string | null;
      input?: unknown;
      origin?: ProductAssistantConversationOrigin;
    };
  }) {
    this.ensureScope(d);
    assertAiChatAllowed(d.project);

    let skills = await productAssistantConversationSkillService.prepareForCreate({
      project: d.project,
      instance: d.instance,
      access: d.access,
      skillIds: d.skillIds ?? []
    });
    let skillAuditScope = d.auditScope;
    if (skills.length && !skillAuditScope) {
      throw new ServiceError(
        badRequestError({ message: 'An audit scope is required to attach skills.' })
      );
    }

    let assistant = await productAssistantService.get({
      project: d.project,
      assistantId: d.input.assistantId
    });
    let assistantInstance = await productAssistantService.getOrCreateAssistantInstance({
      assistant,
      project: d.project
    });
    if (!assistant.defaultModel) {
      throw new ServiceError(notFoundError('model', assistant.id));
    }
    let defaultModel = assistant.defaultModel;
    let definition = await getAssistantDefinition(assistant.implementation.slug);
    let conversationInput = await resolveAssistantConversationInput({
      project: d.project,
      instance: d.instance,
      actor: d.actor,
      access: d.access,
      assistant,
      assistantInstance,
      assistantImplementation: definition.implementation,
      rawInput: d.input.input,
      rawInputProvided: hasOwn(d.input, 'input')
    });

    return await withTransaction(async tx => {
      let assistantProject = d.input.assistantProjectId
        ? await this.findAccessibleProject({
            ...d,
            assistantProjectId: d.input.assistantProjectId
          })
        : null;

      let rootMessage = await tx.productAssistantMessage.create({
        data: {
          id: await ID.generateId('productAssistantMessage'),
          type: 'root',
          assistantOid: assistant.oid,
          assistantInstanceOid: assistantInstance.oid,
          state: { items: [] } satisfies State,
          serialized: emptySerializedMessage
        }
      });

      let conversation = await tx.productAssistantConversation.create({
        data: {
          id: await ID.generateId('productAssistantConversation'),
          title: d.input.title,
          origin: d.input.origin,
          input: toNullableJson(conversationInput),
          assistantOid: assistant.oid,
          assistantInstanceOid: assistantInstance.oid,
          projectOid: d.project.oid,
          instanceOid: d.instance.oid,
          createdByResourceActorOid: d.actor.oid,
          rootMessageOid: rootMessage.oid,
          assistantProjectOid: assistantProject?.oid,
          items: {
            create: {
              id: await ID.generateId('productAssistantConversationItem'),
              messageOid: rootMessage.oid
            }
          },
          assistantConversationParticipants: {
            create: {
              id: await ID.generateId('productAssistantConversationParticipant'),
              resourceActorOid: d.actor.oid
            }
          }
        },
        include: productAssistantConversationInclude
      });

      let request = await tx.productAssistantRequest.create({
        data: {
          id: await ID.generateId('productAssistantRequest'),
          status: 'completed',
          conversationOid: conversation.oid,
          assistantOid: assistant.oid,
          assistantInstanceOid: assistantInstance.oid,
          modelOid: defaultModel.oid,
          messageOid: rootMessage.oid,
          historySize: 0,
          resourceActorOid: d.actor.oid
        }
      });

      await tx.productAssistantMessage.update({
        where: {
          oid: rootMessage.oid
        },
        data: {
          requestOid: request.oid
        }
      });

      if (skills.length && skillAuditScope) {
        await productAssistantConversationSkillService.attachPreparedOnCreate({
          conversation,
          actor: d.actor,
          auditScope: skillAuditScope,
          skills
        });
      }

      return {
        ...conversation,
        availableAssistant: assistant
      };
    });
  }

  async updateAssistantConversation(d: {
    project: Project;
    instance: Instance;
    actor: ResourceActor;
    conversation: ProductAssistantConversation;
    input: {
      title?: string | null;
      assistantProjectId?: string | null;
    };
  }) {
    this.ensureScope(d);
    productAssistantConversationParticipantService.assertConversationAccess({
      project: d.project,
      instance: d.instance,
      conversation: d.conversation,
      actor: d.actor
    });

    let conversation = await withTransaction(async tx => {
      let assistantProject = d.input.assistantProjectId
        ? await this.findAccessibleProject({
            ...d,
            assistantProjectId: d.input.assistantProjectId
          })
        : undefined;

      return await tx.productAssistantConversation.update({
        where: {
          oid: d.conversation.oid
        },
        data: {
          title: d.input.title,
          assistantProjectOid:
            d.input.assistantProjectId === null ? null : assistantProject?.oid
        },
        include: productAssistantConversationInclude
      });
    });

    return await this.enrichConversation({
      project: d.project,
      conversation
    });
  }

  async deleteConversationsForProject(d: {
    assistantProject: ProductAssistantProject;
    limit: number;
  }) {
    let conversations = await db.productAssistantConversation.findMany({
      where: { assistantProjectOid: d.assistantProject.oid },
      orderBy: { oid: 'asc' },
      take: d.limit,
      include: {
        assistant: true,
        attachments: { include: { file: true } }
      }
    });
    if (!conversations.length) return 0;

    let auditScope = await createProjectDeletionAuditScope(d);
    let events = conversations.map(conversation => ({
      conversation: {
        id: conversation.id,
        assistantId: conversation.assistant.id,
        assistantProjectId: d.assistantProject.id
      },
      auditScope
    }));

    for (let event of events) {
      await Fabric.fire('assistant.conversation.deleted:before', event);
    }

    let conversationOids = conversations.map(conversation => conversation.oid);

    await withTransaction(async tx => {
      for (let conversation of conversations) {
        for (let attachment of conversation.attachments) {
          await releaseFileReference({
            entityType: attachmentReferenceEntityType,
            entityId: attachment.id
          });
        }
      }

      await tx.productAssistantRequest.deleteMany({
        where: { conversationOid: { in: conversationOids } }
      });
      await tx.productAssistantMessage.deleteMany({
        where: {
          OR: [
            { conversations: { some: { conversationOid: { in: conversationOids } } } },
            { oid: { in: conversations.map(conversation => conversation.rootMessageOid) } }
          ]
        }
      });
      await tx.productAssistantConversation.deleteMany({
        where: { oid: { in: conversationOids } }
      });

      for (let event of events) {
        await Fabric.fire('assistant.conversation.deleted:after', event);
      }
    });

    for (let conversation of conversations) {
      for (let attachment of conversation.attachments) {
        await deleteRegisteredFileQuietly({ file: attachment.file, auditScope });
      }
    }

    return conversations.length;
  }

  async setWriteApprovalGrant(d: {
    conversation: Pick<ProductAssistantConversation, 'oid'>;
    grant: ProductAssistantWriteApproval | null;
  }) {
    await db.productAssistantConversation.update({
      where: { oid: d.conversation.oid },
      data: { writeApprovalGrant: d.grant }
    });
  }
}

export let productAssistantConversationService = Service.create(
  'productAssistantConversationService',
  () => new ProductAssistantConversationServiceImpl()
).build();
