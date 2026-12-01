import { useState, type ReactNode } from 'react';
import { Alert, Button, Input, Spacer, confirm, showModal } from '@metorial/ui';
import { Box } from '@metorial/ui-product';

let TypeToConfirmDialog = (p: {
  dialogProps: { isOpen: boolean; onOpenChange: (isOpen: boolean) => void };
  title: string;
  description: ReactNode;
  confirmText: string;
  confirmPhrase: string;
  onConfirm: () => Promise<void>;
}) => {
  let [typed, setTyped] = useState('');

  return (
    <Alert.Wrapper {...p.dialogProps}>
      <Alert.Title>{p.title}</Alert.Title>

      <Alert.Description>{p.description}</Alert.Description>

      <div style={{ padding: '15px 20px 0 20px' }}>
        <Input
          label={`Type "${p.confirmPhrase}" to confirm`}
          value={typed}
          onChange={(e: { target: { value: string } }) => setTyped(e.target.value)}
        />
      </div>

      <Alert.Actions>
        <Alert.Action type="cancel">
          <Button type="button" variant="soft">
            Cancel
          </Button>
        </Alert.Action>
        <Alert.Action type="action">
          <Button
            type="button"
            variant="solid"
            color="red"
            disabled={typed.trim() != p.confirmPhrase}
            onClick={p.onConfirm}
          >
            {p.confirmText}
          </Button>
        </Alert.Action>
      </Alert.Actions>
    </Alert.Wrapper>
  );
};

export let confirmDeleteResource = (p: {
  title: string;
  description: ReactNode;
  confirmText: string;
  confirmPhrase: string;
  onConfirm: () => Promise<void>;
}) => showModal(({ dialogProps }) => <TypeToConfirmDialog dialogProps={dialogProps} {...p} />);

export let DeleteResourceDangerZone = (p: {
  description: string;
  buttonLabel: string;
  confirmTitle: string;
  confirmDescription: string;
  onDelete: () => Promise<void>;
  loading?: boolean;
  success?: boolean;
  disabled?: boolean;
  confirmText?: string;
  confirmPhrase?: string;
  children?: ReactNode;
}) => {
  return (
    <Box title="Danger Zone" description={p.description}>
      {p.children ? (
        <>
          {p.children}
          <Spacer size={15} />
        </>
      ) : null}

      <Button
        size="2"
        color="red"
        loading={p.loading}
        success={p.success}
        disabled={p.disabled}
        onClick={() => {
          let confirmPhrase = p.confirmPhrase;

          if (!confirmPhrase) {
            return confirm({
              title: p.confirmTitle,
              description: p.confirmDescription,
              confirmText: p.confirmText ?? 'Delete',
              onConfirm: p.onDelete
            });
          }

          confirmDeleteResource({
            title: p.confirmTitle,
            description: p.confirmDescription,
            confirmText: p.confirmText ?? 'Delete',
            confirmPhrase,
            onConfirm: p.onDelete
          });
        }}
      >
        {p.buttonLabel}
      </Button>
    </Box>
  );
};
