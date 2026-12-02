import { CodeBlock } from '@metorial/code';
import { Button, Dialog, InlineCopy, OptionToggle, showModal, theme } from '@metorial/ui';
import { RiKey2Line } from '@remixicon/react';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import {
  EndpointCopy,
  GatewayNotExposedCallout,
  gatewayRoutes,
  getGatewayEndpoints,
  useGatewayInferenceUrl
} from './endpointCopy';
import { createTokenHref } from './links';

export type GatewayCodeLanguage = 'curl' | 'openai' | 'anthropic' | 'aisdk' | 'python';

export type GatewaySnippet = {
  id: GatewayCodeLanguage;
  label: string;
  language: string;
  code: string;
};

export let gatewayTokenEnvVar = 'METORIAL_GATEWAY_TOKEN';

export let gatewayMetadataHeader = 'x-metorial-metadata';

export let gatewayDefaultModel = 'anthropic/claude-sonnet-4.5';

let placeholderUrl = 'https://your-gateway.metorial.com';

export let gatewayCodeLanguages: GatewayCodeLanguage[] = [
  'curl',
  'openai',
  'anthropic',
  'aisdk',
  'python'
];

export let getGatewaySnippets = (opts: {
  inferenceUrl?: string | null;
  model?: string;
  token?: string;
  metadata?: Record<string, string> | null;
}): Record<GatewayCodeLanguage, GatewaySnippet> => {
  let endpoints = getGatewayEndpoints(opts.inferenceUrl ?? placeholderUrl)!;
  let model = opts.model ?? gatewayDefaultModel;
  let metadata = opts.metadata === null ? null : (opts.metadata ?? { session_id: 'ses_123' });
  let env = `$${gatewayTokenEnvVar}`;

  let curl = [
    ...(opts.token ? [`export ${gatewayTokenEnvVar}="${opts.token}"`, ''] : []),
    `curl ${endpoints.openAiBaseUrl}/chat/completions \\`,
    `  -H "Authorization: Bearer ${env}" \\`,
    `  -H "Content-Type: application/json" \\`,
    ...(metadata ? [`  -H '${gatewayMetadataHeader}: ${JSON.stringify(metadata)}' \\`] : []),
    `  -d '{`,
    `    "model": "${model}",`,
    `    "messages": [{ "role": "user", "content": "Hello!" }]`,
    `  }'`
  ].join('\n');

  let openai = `import OpenAI from 'openai';

let client = new OpenAI({
  baseURL: '${endpoints.openAiBaseUrl}',
  apiKey: process.env.${gatewayTokenEnvVar}
});

let completion = await client.chat.completions.create({
  model: '${model}',
  messages: [{ role: 'user', content: 'Hello!' }]
});`;

  let anthropic = `import Anthropic from '@anthropic-ai/sdk';

let client = new Anthropic({
  baseURL: '${endpoints.anthropicBaseUrl}',
  apiKey: process.env.${gatewayTokenEnvVar}
});

let message = await client.messages.create({
  model: '${model}',
  max_tokens: 1024,
  messages: [{ role: 'user', content: 'Hello!' }]
});`;

  let aisdk = `import { createOpenAI } from '@ai-sdk/openai';
import { generateText } from 'ai';

let metorial = createOpenAI({
  baseURL: '${endpoints.openAiBaseUrl}',
  apiKey: process.env.${gatewayTokenEnvVar}
});

let { text } = await generateText({
  model: metorial.chat('${model}'),
  prompt: 'Hello!'
});`;

  let python = `import os
from openai import OpenAI

client = OpenAI(
    base_url="${endpoints.openAiBaseUrl}",
    api_key=os.environ["${gatewayTokenEnvVar}"],
)

completion = client.chat.completions.create(
    model="${model}",
    messages=[{"role": "user", "content": "Hello!"}],
)`;

  return {
    curl: { id: 'curl', label: 'cURL', language: 'bash', code: curl },
    openai: { id: 'openai', label: 'OpenAI SDK', language: 'typescript', code: openai },
    anthropic: {
      id: 'anthropic',
      label: 'Anthropic SDK',
      language: 'typescript',
      code: anthropic
    },
    aisdk: { id: 'aisdk', label: 'AI SDK', language: 'typescript', code: aisdk },
    python: { id: 'python', label: 'Python', language: 'python', code: python }
  };
};

let Frame = styled.div`
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
  background: ${theme.colors.background};
  overflow: hidden;
  min-width: 0;
`;

let Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 8px 8px 10px;
  border-bottom: 1px solid ${theme.colors.gray300};
  background: ${theme.colors.background};
  overflow-x: auto;
`;

let Body = styled.div`
  padding: 14px 16px;
  font-size: 13px;
  overflow-x: auto;
