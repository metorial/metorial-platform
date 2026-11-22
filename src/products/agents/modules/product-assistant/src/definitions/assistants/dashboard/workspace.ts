import { getBundledSkills } from '@metorial/agent-skills';
import type { AgentApiCatalog, AgentApiClient } from '@metorial/metorial-api-tools';
import { createMetorialBashCommand } from '@metorial/metorial-api-tools';
import type { IFileSystem } from 'just-bash';
import { InMemoryFs, MountableFs } from '../../../lib/sandbox/bash';
import { createSandbox } from '../../../lib/sandbox';
import { protectPaths } from './guardedFs';
import { storagePaths } from '../../../lib/projects/types';
import type { DashboardSurface } from './context';

export let WORKSPACE_PATHS = {
  workspace: storagePaths.workspace,
  memories: storagePaths.memories,
  projectWorkspace: storagePaths.projectWorkspace,
  projectMemories: storagePaths.projectMemories,
  projectFiles: storagePaths.projectFiles,
  skills: '/skills',
  agentsMd: '/agents.md',
  results: '/tmp/results',
  attachments: '/attachments'
} as const;

let EXECUTION_LIMITS = {
  maxExecutionTimeMs: 30_000,
  maxSourceBytes: 256 * 1024,
  maxOutputSize: 256 * 1024,
  maxLiveBytes: 64 * 1024 * 1024,
  maxInputBytes: 32 * 1024 * 1024,
  maxStringLength: 2 * 1024 * 1024,
  maxHeredocSize: 256 * 1024,

  maxCommandCount: 2_000,
  maxLoopIterations: 2_000,
  maxExecDepth: 8,
  maxCallDepth: 32,
  maxSourceDepth: 8,
  maxSubstitutionDepth: 8,
  maxBraceExpansionResults: 1_000,
  maxArrayElements: 10_000,
  maxFileDescriptors: 64,
  maxGlobOperations: 10_000,

  maxWorkUnits: 100_000,
  maxTraversalEntries: 10_000,
  maxTraversalDepth: 64,
  maxTraversalWork: 20_000,
  maxQueryTokens: 10_000,
  maxQueryDepth: 64,
  maxQueryElements: 10_000,
  maxAwkParserTokens: 10_000,
  maxAwkParserDepth: 64,
  maxCsvRows: 10_000,
  maxCsvCells: 100_000,

  maxDatabaseBytes: 8 * 1024 * 1024,
  maxDatabaseResultBytes: 256 * 1024,
  maxSqliteTimeoutMs: 1_000,
  maxWorkerMessageBytes: 16 * 1024 * 1024,
  maxArchiveBytes: 16 * 1024 * 1024,
  maxArchiveCompressedBytes: 8 * 1024 * 1024,
  maxArchiveEntryBytes: 4 * 1024 * 1024,
  maxArchiveEntries: 1_000
};

let dirname = (path: string) => path.slice(0, path.lastIndexOf('/')) || '/';

let seedBaseFs = async (d: {
  surface: DashboardSurface;
  agentsMd: string;
}): Promise<InstanceType<typeof InMemoryFs>> => {
  let base = new InMemoryFs();

  await base.mkdir(WORKSPACE_PATHS.results, { recursive: true });
  await base.mkdir('/home/agent', { recursive: true });
  await base.writeFile(WORKSPACE_PATHS.agentsMd, d.agentsMd);

  for (let skill of getBundledSkills(d.surface)) {
    for (let [path, content] of Object.entries(skill.files)) {
      let target = `${WORKSPACE_PATHS.skills}/${skill.name}/${path}`;
      await base.mkdir(dirname(target), { recursive: true });
      await base.writeFile(target, content);
    }
  }

  return base;
};

export let createDashboardSandbox = async (d: {
  surface: DashboardSurface;
  agentsMd: string;
  workspaceFs: IFileSystem;
  memoriesFs: IFileSystem;
  projectWorkspaceFs?: IFileSystem;
  projectMemoriesFs?: IFileSystem;
  projectFilesFs?: IFileSystem;
  extraMounts?: { mountPoint: string; filesystem: IFileSystem }[];
  catalog: AgentApiCatalog;
  client: AgentApiClient;
}) => {
  let base = await seedBaseFs(d);

  let mounted = new MountableFs({
    base,
    mounts: [
      { mountPoint: WORKSPACE_PATHS.workspace, filesystem: d.workspaceFs },
      { mountPoint: WORKSPACE_PATHS.memories, filesystem: d.memoriesFs },
      ...(d.projectWorkspaceFs
        ? [{ mountPoint: WORKSPACE_PATHS.projectWorkspace, filesystem: d.projectWorkspaceFs }]
        : []),
      ...(d.projectMemoriesFs
        ? [{ mountPoint: WORKSPACE_PATHS.projectMemories, filesystem: d.projectMemoriesFs }]
        : []),
      ...(d.projectFilesFs
        ? [{ mountPoint: WORKSPACE_PATHS.projectFiles, filesystem: d.projectFilesFs }]
        : []),
      ...(d.extraMounts ?? [])
    ]
  });

  let fs = protectPaths(mounted, [
    WORKSPACE_PATHS.skills,
    WORKSPACE_PATHS.agentsMd,
    WORKSPACE_PATHS.attachments,
    WORKSPACE_PATHS.projectFiles
  ]);

  let sandbox = await createSandbox({
    fs,
    cwd: WORKSPACE_PATHS.workspace,
    env: { HOME: '/home/agent', PWD: WORKSPACE_PATHS.workspace },
    executionLimitProfile: 'hardened',
    executionLimits: EXECUTION_LIMITS,
    python: false,
    javascript: false,
    customCommands: [createMetorialBashCommand({ catalog: d.catalog, client: d.client })]
  });

  return {
    sandbox,
    writeSpill: async (path: string, content: string) => {
      await mounted.writeFile(path, content);
    },
    mkdirSpill: async (path: string) => {
      await mounted.mkdir(path, { recursive: true });
    }
  };
};
