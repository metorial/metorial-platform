import {
  useAiGatewayModelAccessTargets,
  useSetAiGatewayModelAccessRules
} from '@metorial/state';
import {
  Button,
  Checkbox,
  Dialog,
  Flex,
  Input,
  OptionToggle,
  Select,
  showModal,
  Spacer,
  Text,
  theme
} from '@metorial/ui';
import { useDebounced } from '@metorial/use-debounced';
import { RiCloseLine } from '@remixicon/react';
import { useState } from 'react';
import styled from 'styled-components';
import {
  type ModelAccessEffect,
  type ModelAccessOwner,
  type ModelAccessTarget,
  type ModelAccessTargetKind,
  parseTargetList,
  targetKey,
  targetKindLabels,
  targetKindPluralLabels,
  targetKinds
} from './lib';
import { TargetLabel } from './target';

let searchLimit = 50;

let maxBatchSize = 500;

type SelectedTarget = { kind: ModelAccessTargetKind; slug: string; name?: string };

let SearchRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 160px;
  gap: 8px;
`;

let Results = styled.div`
  height: 300px;
  overflow-y: auto;
  border: 1px solid ${theme.colors.gray300};
  border-radius: 8px;
`;

let ResultRow = styled.label<{ $selected: boolean }>`
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  cursor: pointer;
  background: ${p => (p.$selected ? theme.colors.gray100 : 'transparent')};

  & + & {
    border-top: 1px solid ${theme.colors.gray250};
  }

  &:hover {
    background: ${theme.colors.gray100};
  }
`;

let Placeholder = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 20px;
  text-align: center;
`;

let Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 84px;
  overflow-y: auto;
`;

let Chip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 4px 2px 8px;
  border-radius: 6px;
  background: ${theme.colors.gray200};
  font-size: 12px;
  color: ${theme.colors.gray800};

  button {
    display: flex;
    padding: 0;
    border: 0;
    background: none;
    color: ${theme.colors.gray600};
    cursor: pointer;
  }
`;

let kindFilterItems = [
  { id: 'all', label: 'All Kinds' },
  ...targetKinds.map(kind => ({ id: kind, label: targetKindPluralLabels[kind] }))
];

let effectItems = [
  { id: 'block', label: 'Block' },
  { id: 'allow', label: 'Allow' }
];

let modeItems = [
  { id: 'search', label: 'Search Catalog' },
  { id: 'paste', label: 'Paste List' }
];

let describeTarget = (target: ModelAccessTarget) => {
  if (target.kind == 'model') return target.labSlug ?? targetKindLabels.model;

  if (target.modelCount != null) {
    return `${targetKindLabels[target.kind]} · ${target.modelCount} ${target.modelCount == 1 ? 'model' : 'models'}`;
  }

  return targetKindLabels[target.kind];
};

let TargetSearch = ({
  instanceId,
  selected,
  onToggle
}: {
  instanceId: string;
  selected: Map<string, SelectedTarget>;
  onToggle: (target: SelectedTarget) => void;
}) => {
  let [search, setSearch] = useState('');
  let [kind, setKind] = useState<'all' | ModelAccessTargetKind>('all');
  let query = useDebounced(search.trim(), 250);

  let targets = useAiGatewayModelAccessTargets(instanceId, {
    query: query || undefined,
    kind: kind == 'all' ? undefined : kind,
    limit: searchLimit
  });

  let items = targets.data?.items ?? [];

  return (
    <Flex direction="column" gap={8}>
      <SearchRow>
        <Input
          label="Search"
          hideLabel
          size="2"
          autoFocus
          placeholder="Search models, families, labs and providers"
          value={search}
          onChange={event => setSearch(event.target.value)}
        />
        <Select
          label="Kind"
          hideLabel
          size="2"
          items={kindFilterItems}
          value={kind}
          onChange={value => setKind(value as typeof kind)}
        />
      </SearchRow>

      <Results>
        {!items.length ? (
          <Placeholder>
            <Text size="2" color="gray600">
              {targets.isLoading
                ? 'Searching...'
                : query
                  ? `Nothing in the catalog matches "${query}".`
                  : 'The catalog is empty.'}
            </Text>
          </Placeholder>
        ) : (
          items.map(target => {
            let key = targetKey(target);
            let isSelected = selected.has(key);

            return (
              <ResultRow key={key} $selected={isSelected}>
                <Checkbox
                  label={`Select ${target.name}`}
                  hideLabel
                  checked={isSelected}
                  onCheckedChange={() =>
                    onToggle({ kind: target.kind, slug: target.slug, name: target.name })
                  }
                />
                <TargetLabel
                  target={target}
                  name={target.name}
                  detail={describeTarget(target)}
                />
                <Text size="1" color="gray600">
                  {targetKindLabels[target.kind]}
                </Text>
              </ResultRow>
            );
          })
        )}
      </Results>
    </Flex>
  );
};