`;

export let GatewayCodeLanguageToggle = ({
  snippets,
  languages = gatewayCodeLanguages,
  value,
  onChange
}: {
  snippets: Record<GatewayCodeLanguage, GatewaySnippet>;
  languages?: GatewayCodeLanguage[];
  value: GatewayCodeLanguage;
  onChange: (value: GatewayCodeLanguage) => void;
}) => (
  <OptionToggle
    size="1"
    ariaLabel="Code language"
    itemMinWidth={0}
    items={languages.map(id => ({ id, label: snippets[id].label }))}
    value={value}
    onChange={next => onChange(next as GatewayCodeLanguage)}
  />
);

export let GatewayCodeBody = ({ snippet }: { snippet: GatewaySnippet }) => (
  <Body>
    <CodeBlock code={snippet.code} language={snippet.language} variant="seamless" />
  </Body>
);

export let GatewayCodeTabs = ({
  model,
  token,
  inferenceUrl,
  metadata,
  languages = gatewayCodeLanguages,
  defaultLanguage,
  value,
  onChange
}: {
  model?: string;
  token?: string;
  inferenceUrl?: string | null;
  metadata?: Record<string, string> | null;
  languages?: GatewayCodeLanguage[];
  defaultLanguage?: GatewayCodeLanguage;
  value?: GatewayCodeLanguage;
  onChange?: (value: GatewayCodeLanguage) => void;
}) => {
  let resolved = useGatewayInferenceUrl(inferenceUrl);
  let [internal, setInternal] = useState<GatewayCodeLanguage>(
    defaultLanguage ?? languages[0] ?? 'curl'
  );
  let selected = value ?? internal;

  let snippets = getGatewaySnippets({
    inferenceUrl: resolved.inferenceUrl,
    model,
    token,
    metadata
  });
  let snippet = snippets[selected] ?? snippets[languages[0] ?? 'curl'];

  return (
    <Frame>
      <Header>
        <GatewayCodeLanguageToggle
          snippets={snippets}
          languages={languages}
          value={snippet.id}
          onChange={next => {
            setInternal(next);
            onChange?.(next);
          }}
        />

        <InlineCopy value={snippet.code} tooltip="Copy Code" />
      </Header>

      <GatewayCodeBody snippet={snippet} />
    </Frame>
  );
};

let EndpointRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
  min-width: 0;
`;

let Routes = styled.div`
  display: grid;
  grid-template-columns: auto auto 1fr;
  gap: 6px 12px;
  margin-bottom: 14px;
  font-size: 12px;
  align-items: baseline;
`;

let RouteMethod = styled.span`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-weight: 600;
  color: ${theme.colors.gray600};
`;

let RoutePath = styled.span`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  color: ${theme.colors.gray900};
`;

let RouteLabel = styled.span`
  color: ${theme.colors.gray600};
`;

export let GatewayRouteList = () => (
  <Routes>
    {gatewayRoutes.map(route => (
      <React.Fragment key={route.path}>
        <RouteMethod>{route.method}</RouteMethod>
        <RoutePath>{route.path}</RoutePath>
        <RouteLabel>{route.label}</RouteLabel>
      </React.Fragment>
    ))}
  </Routes>
);

let CreateTokenButton = ({ onCreateToken }: { onCreateToken?: () => void }) => {
  let context = useInstanceContext();
  let button = (
    <Button
      type="button"
      variant="outline"
      size="2"
      iconLeft={<RiKey2Line />}
      as={onCreateToken ? 'button' : 'span'}
      onClick={onCreateToken}
    >
      Create Token
    </Button>
  );

  if (onCreateToken) return button;
  return <Link to={createTokenHref(context)}>{button}</Link>;
};

let Quickstart = ({
  inferenceUrl,
  model,
  onCreateToken
}: {
  inferenceUrl?: string | null;
  model?: string;
  onCreateToken?: () => void;
}) => {
  let resolved = useGatewayInferenceUrl(inferenceUrl);

  if (!resolved.isLoading && !resolved.inferenceUrl) return <GatewayNotExposedCallout />;

  return (
    <>
      <EndpointRow>
        <EndpointCopy inferenceUrl={inferenceUrl} />
        <CreateTokenButton onCreateToken={onCreateToken} />
      </EndpointRow>

      <GatewayRouteList />

      <GatewayCodeTabs inferenceUrl={inferenceUrl} model={model} />
    </>
  );
};

export let showGatewayQuickstart = (
  opts: { inferenceUrl?: string | null; model?: string; onCreateToken?: () => void } = {}
) =>
  showModal(({ dialogProps, close }) => (
    <Dialog.Wrapper {...dialogProps} width={720}>
      <Dialog.Title>Connect to the Gateway</Dialog.Title>
      <Dialog.Description>
        Point any OpenAI- or Anthropic-compatible SDK at the gateway and use a gateway token as
        the API key. Every model in the catalog works on every API.
      </Dialog.Description>

      <Quickstart
        inferenceUrl={opts.inferenceUrl}
        model={opts.model}
        onCreateToken={
          opts.onCreateToken
            ? () => {
                close();
                opts.onCreateToken?.();
              }
            : undefined
        }
      />

      <Dialog.Actions>
        <Button type="button" variant="outline" onClick={close}>
          Done
        </Button>
      </Dialog.Actions>
    </Dialog.Wrapper>
  ));
