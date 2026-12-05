import { useAiGatewayModel, useCurrentInstance } from '@metorial/state';
import {
  RiArrowRightCircleLine,
  RiCornerDownRightLine,
  RiFilter3Line,
  RiPushpinLine,
  RiSparkling2Line
} from '@remixicon/react';
import { Handle, type NodeProps, Position } from 'reactflow';
import { formatPricePerMillion } from '../../common/format';
import { LabLogo } from '../../common/logos';
import { labSlugFromModel } from '../../common/modelChip';
import type { SignalInput } from '../definition';
import { type GraphNodeData, graphHandles } from '../graph';
import {
  Chip,
  Chips,
  IssueBadge,
  ModelText,
  NodeCard,
  NodeCode,
  NodeDim,
  NodeEyebrow,
  NodeEyebrowEnd,
  NodeMeta,
  NodeTitle
} from './styles';

type CatalogModel = NonNullable<ReturnType<typeof useAiGatewayModel>['data']>;

export let isModelAvailable = (model: CatalogModel) =>
  model.pricing?.available !== false && model.availability.via.length > 0;

export let formatModelPrice = (pricing: NonNullable<CatalogModel['pricing']>) =>
  `${formatPricePerMillion(pricing.input)} / ${formatPricePerMillion(pricing.output)} per 1M`;

type DataOf<Kind extends GraphNodeData['kind']> = Extract<GraphNodeData, { kind: Kind }>;

let Issues = ({ count }: { count: number }) =>
  count ? (
    <IssueBadge title={`${count} ${count == 1 ? 'problem' : 'problems'}`}>{count}</IssueBadge>
  ) : null;

export let describeSignal = (signal: SignalInput) => {
  if (signal.type == 'choice') return `${Object.keys(signal.options).length} options`;
  if (signal.type == 'score') return `${signal.levels.length} levels`;
  return 'yes or no';
};

let RequestNode = ({ data }: NodeProps<DataOf<'request'>>) => (
  <NodeCard
    $kind="request"
    $selected={data.selected}
    $invalid={data.issues > 0}
    $highlight={data.highlight}
  >
    <Handle type="source" position={Position.Right} />
    <Issues count={data.issues} />
    <NodeEyebrow>
      <RiArrowRightCircleLine />
      Request
    </NodeEyebrow>
    <NodeTitle $mono>model: "{data.slug}"</NodeTitle>
    <NodeMeta>
      {data.stickiness ? (
        <>
          <RiPushpinLine size={12} style={{ verticalAlign: '-2px' }} /> Sticky per{' '}
          {data.stickiness.metadataKey}
        </>
      ) : (
        'No stickiness'
      )}
    </NodeMeta>
  </NodeCard>
);

let DecisionNode = ({ data }: NodeProps<DataOf<'decision'>>) => {
  let signals = Object.entries(data.signals);

  return (
    <NodeCard
      $kind="decision"
      $selected={data.selected}
      $invalid={data.issues > 0}
      $highlight={data.highlight}
    >
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
      <Issues count={data.issues} />
      <NodeEyebrow $tone="purple">
        <RiSparkling2Line />
        Decision Model
      </NodeEyebrow>
      <NodeTitle>
        {data.decision.model} <NodeDim>· {data.decision.timeoutMs ?? 400}ms</NodeDim>
      </NodeTitle>
      <Chips>
        {signals.length ? (
          signals.map(([name, signal]) => (
            <Chip key={name} $tone="purple">
              {name} · {describeSignal(signal)}
            </Chip>
          ))
        ) : (
          <NodeDim>No signals yet</NodeDim>
        )}
      </Chips>
    </NodeCard>
  );
};

let RuleNode = ({ data }: NodeProps<DataOf<'rule'>>) => {
  let overrides = data.rule.overrides;

  return (
    <NodeCard
      $kind="rule"
      $selected={data.selected}
      $invalid={data.issues > 0}
      $highlight={data.highlight}
    >
      <Handle type="target" id={graphHandles.in} position={Position.Left} />
      <Handle type="target" id={graphHandles.chain} position={Position.Top} />
      <Handle type="source" id={graphHandles.match} position={Position.Right} />
      <Handle type="source" id={graphHandles.next} position={Position.Bottom} />
      <Issues count={data.issues} />
      <NodeEyebrow>
        <RiFilter3Line />
        Rule {data.index}
        <NodeEyebrowEnd>{data.rule.id}</NodeEyebrowEnd>
      </NodeEyebrow>
      <NodeTitle>{data.rule.description || 'Untitled rule'}</NodeTitle>
      <NodeCode>{data.rule.when || 'true'}</NodeCode>
      {overrides && (
        <Chips>
          {overrides.reasoningEffort && <Chip>reasoning: {overrides.reasoningEffort}</Chip>}
          {overrides.maxOutputTokens !== undefined && (
            <Chip>max tokens: {overrides.maxOutputTokens}</Chip>
          )}
          {overrides.temperature !== undefined && (
            <Chip>temperature: {overrides.temperature}</Chip>
          )}
        </Chips>
      )}
    </NodeCard>
  );
};

let FallbackNode = ({ data }: NodeProps<DataOf<'fallback'>>) => (
  <NodeCard
    $kind="fallback"
    $selected={data.selected}
    $invalid={data.issues > 0}
    $highlight={data.highlight}
  >
    <Handle type="target" id={graphHandles.in} position={Position.Left} />
    <Handle type="target" id={graphHandles.chain} position={Position.Top} />
    <Handle type="source" id={graphHandles.match} position={Position.Right} />
    <Issues count={data.issues} />
    <NodeEyebrow>
      <RiCornerDownRightLine />
      Otherwise
    </NodeEyebrow>
    <NodeTitle>Default models</NodeTitle>
    <NodeMeta>
      Used when no rule matches
      {data.target.models.length > 1 ? ' · split by weight' : ''}
    </NodeMeta>
  </NodeCard>
);

let ModelNode = ({ data }: NodeProps<DataOf<'model'>>) => {
  let instance = useCurrentInstance();
  let model = useAiGatewayModel(instance.data?.id, data.slug);
  let catalog = model.data;

  return (
    <NodeCard
      $kind="model"
      $selected={data.selected}
      $invalid={data.issues > 0}
      $highlight={data.highlight}
    >
      <Handle type="target" position={Position.Left} />
      <LabLogo
        lab={
          catalog
            ? { slug: catalog.lab.slug, name: catalog.lab.name }
            : labSlugFromModel(data.slug)
        }
        size={28}
      />
      <ModelText>
        <NodeTitle>{catalog?.name ?? data.slug}</NodeTitle>
        <NodeMeta>{catalog?.pricing ? formatModelPrice(catalog.pricing) : data.slug}</NodeMeta>
        {catalog && !isModelAvailable(catalog) && (
          <Chips>
            <Chip $tone="orange">No provider connection configured</Chip>
          </Chips>
        )}
      </ModelText>
    </NodeCard>
  );
};

export let virtualModelNodeTypes = {
  request: RequestNode,
  decision: DecisionNode,
  rule: RuleNode,
  fallback: FallbackNode,
  model: ModelNode
};
