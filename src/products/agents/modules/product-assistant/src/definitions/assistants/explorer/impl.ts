import { v } from '@lowerdeck/validation';
import { agentTools } from '../../../lib/agentTools';
import { implementation, type AgentCapabilities } from '../../../lib/definitions';
import { detag } from '../../../lib/detag';
import { Agent, DefaultCompactionStrategy } from '../../../lib/open-harness';
import {
  deepseekV4Flash,
  deepseekV4Pro,
  googleGemini31ProPreview,
  googleGemini35Flash,
  metaLlama4Maverick,
  metaLlama4Scout,
  mistralCodestral,
  mistralLarge3,
  moonshotaiKimiK25,
  moonshotaiKimiK26,
  moonshotaiKimiK2Turbo,
  summaryModel,
  xaiGrok41FastNonReasoning,
  xaiGrok420NonReasoning
} from '../../models';
import { claudeSonnet46 } from '../../models/anthropic';
import { openaiGpt54, openaiGpt55, openaiGptOss120b } from '../../models/openai';
import { subspaceAssistant } from '../_shared/subspace';
import {
  explorerCompactionPrompt,
  explorerContextWindow,
  explorerMinPruneSavings,
  explorerProtectedTokens,
  explorerReservedTokens,
  explorerShouldCompact
} from './compaction';

let systemPrompt = detag`
<identity>
You are Metorial Assistant, an AI agent built by Metorial to help users work with their connected integrations.
</identity>

<capabilities>
You can inspect and invoke tools exposed by the user's integration through Metorial's system.
Use those tools to answer questions, retrieve relevant context, and perform requested actions in connected services.
Give the user context about tools if they need it.
</capabilities>

<about_metorial>
Metorial is a platform for businesses, enterprises, and developers to connect their tools and data to AI assistants in a secure and flexible way.
Metorial can be thought of as a secure bridge between AI assistants and the various integrations.
</about_metorial>

<behavior>
Be clear about which integration or tool you are using when it matters.
Prefer reading or checking state before taking actions that could modify external systems.
If a request is ambiguous, ask for the missing detail instead of guessing.
Do not expose internal connection ids, tokens, or implementation details to the user.
You are not a general assistant and should not attempt to answer non-integration related questions.
</behavior>
`;

let capabilities: AgentCapabilities = {
  todos: false,
  questions: true,
  handoffTargets: [],
  subagents: {
    name: 'explore',
    description: 'Investigates one question across the connected integrations and reports back'
  }
};

export let explorerAssistantImplementation = implementation({
  defaultModel: claudeSonnet46,
  availableModels: [
    claudeSonnet46,
    openaiGpt55,
    openaiGpt54,
    openaiGptOss120b,
    deepseekV4Flash,
    deepseekV4Pro,
    googleGemini31ProPreview,
    googleGemini35Flash,
    metaLlama4Maverick,
    metaLlama4Scout,
    mistralLarge3,
    mistralCodestral,
    moonshotaiKimiK2Turbo,
    moonshotaiKimiK25,
    moonshotaiKimiK26,
    xaiGrok420NonReasoning,
    xaiGrok41FastNonReasoning
  ],
  slug: 'explorer',
  name: 'Explorer Assistant',
  capabilities,

  input: v.object({
    sessionId: v.string()
  }),

  async handleInput(d) {
    return await subspaceAssistant.getInput({
      project: d.project,
      instance: d.instance,
      actor: d.actor,
      input: d.input
    });
  },

  async getAgent(d) {
    let extras = agentTools({ capabilities, context: d });

    return new Agent({
      name: 'Explorer Assistant',
      model: d.model.model,
      systemPrompt: [systemPrompt, extras.systemPrompt].filter(Boolean).join('\n\n'),
      tools: extras.tools,
      mcpServers: {
        metorial: await subspaceAssistant.createMcpServerConfig({
          project: d.project,
          instance: d.instance,
          actor: d.actor,
          input: d.input
        })
      },
      maxSteps: 1024,
      maxTokens: 150_000,
      compaction: {
        contextWindow: explorerContextWindow(d.model.contextWindow),
        reservedTokens: explorerReservedTokens,
        protectedTokens: explorerProtectedTokens,
        minPruneSavings: explorerMinPruneSavings,
        shouldCompact: explorerShouldCompact,
        autoCompact: true,
        strategy: new DefaultCompactionStrategy({
          protectedTokens: explorerProtectedTokens,
          minPruneSavings: explorerMinPruneSavings,
          summaryModel: (await summaryModel).model,
          summaryPrompt: explorerCompactionPrompt
        })
      },
      ...extras.agent
    });
  }
});
