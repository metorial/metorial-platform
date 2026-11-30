import {
  Runtime as AwsRuntime,
  CreateFunctionCommand,
  DeleteFunctionCommand,
  GetFunctionCommand,
  ResourceNotFoundException
} from '@aws-sdk/client-lambda';
import type { FunctionBayRuntimeConfig } from '@function-bay/types';
import { delay } from '@lowerdeck/delay';
import { mkdir, readFile, rm, stat, writeFile } from 'fs/promises';
import JSZip from 'jszip';
import { tmpdir } from 'os';
import { join } from 'path';
import type {
  Function,
  FunctionDeployment,
  FunctionVersion,
  Runtime
} from '../../../prisma/generated/client';
import { lambdaNetworkConfig } from '../../env';
import { getEgressGatewayProxyUrl } from './egressGateway';
import { lambdaClient } from './lambda';
import { ensureLambdaExecutionRole } from './role';
import { type BuildArtifactRef, readBuildArtifact } from '../../lib/buildArtifact';

let getRuntime = (runtime: FunctionBayRuntimeConfig): AwsRuntime => {
  switch (runtime.runtime.identifier) {
    case 'nodejs':
      switch (runtime.runtime.version) {
        case '24.x':
          return 'nodejs24.x';
        case '22.x':
          return 'nodejs22.x';
      }
    case 'python':
      switch (runtime.runtime.version) {
        case '3.14':
          return 'python3.14';
        case '3.13':
          return 'python3.13';
        case '3.12':
          return 'python3.12';
      }
    case 'ruby':
      switch (runtime.runtime.version) {
        case '3.4':
          return 'ruby3.4';
        case '3.3':
          return 'ruby3.3';
      }
    case 'java':
      switch (runtime.runtime.version) {
        case '25':
          return 'java25';
        case '21':
          return 'java21';
      }
  }

  throw new Error('Unsupported runtime');
};

let nodeProxyWrapperBootstrap = `
const http = require('http');
const https = require('https');
const { syncBuiltinESMExports } = require('module');
const { HttpProxyAgent } = require('http-proxy-agent');
const { HttpsProxyAgent } = require('https-proxy-agent');
const { ProxyAgent, setGlobalDispatcher } = require('undici');

let originalHttpRequest;
let originalHttpGet;
let originalHttpsRequest;
let originalHttpsGet;
let currentHttpAgent;
let currentHttpsAgent;
let currentProxyDispatcher;

function destroyAgent(agent) {
  if (agent && typeof agent.destroy === 'function') {
    agent.destroy();
  }
}

function patchNodeHttpAgents(proxyUrl) {
  const httpAgent = new HttpProxyAgent(proxyUrl);
  const httpsAgent = new HttpsProxyAgent(proxyUrl);

  const previousHttpAgent = currentHttpAgent;
  const previousHttpsAgent = currentHttpsAgent;

  currentHttpAgent = httpAgent;
  currentHttpsAgent = httpsAgent;

  http.globalAgent = httpAgent;
  https.globalAgent = httpsAgent;

  if (!originalHttpRequest) {
    originalHttpRequest = http.request;
    originalHttpGet = http.get;
    originalHttpsRequest = https.request;
    originalHttpsGet = https.get;

    http.request = function patchedHttpRequest(...args) {
      args = withAgent(args, currentHttpAgent);
      return originalHttpRequest.apply(this, args);
    };
    http.get = function patchedHttpGet(...args) {
      args = withAgent(args, currentHttpAgent);
      const req = originalHttpRequest.apply(this, args);
      req.end();
      return req;
    };
    https.request = function patchedHttpsRequest(...args) {
      args = withAgent(args, currentHttpsAgent);
      return originalHttpsRequest.apply(this, args);
    };
    https.get = function patchedHttpsGet(...args) {
      args = withAgent(args, currentHttpsAgent);
      const req = originalHttpsRequest.apply(this, args);
      req.end();
      return req;
    };
  }

  if (previousHttpAgent && previousHttpAgent !== httpAgent) destroyAgent(previousHttpAgent);
  if (previousHttpsAgent && previousHttpsAgent !== httpsAgent) destroyAgent(previousHttpsAgent);

  syncBuiltinESMExports();
}

function withAgent(args, agent) {
  if (typeof args[0] === 'string' || args[0] instanceof URL) {
    if (args[1] && typeof args[1] === 'object' && typeof args[1] !== 'function') {
      args[1] = { ...args[1], agent };
    } else if (typeof args[1] === 'function' || args.length === 1) {
      args.splice(1, 0, { agent });
    }
    return args;
  }

  if (args[0] && typeof args[0] === 'object') {
    args[0] = { ...args[0], agent };
  }
  return args;
}

exports.applyDeflector = function applyDeflector(event) {
  const deflector = event && event.__functionBay && event.__functionBay.deflector;
  if (!deflector || !deflector.proxyUrl || !deflector.token) return;

  const url = new URL(deflector.proxyUrl);
  url.username = deflector.token;
  url.password = 'x';

  const proxyUrlWithAuth = url.toString();
  const proxyAuthorization = 'Basic ' + Buffer.from(deflector.token + ':x').toString('base64');
  const noProxy = process.env.NO_PROXY || '169.254.169.254,169.254.170.2,localhost,127.0.0.1';

  // Avoid exposing the credentialed proxy URL through generic proxy env vars.
  // Some OAuth/HTTP libraries eagerly parse those values or apply their own
  // proxy logic, which can break CONNECT/TLS handling.
  delete process.env.HTTP_PROXY;
  delete process.env.HTTPS_PROXY;
  delete process.env.http_proxy;
  delete process.env.https_proxy;
  delete process.env.grpc_proxy;
  delete process.env.GRPC_PROXY;
  process.env.NO_PROXY = noProxy;
  process.env.no_proxy = noProxy;

  patchNodeHttpAgents(proxyUrlWithAuth);
  const previousProxyDispatcher = currentProxyDispatcher;
  currentProxyDispatcher = new ProxyAgent({
    uri: deflector.proxyUrl,
    token: proxyAuthorization
  });
  setGlobalDispatcher(currentProxyDispatcher);
  if (previousProxyDispatcher && previousProxyDispatcher !== currentProxyDispatcher) {
    destroyAgent(previousProxyDispatcher);
  }
};
`;

