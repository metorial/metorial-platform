import { Alert, Button, showModal, Text, theme } from '@metorial/ui';
import React, { useEffect } from 'react';
import { useBlocker } from 'react-router-dom';
import styled from 'styled-components';

let Bar = styled.div`
  position: sticky;
  bottom: 16px;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 20px;
  padding: 10px 12px 10px 16px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 12px;
  background: ${theme.colors.background};
  box-shadow: ${theme.shadows.large};
`;

let Actions = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

export let useUnsavedChangesGuard = (dirty: boolean) => {
  let blocker = useBlocker(
    tx => dirty && tx.currentLocation.pathname != tx.nextLocation.pathname
  );

  useEffect(() => {
    if (blocker.state != 'blocked') return;

    let proceeded = false;

    showModal(
      ({ dialogProps }) => (
        <Alert.Wrapper {...dialogProps}>
          <Alert.Title>Discard Unsaved Changes</Alert.Title>
          <Alert.Description>
            You have changes on this page that are not saved yet. Leave without saving?
          </Alert.Description>

          <Alert.Actions>
            <Alert.Action type="cancel">
              <Button type="button" variant="soft">
                Keep Editing
              </Button>
            </Alert.Action>
            <Alert.Action type="action">
              <Button
                type="button"
                variant="solid"
                onClick={() => {
                  proceeded = true;
                  blocker.proceed();
                }}
              >
                Discard Changes
              </Button>
            </Alert.Action>
          </Alert.Actions>
        </Alert.Wrapper>
      ),
      {
        onClose: () => {
          if (!proceeded) blocker.reset();
        }
      }
    );
  }, [blocker.state]);

  useEffect(() => {
    if (!dirty) return;

    let handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty]);
};

export let UnsavedChangesBar = ({
  dirty,
  canSave = true,
  saving,
  saved,
  onDiscard,
  onSave,
  message = 'You have unsaved changes',
  error
}: {
  dirty: boolean;
  canSave?: boolean;
  saving?: boolean;
  saved?: boolean;
  onDiscard: () => void;
  onSave: () => void;
  message?: React.ReactNode;
  error?: React.ReactNode;
}) => {
  useUnsavedChangesGuard(dirty);

  if (!dirty && !saving) return null;

  return (
    <Bar role="region" aria-label="Unsaved changes">
      <div>
        <Text size="2" weight="medium">
          {message}
        </Text>
        {error}
      </div>

      <Actions>
        <Button type="button" variant="outline" size="2" disabled={saving} onClick={onDiscard}>
          Discard
        </Button>
        <Button
          type="button"
          size="2"
          disabled={!canSave}
          loading={saving}
          success={saved}
          onClick={onSave}
        >
          Save Changes
        </Button>
      </Actions>
    </Bar>
  );
};
