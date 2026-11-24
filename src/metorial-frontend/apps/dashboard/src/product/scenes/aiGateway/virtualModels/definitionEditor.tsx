import { CodeEditor } from '@metorial/code-editor';
import { useAiGatewayVirtualModel } from '@metorial/state';
import {
  Button,
  Callout,
  confirm,
  OptionToggle,
  Spacer,
  Text,
  theme,
  toast
} from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import { RiFlaskLine } from '@remixicon/react';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { useGatewayAccess } from '../common/access';
import { useGatewayLinks } from '../common/links';
import {
  type DefinitionIssue,
  nodeIdForIssuePath,
  parseDefinitionJson,
  toDefinitionJson,
  type VirtualModel
} from './definition';
import { useVirtualModelDraft } from './draft';
import { VirtualModelCanvas } from './editor/canvas';
import { Mono, Note, Stack } from './editor/styles';
import { QuickTest } from './quickTest';
import { showSaveDefinitionDialog } from './saveDialog';
import { type DefinitionWarning, useDefinitionValidation } from './validation';

let Strip = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
  padding: 8px 10px 8px 14px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
  background: ${theme.colors.gray100};
`;

let StripStart = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
`;

let StripActions = styled.div`
  display: flex;
  flex-shrink: 0;
  gap: 8px;
`;

