import { z } from 'zod';
import { clientTool } from '../definitions/clientTool';

export let askUserTool = () =>
  clientTool({
    title: 'Ask the user',
    description:
      'Ask the user one to four short questions and wait for their answers before continuing.',
    inputSchema: z.object({
      questions: z
        .array(
          z.object({
            title: z.string().describe('The question, phrased as a single sentence.'),
            description: z.string().optional().describe('Optional extra context.'),
            options: z
              .array(
                z.object({
                  label: z.string().describe('A short answer the user can pick.'),
                  description: z.string().optional()
                })
              )
              .max(6)
              .optional()
              .describe('Suggested answers. Leave empty for a free-text question.'),
            multiSelect: z
              .boolean()
              .optional()
              .describe('Whether the user can pick more than one option.'),
            allowOther: z
              .boolean()
              .optional()
              .describe('Whether the user can type their own answer.')
          })
        )
        .min(1)
        .max(4)
    })
  });

export let askUserPrompt = `
<asking_questions>
When a request is ambiguous and the answer changes what you do, use the askUser tool instead of guessing.
Offer two to four concrete options where possible. Ask everything you need in one call, at most four questions.
The run pauses until the user answers. If an answer comes back as skipped, use your best judgement.
If the questions come back dismissed, the user sent a new message instead: follow that message.
</asking_questions>
`;
