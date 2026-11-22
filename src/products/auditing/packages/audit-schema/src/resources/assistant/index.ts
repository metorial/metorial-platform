import { resourceSet } from '../../_lib/resource';
import { assistantFileAuditResource, assistantPreferenceAuditResource } from './actorData';

export let assistantResources = resourceSet({
  assistant_preference: assistantPreferenceAuditResource,
  assistant_file: assistantFileAuditResource
});
