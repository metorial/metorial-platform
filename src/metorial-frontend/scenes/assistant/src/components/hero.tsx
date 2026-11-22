import { theme } from '@metorial/ui';
import React from 'react';
import styled from 'styled-components';
import { AgentOrb, type AgentOrbVariant } from './agentOrb';
import { enterAnimation } from './primitives';
import type { AssistantSuggestion } from './types';

let HeroRoot = styled.div`
  min-height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 48px 0 24px;
  gap: 10px;
  ${enterAnimation}

  h1 {
    font-size: 22px;
    font-weight: 600;
    margin: 8px 0 0;
    letter-spacing: -0.01em;
  }

  p {
    margin: 0;
    color: ${theme.colors.gray650};
  }
`;

let Suggestions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
  margin-top: 14px;

  button {
    height: 30px;
    padding: 0 12px;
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
    cursor: default;
  }
`;

export let AssistantHero = (p: {
  title?: string;
  description?: string;
  agentName: string;
  agentSlug: string;
  orbVariant: AgentOrbVariant;
  suggestions?: AssistantSuggestion[];
  disabled?: boolean;
  onSelectSuggestion?: (suggestion: AssistantSuggestion) => void;
}) => (
  <HeroRoot>
    <AgentOrb size={64} state="idle" variant={p.orbVariant} assistantSlug={p.agentSlug} />
    <h1>{p.title ?? 'How can I help?'}</h1>
    <p>{p.description ?? `Ask ${p.agentName} about any resource in Metorial.`}</p>
    {!!p.suggestions?.length && p.onSelectSuggestion && (
      <Suggestions>
        {p.suggestions.map(suggestion => (
          <button
            key={suggestion.id}
            type="button"
            disabled={p.disabled}
            onClick={() => p.onSelectSuggestion?.(suggestion)}
          >
            {suggestion.label}
          </button>
        ))}
      </Suggestions>
    )}
  </HeroRoot>
);
