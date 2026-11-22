import { useMetorialAssistantEnabled } from '@metorial/state';
import { theme } from '@metorial/ui';
import { RiArrowUpLine } from '@remixicon/react';
import { useRef, useState } from 'react';
import TextareaAutosize from 'react-textarea-autosize';
import styled from 'styled-components';
import { AgentOrb } from './agentOrb';
import { useAgentPreferences } from './preferences';
import type { AssistantSuggestion } from './types';

let Root = styled.section`
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  min-width: 0;
`;

let Card = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  border: 1px solid ${theme.colors.gray350};
  border-radius: 14px;
  background: ${theme.colors.background};
  box-shadow:
    0 1px 2px rgb(0 0 0 / 4%),
    0 4px 16px rgb(0 0 0 / 4%);
  transition:
    border-color 0.12s,
    box-shadow 0.12s;

  &:focus-within {
    border-color: ${theme.colors.gray500};
    box-shadow:
      0 1px 2px rgb(0 0 0 / 4%),
      0 6px 20px rgb(0 0 0 / 7%);
  }
`;

let Input = styled(TextareaAutosize)`
  width: 100%;
  box-sizing: border-box;
  resize: none;
  border: none;
  outline: none;
  background: transparent;
  color: ${theme.colors.foreground};
  font: inherit;
  font-size: 14px;
  line-height: 1.5;
  padding: 12px 14px 4px;

  &::placeholder {
    color: ${theme.colors.gray600};
  }
`;

let Footer = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px 8px 12px;
  min-width: 0;
`;

let Hint = styled.span`
  flex: 1;
  min-width: 0;
  color: ${theme.colors.gray600};
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

let SendButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 8px;
  background: ${theme.colors.foreground};
  color: ${theme.colors.background};
  cursor: pointer;
  transition:
    background 0.12s,
    opacity 0.12s;

  &:disabled {
    background: ${theme.colors.gray300};
    color: ${theme.colors.gray600};
    cursor: not-allowed;
  }
`;

let Suggestions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;

  button {
    height: 28px;
    padding: 0 11px;
    border: 1px solid ${theme.colors.gray350};
    border-radius: 8px;
    background: ${theme.colors.background};
    font: inherit;
    font-size: 12.5px;
    color: ${theme.colors.gray750};
    cursor: pointer;
    transition:
      background 0.12s,
      transform 0.12s;
  }

  button:hover:not(:disabled) {
    background: ${theme.colors.gray200};
    transform: translateY(-1px);
  }

  button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

let ErrorText = styled.div`
  color: ${theme.colors.red800};
  font-size: 13px;
`;

let SkillStartInputInner = (p: {
  placeholder: string;
  suggestions?: AssistantSuggestion[];
  disabled?: boolean;
  onSubmit: (text: string) => Promise<void>;
}) => {
  let preferences = useAgentPreferences();
  let inputRef = useRef<HTMLTextAreaElement | null>(null);
  let [value, setValue] = useState('');
  let [isSubmitting, setIsSubmitting] = useState(false);
  let [error, setError] = useState<string | null>(null);

  let canSubmit = !!value.trim() && !isSubmitting && !p.disabled;

  let submit = async () => {
    let text = value.trim();
    if (!text || isSubmitting) return;

    setIsSubmitting(true);
    setError(null);

    try {
      await p.onSubmit(text);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to create the skill.');
      setIsSubmitting(false);
    }
  };

  let selectSuggestion = (suggestion: AssistantSuggestion) => {
    setValue(suggestion.prompt);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <Root>
      <Card>
        <Input
          ref={inputRef}
          value={value}
          disabled={p.disabled || isSubmitting}
          minRows={2}
          maxRows={10}
          placeholder={p.placeholder}
          aria-label={p.placeholder}
          onChange={event => setValue(event.currentTarget.value)}
          onKeyDown={event => {
            if (event.key == 'Enter' && !event.shiftKey) {
              event.preventDefault();
              if (canSubmit) void submit();
            }
          }}
        />

        <Footer>
          <AgentOrb
            size={16}
            state={isSubmitting ? 'working' : 'idle'}
            variant={preferences.orbVariant}
            assistantSlug="skills"
          />
          <Hint>Enter to create · Shift + Enter for a new line</Hint>
          <SendButton
            type="button"
            disabled={!canSubmit}
            onClick={() => void submit()}
            aria-label="Create Skill"
            title="Create Skill"
          >
            <RiArrowUpLine size={16} />
          </SendButton>
        </Footer>
      </Card>

      {!!p.suggestions?.length && (
        <Suggestions>
          {p.suggestions.map(suggestion => (
            <button
              key={suggestion.id}
              type="button"
              disabled={p.disabled || isSubmitting}
              onClick={() => selectSuggestion(suggestion)}
            >
              {suggestion.label}
            </button>
          ))}
        </Suggestions>
      )}

      {error && <ErrorText>{error}</ErrorText>}
    </Root>
  );
};

export let SkillStartInput = (p: Parameters<typeof SkillStartInputInner>[0]) => {
  let enabled = useMetorialAssistantEnabled();
  if (!enabled) return null;

  return <SkillStartInputInner {...p} />;
};
