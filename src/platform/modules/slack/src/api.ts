import { createHono, type Context } from '@lowerdeck/hono';
import { slackIngressService, type SlackIngressResponse } from './services/ingress';
import { slackRoutePrefix } from './lib/routes';

let toResponse = (c: Context, result: SlackIngressResponse) => {
  if (result.type == 'redirect') return c.redirect(result.location, 302);
  if (result.type == 'json') return c.json(result.body as object, result.status as 200);
  return c.body(null, result.status as 200);
};

let signed =
  (handler: (d: { body: string }) => Promise<SlackIngressResponse>) => async (c: Context) => {
    if (!slackIngressService.isConfigured()) return c.body(null, 404);

    let body = await c.req.text();
    let verified = slackIngressService.verify({
      body,
      timestamp: c.req.header('x-slack-request-timestamp') ?? null,
      signature: c.req.header('x-slack-signature') ?? null
    });
    if (!verified) return c.text('Invalid signature', 401);

    return toResponse(c, await handler({ body }));
  };

let callback =
  (handler: (d: { query: URLSearchParams }) => Promise<SlackIngressResponse>) =>
  async (c: Context) => {
    if (!slackIngressService.isConfigured()) return c.body(null, 404);

    return toResponse(c, await handler({ query: new URL(c.req.url).searchParams }));
  };

export let createSlackApi = () =>
  createHono()
    .post(
      `${slackRoutePrefix}/events`,
      signed(d => slackIngressService.handleEvents(d))
    )
    .post(
      `${slackRoutePrefix}/interactivity`,
      signed(d => slackIngressService.handleInteractivity(d))
    )
    .post(
      `${slackRoutePrefix}/commands`,
      signed(d => slackIngressService.handleCommand(d))
    )
    .get(
      `${slackRoutePrefix}/oauth/callback`,
      callback(d => slackIngressService.handleInstallCallback(d))
    )
    .get(
      `${slackRoutePrefix}/oidc/callback`,
      callback(d => slackIngressService.handleOidcCallback(d))
    );

export let slackApi = createSlackApi();

export { slackRoutePrefix };