let nodeProxyWrapper = (originalHandler: string, bootstrapCode: string) => `
${bootstrapCode}
const originalHandler = ${JSON.stringify(originalHandler)};
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
let loaded;

function resolveHandlerParts(handler) {
  const lastSeparator = handler.lastIndexOf('.');
  if (lastSeparator === -1) {
    return { modulePath: handler, exportName: 'handler' };
  }

  return {
    modulePath: handler.slice(0, lastSeparator),
    exportName: handler.slice(lastSeparator + 1) || 'handler'
  };
}

function getModuleCandidates(modulePath) {
  if (/\\.[cm]?js$/.test(modulePath)) return [modulePath];
  return [modulePath, modulePath + '.js', modulePath + '.cjs', modulePath + '.mjs'];
}

function resolveOriginalModulePath(modulePath) {
  const candidates = getModuleCandidates(modulePath);
  for (const candidate of candidates) {
    const resolved = path.resolve(__dirname, candidate);
    if (fs.existsSync(resolved)) return resolved;
  }

  let availableFiles = [];
  try {
    availableFiles = fs.readdirSync(__dirname).sort();
  } catch {}

  throw new Error(
    'Original handler module not found. Handler=' +
      originalHandler +
      '; tried=' +
      candidates.join(', ') +
      '; available=' +
      availableFiles.join(', ')
  );
}

async function loadOriginalModule(modulePath) {
  const resolvedModulePath = resolveOriginalModulePath(modulePath);

  try {
    return require(resolvedModulePath);
  } catch (err) {
    if (err && err.code === 'ERR_REQUIRE_ESM') {
      return await import(pathToFileURL(resolvedModulePath).href);
    }

    throw err;
  }
}

function getHandler(moduleExports, exportName) {
  if (typeof moduleExports[exportName] === 'function') return moduleExports[exportName];

  if (moduleExports.default && typeof moduleExports.default[exportName] === 'function') {
    return moduleExports.default[exportName];
  }

  if (exportName === 'handler' && typeof moduleExports.default === 'function') {
    return moduleExports.default;
  }

  return undefined;
}

exports.handler = async (event, context) => {
  exports.applyDeflector(event);
  const { modulePath, exportName } = resolveHandlerParts(originalHandler);
  if (!loaded) {
    loaded = await loadOriginalModule(modulePath);
  }
  const handler = getHandler(loaded, exportName);
  if (typeof handler !== 'function') throw new Error('Original handler export not found');
  return await handler(event, context);
};
`;

