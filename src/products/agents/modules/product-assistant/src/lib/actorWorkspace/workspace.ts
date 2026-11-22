import type { ProductAssistant, ProductAssistantActorFile, ResourceActor } from '@metorial/db';
import { db, ID, withTransaction } from '@metorial/db';
import { createHash } from 'node:crypto';
import { ActorAreaFs } from './areaFs';
import {
  actorAreaMaxBytes,
  actorAreaMaxFiles,
  actorFileAreas,
  memoryIndexPath,
  type ActorFileArea
} from './limits';

let commitAttempts = 3;

class CommitConflictError extends Error {
  constructor() {
    super('Actor file changed while committing');
  }
}

type Baseline = Pick<ProductAssistantActorFile, 'oid' | 'path' | 'version' | 'sha256'>;

let sha256Of = (content: Uint8Array) => createHash('sha256').update(content).digest('hex');

export let createActorWorkspace = async (d: {
  assistant: Pick<ProductAssistant, 'oid'>;
  actor: Pick<ResourceActor, 'oid'>;
}) => {
  let owner = { assistantOid: d.assistant.oid, resourceActorOid: d.actor.oid };

  let filesystems: Record<ActorFileArea, ActorAreaFs> = {
    workspace: new ActorAreaFs(),
    memories: new ActorAreaFs()
  };
  let baselines: Record<ActorFileArea, Map<string, Baseline>> = {
    workspace: new Map(),
    memories: new Map()
  };

  for (let row of await db.productAssistantActorFile.findMany({ where: owner })) {
    filesystems[row.area].writeFileSync(row.path, new Uint8Array(row.content));
    baselines[row.area].set(row.path, {
      oid: row.oid,
      path: row.path,
      version: row.version,
      sha256: row.sha256
    });
  }

  let commitOnce = async () => {
    let warnings: string[] = [];
    let nextBaselines: Record<ActorFileArea, Map<string, Baseline>> = {
      workspace: new Map(),
      memories: new Map()
    };

    await withTransaction(async tx => {
      for (let area of actorFileAreas) {
        let fs = filesystems[area];
        let baseline = baselines[area];
        let next = nextBaselines[area];

        let current = new Map<string, { content: Uint8Array; sha256: string }>();
        for (let filePath of await fs.listFilePaths()) {
          let content = await fs.readFileBuffer(filePath);
          current.set(filePath, { content, sha256: sha256Of(content) });
        }

        let stored = new Map(
          (await tx.productAssistantActorFile.findMany({ where: { ...owner, area } })).map(
            row => [row.path, row]
          )
        );
        let usedFiles = stored.size;
        let usedBytes = [...stored.values()].reduce((total, row) => total + row.byteSize, 0);

        for (let [filePath, known] of baseline) {
          let existing = stored.get(filePath);
          if (current.has(filePath) || !existing) continue;

          if (existing.version != known.version) {
            warnings.push(
              `${area} file '${filePath}' was changed in another conversation, your deletion removed it`
            );
          }

          let deleted = await tx.productAssistantActorFile.deleteMany({
            where: { oid: existing.oid, version: existing.version }
          });
          if (deleted.count == 0) throw new CommitConflictError();

          stored.delete(filePath);
          usedFiles -= 1;
          usedBytes -= existing.byteSize;
        }

        for (let [filePath, file] of current) {
          let known = baseline.get(filePath);
          let existing = stored.get(filePath);

          if (existing && known && known.sha256 == file.sha256) {
            next.set(filePath, {
              oid: existing.oid,
              path: filePath,
              version: existing.version,
              sha256: existing.sha256
            });
            continue;
          }

          if (existing) {
            if (!known) {
              warnings.push(
                `${area} file '${filePath}' was created in another conversation, your version replaced it`
              );
            } else if (known.version != existing.version) {
              warnings.push(
                `${area} file '${filePath}' was changed in another conversation, your version replaced it`
              );
            }

            let updated = await tx.productAssistantActorFile.updateMany({
              where: { oid: existing.oid, version: existing.version },
              data: {
                content: Buffer.from(file.content),
                byteSize: file.content.byteLength,
                sha256: file.sha256,
                version: existing.version + 1
              }
            });
            if (updated.count == 0) throw new CommitConflictError();

            usedBytes += file.content.byteLength - existing.byteSize;
            next.set(filePath, {
              oid: existing.oid,
              path: filePath,
              version: existing.version + 1,
              sha256: file.sha256
            });
            continue;
          }

          if (known) {
            warnings.push(
              `${area} file '${filePath}' was deleted in another conversation, your version restored it`
            );
          }

          if (
            usedFiles >= actorAreaMaxFiles ||
            usedBytes + file.content.byteLength > actorAreaMaxBytes
          ) {
            warnings.push(
              `${area} file '${filePath}' was not saved because the ${area} area is full`
            );
            continue;
          }

          let created = await tx.productAssistantActorFile.create({
            data: {
              id: await ID.generateId('productAssistantActorFile'),
              ...owner,
              area,
              path: filePath,
              content: Buffer.from(file.content),
              byteSize: file.content.byteLength,
              sha256: file.sha256
            }
          });

          usedFiles += 1;
          usedBytes += file.content.byteLength;
          next.set(filePath, {
            oid: created.oid,
            path: filePath,
            version: created.version,
            sha256: created.sha256
          });
        }
      }
    });

    baselines = nextBaselines;

    return { warnings };
  };

  let pending: Promise<unknown> = Promise.resolve();

  let commit = async () => {
    let run = pending.then(async () => {
      for (let attempt = 1; ; attempt++) {
        try {
          return await commitOnce();
        } catch (error) {
          if (!(error instanceof CommitConflictError) || attempt >= commitAttempts)
            throw error;
        }
      }
    });
    pending = run.catch(() => {});

    return await run;
  };

  let readMemoryIndex = async () => {
    let fs = filesystems.memories;
    if (!(await fs.exists(memoryIndexPath))) return undefined;

    return await fs.readFile(memoryIndexPath);
  };

  return {
    workspaceFs: filesystems.workspace,
    memoriesFs: filesystems.memories,
    commit,
    readMemoryIndex
  };
};

export type ActorWorkspace = Awaited<ReturnType<typeof createActorWorkspace>>;
