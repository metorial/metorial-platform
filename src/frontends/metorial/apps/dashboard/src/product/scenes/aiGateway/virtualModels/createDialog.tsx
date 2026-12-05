import { slugify } from '@lowerdeck/slugify';
import { v } from '@lowerdeck/validation';
import { useForm } from '@metorial/data-hooks';
import { useCreateAiGatewayVirtualModel } from '@metorial/state';
import { Button, Dialog, Input, showModal, Spacer } from '@metorial/ui';
import { useRef } from 'react';
import type { VirtualModel } from './definition';
import { Stack } from './editor/styles';

let nameLimit = 200;
let slugLimit = 100;
let nameValidator = v.string({ modifiers: [v.minLength(1), v.maxLength(nameLimit)] });
let slugValidator = v.string({
  modifiers: [v.maxLength(slugLimit), v.regex(/^[a-z0-9][a-z0-9._-]*$/)]
});

let suggestSlug = (name: string) =>
  name.trim()
    ? slugify(name.trim())
        .slice(0, slugLimit)
        .replace(/^-+|-+$/g, '') || 'virtual-model'
    : '';

type DialogProps = { isOpen: boolean; onOpenChange: (isOpen: boolean) => void };

let CreateDialog = ({
  dialogProps,
  instanceId,
  onCreated,
  close
}: {
  dialogProps: DialogProps;
  instanceId: string;
  onCreated: (virtualModel: VirtualModel) => void;
  close: () => void;
}) => {
  let create = useCreateAiGatewayVirtualModel();
  let editedSlug = useRef(false);

  let form = useForm({
    initialValues: { name: '', slug: '' },
    validate: values => {
      let errors: { name?: string; slug?: string } = {};

      if (!nameValidator.validate(values.name.trim()).success) {
        errors.name = 'Enter a name between 1 and 200 characters.';
      }
      if (!slugValidator.validate(values.slug.trim()).success) {
        errors.slug =
          'Start with a letter or number. Use lowercase letters, numbers, dots, dashes and underscores.';
      }

      return errors;
    },
    onSubmit: async values => {
      let [created] = await create.mutate({
        instanceId,
        name: values.name.trim(),
        slug: values.slug.trim()
      });
      if (!created) return;

      close();
      onCreated(created);
    }
  });

  return (
    <Dialog.Wrapper {...dialogProps}>
      <Dialog.Title>Create Virtual Model</Dialog.Title>
      <Dialog.Description>
        Give your virtual model a name and a request identifier.
      </Dialog.Description>

      <form onSubmit={form.handleSubmit}>
        <Stack $gap={14}>
          <Input
            label="Name"
            autoFocus
            maxLength={nameLimit}
            {...form.getFieldProps('name')}
            error={form.touched.name && form.errors.name}
            onChange={event => {
              let name = event.target.value;
              form.setValues({
                name,
                slug: editedSlug.current ? form.values.slug : suggestSlug(name)
              });
            }}
          />
          <Input
            label="Model Name"
            description="Apps send this identifier in requests. It can't be changed after creation."
            placeholder="my-router"
            autoComplete="off"
            spellCheck={false}
            maxLength={slugLimit}
            {...form.getFieldProps('slug')}
            error={form.touched.slug && form.errors.slug}
            onChange={event => {
              editedSlug.current = true;
              form.setFieldValue('slug', event.target.value.toLowerCase());
            }}
          />
          <create.RenderError />
        </Stack>

        <Spacer size="20px" />

        <Dialog.Actions>
          <Button
            type="button"
            variant="outline"
            size="2"
            onClick={close}
            disabled={create.isLoading}
          >
            Cancel
          </Button>
          <Button type="submit" size="2" loading={create.isLoading} success={create.isSuccess}>
            Create
          </Button>
        </Dialog.Actions>
      </form>
    </Dialog.Wrapper>
  );
};

export let showCreateVirtualModelDialog = (opts: {
  instanceId: string;
  onCreated: (virtualModel: VirtualModel) => void;
}) =>
  showModal(({ dialogProps, close }) => (
    <CreateDialog
      dialogProps={dialogProps}
      instanceId={opts.instanceId}
      onCreated={opts.onCreated}
      close={close}
    />
  ));