let nodeProxyWrapperBootstrapPromise: Promise<string> | undefined;

let getNodeProxyWrapperBootstrapCachePath = () =>
  join(
    tmpdir(),
    'function-bay-wrapper-build',
    `metorial-deflector-bootstrap-v3-${process.version.replace(/[^a-zA-Z0-9.-]/g, '-')}.js`
  );

let bundleNodeProxyWrapperBootstrap = async () => {
  let bun = (globalThis as any).Bun;
  if (!bun?.build) {
    throw new Error('Bun.build is required to bundle the Function Bay Node proxy wrapper');
  }

  // Keep the build entrypoint under cwd so Bun resolves service dependencies correctly.
  let dir = join(process.cwd(), '.function-bay-wrapper-build');
  await mkdir(dir, { recursive: true });
  let entrypoint = join(
    dir,
    `metorial-deflector-bootstrap-entry-${Date.now()}-${Math.random().toString(36).slice(2)}.js`
  );

  try {
    await writeFile(entrypoint, nodeProxyWrapperBootstrap);
    let result = await bun.build({
      entrypoints: [entrypoint],
      target: 'node',
      format: 'cjs',
      minify: true
    });

    if (!result.success) {
      throw new Error('Failed to bundle the Function Bay Node proxy wrapper');
    }

    let output = result.outputs?.[0];
    if (!output) throw new Error('Bundled Function Bay Node proxy wrapper was empty');
    return await output.text();
  } finally {
    await rm(entrypoint, { force: true });
  }
};

let getNodeProxyWrapperBootstrap = async () => {
  if (!nodeProxyWrapperBootstrapPromise) {
    nodeProxyWrapperBootstrapPromise = (async () => {
      let cachePath = getNodeProxyWrapperBootstrapCachePath();
      try {
        let existing = await stat(cachePath);
        if (existing.isFile()) return await readFile(cachePath, 'utf8');
      } catch {}

      let bundled = await bundleNodeProxyWrapperBootstrap();
      await mkdir(join(tmpdir(), 'function-bay-wrapper-build'), { recursive: true });
      await writeFile(cachePath, bundled);
      return bundled;
    })();
  }

  return await nodeProxyWrapperBootstrapPromise;
};

let buildNodeProxyWrapper = async (originalHandler: string) =>
  nodeProxyWrapper(originalHandler, await getNodeProxyWrapperBootstrap());

export let buildNodeProxyWrapperScript = (originalHandler: string) =>
  nodeProxyWrapper(originalHandler, 'exports.applyDeflector = function applyDeflector() {};');

export let buildNodeProxyWrapperScriptWithDeflector = (originalHandler: string) =>
  nodeProxyWrapper(originalHandler, nodeProxyWrapperBootstrap);

let prepareZip = async (d: {
  zipFile: Buffer;
  runtimeConfig: FunctionBayRuntimeConfig;
  disableNetworkIsolation?: boolean;
}) => {
  let zipBytes = d.zipFile;

  if (
    d.runtimeConfig.runtime.identifier !== 'nodejs' ||
    d.disableNetworkIsolation ||
    !getEgressGatewayProxyUrl()
  ) {
    return {
      zipBytes,
      handler: d.runtimeConfig.handler
    };
  }

  let zip = await JSZip.loadAsync(zipBytes);
  zip.file(
    'metorial_deflector_wrapper.cjs',
    await buildNodeProxyWrapper(d.runtimeConfig.handler)
  );

  return {
    zipBytes: Buffer.from(await zip.generateAsync({ type: 'uint8array' })),
    handler: 'metorial_deflector_wrapper.handler'
  };
};

