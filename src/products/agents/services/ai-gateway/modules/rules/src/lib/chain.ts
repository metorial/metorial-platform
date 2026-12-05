import type {
  GatewayLimit,
  RulesetConfig,
  RulesetKind,
  RulesetTier
} from '@mtsrc/ai-gateway-spec';

export type RulesetSource = {
  id: string;
  kind: RulesetKind;
  name: string | null;
  priority: number;
  revision: number;
  config: RulesetConfig;
  modelAccessPolicy: { id: string; revision: number } | null;
  limits: GatewayLimit[];
};

// One way a ruleset reaches a request. Group assignments carry their id because each group
// assignment of a ruleset is its own pool for shared limits.
export type RulesetReach = {
  ruleset: RulesetSource;
  tier: RulesetTier;
  groupAssignmentId?: string;
};

export type ChainEntry = RulesetSource & {
  tier: RulesetTier;
  groupAssignmentIds: string[];
};

let tierOrder: Record<RulesetTier, number> = { token: 0, consumer: 1, group: 2, global: 3 };

let kindOrder: Record<RulesetKind, number> = { custom: 0, shared: 1, global: 2 };

// Closest first: by tier, then custom rules before assigned rulesets, then list priority. A ruleset
// that reaches the request along several paths counts once, at its closest tier.
export let buildRulesetChain = (reaches: RulesetReach[]): ChainEntry[] => {
  let byId = new Map<string, ChainEntry>();

  for (let reach of reaches) {
    let existing = byId.get(reach.ruleset.id);

    if (!existing || tierOrder[reach.tier] < tierOrder[existing.tier]) {
      byId.set(reach.ruleset.id, {
        ...reach.ruleset,
        tier: reach.tier,
        groupAssignmentIds: reach.groupAssignmentId ? [reach.groupAssignmentId] : []
      });
      continue;
    }

    if (reach.tier == 'group' && existing.tier == 'group' && reach.groupAssignmentId) {
      existing.groupAssignmentIds.push(reach.groupAssignmentId);
    }
  }

  return [...byId.values()].sort(
    (a, b) =>
      tierOrder[a.tier] - tierOrder[b.tier] ||
      kindOrder[a.kind] - kindOrder[b.kind] ||
      a.priority - b.priority ||
      a.id.localeCompare(b.id)
  );
};

// Only named rulesets and the global rules can set a floor. A custom ruleset is already the closest
// opinion for its owner, so "enforced" would mean nothing there.
export let canEnforce = (entry: Pick<ChainEntry, 'kind'>) => entry.kind != 'custom';
