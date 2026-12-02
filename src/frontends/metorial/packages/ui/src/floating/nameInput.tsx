import React, { useEffect, useRef, useState } from 'react';
import { styled } from 'styled-components';
import { theme } from '../theme';

let Input = styled.input<{ $maxWidth: number }>`
  min-width: 48px;
  max-width: ${({ $maxWidth }) => $maxWidth}px;
  height: 32px;
  padding: 0 8px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: ${theme.colors.foreground};
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 600;
  text-overflow: ellipsis;
  cursor: text;
  box-sizing: border-box;

  &:hover:not(:disabled) {
    background: ${theme.colors.gray250};
  }

  &:focus {
    outline: none;
    background: ${theme.colors.gray250};
    box-shadow: inset 0 0 0 1.5px ${theme.colors.foreground};
  }

  &:disabled {
    color: ${theme.colors.foreground};
    cursor: default;
  }
`;

export type NavNameInputProps = {
  name: string;
  label: string;
  maxWidth?: number;
  readOnly?: boolean;
  onNameChange?: (name: string) => Promise<void>;
};

export let NavNameInput = ({
  name,
  label,
  maxWidth = 220,
  readOnly,
  onNameChange
}: NavNameInputProps) => {
  let [draft, setDraft] = useState(name);
  let [saving, setSaving] = useState(false);
  let inputRef = useRef<HTMLInputElement>(null);
  let canEdit = !readOnly && !!onNameChange;

  useEffect(() => {
    if (document.activeElement != inputRef.current) setDraft(name);
  }, [name]);

  let save = async () => {
    let next = draft.trim();
    if (!next) return setDraft(name);
    if (next == name || !onNameChange || saving) return;

    setSaving(true);
    try {
      await onNameChange(next);
    } catch {
      setDraft(name);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Input
      ref={inputRef}
      $maxWidth={maxWidth}
      aria-label={label}
      disabled={!canEdit || saving}
      size={Math.max(draft.length, 4)}
      title={name}
      value={draft}
      onBlur={() => void save()}
      onChange={event => setDraft(event.currentTarget.value)}
      onKeyDown={event => {
        if (event.key == 'Enter') event.currentTarget.blur();
        if (event.key == 'Escape') {
          setDraft(name);
          requestAnimationFrame(() => inputRef.current?.blur());
        }
      }}
    />
  );
};
