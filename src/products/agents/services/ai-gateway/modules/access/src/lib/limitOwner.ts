export type LimitOwnerRef =
  | { scope: 'instance'; instanceOid: bigint }
  | { scope: 'token'; instanceOid: bigint; tokenOid: bigint }
  | { scope: 'consumer'; instanceOid: bigint; consumerOid: bigint };

export let limitOwnerKey = (owner: LimitOwnerRef) => {
  if (owner.scope == 'token') return `token:${owner.tokenOid}`;
  if (owner.scope == 'consumer') return `consumer:${owner.consumerOid}`;

  return `instance:${owner.instanceOid}`;
};

export let limitOwnerColumns = (owner: LimitOwnerRef) => ({
  scope: owner.scope,
  ownerKey: limitOwnerKey(owner),
  instanceOid: owner.instanceOid,
  tokenOid: owner.scope == 'token' ? owner.tokenOid : null,
  consumerOid: owner.scope == 'consumer' ? owner.consumerOid : null
});
