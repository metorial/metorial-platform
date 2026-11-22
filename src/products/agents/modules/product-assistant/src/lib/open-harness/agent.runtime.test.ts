import { jsonSchema, tool, type ToolSet } from 'ai';
import { MockLanguageModelV4, simulateReadableStream } from 'ai/test';
import { describe, expect, it, vi } from 'vitest';
import { agentOperationMetadataKey } from '../definitions/operationApproval';
import { Agent, type AgentEvent } from './agent';

type CallOptions = Parameters<MockLanguageModelV4['doStream']>[0];
type StreamResult = Awaited<ReturnType<MockLanguageModelV4['doStream']>>;
type StreamPart = StreamResult['stream'] extends ReadableStream<infer T> ? T : never;

type ScriptedStep = {
  parts: StreamPart[];
  finish?: 'stop' | 'tool-calls' | 'content-filter';
  providerMetadata?: Record<string, Record<string, any>>;
};

let usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 5, text: 5, reasoning: 0 }
};

let text = (value: string): StreamPart[] => [
  { type: 'text-start', id: 'text' },
  { type: 'text-delta', id: 'text', delta: value },
  { type: 'text-end', id: 'text' }
];

let toolCall = (id: string, name = 'lookup', input: object = {}): ScriptedStep => ({
  parts: [{ type: 'tool-call', toolCallId: id, toolName: name, input: JSON.stringify(input) }],
  finish: 'tool-calls'
});

let scriptedModel = (steps: ScriptedStep[]) => {
  let calls: CallOptions[] = [];

  let model = new MockLanguageModelV4({
    doStream: async options => {
      calls.push(options);
      let step = steps[Math.min(calls.length - 1, steps.length - 1)]!;
      let finish = step.finish ?? 'stop';

      return {
        stream: simulateReadableStream<StreamPart>({
          chunks: [
            { type: 'stream-start', warnings: [] },
            ...step.parts,
            {
              type: 'finish',
              usage,
              finishReason: { unified: finish, raw: finish },
              ...(step.providerMetadata ? { providerMetadata: step.providerMetadata } : {})
            }
          ]
        })
      };
    }
  });

  return { model, calls };
};

let lookupTool = (execute = vi.fn(async () => ({ found: true }))) => ({
  execute,
  tools: {
    lookup: tool({
      description: 'Looks something up',
      inputSchema: jsonSchema<Record<string, never>>({ type: 'object', properties: {} }),
      execute
    })
  } satisfies ToolSet
});

let collect = async (iterator: AsyncGenerator<AgentEvent>) => {
  let events: AgentEvent[] = [];
  for await (let event of iterator) events.push(event);
  return events;
};

let doneOf = (events: AgentEvent[]) =>
  events.find(
    (event): event is Extract<AgentEvent, { type: 'done' }> => event.type == 'done'
  )!;

describe('Agent provider options', () => {
  it('merges per-step options over the static options', async () => {
    let { model, calls } = scriptedModel([toolCall('c1'), { parts: text('done') }]);
    let agent = new Agent({
      name: 'test',
      model,
      instructions: false,
      tools: lookupTool().tools,
      providerOptions: { anthropic: { effort: 'low', keep: true } },
      prepareStepProviderOptions: ({ stepNumber }) =>
        stepNumber == 2 ? { anthropic: { effort: 'high' } } : undefined
    });

    await collect(agent.run([], 'hello'));

    expect(calls).toHaveLength(2);
    expect(calls[0]?.providerOptions?.anthropic).toMatchObject({ effort: 'low', keep: true });
    expect(calls[1]?.providerOptions?.anthropic).toMatchObject({ effort: 'high', keep: true });
  });
});

