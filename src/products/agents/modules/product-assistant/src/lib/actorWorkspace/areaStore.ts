import type {
  ProductAssistantConversation,
  ProductAssistantProject,
  ResourceActor
} from '@metorial/db';
import { ID, withTransaction } from '@metorial/db';

export class CommitConflictError extends Error {
  constructor() {
    super('Area file changed while committing');
  }
}

export type FileAreaRow = {
  oid: bigint;
  path: string;
  version: number;
  sha256: string;
  byteSize: number;
  content: Uint8Array;
};

export type FileAreaWrite = {
  content: Uint8Array;
  byteSize: number;
  sha256: string;
};

export type FileAreaStore = {
  list: () => Promise<FileAreaRow[]>;
  remove: (row: Pick<FileAreaRow, 'oid' | 'version'>) => Promise<number>;
  update: (row: Pick<FileAreaRow, 'oid' | 'version'>, data: FileAreaWrite) => Promise<number>;
  create: (data: FileAreaWrite & { path: string }) => Promise<FileAreaRow>;
};

type ScopedArea =
  'personal_memories' | 'conversation_workspace' | 'project_workspace' | 'project_memories';

let isUniqueViolation = (error: unknown) =>
  !!error && typeof error == 'object' && (error as { code?: unknown }).code == 'P2002';

let createScopedStore = (d: {
  area: ScopedArea;
  scopeOid: bigint;
  owner:
    | { conversationOid: bigint }
    | { assistantProjectOid: bigint }
    | { resourceActorOid: bigint };
}): FileAreaStore => {
  let where = { area: d.area, scopeOid: d.scopeOid };

  return {
    list: async () =>
      await withTransaction(
        async db => await db.productAssistantScopedFile.findMany({ where }),
        { ifExists: true }
      ),

    remove: async row =>
      await withTransaction(
        async db =>
          (
            await db.productAssistantScopedFile.deleteMany({
              where: { oid: row.oid, version: row.version }
            })
          ).count,
        { ifExists: true }
      ),

    update: async (row, data) =>
      await withTransaction(
        async db =>
          (
            await db.productAssistantScopedFile.updateMany({
              where: { oid: row.oid, version: row.version },
              data: {
                content: Buffer.from(data.content),
                byteSize: data.byteSize,
                sha256: data.sha256,
                version: row.version + 1
              }
            })
          ).count,
        { ifExists: true }
      ),

    create: async data => {
      try {
        return await withTransaction(
          async db =>
            await db.productAssistantScopedFile.create({
              data: {
                id: await ID.generateId('productAssistantScopedFile'),
                ...where,
                ...d.owner,
                path: data.path,
                content: Buffer.from(data.content),
                byteSize: data.byteSize,
                sha256: data.sha256
              }
            }),
          { ifExists: true }
        );
      } catch (error) {
        if (isUniqueViolation(error)) throw new CommitConflictError();
        throw error;
      }
    }
  };
};

export let createConversationScratchStore = (d: {
  conversation: Pick<ProductAssistantConversation, 'oid'>;
}) =>
  createScopedStore({
    area: 'conversation_workspace',
    scopeOid: d.conversation.oid,
    owner: { conversationOid: d.conversation.oid }
  });

export let createProjectAreaStore = (d: {
  area: 'project_workspace' | 'project_memories';
  assistantProject: Pick<ProductAssistantProject, 'oid'>;
}) =>
  createScopedStore({
    area: d.area,
    scopeOid: d.assistantProject.oid,
    owner: { assistantProjectOid: d.assistantProject.oid }
  });

export let createPersonalMemoryStore = (d: { actor: Pick<ResourceActor, 'oid'> }) =>
  createScopedStore({
    area: 'personal_memories',
    scopeOid: d.actor.oid,
    owner: { resourceActorOid: d.actor.oid }
  });
