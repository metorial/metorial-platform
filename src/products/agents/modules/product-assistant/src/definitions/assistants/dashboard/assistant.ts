import { assistant } from '../../../lib/definitions';
import { dashboardAssistantImplementation } from './impl';

export let dashboardAssistant = assistant({
  slug: 'dashboard',
  name: 'Metorial Agent',
  systemIdentifier: 'dashboard',
  implementation: dashboardAssistantImplementation
});
