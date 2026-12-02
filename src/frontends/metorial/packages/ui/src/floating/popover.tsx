import { Popover } from '@base-ui/react/popover';
import React, { useMemo, useRef, useState } from 'react';
import { styled } from 'styled-components';
import { DialogProvider, useDialogContext, useIsInDialog, useZindex } from '../dialog/state';
import { theme } from '../theme';
import { floatingPopupSurface } from './tokens';

export type FloatingPopoverProps = {
  trigger: React.ReactElement<Record<string, unknown>>;
  children: React.ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  sideOffset?: number;
  width?: number | string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
};

let Positioner = styled(Popover.Positioner)`
  outline: none;
  pointer-events: auto;
`;

let Popup = styled(Popover.Popup)<{ $width: string }>`
  ${floatingPopupSurface};
  width: ${({ $width }) => $width};
  max-width: calc(100vw - 24px);
  max-height: min(var(--available-height), 720px);
  overflow-y: auto;
  box-sizing: border-box;
`;

let Head = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 14px 14px 10px;
`;

let Title = styled(Popover.Title)`
  margin: 0;
  font-size: 14px;
  font-weight: 600;
`;

let Description = styled(Popover.Description)`
  margin: 0;
  color: ${theme.colors.gray650};
  font-size: 12.5px;
`;

export let FloatingPopoverBody = styled.div`
  padding: 0 14px 14px;
`;

export let FloatingPopoverFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 14px;
  border-top: 1px solid ${theme.colors.gray300};
`;

export let FloatingPopover = ({
  trigger,
  children,
  side = 'bottom',
  align = 'start',
  sideOffset = 8,
  width = 320,
  open,
  onOpenChange,
  title,
  description
}: FloatingPopoverProps) => {
  let isInDialog = useIsInDialog();
  let parentDialog = useDialogContext();
  let popupRef = useRef<HTMLElement | null>(null);
  let nestedDialog = useMemo(
    () => ({
      isOpen: true,
      onOpenChange: parentDialog?.onOpenChange ?? (() => {}),
      contentRef: popupRef
    }),
    [parentDialog?.onOpenChange]
  );
  let [internalOpen, setInternalOpen] = useState(false);
  let zIndex = useZindex(open ?? internalOpen);

  return (
    <Popover.Root
      open={open}
      onOpenChange={value => {
        setInternalOpen(value);
        onOpenChange?.(value);
      }}
    >
      <Popover.Trigger render={trigger} />

      <Popover.Portal>
        <Positioner
          side={side}
          align={align}
          sideOffset={sideOffset}
          collisionPadding={12}
          style={{ zIndex }}
        >
          <Popup
            ref={popupRef as React.Ref<HTMLDivElement>}
            $width={typeof width == 'number' ? `${width}px` : width}
            data-metorial-menu-content={isInDialog ? '' : undefined}
          >
            {(title || description) && (
              <Head>
                {title && <Title>{title}</Title>}
                {description && <Description>{description}</Description>}
              </Head>
            )}

            <DialogProvider value={nestedDialog}>{children}</DialogProvider>
          </Popup>
        </Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
};

export let FloatingPopoverClose = Popover.Close;
