import { v } from '@lowerdeck/validation';
import type { PlatformLimit } from './limits';
import type { GatewayTokenKind, PlaygroundSession } from './playground';
import type { EffectiveRules } from './ruleset';
import type { ResolvedInstanceSettings } from './settings';
import type { GatewayTokenMetadata } from './token';

export let projectRestrictionSchema = v.nullable(
  v.object({ reason: v.nullable(v.string({ modifiers: [v.maxLength(1000)] })) })
);

export type ProjectRestriction = { reason: string | null } | null;

export type GatewayPrincipal = {
  token: {
    id: string;
    kind: GatewayTokenKind;
    consumerRef: string | null;
    metadata: GatewayTokenMetadata;
    playground: (PlaygroundSession & { actorRef: string | null }) | null;
  };
  consumer: { ref: string } | null;

  organization: { id: string; ref: string };
  project: {
    id: string;
    ref: string;
    platformLimits: PlatformLimit[];
    disabled: ProjectRestriction;
    billingRestriction: ProjectRestriction;
  };
  instance: {
    id: string;
    ref: string;
    logRetentionDays: number;
    settings: ResolvedInstanceSettings;
  };

  rules: EffectiveRules;
};
