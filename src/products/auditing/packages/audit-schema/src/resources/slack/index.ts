import { resourceSet } from '../../_lib/resource';
import { slackInstallationAuditResource, slackLinkAuditResource } from './slack';

export let slackResources = resourceSet({
  slack_installation: slackInstallationAuditResource,
  slack_link: slackLinkAuditResource
});
