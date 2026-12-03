import { CodeBlock } from '@metorial/code';
import { Button, Text } from '@metorial/ui';
import { RiErrorWarningLine } from '@remixicon/react';
import { useId, useState } from 'react';
import styled from 'styled-components';
import { ArgumentsView } from '../components/argumentsView';
import { ContentBlocksView } from '../components/contentBlocksView';
import { BlockStack, StatusBadge } from '../styles';
import type { OverviewSection, RecordedToolCall } from '../types';
import { asRecord, formatRawJson, getMethodParams, getMethodResult } from '../utils';

let intentPreviewLength = 180;
let intentPreviewLines = 3;

let IntentDetails = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
  min-width: 0;
  overflow-wrap: anywhere;
`;

let IntentText = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
  max-width: 100%;
  white-space: pre-wrap;
`;

let Rationale = styled.div`
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;

  > :first-child {
    flex-shrink: 0;
  }
`;

let previewIntentText = (text: string | null) => {
  if (!text) return null;

  let preview = text
    .split('\n', intentPreviewLines + 1)
    .slice(0, intentPreviewLines)
    .join('\n')
    .slice(0, intentPreviewLength)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trimEnd();

  return preview === text ? text : `${preview}…`;
};

let ToolCallIntent = ({ operation, rationale }: NonNullable<RecordedToolCall['intent']>) => {
  let [expanded, setExpanded] = useState(false);
  let textId = useId();
  let operationPreview = previewIntentText(operation);
  let rationalePreview = previewIntentText(rationale);
  let canExpand = operationPreview !== operation || rationalePreview !== rationale;

  return (
    <IntentDetails>
      <IntentText id={textId}>
        {operation && (
          <Text size="2" color="gray900" weight="strong">
            {expanded ? operation : operationPreview}
          </Text>
        )}
        {rationale && (
          <Rationale>
            <Text as="span" size="1" color="gray700" weight="strong">
              Why
            </Text>
            <Text as="span" size="1" color="gray700">
              {expanded ? rationale : rationalePreview}
            </Text>
          </Rationale>
        )}
      </IntentText>
      {canExpand && (
        <Button
          type="button"
          size="1"
          variant="ghost"
          aria-expanded={expanded}
          aria-controls={textId}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? 'Show Less' : 'Show More'}
        </Button>
      )}
    </IntentDetails>
  );
};

export let getToolCallOverviewSections = ({
  input,
  intent,
  isMcp,
  output
}: {
  input: Record<string, any> | null;
  intent: RecordedToolCall['intent'] | undefined;
  isMcp: boolean;
  output: Record<string, any> | null;
}): OverviewSection[] => {
  let params = getMethodParams(input);
  let result = isMcp ? getMethodResult(output) : null;
  let args = asRecord(params?.arguments);
  let isError = result?.isError === true;
  let structuredContent = asRecord(result?.structuredContent) ?? (isMcp ? null : output);
  let content = result?.content;
  let hasContent = Array.isArray(content) && content.length > 0;

  let sections: OverviewSection[] = [];

  if (isError) {
    sections.push({
      id: 'tool-error',
      content: (
        <div>
          <StatusBadge data-variant="error">
            <RiErrorWarningLine size={12} />
            Tool reported an error
          </StatusBadge>
        </div>
      )
    });
  }

  if (intent?.operation || intent?.rationale) {
    sections.push({
      id: 'tool-intent',
      label: 'Intent',
      variant: 'muted',
      content: <ToolCallIntent {...intent} />
    });
  }

  if (input && params?.arguments !== null) {
    sections.push({
      id: 'tool-arguments',
      label: 'Arguments',
      content: <ArgumentsView args={args} />
    });
  }

  if (result || output) {
    sections.push({
      id: 'tool-result',
      label: 'Result',
      content: (
        <BlockStack>
          {structuredContent ? (
            <CodeBlock
              language="json"
              variant="seamless"
              code={formatRawJson(structuredContent)}
            />
          ) : hasContent ? (
            <ContentBlocksView content={content} />
          ) : (
            <Text size="1" color="gray700">
              No content returned.
            </Text>
          )}
        </BlockStack>
      )
    });
  }

  return sections;
};
