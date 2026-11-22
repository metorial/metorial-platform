import { InMemoryFs } from 'just-bash';
import { describe, expect, it } from 'vitest';
import { ActorAreaFs, projectWorkspaceLimits } from '../../../lib/actorWorkspace';
import { createDashboardSandbox } from './workspace';

let readOnly = (files: Record<string, string>) => {
  let fs = new InMemoryFs(files);
  return fs;
};

let create = async () =>
  await createDashboardSandbox({
    surface: 'member',
    agentsMd: '# test',
    workspaceFs: new InMemoryFs(),
    memoriesFs: new InMemoryFs(),
    extraMounts: [
      {
        mountPoint: '/skills/user',
        filesystem: readOnly({ '/my-skill/SKILL.md': 'user skill' })
      },
      { mountPoint: '/attachments', filesystem: readOnly({ '/notes.md': 'hello attachment' }) }
    ],
    catalog: { groups: [], operations: [], byKey: new Map(), apiVersion: 'x' } as any,
    client: { call: async () => ({ ok: true, status: 200, body: {} }) } as any
  });

let run = async (script: string) => {
  let { sandbox } = await create();
  return await sandbox.bash.exec(script);
};

describe('dashboard sandbox mounts', () => {
  it('reads attachments and user skills', async () => {
    let result = await run('cat /attachments/notes.md; cat /skills/user/my-skill/SKILL.md');
    expect(result.stdout).toContain('hello attachment');
    expect(result.stdout).toContain('user skill');
  });

  it('refuses writes to attachments, skills and agents.md', async () => {
    for (let target of [
      '/attachments/new.md',
      '/skills/user/my-skill/x.md',
      '/skills/x.md',
      '/agents.md'
    ]) {
      let outcome = await run(`echo hi > ${target}`).then(
        result => result.exitCode,
        () => 'rejected'
      );
      expect(outcome).not.toBe(0);
    }
  });

  it('copies from attachments and skills into the workspace but not into them', async () => {
    let result = await run(
      'cp /attachments/notes.md /workspace/notes.md && cp /skills/user/my-skill/SKILL.md /workspace/s.md && cat /workspace/notes.md /workspace/s.md'
    );
    expect(result.stdout).toContain('hello attachment');
    expect(result.stdout).toContain('user skill');

    let blocked = await run('cp /workspace/x /attachments/x').then(
      r => r.exitCode,
      () => 'rejected'
    );
    expect(blocked).not.toBe(0);
  });
});

describe('dashboard sandbox project mounts', () => {
  let createProject = async (options: { scratchLimits?: { maxFileBytes: number } } = {}) => {
    let projectWorkspaceFs = new ActorAreaFs(projectWorkspaceLimits);
    let projectMemoriesFs = new ActorAreaFs();
    let workspaceFs = new ActorAreaFs(options.scratchLimits);

    let { sandbox } = await createDashboardSandbox({
      surface: 'member',
      agentsMd: '# test',
      workspaceFs,
      memoriesFs: new ActorAreaFs(),
      projectWorkspaceFs,
      projectMemoriesFs,
      projectFilesFs: readOnly({ '/brief.md': 'project brief' }),
      extraMounts: [
        { mountPoint: '/attachments', filesystem: readOnly({ '/notes.md': 'attachment' }) }
      ],
      catalog: { groups: [], operations: [], byKey: new Map(), apiVersion: 'x' } as any,
      client: { call: async () => ({ ok: true, status: 200, body: {} }) } as any
    });

    return { sandbox, projectWorkspaceFs, projectMemoriesFs, workspaceFs };
  };

  let outcome = async (
    sandbox: { bash: { exec: (s: string) => Promise<any> } },
    script: string
  ) =>
    await sandbox.bash.exec(script).then(
      result => result.exitCode,
      () => 'rejected'
    );

  it('lists the project folders and reads project files', async () => {
    let { sandbox } = await createProject();

    let result = await sandbox.bash.exec('ls /project; cat /project/files/brief.md');
    expect(result.stdout).toContain('files');
    expect(result.stdout).toContain('memories');
    expect(result.stdout).toContain('workspace');
    expect(result.stdout).toContain('project brief');
  });

  it('writes the project workspace and memory through to their own areas', async () => {
    let { sandbox, projectWorkspaceFs, projectMemoriesFs, workspaceFs } =
      await createProject();

    let result = await sandbox.bash.exec(
      'echo plan > /project/workspace/plan.md; echo fact > /project/memories/MEMORY.md; echo tmp > /workspace/tmp.md'
    );
    expect(result.exitCode).toBe(0);

    expect(await projectWorkspaceFs.listFilePaths()).toEqual(['/plan.md']);
    expect(await projectMemoriesFs.listFilePaths()).toEqual(['/MEMORY.md']);
    expect(await workspaceFs.listFilePaths()).toEqual(['/tmp.md']);
  });

  it('refuses writes to project files but allows promoting a file into the project workspace', async () => {
    let { sandbox, projectWorkspaceFs } = await createProject();

    for (let script of [
      'echo x > /project/files/new.md',
      'rm /project/files/brief.md',
      'mv /project/files/brief.md /project/workspace/brief.md',
      'cp /workspace/x /project/files/x'
    ]) {
      expect(await outcome(sandbox, script)).not.toBe(0);
    }

    let result = await sandbox.bash.exec(
      'echo draft > /workspace/draft.md; cp /workspace/draft.md /project/workspace/draft.md; cp /project/files/brief.md /project/workspace/brief.md'
    );
    expect(result.exitCode).toBe(0);
    expect((await projectWorkspaceFs.listFilePaths()).sort()).toEqual([
      '/brief.md',
      '/draft.md'
    ]);
  });

  it('applies the project area limits to writes through the mount', async () => {
    let { sandbox, projectWorkspaceFs, workspaceFs } = await createProject({
      scratchLimits: { maxFileBytes: 1024 * 1024 }
    });

    await workspaceFs.writeFile('/big.txt', 'x'.repeat(256 * 1024 + 1));
    expect(
      await outcome(sandbox, 'cp /workspace/big.txt /project/workspace/big.txt')
    ).not.toBe(0);
    expect(await projectWorkspaceFs.listFilePaths()).toEqual([]);
  });

  it('starts in the scratch workspace', async () => {
    let { sandbox, workspaceFs } = await createProject();

    await sandbox.bash.exec('echo hi > here.md');
    expect(await workspaceFs.listFilePaths()).toEqual(['/here.md']);
  });
});
