import { renderWithLoader } from '@metorial/data-hooks';
import { useAiGatewayModelAccessPolicy } from '@metorial/state';
import { Spacer } from '@metorial/ui';
import { ModelAccessDefaults } from './defaults';
import type { ModelAccessOwner } from './lib';
import { ModelAccessRuleList } from './ruleList';

let owner: ModelAccessOwner = { scope: 'instance' };

export let InstanceModelAccess = ({
  instanceId,
  canWrite
}: {
  instanceId: string;
  canWrite: boolean;
}) => {
  let policy = useAiGatewayModelAccessPolicy(instanceId, owner);

  return renderWithLoader({ policy })(({ policy }) => (
    <>
      <ModelAccessDefaults
        instanceId={instanceId}
        owner={owner}
        policy={policy.data}
        canWrite={canWrite}
      />

      <Spacer size={20} />

      <ModelAccessRuleList
        instanceId={instanceId}
        owner={owner}
        policy={policy.data}
        canWrite={canWrite}
      />
    </>
  ));
};
