export type {
  Capabilities as ModelCapabilities,
  Catalog,
  Endpoint as CatalogEndpoint,
  Model as CatalogModel,
  Name as CatalogName,
  Offering as CatalogOffering,
  OfferingVariant,
  Organization as CatalogOrganization,
  Pointer as CatalogPointer,
  Vendor as CatalogVendor
} from '@metorial/model-catalog/src/types';

export let metorialProviderSlug = 'metorial';

export let modelCapabilityFilters = [
  'tools',
  'structured_output',
  'reasoning',
  'prompt_caching',
  'attachments',
  'temperature'
] as const;

export type ModelCapabilityFilter = (typeof modelCapabilityFilters)[number];

export let modelInputModalities = ['text', 'image', 'audio', 'video', 'pdf', 'file'] as const;

export let modelListOrders = [
  'recommended',
  'name',
  'context',
  'released',
  'input_price',
  'output_price'
] as const;

export type ModelListOrder = (typeof modelListOrders)[number];

export type CatalogSyncCounts = {
  labs: number;
  providers: number;
  models: number;
  offerings: number;
  aliases: number;
};
