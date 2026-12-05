type DeliveryRequester = (targetOids: bigint[]) => Promise<void>;

let requesters: DeliveryRequester[] = [];

// The pipeline module registers its delivery queue here, so config changes (a resumed or
// re-enabled destination) can start delivery without this module depending on the pipeline.
export let onDeliveryRequested = (requester: DeliveryRequester) => {
  requesters.push(requester);
};

export let requestDelivery = async (targetOids: bigint[]) => {
  if (!targetOids.length) return;

  await Promise.all(requesters.map(requester => requester(targetOids)));
};
