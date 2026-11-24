import { MergeEditor } from '@metorial/code-editor';
import { Button, Callout, Dialog, showModal } from '@metorial/ui';
import React, { useState } from 'react';
import { type DefinitionInput, toDefinitionJson } from './definition';

export let DefinitionDiff = ({
  original,
  value,
  height = '420px'
}: {
  original: DefinitionInput;
  value: DefinitionInput;
  height?: string;
}) => {
  let originalJson = toDefinitionJson(original);
  let valueJson = toDefinitionJson(value);

  return (
    <MergeEditor
      key={`${originalJson}\u0000${valueJson}`}
      original={originalJson}
      value={valueJson}
      readOnly
      height={height}
    />
  );
};

export let showSaveDefinitionDialog = (opts: {
  live: DefinitionInput;
  draft: DefinitionInput;
  nextVersion: number;
  onSave: () => Promise<{ ok: boolean; message?: string }>;
}) =>
  showModal(({ dialogProps, close }) => {
    let SaveDialog = () => {
      let [saving, setSaving] = useState(false);
      let [error, setError] = useState<string | null>(null);

      return (
        <Dialog.Wrapper {...dialogProps} width={900}>
          <Dialog.Title>Save as v{opts.nextVersion}</Dialog.Title>
          <Dialog.Description>
            Saving takes effect immediately for every request to this model name. You can roll
            back from the Versions tab.
          </Dialog.Description>

          <DefinitionDiff original={opts.live} value={opts.draft} />

          {error && (
            <Callout color="red" style={{ marginTop: 12 }}>
              {error}
            </Callout>
          )}

          <Dialog.Actions>
            <Button variant="outline" size="2" onClick={close} disabled={saving}>
              Keep Editing
            </Button>
            <Button
              size="2"
              loading={saving}
              onClick={async () => {
                setSaving(true);
                setError(null);
                let result = await opts.onSave();
                setSaving(false);
                if (result.ok) close();
                else setError(result.message ?? 'Could not save this definition.');
              }}
            >
              Save as v{opts.nextVersion}
            </Button>
          </Dialog.Actions>
        </Dialog.Wrapper>
      );
    };

    return <SaveDialog />;
  });
