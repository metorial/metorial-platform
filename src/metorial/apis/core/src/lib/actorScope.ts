import { forbiddenError, ServiceError } from '@lowerdeck/error';
import type { Instance, Project, ResourceActor } from '@metorial/db';

export type ActorScopeContext = {
  project: Project;
  instance: Instance;
  resourceActor?: ResourceActor;
  consumerProfileFromHeader?: boolean;
};

export let requireScopeActor = (
  ctx: ActorScopeContext,
  messages: { owner: string; context: string; endpoints: string }
) => {
  if (ctx.consumerProfileFromHeader) {
    throw new ServiceError(
      forbiddenError({
        message: messages.owner,
        description: `The metorial-consumer-profile-id header is not supported for ${messages.endpoints}. Authenticate as the consumer instead.`
      })
    );
  }

  if (!ctx.resourceActor) {
    throw new ServiceError(
      forbiddenError({
        message: messages.context,
        description: `${messages.endpoints[0]!.toUpperCase()}${messages.endpoints.slice(1)} require an authenticated organization actor or consumer.`
      })
    );
  }

  return ctx.resourceActor;
};

export let getActorScope = (ctx: ActorScopeContext, messages: Parameters<typeof requireScopeActor>[1]) => ({
  project: ctx.project,
  instance: ctx.instance,
  actor: requireScopeActor(ctx, messages)
});