let JsonLayout = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 16px;
  align-items: start;

  @media (max-width: 1100px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

let IssueButton = styled.button`
  display: block;
  width: 100%;
  padding: 6px 0;
  border: none;
  border-bottom: 1px solid ${theme.colors.gray300};
  background: none;
  color: ${theme.colors.gray800};
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    color: ${theme.colors.foreground};
  }
`;

let referenceItems = [
  ['request.input_tokens', 'Estimated input tokens'],
  ['request.message_count', 'Messages in the request'],
  ['request.user_turns', 'User turns so far'],
  ['request.is_continuation', 'Has prior assistant turns'],
  ['request.has_images / has_files / has_audio', 'Contains that kind of input'],
  ['request.tool_count, request.tool_names', 'Tools offered'],
  ['request.last_user_text', 'Text of the last user message'],
  ['request.stream, request.dialect', 'How the request was sent'],
  ['token.metadata["key"]', 'Metadata on the gateway token'],
  ['metadata["key"]', 'Entries of the x-metorial-metadata header'],
  ['signals.<name>', 'Answers from the decision model'],
  ['text.containsAny(["a", "b"])', 'Case-insensitive substring check']
];

let IssuesList = ({
  issues,
  onSelect
}: {
  issues: DefinitionIssue[];
  onSelect?: (issue: DefinitionIssue) => void;
}) => (
  <div>
    {issues.map((issue, index) => (
      <IssueButton key={index} type="button" onClick={() => onSelect?.(issue)}>
        <Mono>{issue.path}</Mono> · {issue.message}
      </IssueButton>
    ))}
  </div>
);

let WarningCallouts = ({ warnings }: { warnings: { message: string }[] }) =>
  warnings.length ? (
    <Stack $gap={8} style={{ marginBottom: 12 }}>
      {warnings.map((warning, index) => (
        <Callout key={index} color="orange">
          {warning.message}
        </Callout>
      ))}
    </Stack>
  ) : null;

let uniqueWarnings = (warnings: { code: string; message: string }[]) => {
  let seen = new Set<string>();
  return warnings.filter(warning => {
    let key = `${warning.code}:${warning.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

let JsonEditor = ({
  json,
  readOnly,
  onChange
}: {
  json: string;
  readOnly: boolean;
  onChange: (text: string) => void;
}) => (
  <CodeEditor
    height="620px"
    lang="json"
    value={json}
    onChange={onChange}
    readOnly={readOnly}
  />
);

export let VirtualModelDefinitionEditor = ({
  virtualModel
}: {
  virtualModel: VirtualModel;
}) => {
  let access = useGatewayAccess();
  let canWrite = access.canWrite === true;
  let instanceId = access.instanceId;
  let navigate = useNavigate();
  let links = useGatewayLinks();

  let draft = useVirtualModelDraft(instanceId, virtualModel);
  let loader = useAiGatewayVirtualModel(instanceId, virtualModel.id);
  let updateMutator = loader.useUpdateMutator();

  let [params, setParams] = useSearchParams();
  let mode = params.get('mode') == 'json' ? 'json' : 'visual';
  let setMode = (next: 'visual' | 'json') =>
    setParams(
      current => {
        let search = new URLSearchParams(current);
        if (next == 'json') search.set('mode', 'json');
        else search.delete('mode');
        return search;
      },
      { replace: true }
    );

  let [selection, setSelection] = useState<string | null>(null);

  let definitionJson = toDefinitionJson(draft.definitionInput);
  let [jsonText, setJsonText] = useState(definitionJson);
  let [parseError, setParseError] = useState<string | null>(null);
  let lastApplied = useRef(definitionJson);

  useEffect(() => {
    if (definitionJson == lastApplied.current) return;
    lastApplied.current = definitionJson;
    setJsonText(definitionJson);
    setParseError(null);
  }, [definitionJson]);

  let onJsonChange = (text: string) => {
    setJsonText(text);

    let result = parseDefinitionJson(text);
    if (!result.ok) return setParseError(result.message);

    setParseError(null);
    lastApplied.current = toDefinitionJson(result.definition);
    draft.replace(result.definition);
  };

  let validation = useDefinitionValidation({
    instanceId,
    definition: draft.definitionInput,
    slug: virtualModel.slug,
    enabled: canWrite && draft.isDirty
  });

  let issues = validation.issues;
  let readOnly = !canWrite;
  let liveNumber = draft.liveVersion?.number ?? 0;
  let nextVersion = liveNumber + 1;
  let canSave = canWrite && draft.isDirty && !issues.length && !parseError;

  let save = () =>
    showSaveDefinitionDialog({
      live: draft.liveInput,
      draft: draft.definitionInput,
      nextVersion,
      onSave: async () => {
        let [result, error] = await updateMutator.mutate({
          definition: draft.definitionInput
        });
        if (!result) return { ok: false, message: error?.data.message };

        await loader.refetch();
        draft.afterSave();
        setSelection(null);
        toast.success(`Saved as v${result.currentVersion?.number ?? nextVersion}`);
        return { ok: true };
      }
    });

  let discard = () =>
    confirm({
      title: 'Discard Draft?',
      description: `Your unsaved changes will be lost and the editor goes back to v${liveNumber}.`,
      confirmText: 'Discard Draft',
      onConfirm: () => {
        draft.discard();
        setSelection(null);
      }
    });

  let switchMode = (next: string) => {
    if (next == 'visual' && parseError) {
      toast.error('Fix the JSON before switching to the visual editor.');
      return;
    }
    setMode(next as 'visual' | 'json');
  };

  let selectIssue = (issue: DefinitionIssue) => {
    let nodeId = nodeIdForIssuePath(draft.definition, issue.path);
    if (!nodeId) return;
    setMode('visual');
    setSelection(nodeId);
  };

  let warnings = uniqueWarnings([
    ...(draft.isDirty ? validation.warnings : virtualModel.warnings)
  ] as DefinitionWarning[]);

  let status = (() => {
    if (readOnly) {
      return (
        <Text size="2" color="gray700">
          Viewing <strong>v{liveNumber}</strong>. You need write access to edit.
        </Text>
      );
    }

    if (!draft.isDirty) {
      return (
        <Text size="2" color="gray700">
          <strong>v{liveNumber}</strong> is live. Changes stay in a draft until you save.
        </Text>
      );
    }

    return (
      <Text size="2" color="gray700">
        Editing a draft of <strong>v{draft.baseVersion?.number ?? liveNumber}</strong>. Saving
        creates v{nextVersion} and takes effect immediately.
        {issues.length > 0 && (
          <span style={{ color: theme.colors.red900 }}>
            {' '}
            {issues.length} {issues.length == 1 ? 'problem' : 'problems'} to fix.
          </span>
        )}
      </Text>
    );
  })();

  return (
    <>
      {draft.isStale && (
        <Callout
          color="orange"
          style={{ marginBottom: 12 }}
          action={
            <>
              <Button size="2" variant="outline" onClick={draft.discard}>
                Discard My Draft
              </Button>
              <Button size="2" variant="outline" onClick={draft.keepEditing}>
                Keep Editing
              </Button>
            </>
          }
        >
          v{liveNumber} was saved while you were editing a draft of v
          {draft.baseVersion?.number ?? '?'}. Saving your draft replaces it.
        </Callout>
      )}

      <WarningCallouts warnings={warnings} />

      <Strip>
        <StripStart>
          <OptionToggle
            size="2"
            items={[
              { id: 'visual', label: 'Visual' },
              { id: 'json', label: 'JSON' }
            ]}
            value={mode}
            onChange={switchMode}
          />
          {status}
        </StripStart>
        <StripActions>
          {draft.isDirty && canWrite && (
            <Button size="2" variant="ghost" onClick={discard}>
              Discard
            </Button>
          )}
          <Button
            size="2"
            variant="outline"
            iconLeft={<RiFlaskLine />}
            onClick={() => navigate(links.virtualModelHref(virtualModel.id, 'test'))}
          >
            {draft.isDirty ? 'Test Draft' : 'Test'}
          </Button>
          {canWrite && (
            <Button size="2" onClick={save} disabled={!canSave}>
              Save as v{nextVersion}
            </Button>
          )}
        </StripActions>
      </Strip>

      {mode == 'visual' ? (
        <>
          <VirtualModelCanvas
            definition={draft.definition}
            update={draft.update}
            positions={draft.positions}
            setPositions={draft.setPositions}
            selection={selection}
            onSelect={setSelection}
            slug={virtualModel.slug}
            issues={issues}
            readOnly={readOnly}
          />
          {issues.length > 0 && (
            <>
              <Spacer height={16} />
              <Box
                title="Problems"
                description="Fix these before saving. Click one to jump to the step."
              >
                <IssuesList issues={issues} onSelect={selectIssue} />
              </Box>
            </>
          )}
        </>
      ) : (
        <JsonLayout>
          <JsonEditor json={jsonText} readOnly={readOnly} onChange={onJsonChange} />
          <Stack $gap={16}>
            <Box title="Validation">
              {parseError ? (
                <Callout color="red">{parseError}</Callout>
              ) : issues.length ? (
                <IssuesList issues={issues} onSelect={selectIssue} />
              ) : (
                <Note>
                  {!draft.isDirty
                    ? 'No changes yet. Edit the JSON to start a draft.'
                    : validation.isChecking
                      ? 'Checking expressions…'
                      : 'The definition is valid.'}
                </Note>
              )}
            </Box>
            <QuickTest
              instanceId={instanceId}
              slug={virtualModel.slug}
              definition={draft.definitionInput}
              disabled={!!parseError}
            />
            <Box
              title="Reference"
              description="Fields you can use in a rule's when expression."
            >
              <Stack $gap={6}>
                {referenceItems.map(([field, description]) => (
                  <div key={field}>
                    <Mono>{field}</Mono>
                    <Note>{description}</Note>
                  </div>
                ))}
              </Stack>
            </Box>
          </Stack>
        </JsonLayout>
      )}
    </>
  );
};
