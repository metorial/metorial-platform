import { useCurrentInstance, useSkills } from '@metorial/state';
import { Button, Combobox } from '@metorial/ui';
import { RiSparkling2Line } from '@remixicon/react';
import { useState } from 'react';
import styled from 'styled-components';

let PickerWrap = styled.div`
  width: 280px;
  max-width: 100%;
`;

export type PickedSkill = {
  id: string;
  name: string;
  description: string | null;
};

export let skillSearchLimit = 25;

export let SkillSearch = (p: {
  selectedSkillIds: string[];
  disabled?: boolean;
  onSelect: (skill: PickedSkill) => void;
  onClose: () => void;
}) => {
  let instance = useCurrentInstance();

  let skillProvider = ({ searchQuery }: { searchQuery?: string }) => {
    let skills = useSkills(instance.data?.id, {
      limit: skillSearchLimit,
      search: searchQuery,
      status: 'active'
    });

    return {
      items: (skills.data?.items ?? []).map(skill => ({
        id: skill.id,
        label: skill.name,
        description: skill.description,
        disabled: p.selectedSkillIds.includes(skill.id),
        data: skill
      })),
      isLoading: skills.isLoading,
      empty: searchQuery ? 'No matching skills found.' : 'No skills available.'
    };
  };

  return (
    <Combobox
      size="1"
      label="Attach Skill"
      hideLabel
      autoFocus
      placeholder="Search skills to attach"
      value={null}
      disabled={p.disabled}
      provider={({ searchQuery }) => skillProvider({ searchQuery })}
      onKeyDown={event => {
        if (event.key == 'Escape') p.onClose();
      }}
      onChange={(value, item) => {
        if (!value || !item?.data) return;

        let skill = item.data as PickedSkill;
        p.onSelect({ id: skill.id, name: skill.name, description: skill.description });
        p.onClose();
      }}
    />
  );
};

export let SkillPicker = (p: {
  selectedSkillIds: string[];
  disabled?: boolean;
  onSelect: (skill: PickedSkill) => void;
}) => {
  let [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        size="1"
        variant="outline"
        disabled={p.disabled}
        iconLeft={<RiSparkling2Line />}
        onClick={() => setIsOpen(current => !current)}
      >
        Add Skill
      </Button>

      {isOpen && (
        <PickerWrap>
          <SkillSearch
            selectedSkillIds={p.selectedSkillIds}
            disabled={p.disabled}
            onSelect={p.onSelect}
            onClose={() => setIsOpen(false)}
          />
        </PickerWrap>
      )}
    </>
  );
};