describe('Agent beforeStep', () => {
  it('stops the run with the returned message as the final reply', async () => {
    let { model, calls } = scriptedModel([toolCall('c1'), { parts: text('never') }]);
    let steps: number[] = [];
    let agent = new Agent({
      name: 'test',
      model,
      instructions: false,
      tools: lookupTool().tools,
      beforeStep: async ({ stepNumber }) => {
        steps.push(stepNumber);
        if (stepNumber == 2) return { stop: { message: 'Budget reached.' } };
      }
    });

    let events = await collect(agent.run([], 'hello'));
    let done = doneOf(events);

    expect(steps).toEqual([1, 2]);
    expect(calls).toHaveLength(1);
    expect(events).toContainEqual({ type: 'text.done', text: 'Budget reached.' });
    expect(done.result).toBe('complete');
    expect(done.messages.at(-1)).toEqual({ role: 'assistant', content: 'Budget reached.' });
  });

  it('can stop before the first model call', async () => {
    let { model, calls } = scriptedModel([{ parts: text('never') }]);
    let agent = new Agent({
      name: 'test',
      model,
      instructions: false,
      beforeStep: async () => ({ stop: { message: 'Not available.' } })
    });

    let events = await collect(agent.run([], 'hello'));

    expect(calls).toHaveLength(0);
    expect(doneOf(events).result).toBe('complete');
  });

  it('fails the run when the hook throws', async () => {
    let { model } = scriptedModel([{ parts: text('never') }]);
    let agent = new Agent({
      name: 'test',
      model,
      instructions: false,
      beforeStep: async () => {
        throw new Error('ledger down');
      }
    });

    let events = await collect(agent.run([], 'hello'));

    expect(events.some(event => event.type == 'error')).toBe(true);
    expect(doneOf(events).result).toBe('error');
  });
});

describe('Agent afterStep', () => {
  it('receives the gateway cost as a number', async () => {
    let { model } = scriptedModel([
      { parts: text('hi'), providerMetadata: { gateway: { cost: '0.0123' } } }
    ]);
    let seen: Array<{ stepNumber: number; costUsd?: number }> = [];
    let agent = new Agent({
      name: 'test',
      model,
      instructions: false,
      afterStep: async ({ stepNumber, costUsd }) => {
        seen.push({ stepNumber, costUsd });
      }
    });

    let events = await collect(agent.run([], 'hello'));

    expect(seen).toEqual([{ stepNumber: 1, costUsd: 0.0123 }]);
    expect(events.find(event => event.type == 'step.done')).toMatchObject({ costUsd: 0.0123 });
  });

  it('logs hook errors and keeps going', async () => {
    let error = vi.spyOn(console, 'error').mockImplementation(() => {});
    let { model } = scriptedModel([toolCall('c1'), { parts: text('finished') }]);
    let agent = new Agent({
      name: 'test',
      model,
      instructions: false,
      tools: lookupTool().tools,
      afterStep: async () => {
        throw new Error('ledger down');
      }
    });

    let events = await collect(agent.run([], 'hello'));

    expect(doneOf(events).result).toBe('complete');
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});

describe('Agent wrapUpSteps', () => {
  it('appends one wrap-up reminder near the step limit', async () => {
    let { model, calls } = scriptedModel([
      toolCall('c1'),
      toolCall('c2'),
      toolCall('c3'),
      { parts: text('done') }
    ]);
    let agent = new Agent({
      name: 'test',
      model,
      instructions: false,
      tools: lookupTool().tools,
      maxSteps: 3,
      wrapUpSteps: 1
    });

    await collect(agent.run([], 'hello'));

    let reminders = (index: number) =>
      calls[index]!.prompt.filter(
        message =>
          message.role == 'user' &&
          JSON.stringify(message.content).includes('close to the step limit')
      );

    expect(reminders(0)).toHaveLength(0);
    expect(reminders(1)).toHaveLength(0);
    expect(reminders(2)).toHaveLength(1);
  });
});

describe('Agent approvals', () => {
  let approvalTool = (execute = vi.fn(async () => ({ deleted: true }))) => {
    let approval = tool({
      description: 'Deletes a thing',
      inputSchema: jsonSchema<{ id: string }>({
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id']
      }),
      needsApproval: true,
      execute
    });
    (approval as any)[agentOperationMetadataKey] = {
      key: 'things.delete',
      group: 'things',
      title: 'Delete thing',
      method: 'DELETE',
      path: '/things/:id',
      effect: 'destructive'
    };

    return { execute, tools: { deleteThing: approval } satisfies ToolSet };
  };

  let requestApproval = async () => {
    let { execute, tools } = approvalTool();
    let { model } = scriptedModel([
      toolCall('call_1', 'deleteThing', { id: 'abc' }),
      { parts: text('All done.') }
    ]);
    let agent = new Agent({ name: 'test', model, instructions: false, tools });
    let events = await collect(agent.run([], 'delete abc'));

    return { agent, execute, events, done: doneOf(events) };
  };

  it('ends the run waiting for approval without executing the tool', async () => {
    let { execute, events, done } = await requestApproval();

    expect(execute).not.toHaveBeenCalled();
    expect(done.result).toBe('waiting_for_approval');
    expect(events).toContainEqual(
      expect.objectContaining({
        type: 'tool.approval_request',
        toolCallId: 'call_1',
        toolName: 'deleteThing',
        input: { id: 'abc' },
        operation: expect.objectContaining({ key: 'things.delete', effect: 'destructive' })
      })
    );
  });

  let respond = async (approved: boolean, reason?: string) => {
    let first = await requestApproval();
    let request = first.done.messages
      .flatMap(message => (Array.isArray(message.content) ? (message.content as any[]) : []))
      .find((part: any) => part.type == 'tool-approval-request') as any;

    let { execute, tools } = approvalTool();
    let { model } = scriptedModel([{ parts: text('All done.') }]);
    let agent = new Agent({ name: 'test', model, instructions: false, tools });

    let messages = [
      ...first.done.messages,
      {
        role: 'tool' as const,
        content: [
          {
            type: 'tool-approval-response' as const,
            approvalId: request.approvalId,
            approved,
            ...(reason ? { reason } : {})
          }
        ]
      }
    ];

    return { execute, events: await collect(agent.run(messages, [])) };
  };

  it('executes the tool after an approval response', async () => {
    let { execute, events } = await respond(true);

    expect(execute).toHaveBeenCalledTimes(1);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'tool.done', toolCallId: 'call_1' })
    );
    expect(doneOf(events).result).toBe('complete');
  });

  it('reports a denial without executing the tool', async () => {
    let { execute, events } = await respond(false, 'Not that one');

    expect(execute).not.toHaveBeenCalled();
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'tool.denied', toolCallId: 'call_1' })
    );
    expect(doneOf(events).result).toBe('complete');
  });
});

