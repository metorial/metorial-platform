import { CodeEditor } from '@metorial/code-editor';
import { useAiGatewayModelOfferings } from '@metorial/state';
import {
  Button,
  Callout,
  Combobox,
  Dialog,
  Error as ErrorText,
  NumberInput,
  OptionToggle,
  showModal,
  Spacer,
  Text,
  theme
} from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import { RiAddLine, RiCodeLine, RiDeleteBinLine } from '@remixicon/react';
import React, { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import { useGatewayAccess } from '../common/access';
import { formatPricePerMillion } from '../common/format';
import { metorialProviderSlug, type GatewayOffering } from '../catalog/model';
import { getEffectiveTextRates } from '../catalog/pricing';
import {
  emptyModelPrice,
  getPricingDraftErrors,
  maxMultiplier,
  getTakenModels,
  parsePricingOverrideJson,
  toPricingDraft,
  toPricingOverrideBody,
  type ModelPriceDraft,
  type PricingDraft,
  type PricingMode
} from './pricingOverride';
import { useCurrentConnection, type ConnectionDetail } from './shared';

let usd = 'USD / 1M';

let modeItems: { id: PricingMode; label: string }[] = [
  { id: 'list', label: 'List Price' },
  { id: 'multiplier', label: 'Multiplier' },
  { id: 'models', label: 'Per Model' }
];

let Rows = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

let Row = styled.div`
  display: grid;
  grid-template-columns: minmax(200px, 2fr) repeat(3, minmax(110px, 1fr)) auto;
  gap: 10px;
  align-items: end;
  padding: 12px;
  border: 1px solid ${theme.colors.gray300};
  border-radius: 8px;

  @media (max-width: 900px) {
    grid-template-columns: 1fr 1fr;
  }
`;

let Footer = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
`;

let Actions = styled.div`
  display: flex;
  gap: 8px;
`;

let Narrow = styled.div`
  max-width: 260px;
`;

let MultiplierExample = ({
  offerings,
  multiplier
}: {
  offerings: GatewayOffering[];
  multiplier: number | null;
}) => {
  let example = offerings.find(offering => offering.pricing?.text?.input != null);
  if (!example || multiplier === null) return null;

  let rates = getEffectiveTextRates(example.pricing, { multiplier, models: [] }, null);

  return (
    <Text size="1" color="gray600">
      For example, {example.displayName ?? example.vendorModelId} input would be reported at{' '}
      {formatPricePerMillion(rates.input, { withUnit: true })} instead of{' '}
      {formatPricePerMillion(example.pricing?.text?.input, { withUnit: true })}.
    </Text>
  );
};

let ModelPriceRow = ({
  row,
  items,
  canWrite,
  onChange,
  onRemove
}: {
  row: ModelPriceDraft;
  items: { id: string; label: string; description?: string }[];
  canWrite: boolean;
  onChange: (row: ModelPriceDraft) => void;
  onRemove: () => void;
}) => (
  <Row>
    <Combobox
      label="Model"
      placeholder="Choose a model"
      items={items}
      value={row.model}
      valueLabel={row.model ?? undefined}
      disabled={!canWrite}
      onChange={value => onChange({ ...row, model: value })}
    />
    <NumberInput
      label="Input"
      unit={usd}
      min={0}
      step={0.01}
      value={row.input}
      readOnly={!canWrite}
      onChange={input => onChange({ ...row, input })}
    />
    <NumberInput
      label="Cached Input"
      unit={usd}
      min={0}
      step={0.01}
      value={row.cacheRead}
      readOnly={!canWrite}
      onChange={cacheRead => onChange({ ...row, cacheRead })}
    />
    <NumberInput
      label="Output"
      unit={usd}
      min={0}
      step={0.01}
      value={row.output}
      readOnly={!canWrite}
      onChange={output => onChange({ ...row, output })}
    />
    {canWrite ? (
      <Button
        size="2"
        variant="ghost"
        iconLeft={<RiDeleteBinLine />}
        aria-label="Remove Model Price"
        onClick={onRemove}
      >
        Remove
      </Button>
    ) : (
      <span />
    )}
  </Row>
);

let AdvancedDialog = ({
  draft,
  close,
  onApply
}: {
  draft: PricingDraft;
  close: () => void;
  onApply: (draft: PricingDraft) => void;
}) => {
  let [value, setValue] = useState(() =>
    JSON.stringify(toPricingOverrideBody(draft), null, 2)
  );
  let [error, setError] = useState<string | null>(null);

  return (
    <>
      <Dialog.Title>Edit Pricing as JSON</Dialog.Title>
      <Dialog.Description>
        The full override in API form, including image, audio and context tier rates. Use{' '}
        <code>null</code> for list price.
      </Dialog.Description>

      <CodeEditor
        label="Pricing Override"
        lang="json"
        height="360px"
        value={value}
        onChange={setValue}
      />
      {error && <ErrorText size={12}>{error}</ErrorText>}

      <Spacer size={16} />

      <Dialog.Actions>
        <Button size="2" variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button
          size="2"
          onClick={() => {
            let parsed = parsePricingOverrideJson(value);
            if ('error' in parsed) return setError(parsed.error);

            onApply(toPricingDraft(parsed.override));
            close();
          }}
        >
          Apply
        </Button>
      </Dialog.Actions>
    </>
  );
};

let showAdvancedDialog = (draft: PricingDraft, onApply: (draft: PricingDraft) => void) =>
  showModal(({ dialogProps, close }) => (
    <Dialog.Wrapper {...dialogProps} variant="padded" width={680}>
      <AdvancedDialog draft={draft} close={close} onApply={onApply} />
    </Dialog.Wrapper>
  ));

export let ConnectionPricingEditor = ({ connection }: { connection: ConnectionDetail }) => {
  let access = useGatewayAccess();
  let update = useCurrentConnection().connection.useUpdateMutator();
  let offerings = useAiGatewayModelOfferings(access.instanceId, {
    provider: connection.provider.slug
  });

  let savedKey = JSON.stringify(connection.pricingOverride);
  let [draft, setDraft] = useState(() => toPricingDraft(connection.pricingOverride));
  let [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    setDraft(toPricingDraft(connection.pricingOverride));
    setShowErrors(false);
  }, [savedKey]);

  let offeringItems = useMemo(() => {
    let seen = new Set<string>();
    let items: { id: string; label: string; description?: string }[] = [];

    for (let offering of offerings.data?.items ?? []) {
      let slug = offering.model?.slug;
      if (!slug || seen.has(slug) || offering.provider.slug == metorialProviderSlug) continue;
      seen.add(slug);
      items.push({ id: slug, label: offering.displayName ?? slug, description: slug });
    }

    return items;
  }, [offerings.data]);

  let errors = getPricingDraftErrors(draft);
  let canWrite = access.canWrite;

  let updateRow = (key: string, row: ModelPriceDraft) =>
    setDraft(current => ({
      ...current,
      rows: current.rows.map(item => (item.key == key ? row : item))
    }));

  let save = async () => {
    if (errors.length) return setShowErrors(true);
    await update.mutate({ pricingOverride: toPricingOverrideBody(draft) });
  };

  return (
    <Box
      title="Pricing"
      description="Make reported costs match what this account actually pays. Affects cost reporting and spend limits, not what the provider charges."
      rightActions={
        <Button
          size="1"
          variant="outline"
          iconLeft={<RiCodeLine />}
          onClick={() => showAdvancedDialog(draft, next => setDraft(next))}
          disabled={!canWrite}
        >
          Advanced
        </Button>
      }
    >
      <OptionToggle
        ariaLabel="Pricing mode"
        items={modeItems}
        value={draft.mode}
        disabled={!canWrite}
        onChange={mode =>
          setDraft(current => ({
            ...current,
            mode: mode as PricingMode,
            multiplier: mode == 'multiplier' ? (current.multiplier ?? 1) : current.multiplier,
            rows: mode == 'models' && !current.rows.length ? [emptyModelPrice()] : current.rows
          }))
        }
      />

      <Spacer size={16} />

      {draft.mode == 'list' && (
        <Text size="2" color="gray700">
          Costs are reported at the catalog’s list prices for {connection.provider.name}.
        </Text>
      )}

      {draft.mode == 'multiplier' && (
        <>
          <Narrow>
            <NumberInput
              label="Multiplier"
              description="Applied to every list price, e.g. 0.85 for a 15% discount."
              unit="×"
              min={0}
              max={maxMultiplier}
              step={0.01}
              value={draft.multiplier}
              readOnly={!canWrite}
              onChange={multiplier => setDraft(current => ({ ...current, multiplier }))}
            />
          </Narrow>
          <Spacer size={10} />
          <MultiplierExample
            offerings={offerings.data?.items ?? []}
            multiplier={draft.multiplier}
          />
        </>
      )}

      {draft.mode == 'models' && (
        <>
          <Rows>
            {draft.rows.map(row => (
              <ModelPriceRow
                key={row.key}
                row={row}
                items={offeringItems.filter(
                  item => !getTakenModels(draft.rows, row.key).has(item.id)
                )}
                canWrite={canWrite}
                onChange={next => updateRow(row.key, next)}
                onRemove={() =>
                  setDraft(current => ({
                    ...current,
                    rows: current.rows.filter(item => item.key != row.key)
                  }))
                }
              />
            ))}
          </Rows>

          {canWrite && (
            <>
              <Spacer size={10} />
              <Button
                size="1"
                variant="outline"
                iconLeft={<RiAddLine />}
                onClick={() =>
                  setDraft(current => ({
                    ...current,
                    rows: [...current.rows, emptyModelPrice()]
                  }))
                }
              >
                Add Model Price
              </Button>
            </>
          )}

          <Spacer size={16} />

          <Narrow>
            <NumberInput
              label="Other Models"
              description="Optional multiplier for models without their own price."
              unit="×"
              min={0}
              max={maxMultiplier}
              step={0.01}
              placeholder="List price"
              value={draft.othersMultiplier}
              readOnly={!canWrite}
              onChange={othersMultiplier =>
                setDraft(current => ({ ...current, othersMultiplier }))
              }
            />
          </Narrow>
        </>
      )}

      {showErrors && errors.length > 0 && (
        <>
          <Spacer size={16} />
          <Callout color="red">{errors.join(' ')}</Callout>
        </>
      )}

      {canWrite && (
        <>
          <Spacer size={16} />
          <Footer>
            <Text size="1" color="gray600">
              Prices are in USD per million tokens.
            </Text>
            <Actions>
              <Button
                size="2"
                variant="outline"
                onClick={() => setDraft(toPricingDraft(connection.pricingOverride))}
              >
                Reset
              </Button>
              <Button
                size="2"
                loading={update.isLoading}
                success={update.isSuccess}
                onClick={save}
              >
                Save Pricing
              </Button>
            </Actions>
          </Footer>
          <update.RenderError />
        </>
      )}
    </Box>
  );
};
