import { PageHeader } from '@metorial/layout';
import { GatewayContentLayout } from '../../scenes/aiGateway/common/layout';
import { GatewayGuardrails } from '../../scenes/aiGateway/guardrails/guardrailsSettings';

export let AiGatewayGuardrailsPage = () => (
  <GatewayContentLayout>
    <PageHeader
      title="Guardrails"
      description="Check requests and responses for personal data, secrets and blocked terms before they reach a model or your users."
    />

    <GatewayGuardrails />
  </GatewayContentLayout>
);
