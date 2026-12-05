import type { DraftDefinition } from '../definition';
import type { NodeHighlight } from '../editor/styles';
import { buildGraph, type GraphNodeData } from '../graph';

let comparableNode = (data: GraphNodeData) => {
  let { selected, issues, highlight, ...rest } = data;

  if (rest.kind == 'rule') {
    let { _key, ...rule } = rest.rule;
    return { kind: rest.kind, rule };
  }

  if (rest.kind == 'model') return { kind: rest.kind, slug: rest.slug };

  return rest;
};

export let versionHighlights = (
  version: DraftDefinition,
  previous: DraftDefinition | null
): Record<string, NodeHighlight> => {
  if (!previous) return {};

  let before = new Map(
    buildGraph(previous, null).nodes.map(node => [
      node.id,
      JSON.stringify(comparableNode(node.data))
    ])
  );
  let result: Record<string, NodeHighlight> = {};

  for (let node of buildGraph(version, null).nodes) {
    let previousNode = before.get(node.id);
    if (previousNode === undefined) result[node.id] = 'added';
    else if (previousNode != JSON.stringify(comparableNode(node.data)))
      result[node.id] = 'changed';
  }

  return result;
};
