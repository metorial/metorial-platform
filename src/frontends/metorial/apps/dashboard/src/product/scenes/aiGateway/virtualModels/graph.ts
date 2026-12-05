import {
  type DecisionInput,
  type DraftDefinition,
  type DraftRule,
  type RuleInput,
  graphNodeIds,
  targetShare
} from './definition';

export let graphLayout = {
  requestX: 0,
  decisionX: 260,
  rulesX: { withDecision: 570, withoutDecision: 290 },
  modelsGap: 390,
  ruleGap: 172,
  modelGap: 92,
  modelsOffsetY: 14,
  requestY: 18
};

export type GraphPosition = { x: number; y: number };

export type GraphPositions = Record<string, GraphPosition>;

export type GraphNodeBase = {
  selected: boolean;
  issues: number;
  highlight?: 'added' | 'changed';
};

export type GraphNodeData =
  | (GraphNodeBase & {
      kind: 'request';
      slug: string;
      stickiness: DraftDefinition['stickiness'];
      hasDecision: boolean;
    })
  | (GraphNodeBase & {
      kind: 'decision';
      decision: DecisionInput;
      signals: NonNullable<DraftDefinition['signals']>;
    })
  | (GraphNodeBase & { kind: 'rule'; rule: DraftRule; index: number })
  | (GraphNodeBase & { kind: 'fallback'; target: DraftDefinition['default'] })
  | (GraphNodeBase & { kind: 'model'; slug: string; usedBy: number });

export type GraphNodeKind = GraphNodeData['kind'];

export type GraphNode = {
  id: string;
  type: GraphNodeKind;
  position: GraphPosition;
  data: GraphNodeData;
};

export type GraphEdgeKind = 'flow' | 'chain' | 'match' | 'default';

export type GraphEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  label?: string;
  kind: GraphEdgeKind;
  arrow: boolean;
};

export let graphHandles = {
  in: 'in',
  chain: 'chain',
  match: 'match',
  next: 'next'
};

type ChainItem = { id: string; isDefault: boolean; target: Pick<RuleInput, 'models'> };

export let buildGraph = (
  definition: DraftDefinition,
  selection: string | null,
  positions: GraphPositions = {},
  extras: { slug?: string; issues?: Record<string, number> } = {}
) => {
  let nodes: GraphNode[] = [];
  let edges: GraphEdge[] = [];
  let hasDecision = !!definition.decision;
  let rulesX = hasDecision
    ? graphLayout.rulesX.withDecision
    : graphLayout.rulesX.withoutDecision;
  let modelsX = rulesX + graphLayout.modelsGap;

  let chain: ChainItem[] = [
    ...definition.rules.map(rule => ({
      id: graphNodeIds.rule(rule._key),
      isDefault: false,
      target: rule
    })),
    { id: graphNodeIds.fallback, isDefault: true, target: definition.default }
  ];

  let models = [
    ...new Set(chain.flatMap(item => item.target.models.map(target => target.model)))
  ].filter(Boolean);

  let rulesHeight = (chain.length - 1) * graphLayout.ruleGap;
  let modelsTop =
    Math.max(0, rulesHeight / 2 - ((models.length - 1) * graphLayout.modelGap) / 2) +
    graphLayout.modelsOffsetY;

  let base = (id: string) => ({
    selected: selection == id,
    issues: extras.issues?.[id] ?? 0
  });

  let place = (id: string, fallback: GraphPosition) => positions[id] ?? fallback;

  nodes.push({
    id: graphNodeIds.request,
    type: 'request',
    position: place(graphNodeIds.request, {
      x: graphLayout.requestX,
      y: graphLayout.requestY
    }),
    data: {
      kind: 'request',
      ...base(graphNodeIds.request),
      slug: extras.slug ?? '',
      stickiness: definition.stickiness,
      hasDecision
    }
  });

  if (definition.decision) {
    nodes.push({
      id: graphNodeIds.decision,
      type: 'decision',
      position: place(graphNodeIds.decision, { x: graphLayout.decisionX, y: 0 }),
      data: {
        kind: 'decision',
        ...base(graphNodeIds.decision),
        decision: definition.decision,
        signals: definition.signals ?? {}
      }
    });
  }

  chain.forEach((item, index) => {
    let position = place(item.id, { x: rulesX, y: index * graphLayout.ruleGap });

    nodes.push(
      item.isDefault
        ? {
            id: item.id,
            type: 'fallback',
            position,
            data: { kind: 'fallback', ...base(item.id), target: definition.default }
          }
        : {
            id: item.id,
            type: 'rule',
            position,
            data: {
              kind: 'rule',
              ...base(item.id),
              rule: definition.rules[index],
              index: index + 1
            }
          }
    );

    let next = chain[index + 1];
    if (next) {
      edges.push({
        id: `next-${item.id}`,
        source: item.id,
        sourceHandle: graphHandles.next,
        target: next.id,
        targetHandle: graphHandles.chain,
        label: 'no match',
        kind: 'chain',
        arrow: false
      });
    }

    let split = item.target.models.length > 1;
    item.target.models.forEach((target, targetIndex) => {
      if (!target.model) return;

      edges.push({
        id: `match-${item.id}-${targetIndex}`,
        source: item.id,
        sourceHandle: graphHandles.match,
        target: graphNodeIds.model(target.model),
        label: split
          ? `${targetShare(item.target.models, targetIndex)}%`
          : item.isDefault
            ? undefined
            : 'match',
        kind: item.isDefault ? 'default' : 'match',
        arrow: true
      });
    });
  });

  models.forEach((slug, index) => {
    let id = graphNodeIds.model(slug);

    nodes.push({
      id,
      type: 'model',
      position: place(id, { x: modelsX, y: modelsTop + index * graphLayout.modelGap }),
      data: {
        kind: 'model',
        ...base(id),
        slug,
        usedBy: chain.filter(item => item.target.models.some(target => target.model == slug))
          .length
      }
    });
  });

  let first = chain[0].id;
  if (hasDecision) {
    edges.push(
      {
        id: 'request-decision',
        source: graphNodeIds.request,
        target: graphNodeIds.decision,
        kind: 'flow',
        arrow: true
      },
      {
        id: 'decision-first',
        source: graphNodeIds.decision,
        target: first,
        targetHandle: graphHandles.in,
        kind: 'flow',
        arrow: true
      }
    );
  } else {
    edges.push({
      id: 'request-first',
      source: graphNodeIds.request,
      target: first,
      targetHandle: graphHandles.in,
      kind: 'flow',
      arrow: true
    });
  }

  return { nodes, edges };
};

export let rulesUsingModel = (definition: DraftDefinition, slug: string) => [
  ...definition.rules
    .map((rule, index) => ({
      id: graphNodeIds.rule(rule._key),
      label: `Rule ${index + 1} · ${rule.id}`,
      target: rule as Pick<RuleInput, 'models'>
    }))
    .filter(item => item.target.models.some(target => target.model == slug)),
  ...(definition.default.models.some(target => target.model == slug)
    ? [{ id: graphNodeIds.fallback, label: 'Otherwise', target: definition.default }]
    : [])
];