let AddRulesForm = ({
  instanceId,
  owner,
  defaultEffect,
  close
}: {
  instanceId: string;
  owner: ModelAccessOwner;
  defaultEffect: ModelAccessEffect;
  close: () => void;
}) => {
  let setRules = useSetAiGatewayModelAccessRules();

  let [mode, setMode] = useState<'search' | 'paste'>('search');
  let [effect, setEffect] = useState<ModelAccessEffect>(defaultEffect);
  let [note, setNote] = useState('');
  let [pasted, setPasted] = useState('');
  let [selected, setSelected] = useState(new Map<string, SelectedTarget>());

  let targets: SelectedTarget[] =
    mode == 'search' ? [...selected.values()] : parseTargetList(pasted);
  let tooMany = targets.length > maxBatchSize;

  let toggle = (target: SelectedTarget) =>
    setSelected(current => {
      let next = new Map(current);
      let key = targetKey(target);

      if (next.has(key)) next.delete(key);
      else next.set(key, target);

      return next;
    });

  let submit = async () => {
    let [result] = await setRules.mutate({
      instanceId,
      ...owner,
      rules: targets.map(target => ({
        target: { kind: target.kind, slug: target.slug },
        effect,
        note: note.trim() || null,
        ...(owner.scope == 'ruleset' && effect == 'block' ? { enforced: true } : {})
      }))
    });

    if (result) close();
  };

  let ruleWord = targets.length == 1 ? 'Rule' : 'Rules';

  return (
    <form
      onSubmit={event => {
        event.preventDefault();
        void submit();
      }}
    >
      <Dialog.Title>Add Rules</Dialog.Title>
      <Dialog.Description>
        Pick what to allow or block. A rule for a model wins over its family, and a family wins
        over its lab.
      </Dialog.Description>

      <Flex direction="column" gap={16}>
        <Flex gap={12} wrap="wrap" justify="space-between">
          {/* <OptionToggle
            label="Input"
            hideLabel
            items={modeItems}
            value={mode}
            onChange={value => setMode(value as typeof mode)}
          /> */}
          <OptionToggle
            label="Effect"
            hideLabel
            items={effectItems}
            value={effect}
            onChange={value => setEffect(value as ModelAccessEffect)}
          />
        </Flex>

        {mode == 'search' ? (
          <>
            <TargetSearch instanceId={instanceId} selected={selected} onToggle={toggle} />

            {selected.size > 0 && (
              <Chips>
                {[...selected.entries()].map(([key, target]) => (
                  <Chip key={key}>
                    {target.name ?? target.slug}
                    <button
                      type="button"
                      aria-label={`Remove ${target.name ?? target.slug}`}
                      onClick={() => toggle(target)}
                    >
                      <RiCloseLine size={14} />
                    </button>
                  </Chip>
                ))}
              </Chips>
            )}
          </>
        ) : (
          <Input
            as="textarea"
            label="Targets"
            description="One per line. Bare slugs are models; prefix others with their kind, like lab:openai, family:claude-sonnet or provider:bedrock."
            minRows={8}
            maxRows={14}
            placeholder={'openai/gpt-4o\nlab:deepseek\nprovider:bedrock'}
            value={pasted}
            onChange={event => setPasted(event.target.value)}
          />
        )}

        <Input
          label="Note"
          size="2"
          maxLength={500}
          value={note}
          onChange={event => setNote(event.target.value)}
        />
      </Flex>

      {tooMany && (
        <>
          <Spacer size={12} />
          <Text size="2" color="red600">
            Add at most {maxBatchSize} rules at a time.
          </Text>
        </>
      )}

      <Spacer size={12} />
      <setRules.RenderError />

      <Dialog.Actions>
        <Button type="button" variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button
          type="submit"
          color={effect == 'block' ? 'red' : undefined}
          disabled={!targets.length || tooMany}
          loading={setRules.isLoading}
        >
          {targets.length
            ? `${effect == 'block' ? 'Block' : 'Allow'} ${targets.length} ${targets.length == 1 ? 'Target' : 'Targets'}`
            : `Add ${ruleWord}`}
        </Button>
      </Dialog.Actions>
    </form>
  );
};

export let showAddModelAccessRulesDialog = (opts: {
  instanceId: string;
  owner: ModelAccessOwner;
  defaultEffect: ModelAccessEffect;
}) => {
  showModal(({ dialogProps, close }) => (
    <Dialog.Wrapper {...dialogProps} width={640}>
      <AddRulesForm {...opts} close={close} />
    </Dialog.Wrapper>
  ));
};
