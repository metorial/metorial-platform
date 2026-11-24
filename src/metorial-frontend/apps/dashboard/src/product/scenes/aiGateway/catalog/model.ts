import type {
  DashboardInstanceAiGatewayModelOfferingsListOutput,
  DashboardInstanceAiGatewayModelsGetOutput,
  DashboardInstanceAiGatewayModelsListOutput,
  DashboardInstanceAiGatewayProvidersListOutput
} from '@metorial/dashboard-sdk';
import type { ColorType } from '@metorial/ui';

export type GatewayModel =
  | DashboardInstanceAiGatewayModelsListOutput['items'][number]
  | DashboardInstanceAiGatewayModelsGetOutput;

export type GatewayOffering =
  DashboardInstanceAiGatewayModelOfferingsListOutput['items'][number];

export type GatewayPricing = NonNullable<GatewayOffering['pricing']>;

export type GatewayProvider = DashboardInstanceAiGatewayProvidersListOutput['items'][number];

export type GatewayModelAvailability = {
  via: ('connection' | 'metorial')[];
  providers: string[];
};

export type GatewayAvailabilityKind = 'connection' | 'metorial' | 'none';

export type GatewayCapability =
  'tools' | 'vision' | 'reasoning' | 'structured' | 'caching' | 'embeddings';

type CapabilitySource = Pick<GatewayModel, 'kind' | 'capabilities' | 'modalities'>;

export let metorialProviderSlug = 'metorial';

export let gatewayCapabilities: GatewayCapability[] = [
  'tools',
  'vision',
  'reasoning',
  'structured',
  'caching',
  'embeddings'
];

export let capabilityLabels: Record<GatewayCapability, string> = {
  tools: 'Tool Calling',
  vision: 'Image Input',
  reasoning: 'Reasoning',
  structured: 'Structured Output',
  caching: 'Prompt Caching',
  embeddings: 'Embeddings'
};

export let availabilityDescriptors: Record<
  GatewayAvailabilityKind,
  { label: string; color: ColorType; description: string }
> = {
  connection: {
    label: 'Your Key',
    color: 'green',
    description: 'Served through one of your provider connections.'
  },
  metorial: {
    label: 'Metorial',
    color: 'blue',
    description: 'Served by Metorial and billed on your Metorial invoice.'
  },
  none: {
    label: 'No Provider',
    color: 'gray',
    description: 'No connection of yours can serve this model and Metorial models are off.'
  }
};

export let providerKindLabels: Record<GatewayProvider['kind'], string> = {
  metorial: 'Managed',
  first_party: 'Model Lab',
  cloud: 'Cloud',
  inference: 'Inference Host',
  aggregator: 'Aggregator',
  subscription: 'Subscription',
  decision: 'Decision'
};

let asStringArray = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item == 'string') : [];

export let getModelAvailability = (model: object): GatewayModelAvailability | null => {
  if (!('availability' in model)) return null;

  let availability = (model as { availability?: unknown }).availability;
  if (!availability || typeof availability != 'object') return null;

  let raw = availability as { via?: unknown; providers?: unknown };
  return {
    via: asStringArray(raw.via).filter(
      (via): via is 'connection' | 'metorial' => via == 'connection' || via == 'metorial'
    ),
    providers: asStringArray(raw.providers)
  };
};

export let getAvailabilityKind = (
  availability: GatewayModelAvailability
): GatewayAvailabilityKind => {
  if (availability.via.includes('connection')) return 'connection';
  if (availability.via.includes('metorial')) return 'metorial';
  return 'none';
};

export let getModelCapabilities = (model: CapabilitySource): GatewayCapability[] => {
  let has: Record<GatewayCapability, boolean> = {
    tools: model.capabilities.tools,
    vision: model.modalities.input.includes('image'),
    reasoning: !!model.capabilities.reasoning,
    structured: model.capabilities.structuredOutput,
    caching: !!model.capabilities.promptCaching,
    embeddings: model.kind == 'embedding'
  };

  return gatewayCapabilities.filter(capability => has[capability]);
};

export let isConnectableProvider = (
  provider: Pick<GatewayProvider, 'slug' | 'kind' | 'supported' | 'status'>
) =>
  provider.supported &&
  provider.status == 'active' &&
  provider.slug != metorialProviderSlug &&
  provider.kind != 'decision';
