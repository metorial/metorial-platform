import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { getClientToolMetadata, clientTool } from './clientTool';

describe('clientTool', () => {
  it('creates a schema-only tool with client handoff metadata', () => {
    let question = clientTool({
      title: 'Question',
      description: 'Ask the client a question',
      inputSchema: z.object({
        question: z.string()
      })
    });

    expect(getClientToolMetadata(question)).toEqual({
      title: 'Question',
      description: 'Ask the client a question'
    });
    expect((question as any).execute).toBeUndefined();
  });
});
