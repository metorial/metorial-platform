import { useTestAiGatewayGuardrails } from '@metorial/state';
import { useDebounced } from '@metorial/use-debounced';
import { Badge, Button, Callout, Panel, Spinner, Text, theme } from '@metorial/ui';
import { RiFlaskLine } from '@remixicon/react';
import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { getHighlightSegments, type GuardrailMatchRange } from './highlight';
import {
  formatGuardrailType,
  guardrailActionColors,
  guardrailActionLabels,
  guardrailCheckLabels
} from './labels';
import type { GuardrailInputAction, GuardrailPolicyBody } from './policy';

let maxTestLength = 100_000;

let sampleText =
  'Hi, I am Jane (jane.doe@example.com, +1 415 555 0134). Our staging key is sk-proj-4f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c and the card on file is 4242 4242 4242 4242.';

let markColors: Record<GuardrailInputAction, { background: string; line: string }> = {
  block: { background: theme.colors.red300, line: theme.colors.red900 },
  redact: { background: theme.colors.blue300, line: theme.colors.blue900 },
  flag: { background: theme.colors.orange300, line: theme.colors.orange900 }
};

let Content = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

let Section = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

let SectionHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 20px;
`;

let PromptLabel = styled.label`
  font-size: 14px;
  font-weight: 500;
  color: ${theme.colors.gray900};
`;

let sharedText = `
  box-sizing: border-box;
  margin: 0;
  padding: 12px 14px;
  border: 1px solid transparent;
  font-family: inherit;
  font-size: 13px;
  line-height: 1.7;
  letter-spacing: normal;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  scrollbar-gutter: stable;
`;

let PromptField = styled.div`
  position: relative;
  border-radius: 10px;
  background: ${theme.colors.background};
`;

let Backdrop = styled.div`
  ${sharedText}
  position: absolute;
  inset: 0;
  overflow: hidden;
  color: transparent;
  pointer-events: none;
`;

let Mark = styled.mark<{ $action: GuardrailInputAction }>`
  border-radius: 3px;
  color: transparent;
  background: ${p => markColors[p.$action].background};
  box-shadow: inset 0 -2px 0 ${p => markColors[p.$action].line};
`;

let PromptInput = styled.textarea`
  ${sharedText}
  position: relative;
  display: block;
  width: 100%;
  min-height: 150px;
  max-height: 420px;
  resize: vertical;
  overflow-y: auto;
  border-color: ${theme.colors.gray450};
  border-radius: 10px;
  background: transparent;
  color: ${theme.colors.gray900};
  outline: none;

  &:focus {
    border-color: ${theme.colors.gray700};
  }
`;

let MatchList = styled.div`
  display: flex;
  flex-direction: column;
  border: 1px solid ${theme.colors.gray300};
  border-radius: 8px;
  overflow: hidden;
`;

let MatchRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;

  & + & {
    border-top: 1px solid ${theme.colors.gray300};
  }
`;

let MatchText = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
`;

let Excerpt = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: ${theme.colors.gray650};
`;

