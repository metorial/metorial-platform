import { describe, expect, it, vi } from 'vitest';
import { createFakeCatalog } from './_catalog';
import type { AgentApiClient } from './types';
import {
  agentOperationMetadataKey,
  createAgentApiTools,
  getAgentOperationMetadata
} from './tools';

let catalog = createFakeCatalog();

let createSpill = () => {
  let files = new Map<string, string>();
  let dirs: string[] = [];
  return {
    files,
    dirs,
    spill: {
      dir: '/tmp/results',
      thresholdBytes: 200,
      mkdir: async (path: string) => {
        dirs.push(path);
      },
      writeFile: async (path: string, content: string) => {
        files.set(path, content);
      }
    }
  };
};

let createTools = (overrides?: {
  client?: AgentApiClient;
  spill?: ReturnType<typeof createSpill>;
}) => {
  let spill = overrides?.spill ?? createSpill();
  let client: AgentApiClient = overrides?.client ?? {
    call: vi.fn(async () => ({ ok: true as const, status: 200, body: { ok: 1 } }))
  };
  let needsApproval = vi.fn((op: { effect: string }) => op.effect != 'read');
  let tools = createAgentApiTools({
    catalog,
    client,
    needsApproval,
    spill: spill.spill,
    coreToolKeys: ['things_get', 'missing_key']
  });
  return { tools, client, needsApproval, spill };
};

let run = (tool: any, input: any, toolCallId = 'call_1') =>
  tool.execute(input, { toolCallId, messages: [] });

describe('createAgentApiTools', () => {
  it('creates one tool per operation, in catalog order', () => {
    let { tools } = createTools();
    expect(Object.keys(tools)).toEqual(catalog.operations.map(op => op.key));
  });

  it('defers every tool except the core ones', () => {
    let { tools } = createTools();

    expect((tools.things_get as any).providerOptions).toBeUndefined();
    for (let [key, tool] of Object.entries(tools)) {
      if (key == 'things_get') continue;
      expect((tool as any).providerOptions).toEqual({ anthropic: { deferLoading: true } });
    }
  });

  it('attaches operation metadata under the shared symbol', () => {
    let { tools } = createTools();

    expect(agentOperationMetadataKey).toBe(Symbol.for('metorial.agent.operation'));
    expect(getAgentOperationMetadata(tools.things_rotate)).toEqual({
      key: 'things_rotate',
      group: 'things',
      title: 'Rotate thing',
      method: 'POST',
      path: '/things/:thingId/rotate',
      effect: 'destructive'
    });
  });

  it('exposes the catalog input schema and description', () => {
    let { tools } = createTools();
    let tool = tools.things_create as any;

    expect(tool.description).toBe(catalog.byKey.get('things_create')!.description);
    expect(tool.inputSchema.jsonSchema).toEqual(
      catalog.byKey.get('things_create')!.inputSchema
    );
  });

  it('delegates approval decisions to the callback', async () => {
    let { tools, needsApproval } = createTools();

    expect(await (tools.things_create as any).needsApproval({ name: 'x' }, {})).toBe(true);
    expect(await (tools.things_list as any).needsApproval({}, {})).toBe(false);
    expect(needsApproval).toHaveBeenCalledWith(catalog.byKey.get('things_create'), {
      name: 'x'
    });
  });

  it('executes through the client and returns small bodies inline', async () => {
    let { tools, client } = createTools();

    let output = await run(tools.things_list, { limit: 1 });

    expect(output).toEqual({ ok: true, status: 200, body: { ok: 1 } });
    expect(client.call).toHaveBeenCalledWith(catalog.byKey.get('things_list'), { limit: 1 });
  });

  it('returns API errors as data', async () => {
    let { tools } = createTools({
      client: {
        call: async () => ({ ok: false, status: 403, error: { message: 'Forbidden' } })
      }
    });

    expect(await run(tools.things_list, {})).toEqual({
      ok: false,
      status: 403,
      error: { message: 'Forbidden' }
    });
  });

  it('spills large results to a file and returns a preview', async () => {
    let items = Array.from({ length: 50 }, (_, i) => ({
      id: `thing_${i}`,
      name: 'x'.repeat(20)
    }));
    let spill = createSpill();
    let { tools } = createTools({
      spill,
      client: { call: async () => ({ ok: true, status: 200, body: { items } }) }
    });

    let output = await run(tools.things_list, {}, 'call/with:odd chars');

    expect(output).toMatchObject({
      ok: true,
      spilled: true,
      path: '/tmp/results/call_with_odd_chars.json',
      recordCount: 50
    });
    expect(spill.dirs).toEqual(['/tmp/results']);
    expect(JSON.parse(spill.files.get('/tmp/results/call_with_odd_chars.json')!)).toEqual({
      items
    });
    expect(output.preview).toContain('thing_0');
    expect(output.preview).toContain('thing_1');
    expect(output.preview).not.toContain('thing_2"');
    expect(output.preview.length).toBeLessThan(2_100);
    expect(output.note).toContain('/tmp/results/call_with_odd_chars.json');
  });

  it('does not spill bodies at or under the threshold', async () => {
    let spill = createSpill();
    spill.spill.thresholdBytes = JSON.stringify({ a: 1 }).length;
    let { tools } = createTools({
      spill,
      client: { call: async () => ({ ok: true, status: 200, body: { a: 1 } }) }
    });

    expect(await run(tools.things_list, {})).toMatchObject({ body: { a: 1 } });
    expect(spill.files.size).toBe(0);
  });

  it('degrades to a preview when the file cannot be written', async () => {
    let spill = createSpill();
    spill.spill.writeFile = async () => {
      throw new Error('disk full');
    };
    let { tools } = createTools({
      spill,
      client: {
        call: async () => ({ ok: true, status: 200, body: { text: 'y'.repeat(5_000) } })
      }
    });

    let output = await run(tools.things_list, {});

    expect(output).toMatchObject({ ok: true, spilled: true });
    expect(output.path).toBeUndefined();
    expect(output.preview.length).toBeLessThan(2_100);
  });
});
