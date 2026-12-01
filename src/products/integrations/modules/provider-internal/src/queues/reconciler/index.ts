import { combineQueueProcessors } from '@lowerdeck/queue';
import { deprecateDockerProviderBackfill } from './deprecateProvider';

export {
  deprecateDockerProviderBackfill,
  startDockerProviderDeprecation
} from './deprecateProvider';

export let reconcilerQueues = combineQueueProcessors([
  deprecateDockerProviderBackfill.processor
]);
