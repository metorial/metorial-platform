import { renderWithLoader } from '@metorial/data-hooks';
import {
  useAssistantProjectSkills,
  useAttachAssistantProjectSkill,
  useCurrentInstance,
  useCurrentOrganization,
  useDetachAssistantProjectSkill
} from '@metorial/state';
import { Button, confirm, Text } from '@metorial/ui';
import { projectLimits } from '../lib/projectRules';
import { unavailableSkillHint } from './attachmentChips';
import {
  FileActions,
  FileInfo,
  FileList,
  FileMeta,
  FilePath,
  FileRow,
  FileToolbar
} from './fileList';
import { SkillPicker } from './skillPicker';
import { ToolMetaChip } from './tools/shared';

export let ProjectSkillsTab = (p: { projectId: string; readOnly?: boolean }) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let skills = useAssistantProjectSkills(
    organization.data?.id,
    instance.data?.id,
    p.projectId
  );
  let attachSkill = useAttachAssistantProjectSkill();
  let detachSkill = useDetachAssistantProjectSkill();

  return (
    <>
      {!p.readOnly && (
        <FileToolbar>
          <Text size="2">
            Skills are available to the agent in every conversation in this project. Up to{' '}
            {projectLimits.maxSkills} skills.
          </Text>

          <SkillPicker
            selectedSkillIds={skills.data?.items.map(item => item.skill.id) ?? []}
            disabled={
              attachSkill.isLoading ||
              (skills.data?.items.length ?? 0) >= projectLimits.maxSkills
            }
            onSelect={skill =>
              void attachSkill.mutate({
                organizationId: organization.data!.id,
                instanceId: instance.data!.id,
                assistantProjectId: p.projectId,
                skillId: skill.id
              })
            }
          />
        </FileToolbar>
      )}

      <attachSkill.RenderError />
      <detachSkill.RenderError />

      {renderWithLoader({ skills })(({ skills }) =>
        skills.data.items.length ? (
          <FileList>
            {skills.data.items.map(item => (
              <FileRow key={item.id}>
                <FileInfo>
                  <FilePath>{item.skill.name}</FilePath>

                  <FileMeta>
                    {!item.available && (
                      <ToolMetaChip data-tone="warning">Unavailable</ToolMetaChip>
                    )}
                    {item.skill.description && <Text size="1">{item.skill.description}</Text>}
                    {!item.available && <Text size="1">{unavailableSkillHint}</Text>}
                  </FileMeta>
                </FileInfo>

                {!p.readOnly && (
                  <FileActions>
                    <Button
                      type="button"
                      size="2"
                      variant="outline"
                      color="red"
                      disabled={detachSkill.isLoading}
                      onClick={() =>
                        confirm({
                          title: 'Remove Skill',
                          description: `${item.skill.name} will no longer be available to the agent in this project's conversations.`,
                          confirmText: 'Remove',
                          onConfirm: () =>
                            void detachSkill.mutate({
                              organizationId: organization.data!.id,
                              instanceId: instance.data!.id,
                              assistantProjectId: p.projectId,
                              assistantProjectSkillId: item.id
                            })
                        })
                      }
                    >
                      Remove
                    </Button>
                  </FileActions>
                )}
              </FileRow>
            ))}
          </FileList>
        ) : (
          <Text size="2">This project has no skills yet.</Text>
        )
      )}
    </>
  );
};
