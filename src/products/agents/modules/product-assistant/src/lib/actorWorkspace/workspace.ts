import type {
  ProductAssistantConversation,
  ProductAssistantProject,
  ResourceActor
} from '@metorial/db';
import { withTransaction } from '@metorial/db';
import { createHash } from 'node:crypto';
import { ActorAreaFs } from './areaFs';
import {
  CommitConflictError,
  createConversationScratchStore,
  createPersonalMemoryStore,
  createProjectAreaStore,
  type FileAreaStore
} from './areaStore';
import {
  conversationScratchLimits,
  memoryIndexPath,
  personalMemoryLimits,
  projectMemoryLimits,
  projectWorkspaceLimits,
  type ActorAreaLimits
} from './limits';

let commitAttempts = 3;

type Baseline = { oid: bigint; path: string; version: number; sha256: string };

export type FileAreaSpec = {
  label: string;
  limits: ActorAreaLimits;
  store: FileAreaStore;
};

let sha256Of = (content: Uint8Array) => createHash('sha256').update(content).digest('hex');

export let createFileAreaSet = async <Key extends string>(
  specs: Record<Key, FileAreaSpec>
) => {
  let keys = Object.keys(specs) as Key[];

  let filesystems = {} as Record<Key, ActorAreaFs>;
  let baselines = {} as Record<Key, Map<string, Baseline>>;

  await Promise.all(
    keys.map(async key => {
      let fs = new ActorAreaFs(specs[key].limits);
      let baseline = new Map<string, Baseline>();

      for (let row of await specs[key].store.list()) {
        fs.writeFileSync(row.path, new Uint8Array(row.content));
        baseline.set(row.path, {
          oid: row.oid,
          path: row.path,
          version: row.version,
          sha256: row.sha256
        });
      }

      filesystems[key] = fs;
      baselines[key] = baseline;
    })
  );

  let commitOnce = async () => {
    let warnings: string[] = [];
    let nextBaselines = {} as Record<Key, Map<string, Baseline>>;

    await withTransaction(async () => {
      for (let key of keys) {
        let { label, limits, store } = specs[key];
        let fs = filesystems[key];
        let baseline = baselines[key];
        let next = new Map<string, Baseline>();
        nextBaselines[key] = next;

        let current = new Map<string, { content: Uint8Array; sha256: string }>();
        for (let filePath of await fs.listFilePaths()) {
          let content = await fs.readFileBuffer(filePath);
          current.set(filePath, { content, sha256: sha256Of(content) });
        }

        let stored = new Map((await store.list()).map(row => [row.path, row]));
        let usedFiles = stored.size;
        let usedBytes = [...stored.values()].reduce((total, row) => total + row.byteSize, 0);

        for (let [filePath, known] of baseline) {
          let existing = stored.get(filePath);
          if (current.has(filePath) || !existing) continue;

          if (existing.version != known.version) {
            warnings.push(
              `${label} file '${filePath}' was changed in another conversation, your deletion removed it`
            );
          }

          if ((await store.remove(existing)) == 0) throw new CommitConflictError();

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
                `${label} file '${filePath}' was created in another conversation, your version replaced it`
              );
            } else if (known.version != existing.version) {
              warnings.push(
                `${label} file '${filePath}' was changed in another conversation, your version replaced it`
              );
            }

            let updated = await store.update(existing, {
              content: file.content,
              byteSize: file.content.byteLength,
              sha256: file.sha256
            });
            if (updated == 0) throw new CommitConflictError();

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
              `${label} file '${filePath}' was deleted in another conversation, your version restored it`
            );
          }

          if (
            usedFiles >= limits.maxFiles ||
            usedBytes + file.content.byteLength > limits.maxBytes
          ) {
            warnings.push(
              `${label} file '${filePath}' was not saved because the ${label} area is full`
            );
            continue;
          }

          let created = await store.create({
            path: filePath,
            content: file.content,
            byteSize: file.content.byteLength,
            sha256: file.sha256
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

  return { filesystems, commit };
};

let readIndex = async (fs: ActorAreaFs) =>
  (await fs.exists(memoryIndexPath)) ? await fs.readFile(memoryIndexPath) : undefined;

export let createActorWorkspace = async (d: {
  actor: Pick<ResourceActor, 'oid'>;
  conversation: Pick<ProductAssistantConversation, 'oid'>;
  assistantProject?: Pick<ProductAssistantProject, 'oid'> | null;
}) => {
  let specs: Record<string, FileAreaSpec> = {
    workspace: {
      label: 'workspace',
      limits: conversationScratchLimits,
      store: createConversationScratchStore({ conversation: d.conversation })
    },
    memories: {
      label: 'memories',
      limits: personalMemoryLimits,
      store: createPersonalMemoryStore({ actor: d.actor })
    }
  };

  if (d.assistantProject) {
    specs.projectWorkspace = {
      label: 'project workspace',
      limits: projectWorkspaceLimits,
      store: createProjectAreaStore({
        area: 'project_workspace',
        assistantProject: d.assistantProject
      })
    };
    specs.projectMemories = {
      label: 'project memories',
      limits: projectMemoryLimits,
      store: createProjectAreaStore({
        area: 'project_memories',
        assistantProject: d.assistantProject
      })
    };
  }

  let { filesystems, commit } = await createFileAreaSet(specs);

  return {
    workspaceFs: filesystems.workspace!,
    memoriesFs: filesystems.memories!,
    projectWorkspaceFs: filesystems.projectWorkspace,
    projectMemoriesFs: filesystems.projectMemories,
    commit,
    readMemoryIndex: async () => await readIndex(filesystems.memories!),
    readProjectMemoryIndex: async () =>
      filesystems.projectMemories ? await readIndex(filesystems.projectMemories) : undefined
  };
};

export type ActorWorkspace = Awaited<ReturnType<typeof createActorWorkspace>>;
