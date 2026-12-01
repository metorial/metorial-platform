import { useTestAiGatewayGuardrails } from '@metorial/state';
import { Badge, Button, Callout, Flex, Input, OptionToggle, Text, theme } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import { RiPlayLine } from '@remixicon/react';
import React, { useState } from 'react';
import styled from 'styled-components';
import { getHighlightSegments } from './highlight';
import {
  formatGuardrailType,
  guardrailActionColors,
  guardrailActionLabels,
  guardrailCheckLabels
} from './labels';
import type { GuardrailPolicyBody } from './policy';

let maxTestLength = 100_000;

let sampleText =
  'Hi, I am Jane (jane.doe@example.com, +1 415 555 0134). Our staging key is sk-proj-4f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c and the card on file is 4242 4242 4242 4242.';

let colorTokens = {
  red: { background: theme.colors.red300, border: theme.colors.red600 },
  blue: { background: theme.colors.blue300, border: theme.colors.blue600 },
  orange: { background: theme.colors.orange300, border: theme.colors.orange600 }
};

let Result = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid ${theme.colors.gray300};
`;

let TextPanel = styled.div`
  max-height: 260px;
  overflow: auto;
  padding: 12px 14px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 8px;
  background: ${theme.colors.gray100};
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
`;

let Mark = styled.mark<{ $color: keyof typeof colorTokens }>`
  padding: 1px 3px;
  border-radius: 4px;
  border-bottom: 2px solid ${p => colorTokens[p.$color].border};
  background: ${p => colorTokens[p.$color].background};
  color: inherit;
`;

let MatchList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

export let GuardrailTester = ({
  instanceId,
  unsavedPolicy,
  hasUnsavedChanges,
  hasSavedPolicy
}: {
  instanceId: string;
  unsavedPolicy: GuardrailPolicyBody | null;
  hasUnsavedChanges: boolean;
  hasSavedPolicy: boolean;
}) => {
  let test = useTestAiGatewayGuardrails();
  let [text, setText] = useState(sampleText);
  let [against, setAgainst] = useState<'saved' | 'unsaved'>('saved');
  let [tested, setTested] = useState<string | null>(null);

  let useUnsaved = hasUnsavedChanges && against == 'unsaved';
  let result = test.data;

  let run = async () => {
    let [output] = await test.mutate({
      instanceId,
      text,
      ...(useUnsaved ? { policy: unsavedPolicy ?? {} } : {})
    });
    if (output) setTested(text);
  };

  return (
    <Box
      title="Test"
      description="Try the policy on sample text. Nothing is sent to a model or logged."
    >
      <Flex direction="column" gap={12}>
        <Input
          as="textarea"
          label="Sample Text"
          hideLabel
          minRows={4}
          maxRows={10}
          maxLength={maxTestLength}
          value={text}
          onChange={event => setText(event.target.value)}
        />

        <Flex align="center" justify="space-between" gap={12} wrap="wrap">
          <Flex align="center" gap={10}>
            <Text size="2" color="gray600">
              Test Against
            </Text>
            <OptionToggle
              ariaLabel="Policy to test against"
              size="2"
              value={useUnsaved ? 'unsaved' : 'saved'}
              onChange={value => setAgainst(value as 'saved' | 'unsaved')}
              items={[
                { id: 'saved', label: 'Saved Policy' },
                {
                  id: 'unsaved',
                  label: 'Unsaved Changes',
                  disabled: !hasUnsavedChanges,
                  tooltip: hasUnsavedChanges ? undefined : 'There are no unsaved changes.'
                }
              ]}
            />
          </Flex>

          <Button
            type="button"
            size="2"
            iconLeft={<RiPlayLine />}
            disabled={!text.trim()}
            loading={test.isLoading}
            onClick={() => void run()}
          >
            Run Test
          </Button>
        </Flex>

        {!useUnsaved && !hasSavedPolicy ? (
          <Text size="1" color="gray600">
            No policy is saved yet, so nothing will match. Change the policy above and test the
            unsaved changes.
          </Text>
        ) : null}

        <test.RenderError />
      </Flex>

      {result && tested !== null ? (
        <Result>
          <Flex align="center" gap={8}>
            <Badge color={result.blocked ? 'red' : 'green'}>
              {result.blocked ? 'Blocked' : 'Allowed'}
            </Badge>
            <Text size="2" color="gray600">
              {result.matches.length
                ? `${result.matches.length} ${result.matches.length == 1 ? 'match' : 'matches'}`
                : 'No matches'}
            </Text>
          </Flex>

          {result.truncated ? (
            <Callout color="gray" size="1">
              Only the first part of the text was checked.
            </Callout>
          ) : null}

          {result.matches.length ? (
            <MatchList>
              {result.matches.map((match, index) => (
                <Badge key={index} color={guardrailActionColors[match.action]} size="1">
                  {guardrailCheckLabels[match.check] ?? match.check} ·{' '}
                  {formatGuardrailType(match.type)} · {guardrailActionLabels[match.action]}
                </Badge>
              ))}
            </MatchList>
          ) : null}

          <Flex direction="column" gap={6}>
            <Text size="2" weight="strong">
              Matches
            </Text>
            <TextPanel>
              {getHighlightSegments(tested, result.matches).map((segment, index) =>
                segment.kind == 'text' ? (
                  <React.Fragment key={index}>{segment.text}</React.Fragment>
                ) : (
                  <Mark
                    key={index}
                    $color={guardrailActionColors[segment.match.action]}
                    title={`${guardrailCheckLabels[segment.match.check] ?? segment.match.check} · ${formatGuardrailType(segment.match.type)} · ${guardrailActionLabels[segment.match.action]}`}
                  >
                    {segment.text}
                  </Mark>
                )
              )}
            </TextPanel>
          </Flex>

          {result.redactedText != tested ? (
            <Flex direction="column" gap={6}>
              <Text size="2" weight="strong">
                Sent to the Model
              </Text>
              <TextPanel>{result.redactedText}</TextPanel>
            </Flex>
          ) : null}
        </Result>
      ) : null}
    </Box>
  );
};
