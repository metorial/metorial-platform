import type { Model } from '../definitions';
import type { AgentRunUsage } from './state';

export let calculateCost = (
  usage: AgentRunUsage,
  model: Pick<Model, 'inputCostPerMillionTokens' | 'outputCostPerMillionTokens'>,
  gatewayCostUsd?: number
): PrismaJson.ProductAssistantRunCost => {
  let inputCost = (usage.inputTokens / 1_000_000) * model.inputCostPerMillionTokens;
  let outputCost = (usage.outputTokens / 1_000_000) * model.outputCostPerMillionTokens;

  if (gatewayCostUsd === undefined) {
    return {
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
      inputCost,
      outputCost,
      totalCost: inputCost + outputCost,
      source: 'estimate'
    };
  }

  let estimatedTotal = inputCost + outputCost;
  let tokenTotal = usage.inputTokens + usage.outputTokens;
  let inputShare =
    estimatedTotal > 0
      ? inputCost / estimatedTotal
      : tokenTotal > 0
        ? usage.inputTokens / tokenTotal
        : 1;

  return {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    totalTokens: usage.totalTokens,
    inputCost: gatewayCostUsd * inputShare,
    outputCost: gatewayCostUsd * (1 - inputShare),
    totalCost: gatewayCostUsd,
    source: 'gateway'
  };
};

export let addCosts = (
  previous: PrismaJson.ProductAssistantRunCost,
  next: PrismaJson.ProductAssistantRunCost
): PrismaJson.ProductAssistantRunCost => ({
  inputTokens: previous.inputTokens + next.inputTokens,
  outputTokens: previous.outputTokens + next.outputTokens,
  totalTokens: previous.totalTokens + next.totalTokens,
  inputCost: previous.inputCost + next.inputCost,
  outputCost: previous.outputCost + next.outputCost,
  totalCost: previous.totalCost + next.totalCost,
  source: next.source ?? previous.source
});
