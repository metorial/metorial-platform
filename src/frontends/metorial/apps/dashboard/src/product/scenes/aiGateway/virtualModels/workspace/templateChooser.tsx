import { renderWithLoader } from '@metorial/data-hooks';
import { useAiGatewayVirtualModelTemplates } from '@metorial/state';
import { Button, Text, Title, theme } from '@metorial/ui';
import { motion, useIsPresent, useReducedMotion } from 'framer-motion';
import React, { type ReactNode, useEffect, useRef } from 'react';
import styled from 'styled-components';
import { canvasChromeHeight } from './canvasPanel';

let Overlay = styled(motion.section)`
  position: absolute;
  z-index: 20;
  inset: ${canvasChromeHeight}px 0 0;
  display: flex;
  padding: 20px 20px ${canvasChromeHeight + 20}px;
  overflow-y: auto;
  box-sizing: border-box;
`;

let Content = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  width: min(940px, 100%);
  margin: auto;
  text-align: center;
`;

let Heading = styled.div`
  &:focus {
    outline: none;
  }
`;

let Templates = styled.div`
  display: grid;
  width: 100%;
  grid-template-columns: repeat(auto-fit, minmax(min(190px, 100%), 1fr));
  gap: 12px;
`;

let Template = styled.article`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  padding: 16px;
  border: 1px solid ${theme.colors.gray350};
  border-radius: 12px;
  background: ${theme.colors.background};
  text-align: left;
`;

export let VirtualModelTemplateChooser = ({
  instanceId,
  selectedTemplate,
  applying,
  applied,
  onApply,
  onSkip,
  children
}: {
  instanceId: string | null | undefined;
  selectedTemplate: string | undefined;
  applying: boolean;
  applied: boolean;
  onApply: (template: string) => void;
  onSkip: () => void;
  children: ReactNode;
}) => {
  let templates = useAiGatewayVirtualModelTemplates(instanceId);
  let isPresent = useIsPresent();
  let reduceMotion = useReducedMotion();
  let headingRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <Overlay
      aria-label="Virtual model templates"
      inert={!isPresent}
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: reduceMotion ? 0 : -8 }}
      transition={{ duration: reduceMotion ? 0 : 0.18, ease: 'easeOut' }}
    >
      <Content>
        <Heading ref={headingRef} tabIndex={-1}>
          <Title as="h1" size="5" weight="strong" align="center">
            Choose a Starting Point
          </Title>
          <Text size="2" color="gray700" align="center">
            Apply a routing template or start with your default model.
          </Text>
        </Heading>

        {renderWithLoader({ templates })(({ templates }) => (
          <Templates aria-busy={applying}>
            {templates.data.items.map(template => (
              <Template key={template.slug}>
                <Title as="h2" size="2" weight="strong">
                  {template.name}
                </Title>
                <Text size="1" color="gray700">
                  {template.description}
                </Text>
                {template.decisionModel && !template.decisionModel.available && (
                  <Text size="1" color="gray700">
                    The decision model is unavailable on this instance.
                  </Text>
                )}
                <Button
                  type="button"
                  size="2"
                  variant="outline"
                  fullWidth
                  style={{ marginTop: 'auto' }}
                  aria-label={`Use ${template.name} template`}
                  disabled={applying && selectedTemplate != template.slug}
                  loading={applying && selectedTemplate == template.slug}
                  success={applied && selectedTemplate == template.slug}
                  onClick={() => onApply(template.slug)}
                >
                  Use Template
                </Button>
              </Template>
            ))}
          </Templates>
        ))}

        {children}

        <Button type="button" size="2" variant="outline" disabled={applying} onClick={onSkip}>
          Continue Without a Template
        </Button>
      </Content>
    </Overlay>
  );
};
