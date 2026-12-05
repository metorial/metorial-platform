import { v } from '@lowerdeck/validation';
import { adminService } from '@mtsrc/auth-core-module-admin';
import { accessBlockService } from '@mtsrc/auth-core-module-user';
import { internalApp } from '../_app';

let presentBlock = (block: Awaited<ReturnType<typeof accessBlockService.list>>[number]) => ({
  id: block.id,
  kind: block.kind,
  value: block.value,
  banRef: block.banRef,
  createdAt: block.createdAt
});

export let accessController = internalApp.controller({
  block: internalApp
    .handler()
    .input(
      v.object({
        kind: v.enumOf(['email', 'domain']),
        value: v.string({ modifiers: [v.minLength(1), v.maxLength(320)] }),
        banRef: v.string(),
        appId: v.optional(v.string())
      })
    )
    .do(async ({ input }) => {
      let app = input.appId ? await adminService.getApp({ appId: input.appId }) : null;
      let block = await accessBlockService.block({
        kind: input.kind,
        value: input.value,
        banRef: input.banRef,
        appOid: app?.oid
      });
      return presentBlock(block);
    }),

  unblock: internalApp
    .handler()
    .input(v.object({ banRef: v.string() }))
    .do(async ({ input }) => await accessBlockService.unblock({ banRef: input.banRef })),

  list: internalApp
    .handler()
    .input(v.object({ banRef: v.optional(v.string()) }))
    .do(async ({ input }) => {
      let blocks = await accessBlockService.list({ banRef: input.banRef });
      return blocks.map(presentBlock);
    })
});
