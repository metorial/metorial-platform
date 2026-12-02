import { createHono } from '@lowerdeck/hono';
import { upgradeWebSocket, websocket } from 'hono/bun';
import type { WSContext } from 'hono/ws';
import { serverConnectionService } from '@mtsrc/mcp-runtime-module-connections';
import {
  AsyncConnection,
  ClientConnection
} from '@mtsrc/mcp-runtime-module-connection-runtime';
import { toConnectionError } from '@mtsrc/mcp-runtime-network';
import { serverConnectionPresenter } from '@mtsrc/mcp-runtime-presenters';
import { tenantService } from '@mtsrc/mcp-runtime-module-tenants';
import { watchTenantConnection } from './tenantWatch';

export { websocket };

let send = (ws: WSContext<any>, type: string, data: any) =>
  ws.send(JSON.stringify({ type, data }));

export let connectionApp = createHono().get(
  '/:tenantId/connection/:connectionId/live',
  upgradeWebSocket(async c => {
    let tenantId = c.req.param('tenantId');
    let serverConnectionId = c.req.param('connectionId');

    if (!tenantId || !serverConnectionId) {
      throw new Error('Missing connection route params');
    }

    let tenant = await tenantService.getTenantById({ id: tenantId });
    let connection = await serverConnectionService.getServerConnectionById({
      tenant,
      serverConnectionId
    });

    let mcp = new AsyncConnection();
    let unwatchTenant: (() => void) | undefined;

    let failConnection = (ws: WSContext<any>, error: unknown) => {
      mcp.fail(error);
      send(ws, 'error', toConnectionError(error, 'initialize_failed'));
      send(ws, 'close', undefined);
      setTimeout(() => ws.close(), 100);
    };

    return {
      onOpen: async (_, ws) => {
        unwatchTenant = watchTenantConnection(tenant.oid, () => {
          send(ws, 'error', { code: 'tenant_inactive', message: 'The tenant is not active.' });
          send(ws, 'close', undefined);
          setTimeout(() => ws.close(), 100);
        });

        send(ws, 'connected', {});
        send(ws, 'connection', { connection: serverConnectionPresenter(connection) });

        mcp.onMessage(async msg => {
          send(ws, msg.type, msg.data);

          if (msg.type == 'close') {
            setTimeout(() => ws.close(), 100);
          }
        });

        try {
          mcp.setAdapter(await ClientConnection.create(connection));
        } catch (error) {
          failConnection(ws, error);
        }
      },

      onMessage: async (msg, ws) => {
        try {
          let parsed = JSON.parse(msg.data.toString());

          if (!parsed.type) {
            await mcp.sendMcpMessage(parsed);
          }

          if (parsed.type == 'mcp.message') {
            await mcp.sendMcpMessage(parsed.data);
          }
        } catch (error) {
          send(ws, 'error', toConnectionError(error));
        }
      },

      onClose: async (_, ws) => {
        unwatchTenant?.();
        await mcp.terminate();
      }
    };
  })
);
