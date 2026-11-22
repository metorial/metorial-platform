import { tool } from 'ai';
import { z } from 'zod';
import type { ImplementationGetAgentContext } from '../definitions/implementation';

export let handoffToAssistantTool = (d: {
  targets: string[];
  context: ImplementationGetAgentContext<unknown>;
}) =>
  tool({
    title: 'Hand off to another agent',
    description:
      'Start a new conversation with another agent that runs in the background. Use it for work that agent is better suited for.',
    inputSchema: z.object({
      assistant: z
        .enum(d.targets as [string, ...string[]])
        .describe('The agent to hand off to.'),
      title: z.string().max(80).describe('A short title for the new conversation.'),
      task: z.string().describe('What the other agent should do, written as an instruction.'),
      context: z
        .string()
        .optional()
        .describe('A summary of everything the other agent needs to know.')
    }),
    execute: async input => {
      let { actor, project, instance } = d.context;
      if (!actor) throw new Error('Handoffs need a user to own the new conversation.');

      let { productAssistantConversationService, productAssistantRequestService } =
        await import('../../services');

      let conversation = await productAssistantConversationService.createAssistantConversation(
        {
          project,
          instance,
          actor,
          input: {
            assistantId: input.assistant,
            title: input.title
          }
        }
      );

      let text = input.context
        ? `${input.task}\n\nContext from ${d.context.assistant.name}:\n${input.context}`
        : input.task;

      await productAssistantRequestService.createAssistantRequest({
        project,
        instance,
        actor,
        conversation,
        input: {
          message: { parts: [{ type: 'text', text }] }
        }
      });

      return {
        conversationId: conversation.id,
        assistant: {
          slug: conversation.availableAssistant.slug,
          name: conversation.availableAssistant.name
        },
        title: input.title
      };
    }
  });

export let handoffPrompt = (targets: string[]) => `
<handoff>
You can hand work to another agent with the handoffToAssistant tool. Available agents: ${targets.join(', ')}.
The other agent starts a new conversation in the background, so include all the context it needs.
Only hand off when the user asks for it or the work clearly belongs to that agent. Tell the user what you handed off.
</handoff>
`;
