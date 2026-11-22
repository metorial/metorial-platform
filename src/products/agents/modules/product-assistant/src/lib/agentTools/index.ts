import type { Tool } from 'ai';
import type {
  AgentCapabilities,
  ImplementationGetAgentContext
} from '../definitions/implementation';
import type { Agent } from '../open-harness';
import { assistantToolNames } from '../run/toolNames';
import { askUserPrompt, askUserTool } from './askUser';
import { handoffPrompt, handoffToAssistantTool } from './handoff';
import { delegationPrompt, subagentRolePrompt } from './subagents';
import { todosPrompt, updateTodosTool } from './todos';

export * from './todos';

type AgentOptions = Partial<ConstructorParameters<typeof Agent>[0]>;

export let agentTools = (d: {
  capabilities: Partial<AgentCapabilities>;
  context: ImplementationGetAgentContext<any>;
}) => {
  let tools: Record<string, Tool> = {};
  let prompts: string[] = [];
  let agent: AgentOptions = {};

  if (d.context.role == 'subagent') {
    prompts.push(subagentRolePrompt);
    if (d.capabilities.subagents) {
      agent.name = d.capabilities.subagents.name;
      agent.description = d.capabilities.subagents.description;
    }

    return {
      tools,
      agent,
      systemPrompt: prompts.map(prompt => prompt.trim()).join('\n\n')
    };
  }

  if (d.capabilities.todos) {
    tools[assistantToolNames.updateTodos] = updateTodosTool();
    prompts.push(todosPrompt);
  }

  if (d.capabilities.questions) {
    tools[assistantToolNames.askUser] = askUserTool() as Tool;
    prompts.push(askUserPrompt);
  }

  let handoffTargets = (d.capabilities.handoffTargets ?? []).filter(
    slug => slug != d.context.assistantImplementation.slug
  );
  if (handoffTargets.length) {
    tools[assistantToolNames.handoffToAssistant] = handoffToAssistantTool({
      targets: handoffTargets,
      context: d.context
    });
    prompts.push(handoffPrompt(handoffTargets));
  }

  let subagents = d.context.subagents;
  if (d.capabilities.subagents && subagents?.templates.length) {
    agent.subagents = subagents.templates;
    agent.maxSubagentDepth = 1;
    agent.onSubagentEvent = subagents.onEvent;
    prompts.push(delegationPrompt(d.capabilities.subagents.name));
  }

  return {
    tools,
    agent,
    systemPrompt: prompts.map(prompt => prompt.trim()).join('\n\n')
  };
};
