export type SyncedInstanceConsumer = {
  id: string;
  name: string;
  email: string;
  consumer: { id: string };
};

export let toGatewayConsumer = (instanceConsumer: SyncedInstanceConsumer) => ({
  ref: instanceConsumer.id,
  parentRef: instanceConsumer.consumer.id,
  name: instanceConsumer.name,
  email: instanceConsumer.email
});
