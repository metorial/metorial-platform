import { renderWithLoader } from '@metorial/data-hooks';
import { DetailsSettingsLayout } from '@metorial/details-layout';
import { Paths } from '@metorial/frontend-config';
import { useAiGatewayModelAccessPolicy } from '@metorial/state';
import { Button, Spacer, Text, theme } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import { RiArrowRightLine } from '@remixicon/react';
import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import type { GatewayToken } from '../tokens/shared';
import { ModelAccessDefaults } from './defaults';
import type { ModelAccessOwner, ModelAccessPolicy } from './lib';
import { ModelAccessRuleList } from './ruleList';
import { ModelAccessTester } from './tester';

let Inherited = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px 16px;
  border: 1px dashed ${theme.colors.gray400};
  border-radius: 10px;
`;

let defaultLabel = (value: ModelAccessPolicy['modelDefault']) =>
  value == 'allow' ? 'all allowed' : 'listed only';

let InheritedPolicy = ({ policy }: { policy: ModelAccessPolicy }) => {
  let { organization, project, instance } = useInstanceContext();

  return (
    <Inherited>
      <div>
        <Text size="2" weight="medium">
          Instance Policy
        </Text>
        <Text size="2" color="gray600">
          Models {defaultLabel(policy.modelDefault)}, providers{' '}
          {defaultLabel(policy.providerDefault)}, {policy.ruleCount}{' '}
          {policy.ruleCount == 1 ? 'rule' : 'rules'}. This token follows it first, and the
          settings below can only narrow it.
        </Text>
      </div>
      <Link to={Paths.instance.aiGateway.modelAccess(organization, project, instance)}>
        <Button as="span" variant="outline" size="2" iconRight={<RiArrowRightLine />}>
          Edit Instance Policy
        </Button>
      </Link>
    </Inherited>
  );
};

export let TokenModelAccess = ({
  instanceId,
  token,
  canWrite
}: {
  instanceId: string;
  token: GatewayToken;
  canWrite: boolean;
}) => {
  let owner: ModelAccessOwner = { scope: 'token', tokenId: token.id };
  let instancePolicy = useAiGatewayModelAccessPolicy(instanceId, { scope: 'instance' });
  let tokenPolicy = useAiGatewayModelAccessPolicy(instanceId, owner);

  return (
    <DetailsSettingsLayout
      title="Model Access"
      description="Restrict which models and providers this token can use, on top of the instance policy."
    >
      {renderWithLoader({ instancePolicy, tokenPolicy })(({ instancePolicy, tokenPolicy }) => (
        <>
          <InheritedPolicy policy={instancePolicy.data} />

          <Spacer size={20} />

          <Box
            title="Token Defaults"
            description="Switch to allow listed only to give this token a short list of models or providers."
          >
            <ModelAccessDefaults
              instanceId={instanceId}
              owner={owner}
              policy={tokenPolicy.data}
              canWrite={canWrite}
            />
          </Box>

          <Spacer size={20} />

          <Box
            title="Token Rules"
            description="Checked after the instance rules. A model must pass both to be used."
          >
            <ModelAccessRuleList
              instanceId={instanceId}
              owner={owner}
              policy={tokenPolicy.data}
              canWrite={canWrite}
            />
          </Box>

          <Spacer size={20} />

          <Box
            title="Test Access"
            description="Check whether a model can be used with this token, and through which providers."
          >
            <ModelAccessTester instanceId={instanceId} tokenId={token.id} />
          </Box>
        </>
      ))}
    </DetailsSettingsLayout>
  );
};
