import { Button, Tooltip } from '@metorial/ui';
import {
  RiAddLine,
  RiCursorLine,
  RiLayoutColumnLine,
  RiSparkling2Line
} from '@remixicon/react';
import React, { useEffect, useMemo } from 'react';
import ReactFlow, {
  Background,
  BackgroundVariant,
  Controls,
  type Edge,
  MarkerType,
  type Node,
  type NodeDragHandler,
  Panel,
  ReactFlowProvider,
  useNodesState,
  useReactFlow
} from 'reactflow';
import 'reactflow/dist/style.css';
import {
  countIssuesByNode,
  createRule,
  type DefinitionIssue,
  definitionLimits,
  type DraftDefinition,
  graphNodeIds
} from '../definition';
import type { DraftUpdater } from '../draft';
import { buildGraph, type GraphNodeData, type GraphPositions } from '../graph';
import { VirtualModelInspector } from './inspector';
import { virtualModelNodeTypes } from './nodes';
import { CanvasArea, CanvasFrame, Pill, Toolbar } from './styles';

export type VirtualModelCanvasProps = {
  definition: DraftDefinition;
  update: (updater: DraftUpdater) => void;
  positions: GraphPositions;
  setPositions: (next: GraphPositions | ((current: GraphPositions) => GraphPositions)) => void;
  selection: string | null;
  onSelect: (id: string | null) => void;
  slug: string;
  issues: DefinitionIssue[];
  readOnly: boolean;
};

let toFlowEdges = (edges: ReturnType<typeof buildGraph>['edges']): Edge[] =>
  edges.map(edge => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    label: edge.label,
    type: edge.kind == 'chain' ? 'smoothstep' : 'default',
    className: `vm-${edge.kind}`,
    labelBgPadding: [6, 3] as [number, number],
    labelBgBorderRadius: 4,
    selectable: false,
    focusable: false,
    markerEnd: edge.arrow ? { type: MarkerType.ArrowClosed, width: 16, height: 16 } : undefined
  }));

let Canvas = ({
  definition,
  update,
  positions,
  setPositions,
  selection,
  onSelect,
  slug,
  issues,
  readOnly
}: VirtualModelCanvasProps) => {
  let flow = useReactFlow();

  let graph = useMemo(
    () =>
      buildGraph(definition, selection, positions, {
        slug,
        issues: countIssuesByNode(definition, issues)
      }),
    [definition, selection, positions, slug, issues]
  );

  let [nodes, setNodes, onNodesChange] = useNodesState<GraphNodeData>([]);

  useEffect(() => {
    setNodes(current => {
      let previous = new Map(current.map(node => [node.id, node]));
      return graph.nodes.map((node): Node<GraphNodeData> => {
        let existing = previous.get(node.id);
        return {
          ...node,
          width: existing?.width,
          height: existing?.height,
          selected: node.data.selected,
          draggable: true,
          connectable: false
        };
      });
    });
  }, [graph.nodes, setNodes]);

  let edges = useMemo(() => toFlowEdges(graph.edges), [graph.edges]);

  let selectionExists = !selection || graph.nodes.some(node => node.id == selection);
  useEffect(() => {
    if (!selectionExists) onSelect(null);
  }, [selectionExists, onSelect]);

  let onNodeDragStop: NodeDragHandler = (_, node) =>
    setPositions(current => ({ ...current, [node.id]: { ...node.position } }));

  let atRuleLimit = definition.rules.length >= definitionLimits.rules;

  let addRule = () => {
    let rule = createRule(definition);
    update(draft => {
      draft.rules.push(rule);
    });
    onSelect(graphNodeIds.rule(rule._key));
  };

  let addDecision = () => {
    update(draft => {
      draft.decision = { model: 'clef-flash' };
    });
    onSelect(graphNodeIds.decision);
  };

  let tidyUp = () => {
    setPositions({});
    window.setTimeout(() => flow.fitView({ padding: 0.16, duration: 250 }), 50);
  };

  return (
    <CanvasFrame>
      <CanvasArea>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={virtualModelNodeTypes}
          onNodesChange={onNodesChange}
          onNodeDragStop={onNodeDragStop}
          onNodeClick={(_, node) => onSelect(node.id)}
          onPaneClick={() => onSelect(null)}
          nodesConnectable={false}
          elementsSelectable
          selectNodesOnDrag={false}
          deleteKeyCode={null}
          fitView
          fitViewOptions={{ padding: 0.16, maxZoom: 1 }}
          minZoom={0.3}
          maxZoom={1.6}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={18} size={1} />
          <Controls showInteractive={false} position="bottom-left" />

          {!readOnly && (
            <Panel position="top-left">
              <Toolbar>
                <Tooltip
                  content={`Up to ${definitionLimits.rules} rules`}
                  enabled={atRuleLimit}
                >
                  <Button
                    size="2"
                    variant="outline"
                    iconLeft={<RiAddLine />}
                    onClick={addRule}
                    disabled={atRuleLimit}
                  >
                    Add Rule
                  </Button>
                </Tooltip>
                {!definition.decision && (
                  <Button
                    size="2"
                    variant="outline"
                    iconLeft={<RiSparkling2Line />}
                    onClick={addDecision}
                  >
                    Add Decision Model
                  </Button>
                )}
                <Button
                  size="2"
                  variant="outline"
                  iconLeft={<RiLayoutColumnLine />}
                  onClick={tidyUp}
                >
                  Tidy Up
                </Button>
              </Toolbar>
            </Panel>
          )}

          {!selection && (
            <Panel position="bottom-center">
              <Pill>
                <RiCursorLine />
                {readOnly
                  ? 'Click any step to see its settings'
                  : 'Click any step to edit it · drag to rearrange'}
              </Pill>
            </Panel>
          )}
        </ReactFlow>

        {selection && selectionExists && (
          <VirtualModelInspector
            definition={definition}
            update={update}
            selection={selection}
            onSelect={onSelect}
            slug={slug}
            issues={issues}
            readOnly={readOnly}
          />
        )}
      </CanvasArea>
    </CanvasFrame>
  );
};

export let VirtualModelCanvas = (props: VirtualModelCanvasProps) => (
  <ReactFlowProvider>
    <Canvas {...props} />
  </ReactFlowProvider>
);
