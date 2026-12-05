import { FloatingBar, FloatingBarSeparator, NavButton, Tooltip } from '@metorial/ui';
import { RiAddLine, RiLayoutColumnLine, RiSparkling2Line } from '@remixicon/react';
import { animate } from 'framer-motion';
import React, { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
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
  useNodesInitialized,
  useNodesState,
  useReactFlow,
  useStore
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
import { inspectorOpenDuration } from '../workspace/canvasPanel';
import { virtualModelNodeTypes } from './nodes';
import { CanvasArea, CanvasFrame, type NodeHighlight } from './styles';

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
  highlights?: Record<string, NodeHighlight>;
  showGraph?: boolean;
  canvasRef?: React.Ref<HTMLElement>;
  inspectorRef: RefObject<HTMLElement | null>;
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
  readOnly,
  highlights,
  showGraph = true,
  canvasRef,
  inspectorRef
}: VirtualModelCanvasProps) => {
  let flow = useReactFlow();
  let areaRef = useRef<HTMLDivElement>(null);
  let centeringAnimation = useRef<ReturnType<typeof animate> | null>(null);
  let [recenterRequest, setRecenterRequest] = useState(0);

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
      return (showGraph ? graph.nodes : []).map((node): Node<GraphNodeData> => {
        let existing = previous.get(node.id);
        return {
          ...node,
          data: { ...node.data, highlight: highlights?.[node.id] },
          width: existing?.width,
          height: existing?.height,
          selected: node.data.selected,
          draggable: !readOnly,
          connectable: false
        };
      });
    });
  }, [graph.nodes, highlights, readOnly, setNodes, showGraph]);

  let edges = useMemo(
    () => (showGraph ? toFlowEdges(graph.edges) : []),
    [graph.edges, showGraph]
  );

  let nodesInitialized = useNodesInitialized();
  let userMoved = useRef(false);
  useEffect(() => {
    let area = areaRef.current;
    if (!nodesInitialized || !area) return;

    let fit = () => {
      if (!userMoved.current) flow.fitView({ padding: 0.2, maxZoom: 1 });
    };

    fit();
    let observer = new ResizeObserver(fit);
    observer.observe(area);
    return () => observer.disconnect();
  }, [nodesInitialized, flow]);

  let selectionExists = !selection || graph.nodes.some(node => node.id == selection);
  useEffect(() => {
    if (!selectionExists) onSelect(null);
  }, [selectionExists, onSelect]);

  let selectedNodeMeasured = useStore(state => {
    let node = selection ? state.nodeInternals.get(selection) : undefined;
    return !!node?.width && !!node.height;
  });

  useEffect(() => {
    if (!selection || !showGraph) return;

    userMoved.current = true;
    let area = areaRef.current;
    let inspector = inspectorRef.current;
    if (!area || !flow.viewportInitialized || !selectedNodeMeasured) return;

    let lastCenter: { x: number; y: number } | undefined;

    let centerNode = (animatePan: boolean) => {
      let node = flow.getNode(selection);
      if (!node?.width || !node.height || !area.clientWidth || !area.clientHeight) return;

      let centerX = (inspector?.offsetLeft ?? area.clientWidth) / 2;
      let centerY = area.clientHeight / 2;
      if (lastCenter?.x == centerX && lastCenter.y == centerY) return;
      lastCenter = { x: centerX, y: centerY };

      let start = flow.getViewport();
      let x = centerX - (node.position.x + node.width / 2) * start.zoom;
      let y = centerY - (node.position.y + node.height / 2) * start.zoom;

      centeringAnimation.current?.stop();
      if (!animatePan || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        flow.setViewport({ x, y, zoom: start.zoom });
        return;
      }

      // React Flow's animated viewport can interpolate the zoom even when both endpoints match.
      centeringAnimation.current = animate(0, 1, {
        duration: inspectorOpenDuration / 1000,
        ease: [0.2, 0.8, 0.2, 1],
        onUpdate: progress =>
          flow.setViewport({
            x: start.x + (x - start.x) * progress,
            y: start.y + (y - start.y) * progress,
            zoom: start.zoom
          })
      });
    };

    centerNode(true);
    let observer = new ResizeObserver(() => centerNode(false));
    observer.observe(area);
    if (inspector) observer.observe(inspector);

    return () => {
      observer.disconnect();
      centeringAnimation.current?.stop();
    };
  }, [flow, inspectorRef, recenterRequest, selectedNodeMeasured, selection, showGraph]);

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
    tidyUp();
  };

  let tidyUp = () => {
    centeringAnimation.current?.stop();
    setPositions({});
    window.setTimeout(() => flow.fitView({ padding: 0.16, duration: 250 }), 50);
  };

  return (
    <CanvasFrame
      $showGraph={showGraph}
      ref={canvasRef}
      aria-label="Routing canvas"
      tabIndex={showGraph ? -1 : undefined}
    >
      <CanvasArea ref={areaRef} inert={!showGraph}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={virtualModelNodeTypes}
          onNodesChange={onNodesChange}
          onNodeDragStart={() => centeringAnimation.current?.stop()}
          onNodeDragStop={onNodeDragStop}
          onMoveStart={event => {
            if (!event) return;
            userMoved.current = true;
            centeringAnimation.current?.stop();
          }}
          onNodeClick={(_, node) => {
            if (selection == node.id) setRecenterRequest(current => current + 1);
            onSelect(node.id);
          }}
          onPaneClick={() => onSelect(null)}
          nodesConnectable={false}
          elementsSelectable
          selectNodesOnDrag={false}
          deleteKeyCode={null}
          minZoom={0.3}
          maxZoom={1.6}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={18} size={1} />
          <Controls showInteractive={false} position="bottom-left" />

          {!readOnly && (
            <Panel position="bottom-center" style={{ margin: 14 }}>
              <FloatingBar>
                <Tooltip
                  content={`Up to ${definitionLimits.rules} rules`}
                  enabled={atRuleLimit}
                >
                  <NavButton icon={<RiAddLine />} onClick={addRule} disabled={atRuleLimit}>
                    Add Rule
                  </NavButton>
                </Tooltip>
                {!definition.decision && (
                  <NavButton icon={<RiSparkling2Line />} onClick={addDecision}>
                    Add Decision Model
                  </NavButton>
                )}
                <FloatingBarSeparator />
                <NavButton icon={<RiLayoutColumnLine />} onClick={tidyUp}>
                  Tidy Up
                </NavButton>
              </FloatingBar>
            </Panel>
          )}
        </ReactFlow>
      </CanvasArea>
    </CanvasFrame>
  );
};

export let VirtualModelCanvas = (props: VirtualModelCanvasProps) => (
  <ReactFlowProvider>
    <Canvas {...props} />
  </ReactFlowProvider>
);
