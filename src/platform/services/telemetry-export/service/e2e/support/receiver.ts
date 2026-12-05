import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, beforeEach } from 'vitest';

export let receiverPort = 52192;

export type ReceivedRequest = {
  host: string;
  path: string;
  headers: Record<string, string>;
  body: string;
  status: number;
};

export type ReceiverResponse = { status: number; body?: unknown };

export type ReceiverResponder = (request: ReceivedRequest) => ReceiverResponse | undefined;

let defaultResponse = (request: ReceivedRequest): ReceiverResponse =>
  request.host.includes('splunkcloud.com')
    ? { status: 200, body: { text: 'Success', code: 0 } }
    : { status: 202, body: {} };

// Stands in for every destination intake. The service runs with TELEMETRY_EXPORT_UPSTREAM_PROXY_URL
// pointing here, so `https://http-intake.logs.datadoghq.com/api/v2/logs` arrives as
// `/http-intake.logs.datadoghq.com/api/v2/logs`.
export let startReceiver = async () => {
  let requests: ReceivedRequest[] = [];
  let responders: ReceiverResponder[] = [];

  let server: Server = createServer(async (incoming, outgoing) => {
    let chunks: Buffer[] = [];
    for await (let chunk of incoming) chunks.push(chunk as Buffer);

    let [, host = '', ...path] = (incoming.url ?? '/').split('/');
    let headers: Record<string, string> = {};
    for (let [key, value] of Object.entries(incoming.headers)) {
      if (typeof value == 'string') headers[key] = value;
    }

    let request: ReceivedRequest = {
      host,
      path: `/${path.join('/')}`,
      headers,
      body: Buffer.concat(chunks).toString('utf8'),
      status: 0
    };

    let response =
      responders.map(responder => responder(request)).find(Boolean) ??
      defaultResponse(request);
    request.status = response.status;
    requests.push(request);

    outgoing.writeHead(response.status, { 'content-type': 'application/json' });
    outgoing.end(JSON.stringify(response.body ?? {}));
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(receiverPort, '0.0.0.0', () => resolve());
  });

  return {
    requests,

    respond: (responder: ReceiverResponder) => void responders.unshift(responder),

    reset: () => {
      requests.length = 0;
      responders.length = 0;
    },

    close: () => new Promise<void>(resolve => server.close(() => resolve()))
  };
};

export type Receiver = Awaited<ReturnType<typeof startReceiver>>;

export let useReceiver = () => {
  let receiver = {} as Receiver;

  beforeAll(async () => void Object.assign(receiver, await startReceiver()));
  beforeEach(() => receiver.reset());
  afterAll(async () => void (await receiver.close()));

  return receiver;
};

export let datadogApiKeyOf = (request: ReceivedRequest) => request.headers['dd-api-key'];

export let splunkTokenOf = (request: ReceivedRequest) =>
  request.headers['authorization']?.replace(/^Splunk /, '');

export let requestsWithKey = (receiver: Receiver, key: string) =>
  receiver.requests.filter(
    request => datadogApiKeyOf(request) == key || splunkTokenOf(request) == key
  );

export let acceptedWithKey = (receiver: Receiver, key: string) =>
  requestsWithKey(receiver, key).filter(request => request.status < 300);

export let datadogLogsOf = (requests: ReceivedRequest[]) =>
  requests.flatMap(request => JSON.parse(request.body) as Record<string, any>[]);

export let splunkEventsOf = (requests: ReceivedRequest[]) =>
  requests.flatMap(request =>
    request.body
      .split('\n')
      .filter(Boolean)
      .map(line => JSON.parse(line) as Record<string, any>)
  );
