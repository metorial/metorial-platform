import { db } from '@mtsrc/ai-gateway-db';
import {
  metorialProviderSlug,
  platformConnectionKey,
  type UsageGroupBy
} from '@mtsrc/ai-gateway-spec';
import { otherSeriesKey, playgroundTokenKey } from './usage';

let platformLabel = 'Metorial';

let sourceLabels: Record<string, string> = { api: 'API', playground: 'Playground' };

let byId = <T extends { id: string }>(items: T[]) =>
  new Map(items.map(item => [item.id, item]));

export let resolveUsageLabels = async (d: {
  instanceOid: bigint;
  groupBy: UsageGroupBy;
  keys: (string | null)[];
}): Promise<Map<string | null, string | null>> => {
  let keys = [
    ...new Set(d.keys.filter((key): key is string => !!key && key != otherSeriesKey))
  ];
  let labels = new Map<string | null, string | null>(
    keys.map(key => [key, null as string | null])
  );
  let set = (key: string, label: string | null | undefined) => labels.set(key, label ?? null);

  switch (d.groupBy) {
    case 'model': {
      let models = await db.model.findMany({
        where: { slug: { in: keys } },
        select: { slug: true, name: true }
      });
      models.forEach(model => set(model.slug, model.name));
      break;
    }

    case 'provider': {
      let providers = await db.provider.findMany({
        where: { slug: { in: keys } },
        select: { slug: true, name: true }
      });
      providers.forEach(provider => set(provider.slug, provider.name));
      if (labels.has(metorialProviderSlug)) set(metorialProviderSlug, platformLabel);
      break;
    }

    case 'provider_connection': {
      let connections = await db.providerConnection.findMany({
        where: { id: { in: keys }, instanceOid: d.instanceOid },
        select: { id: true, name: true }
      });
      connections.forEach(connection => set(connection.id, connection.name));
      if (labels.has(platformConnectionKey)) set(platformConnectionKey, platformLabel);
      break;
    }

    case 'token': {
      let tokens = await db.gatewayToken.findMany({
        where: { id: { in: keys }, instanceOid: d.instanceOid },
        select: { id: true, name: true }
      });
      tokens.forEach(token => set(token.id, token.name));
      if (labels.has(playgroundTokenKey)) set(playgroundTokenKey, sourceLabels.playground);
      break;
    }

    case 'virtual_model':
    case 'rule': {
      let virtualModelIds = [...new Set(keys.map(key => key.split(':')[0]!))];
      let virtualModels = byId(
        await db.virtualModel.findMany({
          where: { id: { in: virtualModelIds }, instanceOid: d.instanceOid },
          include: { currentVersion: true }
        })
      );

      for (let key of keys) {
        let separator = key.indexOf(':');
        let virtualModel = virtualModels.get(separator < 0 ? key : key.slice(0, separator));
        if (separator < 0) {
          set(key, virtualModel?.name);
          continue;
        }

        let ruleId = key.slice(separator + 1);
        let rule = virtualModel?.currentVersion?.definition.rules.find(
          rule => rule.id == ruleId
        );
        let ruleLabel = rule?.description ?? ruleId;
        set(key, virtualModel ? `${virtualModel.name}: ${ruleLabel}` : ruleLabel);
      }
      break;
    }

    case 'source':
      keys.forEach(key => set(key, sourceLabels[key] ?? key));
      break;

    case 'status':
    case 'error_code':
      keys.forEach(key => set(key, key));
      break;

    case 'consumer': {
      let consumers = await db.consumer.findMany({
        where: { ref: { in: keys }, instanceOid: d.instanceOid },
        select: { ref: true, name: true }
      });
      consumers.forEach(consumer => set(consumer.ref, consumer.name));
      break;
    }
  }

  return labels;
};
