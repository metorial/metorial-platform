import { introspectVersion, type IntrospectedApi } from '@metorial/rest/src/introspect';
import { classifyEffect } from './effects';
import { deriveAgentApiGroup, deriveAgentApiKey, ensureUniqueKey, toSnakeCase } from './keys';
import { buildOperationInputSchema, type IntrospectedTypeLike } from './schema';
import type {
  AgentApiCatalog,
  AgentApiGroup,
  AgentApiMethod,
  AgentApiOperation,
  AgentApiSurface
} from './types';

export let agentApiVersionBySurface: Record<AgentApiSurface, string> = {
  member: 'mt_2025_01_01_dashboard',
  consumer: 'mt_2026_04_01_consumer'
};

let excludedGroups = new Set(['conversations', 'assistants', 'test_helpers', 'boot']);
let supportedMethods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

type IntrospectedEndpoint = IntrospectedApi['endpoints'][number];

let readPath = (endpoint: IntrospectedEndpoint) => {
  let raw = endpoint.allPaths?.[0] ?? endpoint.path;
  if (typeof raw == 'string') return { path: raw, sdkPath: toSnakeCase(endpoint.name) };
  return { path: raw.path as string, sdkPath: raw.sdkPath as string };
};

let firstSentence = (value: string) => {
  let trimmed = value.trim().replace(/\s+/g, ' ');
  let match = trimmed.match(/^.*?[.!?](?=\s|$)/);
  return match ? match[0] : trimmed;
};

let titleCase = (value: string) =>
  value
    .split('_')
    .filter(Boolean)
    .map(part => part[0]!.toUpperCase() + part.slice(1))
    .join(' ');

export let buildAgentApiCatalog = (d: {
  surface: AgentApiSurface;
  apiVersion: string;
  introspected: IntrospectedApi;
}): AgentApiCatalog => {
  let types = new Map(
    d.introspected.types.map(t => [t.id, t.type as unknown as IntrospectedTypeLike])
  );
  let controllers = new Map(d.introspected.controllers.map(c => [c.id, c]));

  let candidates = d.introspected.endpoints
    .map(endpoint => ({ endpoint, ...readPath(endpoint) }))
    .filter(({ endpoint, sdkPath }) => {
      if (endpoint.agentAccess == 'deny') return false;
      if (endpoint.confidential) return false;
      if (endpoint.hideInDocs && endpoint.agentAccess != 'dashboard_allowlisted') return false;
      if (!supportedMethods.has(String(endpoint.method).toUpperCase())) return false;
      if (sdkPath.split('.').some(segment => /Internal$/.test(segment))) return false;
      return !excludedGroups.has(deriveAgentApiGroup(sdkPath));
    });

  let taken = new Set<string>();
  let keyed = new Map<unknown, string>();

  let aliasedFirst = [...candidates].sort(
    (a, b) =>
      Number(deriveAgentApiKey(b.sdkPath) != toSnakeCase(b.sdkPath)) -
      Number(deriveAgentApiKey(a.sdkPath) != toSnakeCase(a.sdkPath))
  );
  for (let candidate of aliasedFirst) {
    let key = ensureUniqueKey(deriveAgentApiKey(candidate.sdkPath), candidate.sdkPath, taken);
    taken.add(key);
    keyed.set(candidate, key);
  }

  let operations: AgentApiOperation[] = [];
  let groupSource = new Map<string, { sdkDepth: number; description: string }>();

  for (let candidate of candidates) {
    let { endpoint, path, sdkPath } = candidate;
    let key = keyed.get(candidate)!;
    let group = deriveAgentApiGroup(sdkPath);
    let method = String(endpoint.method).toUpperCase() as AgentApiMethod;
    let dashboardOnly = endpoint.agentAccess == 'dashboard_allowlisted';
    let pathParams = Array.from(path.matchAll(/:([A-Za-z0-9_]+)/g)).map(m => m[1]!);

    let { inputSchema, queryFields, bodyFields } = buildOperationInputSchema({
      pathParams,
      query: endpoint.queryId ? types.get(endpoint.queryId) : undefined,
      body: endpoint.bodyId ? types.get(endpoint.bodyId) : undefined
    });

    let title: string = endpoint.name;
    let detail = String(endpoint.description ?? '').trim();
    let description = `[${group}] ${title.replace(/\.$/, '')}.${detail ? ` ${detail}` : ''}`;

    operations.push({
      key,
      group,
      title,
      description,
      method,
      path,
      pathParams,
      inputSchema,
      effect: classifyEffect({ method, sdkPath, dashboardOnly }),
      dashboardOnly,
      queryFields,
      bodyFields
    });

    let controller = controllers.get(endpoint.controllerId);
    let depth = sdkPath.split('.').length;
    let existing = groupSource.get(group);
    if (controller?.description && (!existing || depth < existing.sdkDepth)) {
      groupSource.set(group, {
        sdkDepth: depth,
        description: firstSentence(controller.description)
      });
    }
  }

  operations.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

  let counts = new Map<string, number>();
  for (let op of operations) counts.set(op.group, (counts.get(op.group) ?? 0) + 1);

  let groups: AgentApiGroup[] = Array.from(counts.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([group, operationCount]) => ({
      group,
      description: groupSource.get(group)?.description ?? titleCase(group),
      operationCount
    }));

  return {
    surface: d.surface,
    apiVersion: d.apiVersion,
    operations,
    byKey: new Map(operations.map(op => [op.key, op])),
    groups
  };
};

type VersionLoader = () => Promise<{ versions: Record<string, any> }>;

let loader: VersionLoader | undefined;
let cache = new Map<AgentApiSurface, Promise<AgentApiCatalog>>();

export let registerAgentApiVersions = (next: VersionLoader) => {
  loader = next;
  cache.clear();
};

export let getAgentApiCatalog = (surface: AgentApiSurface): Promise<AgentApiCatalog> => {
  let existing = cache.get(surface);
  if (existing) return existing;

  let pending = (async () => {
    if (!loader) {
      throw new Error('registerAgentApiVersions must be called before getAgentApiCatalog');
    }

    let apiVersion = agentApiVersionBySurface[surface];
    let { versions } = await loader();
    let version = versions[apiVersion];
    if (!version) throw new Error(`API version ${apiVersion} is not registered`);

    return buildAgentApiCatalog({
      surface,
      apiVersion,
      introspected: introspectVersion({ version, currentVersion: apiVersion })
    });
  })();

  cache.set(surface, pending);
  pending.catch(() => {
    if (cache.get(surface) == pending) cache.delete(surface);
  });

  return pending;
};