let Receives = styled.div<{ $blocked: boolean }>`
  max-height: 220px;
  overflow: auto;
  padding: 12px 14px;
  border: 1px dashed ${theme.colors.gray400};
  border-radius: 8px;
  background: ${theme.colors.gray100};
  color: ${p => (p.$blocked ? theme.colors.red900 : theme.colors.gray800)};
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

type TestResult = {
  blocked: boolean;
  truncated: boolean;
  redactedText: string;
  matches: GuardrailMatchRange[];
};

let plural = (count: number, one: string, many: string) =>
  `${count} ${count == 1 ? one : many}`;

let matchLabel = (match: GuardrailMatchRange) =>
  match.check == 'blocked_terms'
    ? 'Custom Term'
    : `${guardrailCheckLabels[match.check] ?? match.check} · ${formatGuardrailType(match.type)}`;

let getVerdict = (result: TestResult, checksOn: boolean) => {
  let count = (action: GuardrailInputAction) =>
    result.matches.filter(match => match.action == action).length;
  let redacted = count('redact');
  let flagged = count('flag');

  if (result.blocked) {
    let reasons = [
      ...new Set(
        result.matches.filter(match => match.action == 'block').map(match => matchLabel(match))
      )
    ];

    return {
      color: 'red' as const,
      title: 'Request Blocked',
      body: `${reasons.join(', ')} found. The caller gets a 400 and the model is never called.`
    };
  }

  if (redacted) {
    return {
      color: 'blue' as const,
      title: `Sent With ${plural(redacted, 'Redaction', 'Redactions')}`,
      body: flagged
        ? `${plural(flagged, 'more match is', 'more matches are')} flagged on the request log.`
        : 'Placeholders replace the matches before the model sees the prompt.'
    };
  }

  if (flagged) {
    return {
      color: 'orange' as const,
      title: 'Sent Unchanged',
      body: `${plural(flagged, 'match is', 'matches are')} flagged on the request log.`
    };
  }

  if (!checksOn) {
    return {
      color: 'gray' as const,
      title: 'No Checks Turned On',
      body: 'Nothing is checked, so the prompt is sent to the model as written.'
    };
  }

  return {
    color: 'green' as const,
    title: 'No Matches',
    body: 'The prompt is sent to the model as written.'
  };
};

export let GuardrailTester = ({
  instanceId,
  policy
}: {
  instanceId: string;
  policy: GuardrailPolicyBody | null;
}) => {
  let test = useTestAiGatewayGuardrails();
  let [text, setText] = useState(sampleText);
  let [result, setResult] = useState<{ text: string; output: TestResult } | null>(null);
  let backdrop = useRef<HTMLDivElement>(null);
  let requestId = useRef(0);

  let request = useDebounced(JSON.stringify({ text, policy: policy ?? {} }), 400);

  useEffect(() => {
    let input = JSON.parse(request) as { text: string; policy: GuardrailPolicyBody };
    if (!input.text.trim()) {
      setResult(null);
      return;
    }

    let id = ++requestId.current;
    void test
      .mutate({ instanceId, text: input.text, policy: input.policy })
      .then(([output]) => {
        if (output && id == requestId.current) setResult({ text: input.text, output });
      });
  }, [request, instanceId]);

  let current = result && result.text == text ? result.output : null;
  let verdict = result ? getVerdict(result.output, !!policy) : null;
  let segments = current ? getHighlightSegments(text, current.matches) : null;

  return (
    <>
      <Content>
        <Section>
          <SectionHeader>
            <PromptLabel htmlFor="guardrail-test-prompt">Prompt</PromptLabel>
            {test.isLoading && <Spinner size={12} />}
          </SectionHeader>
          <PromptField>
            <Backdrop ref={backdrop} aria-hidden>
              {segments
                ? segments.map((segment, index) =>
                    segment.kind == 'text' ? (
                      <React.Fragment key={index}>{segment.text}</React.Fragment>
                    ) : (
                      <Mark key={index} $action={segment.match.action}>
                        {segment.text}
                      </Mark>
                    )
                  )
                : text}
              {'\n'}
            </Backdrop>
            <PromptInput
              id="guardrail-test-prompt"
              value={text}
              maxLength={maxTestLength}
              spellCheck={false}
              onChange={event => setText(event.target.value)}
              onScroll={event => {
                if (backdrop.current)
                  backdrop.current.scrollTop = event.currentTarget.scrollTop;
              }}
            />
          </PromptField>
        </Section>

        <test.RenderError />

        {result && verdict && (
          <>
            <Callout color={verdict.color}>
              <Text size="2" weight="strong">
                {verdict.title}
              </Text>
              <Text size="2">{verdict.body}</Text>
            </Callout>

            {result.output.truncated && (
              <Callout color="gray" size="1">
                Only the first part of the prompt was checked.
              </Callout>
            )}

            {result.output.matches.length > 0 && (
              <MatchList>
                {result.output.matches.map((match, index) => (
                  <MatchRow key={index}>
                    <MatchText>
                      <Text size="2" weight="medium">
                        {matchLabel(match)}
                      </Text>
                      <Excerpt>{result.text.slice(match.start, match.end)}</Excerpt>
                    </MatchText>
                    <Badge color={guardrailActionColors[match.action]} size="1">
                      {guardrailActionLabels[match.action]}
                    </Badge>
                  </MatchRow>
                ))}
              </MatchList>
            )}

            <Section>
              <Text size="2" weight="medium">
                Model Receives
              </Text>
              <Receives $blocked={result.output.blocked}>
                {result.output.blocked
                  ? 'Nothing. The request is rejected.'
                  : result.output.redactedText}
              </Receives>
            </Section>
          </>
        )}
      </Content>
    </>
  );
};

export let GuardrailTesterButton = ({
  instanceId,
  policy,
  description
}: {
  instanceId: string;
  policy: GuardrailPolicyBody | null;
  description: string;
}) => {
  let [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        size="2"
        variant="outline"
        iconLeft={<RiFlaskLine />}
        onClick={() => setOpen(true)}
      >
        Try Policy
      </Button>

      <Panel.Wrapper isOpen={open} onOpenChange={setOpen} width={640}>
        <Panel.Header>
          <Panel.Title>Try Policy</Panel.Title>
          <Panel.Description>{description}</Panel.Description>
        </Panel.Header>

        <Panel.Content>
          <GuardrailTester instanceId={instanceId} policy={policy} />
        </Panel.Content>
      </Panel.Wrapper>
    </>
  );
};