let deployFunctionZip = async (d: {
  functionVersion: { id: string };
  function: Function;
  runtimeConfig: FunctionBayRuntimeConfig;
  runtime: Runtime;
  env: Record<string, string>;
  zipFile: Buffer;
  config: PrismaJson.FunctionConfiguration;
}) => {
  if (!lambdaClient) throw new Error('Lambda client not initialized');

  let role = await ensureLambdaExecutionRole();
  let zip = await prepareZip({
    zipFile: d.zipFile,
    runtimeConfig: d.runtimeConfig,
    disableNetworkIsolation: d.config.disableNetworkIsolation
  });

  let res = await lambdaClient.send(
    new CreateFunctionCommand({
      FunctionName: `mtrl-fbay-func-${d.functionVersion.id}`,
      Description: `Function Bay function ${d.function.id} version ${d.functionVersion.id}`,
      Role: role,
      Runtime: getRuntime(d.runtimeConfig),
      Handler: zip.handler,
      Code: {
        ZipFile: zip.zipBytes
      },
      Timeout: d.config.timeoutSeconds,
      MemorySize: d.config.memorySizeMb,
      VpcConfig:
        lambdaNetworkConfig && !d.config.disableNetworkIsolation
          ? {
              SubnetIds: lambdaNetworkConfig.subnetIds,
              SecurityGroupIds: lambdaNetworkConfig.securityGroupIds
            }
          : undefined,
      Environment: {
        Variables: {
          ...d.env,
          METORIAL_FUNCTION_ID: d.function.id,
          METORIAL_FUNCTION_VERSION_ID: d.functionVersion.id,
          METORIAL_EXECUTION_ENV: 'function-bay',
          METORIAL_RUNTIME: d.runtime.identifier,
          ...(!d.config.disableNetworkIsolation && getEgressGatewayProxyUrl()
            ? { DEFLECTOR_PROXY_URL: getEgressGatewayProxyUrl()! }
            : {})
        }
      }
    })
  );

  if (!res.FunctionArn || !res.FunctionName) {
    throw new Error('Failed to deploy function');
  }

  await delay(2500);

  let func = await lambdaClient.send(
    new GetFunctionCommand({
      FunctionName: res.FunctionName
    })
  );

  while (func.Configuration?.State == 'Pending') {
    await delay(1000);

    func = await lambdaClient.send(
      new GetFunctionCommand({
        FunctionName: res.FunctionName
      })
    );
  }

  if (func.Configuration?.State == 'Failed') {
    throw new Error('Function deployment failed: ' + func.Configuration.StateReason);
  }

  return {
    providerData: {
      functionArn: res.FunctionArn!,
      functionName: res.FunctionName!
    }
  };
};

export let deployFunction = async (d: {
  functionVersion: { id: string };
  function: Function;
  functionDeployment: FunctionDeployment;
  runtimeConfig: FunctionBayRuntimeConfig;
  runtime: Runtime;
  env: Record<string, string>;
  zipFile: BuildArtifactRef;
}) =>
  await deployFunctionZip({
    functionVersion: d.functionVersion,
    function: d.function,
    runtimeConfig: d.runtimeConfig,
    runtime: d.runtime,
    env: d.env,
    zipFile: await readBuildArtifact(d.zipFile),
    config: d.functionDeployment.configuration
  });

export let cloneFunctionVersion = async (d: {
  functionVersion: { id: string };
  sourceFunctionVersion: { configuration: PrismaJson.FunctionConfiguration };
  function: Function;
  runtimeConfig: FunctionBayRuntimeConfig;
  runtime: Runtime;
  env: Record<string, string>;
  zipFile: Buffer;
}) =>
  await deployFunctionZip({
    functionVersion: d.functionVersion,
    function: d.function,
    runtimeConfig: d.runtimeConfig,
    runtime: d.runtime,
    env: d.env,
    zipFile: d.zipFile,
    config: d.sourceFunctionVersion.configuration
  });

export let deleteFunctionVersion = async (d: { functionVersion: FunctionVersion }) => {
  // Without Lambda credentials (default provider switched away) the function is unreachable
  // from here; failing would stall tenant purges forever.
  if (!lambdaClient) return;

  let providerData = d.functionVersion.providerData as { functionName?: string } | null;
  let functionName = providerData?.functionName ?? `mtrl-fbay-func-${d.functionVersion.id}`;

  try {
    await lambdaClient.send(new DeleteFunctionCommand({ FunctionName: functionName }));
  } catch (err) {
    if (!(err instanceof ResourceNotFoundException)) throw err;
  }
};
