import { agentApiKeyAliases } from './keyAliases';

let maxKeyLength = 64;
let keyPattern = /^[a-zA-Z0-9_-]{1,64}$/;

export let isValidAgentApiKey = (key: string) => keyPattern.test(key);

export let toSnakeCase = (value: string) =>
  value
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

let shortHash = (value: string) => {
  let hash = 5381;
  for (let i = 0; i < value.length; i++) hash = ((hash * 33) ^ value.charCodeAt(i)) >>> 0;
  return hash.toString(16).padStart(8, '0');
};

export let deriveAgentApiKey = (sdkPath: string) => {
  let aliased = agentApiKeyAliases[sdkPath];
  if (aliased) return aliased;

  let key = toSnakeCase(sdkPath.replace(/^management\.organization\./, ''));
  if (key.length <= maxKeyLength) return key;
  return `${key.slice(0, maxKeyLength - 9)}_${shortHash(sdkPath)}`;
};

export let deriveAgentApiGroup = (sdkPath: string) => {
  let segments = sdkPath.split('.');
  while (segments.length > 1 && (segments[0] == 'management' || segments[0] == 'dashboard')) {
    segments.shift();
  }
  if (segments[0] == 'organization' && segments.length > 2) segments.shift();
  return toSnakeCase(segments[0] ?? sdkPath);
};

export let ensureUniqueKey = (key: string, sdkPath: string, taken: Set<string>) => {
  if (!taken.has(key)) return key;
  let unique = `${key.slice(0, maxKeyLength - 9)}_${shortHash(sdkPath)}`;
  return unique;
};