describe('Agent content filter', () => {
  it('maps a content-filter finish to a refused result', async () => {
    let { model } = scriptedModel([{ parts: [], finish: 'content-filter' }]);
    let agent = new Agent({ name: 'test', model, instructions: false });

    let events = await collect(agent.run([], 'hello'));

    expect(doneOf(events).result).toBe('refused');
  });
});

describe('Agent provider-side compaction', () => {
  it('emits compaction events and keeps the summary out of the reply text', async () => {
    let { model } = scriptedModel([
      {
        parts: [
          {
            type: 'text-start',
            id: 'compaction',
            providerMetadata: { anthropic: { type: 'compaction' } }
          },
          { type: 'text-delta', id: 'compaction', delta: 'Summary of earlier work' },
          { type: 'text-end', id: 'compaction' },
          ...text('Answer')
        ]
      }
    ]);
    let agent = new Agent({ name: 'test', model, instructions: false });

    let events = await collect(agent.run([], 'hello'));
    let replies = events.filter(event => event.type == 'text.delta');

    expect(replies).toEqual([{ type: 'text.delta', text: 'Answer' }]);
    expect(events).toContainEqual({
      type: 'compaction.start',
      reason: 'overflow',
      tokensBefore: 0
    });
    expect(events).toContainEqual({
      type: 'compaction.summary',
      summary: 'Summary of earlier work'
    });
    expect(events.some(event => event.type == 'compaction.done')).toBe(true);
  });

  it('only disables client compaction when the key is passed explicitly', () => {
    let { model } = scriptedModel([{ parts: text('x') }]);

    expect(new Agent({ name: 'a', model, instructions: false }).compactionDisabled).toBe(
      false
    );
    expect(
      new Agent({ name: 'a', model, instructions: false, compaction: undefined })
        .compactionDisabled
    ).toBe(true);
  });
});
