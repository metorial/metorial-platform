import { badRequestError, ServiceError } from '@lowerdeck/error';
import { Group } from '@lowerdeck/rpc-server';
import { destinationService } from '@mtsrc/telemetry-export-module-config';
import { scopeService } from '@mtsrc/telemetry-export-module-scope';

export let app = new Group();

let requireString = (value: unknown, field: string) => {
  if (typeof value != 'string' || !value) {
    throw new ServiceError(badRequestError({ message: `${field} is required.` }));
  }

  return value;
};

export let organizationApp = app.use(async ctx => ({
  organization: await scopeService.getOrganization({
    organizationId: requireString(ctx.body.organizationId, 'organizationId')
  })
}));

export let destinationApp = organizationApp.use(async ctx => ({
  destination: await destinationService.getDestination({
    organization: ctx.organization,
    destinationId: requireString(ctx.body.destinationId, 'destinationId')
  })
}));
