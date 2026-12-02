import { renderWithLoader } from '@metorial/data-hooks';
import {
  aiGatewayLimitsLoader,
  useCreateAiGatewayLimit,
  useDeleteAiGatewayLimit,
  useUpdateAiGatewayLimit
} from '@metorial/state';
import { Button, confirm, Flex, Text } from '@metorial/ui';
import { RiAddLine } from '@remixicon/react';
import React, { useMemo, useState } from 'react';
import styled from 'styled-components';
import { formatLimit, type GatewayLimit } from '../common/format';
import { LimitUsageBar } from '../common/limitUsageBar';
import {
  createLimitDraft,
  getLimitDraftError,
  isLimitDraftChanged,
  LimitCard,
  type LimitDraft,
  LimitEmpty,
  LimitFields,
  LimitFooter,
  LimitList,
  limitToDraft,
  maxLimitsPerOwner,
  toLimitCreateBody,
  toLimitUpdateBody
} from '../common/limitsEditor';

export type LimitOwner =
  | { scope: 'instance' }
  | { scope: 'token'; tokenId: string }
  | { scope: 'consumer'; consumerId: string };

let Actions = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

let hasAmount = (draft: LimitDraft): draft is LimitDraft & { amount: number } =>
  !getLimitDraftError(draft);

let ownerKey = (owner: LimitOwner) =>
  owner.scope == 'token'
    ? `token:${owner.tokenId}`
    : owner.scope == 'consumer'
      ? `consumer:${owner.consumerId}`
      : 'instance';

let SavedLimitRow = ({
  instanceId,
  limit,
  canWrite,
  extraActions
}: {
  instanceId: string;
  limit: GatewayLimit;
  canWrite: boolean;
  extraActions?: React.ReactNode;
}) => {
  let update = useUpdateAiGatewayLimit();
  let remove = useDeleteAiGatewayLimit();
  let saved = limitToDraft(limit);
  let [draft, setDraft] = useState<LimitDraft>(saved);

  let changed = isLimitDraftChanged(draft, limit);
  let error = getLimitDraftError(draft);

  let onDelete = () =>
    confirm({
      title: 'Delete Limit',
      description:
        limit.alertCount > 0
          ? `Deleting the ${formatLimit(limit)} limit also deletes its ${limit.alertCount == 1 ? 'alert' : `${limit.alertCount} alerts`}.`
          : `Requests are no longer capped by the ${formatLimit(limit)} limit.`,
      confirmText: 'Delete Limit',
      onConfirm: () => remove.mutate({ instanceId, limitId: limit.id })
    });

  return (
    <LimitCard>
      <LimitFields
        draft={draft}
        lockMetric
        disabled={!canWrite}
        error={changed ? error : null}
        onChange={patch => setDraft(current => ({ ...current, ...patch }))}
      />

      <LimitUsageBar limit={limit} showPercent />

      {canWrite && (
        <Actions>
          <Flex gap={8}>{extraActions}</Flex>

          <Flex gap={8}>
            {changed && (
              <Button
                size="1"
                variant="outline"
                disabled={update.isLoading}
                onClick={() => setDraft(saved)}
              >
                Discard
              </Button>
            )}
            {changed && (
              <Button
                size="1"
                disabled={!hasAmount(draft)}
                loading={update.isLoading}
                onClick={() =>
                  hasAmount(draft) &&
                  update.mutate({
                    instanceId,
                    limitId: limit.id,
                    ...toLimitUpdateBody(draft)
                  })
                }
              >
                Save
              </Button>
            )}
            <Button
              size="1"
              variant="outline"
              color="red"
              loading={remove.isLoading}
              onClick={onDelete}
            >
              Delete
            </Button>
          </Flex>
        </Actions>
      )}

      <update.RenderError />
      <remove.RenderError />
    </LimitCard>
  );
};

let NewLimitRow = ({
  instanceId,
  owner,
  onDone
}: {
  instanceId: string;
  owner: LimitOwner;
  onDone: () => void;
}) => {
  let create = useCreateAiGatewayLimit();
  let [draft, setDraft] = useState<LimitDraft>(() => createLimitDraft());

  let submit = async () => {
    if (!hasAmount(draft)) return;

    let [res] = await create.mutate({
      instanceId,
      ...owner,
      ...toLimitCreateBody(draft)
    });
    if (res) onDone();
  };

  return (
    <LimitCard>
      <LimitFields
        draft={draft}
        disabled={create.isLoading}
        error={draft.amount === null ? null : getLimitDraftError(draft)}
        onChange={patch => setDraft(current => ({ ...current, ...patch }))}
      />

      <Actions>
        <span />
        <Flex gap={8}>
          <Button size="1" variant="outline" disabled={create.isLoading} onClick={onDone}>
            Cancel
          </Button>
          <Button
            size="1"
            disabled={!hasAmount(draft)}
            loading={create.isLoading}
            onClick={submit}
          >
            Add Limit
          </Button>
        </Flex>
      </Actions>

      <create.RenderError />
    </LimitCard>
  );
};

export let useOwnerLimits = (instanceId: string, owner: LimitOwner) => {
  let query = useMemo(
    () => ({
      instanceId,
      scope: owner.scope,
      tokenId: owner.scope == 'token' ? owner.tokenId : undefined,
      consumerId: owner.scope == 'consumer' ? owner.consumerId : undefined,
      limit: 100,
      order: 'asc' as const
    }),
    [instanceId, ownerKey(owner)]
  );

  return aiGatewayLimitsLoader.use(query);
};

export let LimitRecords = ({
  instanceId,
  owner,
  canWrite,
  emptyMessage = 'No limits configured.',
  rowActions
}: {
  instanceId: string;
  owner: LimitOwner;
  canWrite: boolean;
  emptyMessage?: string;
  rowActions?: (limit: GatewayLimit) => React.ReactNode;
}) => {
  let [adding, setAdding] = useState(false);

  let limits = useOwnerLimits(instanceId, owner);

  return renderWithLoader({ limits })(({ limits }) => {
    let items = limits.data.items;

    return (
      <div>
        <LimitList>
          {items.length == 0 && !adding && (
            <LimitEmpty>
              <Text size="2" color="gray600">
                {emptyMessage}
              </Text>
            </LimitEmpty>
          )}

          {items.map(limit => (
            <SavedLimitRow
              key={`${limit.id}:${String(limit.updatedAt)}`}
              instanceId={instanceId}
              limit={limit}
              canWrite={canWrite}
              extraActions={rowActions?.(limit)}
            />
          ))}

          {adding && (
            <NewLimitRow
              instanceId={instanceId}
              owner={owner}
              onDone={() => setAdding(false)}
            />
          )}
        </LimitList>

        {canWrite && (
          <LimitFooter>
            <Button
              size="2"
              variant="outline"
              iconLeft={<RiAddLine />}
              disabled={adding || items.length >= maxLimitsPerOwner}
              onClick={() => setAdding(true)}
            >
              Add Limit
            </Button>

            <Text size="1" color="gray600">
              {items.length} of {maxLimitsPerOwner}
            </Text>
          </LimitFooter>
        )}
      </div>
    );
  });
};
