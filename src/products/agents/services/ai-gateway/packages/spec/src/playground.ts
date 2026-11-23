import { v, type ValidationTypeValue } from '@lowerdeck/validation';
import { requestMetadataSchema } from './metadata';
import { forcedSignalsSchema, virtualModelDefinitionSchema } from './virtualModel';

export let playgroundSessionTtlMinutes = 15;

export let playgroundSessionSchema = v.object({
  virtualModel: v.optional(
    v.object({
      id: v.string(),
      versionId: v.optional(v.string()),
      draftDefinition: v.optional(virtualModelDefinitionSchema),
      forcedSignals: v.optional(forcedSignalsSchema)
    })
  ),
  metadata: v.optional(requestMetadataSchema)
});

export type PlaygroundSession = ValidationTypeValue<typeof playgroundSessionSchema>;

export let gatewayTokenKinds = ['standard', 'playground'] as const;

export type GatewayTokenKind = (typeof gatewayTokenKinds)[number];
