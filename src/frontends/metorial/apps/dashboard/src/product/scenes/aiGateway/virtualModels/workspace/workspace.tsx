import { Paths } from '@metorial/frontend-config';
import { AnimatePresence } from 'framer-motion';
import {
  useAiGatewayVirtualModel,
  useAiGatewayVirtualModelVersion,
  useAiGatewayVirtualModelVersions
} from '@metorial/state';
import {
  Button,
  confirm,
  floatingSurface,
  type FloatingMenuItem,
  NavIconButton,
  Panel,
  theme,
  toast,
  useCopy
} from '@metorial/ui';
import {
  RiArrowGoBackLine,
  RiCloseLine,
  RiDeleteBack2Line,
  RiFileCopyLine
} from '@remixicon/react';
import React, {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { useLocation, useNavigate, useOutlet, useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../../lib/dataList';
import { formatRelativeTime } from '../../../../lib/formatDate';
import { useGatewayAccess } from '../../common/access';
import { useGatewayLinks } from '../../common/links';
import {
  type DefinitionIssue,
  nodeIdForIssuePath,
  toDraft,
  type VirtualModel
} from '../definition';
import { useVirtualModelDraft } from '../draft';
import { VirtualModelCanvas } from '../editor/canvas';
import { VirtualModelInspector } from '../editor/inspector';
import { useLeaveDraftGuard, type VirtualModelSetupState } from '../shared';
import { type DefinitionWarning, useDefinitionValidation } from '../validation';
import {
  canvasChromeHeight,
  canvasPanelGap,
  canvasPanelWidth,
  inspectorPanelWidth
} from './canvasPanel';
import { versionHighlights } from './history';
import { VirtualModelHistoryPanel } from './historyPanel';
import {
  type WorkspacePanel,
  type WorkspaceRoute,
  type WorkspaceStatus,
  WorkspaceNavLeft,
  WorkspaceNavRight
} from './nav';
import { VirtualModelSettingsPanel } from './settingsPanel';
import { VirtualModelTemplateChooser } from './templateChooser';

let workspaceRoutes: WorkspaceRoute[] = ['test', 'replay'];

let workspacePanels: WorkspacePanel[] = ['history', 'settings'];

let routeTitles: Record<WorkspaceRoute, string> = {
  test: 'Test',
  replay: 'Replay'
};

let historyPageSize = 50;

let Root = styled.div`
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  isolation: isolate;
`;

let BannerSlot = styled.div<{ $insetRight: string }>`
  position: absolute;
  z-index: 35;
  top: ${canvasChromeHeight}px;
  left: 14px;
  right: calc(${p => p.$insetRight} + ${canvasPanelGap}px);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  pointer-events: none;
  transition: right 0.28s ease;

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

let Banner = styled.div<{ $tone: 'neutral' | 'orange' | 'red' }>`
  ${floatingSurface};
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: min(720px, 100%);
  min-height: 40px;
  padding: 4px 4px 4px 14px;
  border-radius: 10px;
  box-sizing: border-box;
  pointer-events: auto;
  font-size: 13px;
  line-height: 1.4;
  box-shadow: ${p =>
    p.$tone == 'orange'
      ? `inset 3px 0 0 ${theme.colors.orange600}`
      : p.$tone == 'red'
        ? `inset 3px 0 0 ${theme.colors.red600}`
        : 'none'};

  &:not(:has(button)) {
    padding-right: 14px;
  }
`;

let BannerText = styled.span`
  flex: 1;
  min-width: 0;
  padding: 6px 0;
  color: ${theme.colors.gray800};

  strong {
    color: ${theme.colors.foreground};
    font-weight: 600;
  }
`;

let BannerActions = styled.span`
  display: flex;
  flex: 0 0 auto;
  gap: 6px;
`;

let RoutePanelBody = styled.div<{ $flush: boolean }>`
  position: relative;
  box-sizing: border-box;
  ${p =>
    p.$flush
      ? 'display: flex; flex-direction: column; height: 100%; padding: 0; overflow: hidden;'
      : 'min-height: 100%; padding: 20px 32px 48px;'}
`;

let RoutePanelHead = styled.div<{ $flush: boolean }>`
  position: sticky;
  top: 0;
  z-index: 2;
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: ${p => (p.$flush ? '0' : '-20px -32px 20px')};
  padding: 12px 16px 12px 32px;
  border-bottom: 1px solid ${theme.colors.gray300};
  background: ${theme.colors.background};

  h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
  }
`;

let uniqueWarnings = (warnings: DefinitionWarning[]) => {
  let seen = new Set<string>();
  return warnings.filter(warning => {
    let key = `${warning.code}:${warning.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

let pathOf = (href: string) =>
  new URL(href, window.location.origin).pathname.replace(/\/+$/, '');

let isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

let noop = () => {};

export let VirtualModelWorkspace = ({ virtualModel }: { virtualModel: VirtualModel }) => {
  let access = useGatewayAccess();
  let canWrite = access.canWrite === true;
  let instanceId = access.instanceId;
  let { organization, project, instance } = useInstanceContext();
  let links = useGatewayLinks();
  let navigate = useNavigate();
  let location = useLocation();
  let outlet = useOutlet();
  let copy = useCopy(virtualModel.slug);

  let loader = useAiGatewayVirtualModel(instanceId, virtualModel.id);
  let updateMutator = loader.useUpdateMutator();
  let saveMutator = loader.useUpdateMutator();
  let draft = useVirtualModelDraft(instanceId, virtualModel, saveMutator.isLoading);
  let applyTemplateMutator = loader.useApplyTemplateMutator();
  let rollbackMutator = loader.useRollbackMutator();
  useLeaveDraftGuard(virtualModel.id, draft.isDirty);

  useEffect(() => {
    (window as any).metorial_setRestrictHeight?.(true);
    return () => (window as any).metorial_setRestrictHeight?.(false);
  }, []);

  let [params, setParams] = useSearchParams();
  let panelParam = params.get('panel') as WorkspacePanel | null;
  let panel = panelParam && workspacePanels.includes(panelParam) ? panelParam : null;
  let historyOpen = panel == 'history';
  let versionParam = historyOpen ? params.get('version') : null;

  let basePath = pathOf(links.virtualModelHref(virtualModel.id));
  let routeSegment = location.pathname.slice(basePath.length).split('/').filter(Boolean)[0];
  let route = workspaceRoutes.includes(routeSegment as WorkspaceRoute)
    ? (routeSegment as WorkspaceRoute)
    : null;

  let setup = (location.state as VirtualModelSetupState | null)?.virtualModelSetup;
  let [setupComplete, setSetupComplete] = useState(false);
  let canvasRef = useRef<HTMLElement>(null);
  let inspectorRef = useRef<HTMLElement>(null);

  let starterVersion = virtualModel.currentVersion;
  let showSetup =
    canWrite &&
    !panel &&
    !route &&
    !setupComplete &&
    !draft.isDirty &&
    setup?.modelId == virtualModel.id &&
    starterVersion?.id == setup.versionId &&
    starterVersion.number == 1;

  useEffect(() => {
    if (!setup || !setupComplete) return;

    navigate(
      { pathname: location.pathname, search: location.search, hash: location.hash },
      {
        replace: true,
        state: null
      }
    );

    if (!route && !panel) canvasRef.current?.focus({ preventScroll: true });
  }, [
    setup,
    setupComplete,
    navigate,
    location.pathname,
    location.search,
    location.hash,
    route,
    panel
  ]);

  let [selection, setSelection] = useState<string | null>(null);
  let [highlight, setHighlight] = useState(true);

  let setSearch = useCallback(
    (apply: (search: URLSearchParams) => void) =>
      setParams(
        current => {
          let search = new URLSearchParams(current);
          apply(search);
          return search;
        },
        { replace: true, state: location.state }
      ),
    [setParams, location.state]
  );

  let closePanel = useCallback(
    () =>
      setSearch(search => {
        search.delete('panel');
        search.delete('version');
      }),
    [setSearch]
  );

  let togglePanel = (next: WorkspacePanel) => {
    setSelection(null);
    setSearch(search => {
      search.delete('version');
      if (panel == next) search.delete('panel');
      else search.set('panel', next);
    });
  };

  let select = useCallback(
    (id: string | null) => {
      setSelection(id);
      if (id && panel) closePanel();
    },
    [panel, closePanel]
  );

  let selectVersion = (versionId: string | null) =>
    setSearch(search => {
      if (versionId) search.set('version', versionId);
      else search.delete('version');
    });

  let navigateWithinWorkspace = (path: string) =>
    navigate(`${path}${location.search}`, { replace: !!setup, state: location.state });

  let openRoute = (next: WorkspaceRoute) =>
    navigateWithinWorkspace(route == next ? basePath : `${basePath}/${next}`);

  let closeRoute = () => navigateWithinWorkspace(basePath);

  let versions = useAiGatewayVirtualModelVersions(
    instanceId,
    historyOpen ? virtualModel.id : null,
    { order: 'desc', limit: historyPageSize }
  );
  let versionItems = versions.data?.items ?? [];
  let liveVersion = virtualModel.currentVersion;
  let liveId = liveVersion?.id ?? null;
  let previewId = historyOpen ? (versionParam ?? (draft.isDirty ? null : liveId)) : null;

  let fetchedPreview = useAiGatewayVirtualModelVersion(
    instanceId,
    virtualModel.id,
    previewId && !versionItems.some(item => item.id == previewId) ? previewId : null
  );
  let previewVersion =
    versionItems.find(item => item.id == previewId) ??
    (previewId && fetchedPreview.data?.id == previewId ? fetchedPreview.data : null);
  let previousVersion = previewVersion
    ? versionItems.find(item => item.number == previewVersion.number - 1)
    : undefined;

  let previewDefinition = useMemo(
    () => (previewVersion ? toDraft(previewVersion.definition, draft.definition) : null),
    [previewVersion, draft.definition]
  );

  let highlights = useMemo(() => {
    if (!historyOpen || !highlight) return undefined;

    if (previewDefinition) {
      return versionHighlights(
        previewDefinition,
        previousVersion ? toDraft(previousVersion.definition, previewDefinition) : null
      );
    }

    if (draft.isDirty) {
      return versionHighlights(draft.definition, toDraft(draft.liveInput, draft.definition));
    }

    return undefined;
  }, [
    historyOpen,
    highlight,
    previewDefinition,
    previousVersion,
    draft.isDirty,
    draft.definition,
    draft.liveInput
  ]);

  let validation = useDefinitionValidation({
    instanceId,
    definition: draft.definitionInput,
    slug: virtualModel.slug,
    enabled: canWrite && draft.isDirty
  });

  let issues = validation.issues;
  let readOnly = !canWrite || historyOpen;
  let liveNumber = draft.liveVersion?.number ?? 0;
  let canSave = canWrite && !historyOpen && !showSetup && draft.isDirty && !issues.length;

  let save = async () => {
    if (!canSave || saveMutator.isLoading) return;

    let definition = draft.definitionInput;
    let [result] = await saveMutator.mutate({ definition });
    if (!result) return;

    draft.afterSave(definition, result.currentVersion);
    setSelection(null);
    toast.success(result.currentVersion ? `Saved v${result.currentVersion.number}` : 'Saved');
  };

  let applyTemplate = async (template: string) => {
    if (!setup || !showSetup || applyTemplateMutator.isLoading) return;

    let [result, error] = await applyTemplateMutator.mutate({
      template,
      starterVersionId: setup.versionId
    });
    if (result) {
      setSetupComplete(true);
      return;
    }

    if (error?.data.status == 409) loader.refetch();
  };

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

  let restore = (version: { id: string; number: number }) =>
    confirm({
      title: `Restore v${version.number}?`,
      description: `v${version.number} becomes live right away for every request to ${virtualModel.slug}. Later versions stay in the history.${
        draft.isDirty ? ' Your unsaved draft will be discarded.' : ''
      }`,
      confirmText: 'Restore Version',
      onConfirm: async () => {
        let [result, error] = await rollbackMutator.mutate({ versionId: version.id });
        if (!result) {
          toast.error(error?.data.message ?? 'Could not restore this version.');
          return;
        }

        await loader.refetch();
        draft.discard();
        closePanel();
        toast.success(`v${version.number} is live again`);
      }
    });

  let rename = async (name: string) => {
    let [result, error] = await updateMutator.mutate({ name });
    if (result) return;

    toast.error(error?.data.message ?? 'Could not rename this virtual model.');
    throw error;
  };

  let selectIssue = (issue: DefinitionIssue) => {
    let nodeId = nodeIdForIssuePath(draft.definition, issue.path);
    if (nodeId) select(nodeId);
  };

  let panelRef = useRef(panel);
  panelRef.current = panel;
  let selectionRef = useRef(selection);
  selectionRef.current = selection;
  let routeOpen = !!route;

  useEffect(() => {
    let onKeyDown = (event: KeyboardEvent) => {
      if (event.key != 'Escape' || event.defaultPrevented || routeOpen) return;
      if (isTypingTarget(event.target) || document.querySelector('[role="dialog"]')) return;

      if (selectionRef.current) setSelection(null);
      else if (panelRef.current) closePanel();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [routeOpen, closePanel]);

  let routeContentRef = useRef<{ route: WorkspaceRoute; element: ReactNode } | null>(null);
  if (route) routeContentRef.current = { route, element: outlet };

  let showInspector = !historyOpen && !panel && !!selection;
  let insetRight = showInspector
    ? `calc(${inspectorPanelWidth} + ${canvasPanelGap}px)`
    : panel
      ? `${canvasPanelWidth + canvasPanelGap}px`
      : '0px';

  let status: WorkspaceStatus = historyOpen
    ? { kind: 'history' }
    : draft.isDirty
      ? { kind: 'draft', baseNumber: draft.baseVersion?.number ?? null }
      : { kind: 'live', number: liveVersion?.number ?? null };

  let warnings = historyOpen
    ? []
    : uniqueWarnings(
        (draft.isDirty ? validation.warnings : virtualModel.warnings) as DefinitionWarning[]
      );

  let config = access.config.data;

  let moreItems: FloatingMenuItem[] = [
    {
      label: copy.copied ? 'Copied' : 'Copy Model Name',
      icon: <RiFileCopyLine />,
      closeOnClick: false,
      onClick: () => copy.copy()
    },
    ...(canWrite
      ? [
          {
            label: 'Discard Draft',
            icon: <RiDeleteBack2Line />,
            disabled: !draft.isDirty || saveMutator.isLoading,
            danger: true,
            onClick: discard
          }
        ]
      : [])
  ];

  return (
    <Root>
      <VirtualModelCanvas
        canvasRef={canvasRef}
        inspectorRef={inspectorRef}
        showGraph={!showSetup}
        definition={previewDefinition ?? draft.definition}
        update={draft.update}
        positions={draft.positions}
        setPositions={historyOpen ? noop : draft.setPositions}
        selection={historyOpen ? null : selection}
        onSelect={historyOpen ? noop : select}
        slug={virtualModel.slug}
        issues={historyOpen ? [] : issues}
        readOnly={readOnly}
        highlights={highlights}
      />

      <AnimatePresence>
        {showSetup && (
          <VirtualModelTemplateChooser
            key="template-chooser"
            instanceId={instanceId}
            selectedTemplate={applyTemplateMutator.input?.template}
            applying={applyTemplateMutator.isLoading}
            applied={applyTemplateMutator.isSuccess}
            onApply={applyTemplate}
            onSkip={() => setSetupComplete(true)}
          >
            <applyTemplateMutator.RenderError />
          </VirtualModelTemplateChooser>
        )}
      </AnimatePresence>

      <WorkspaceNavLeft
        name={virtualModel.name}
        canWrite={canWrite}
        status={status}
        issues={issues}
        onBack={() =>
          navigate(Paths.instance.aiGateway.virtualModels(organization, project, instance))
        }
        onNameChange={rename}
        onSelectIssue={selectIssue}
      />

      {!historyOpen && (
        <WorkspaceNavRight
          route={route}
          panel={panel}
          isDirty={draft.isDirty}
          moreItems={moreItems}
          save={
            canWrite
              ? {
                  disabled: !canSave,
                  loading: saveMutator.isLoading,
                  success: saveMutator.isSuccess && !draft.isDirty,
                  onClick: save
                }
              : null
          }
          onRoute={openRoute}
          onInsights={() => navigate(links.requestsFor({ virtualModelId: [virtualModel.id] }))}
          onPanel={togglePanel}
        />
      )}

      <BannerSlot $insetRight={insetRight}>
        {historyOpen && (
          <Banner $tone="neutral">
            <BannerText>
              {previewVersion ? (
                <>
                  Viewing <strong>v{previewVersion.number}</strong>
                  {previewVersion.id == liveId ? ', the live version' : ''} ·{' '}
                  {formatRelativeTime(previewVersion.createdAt)}
                </>
              ) : previewId ? (
                'Loading version…'
              ) : (
                <>
                  Viewing your <strong>current draft</strong>
                </>
              )}
            </BannerText>
            <BannerActions>
              {previewVersion && previewVersion.id != liveId && canWrite && (
                <Button
                  size="2"
                  iconLeft={<RiArrowGoBackLine />}
                  loading={rollbackMutator.isLoading}
                  disabled={saveMutator.isLoading}
                  onClick={() => restore(previewVersion)}
                >
                  Restore This Version
                </Button>
              )}
              <Button size="2" variant="outline" onClick={closePanel}>
                Back to Editor
              </Button>
            </BannerActions>
          </Banner>
        )}

        {!historyOpen && draft.isDirty && saveMutator.error && (
          <Banner $tone="red" role="alert">
            <BannerText>
              <saveMutator.RenderError />
            </BannerText>
          </Banner>
        )}

        {!historyOpen && draft.isStale && (
          <Banner $tone="orange">
            <BannerText>
              <strong>v{liveNumber}</strong> was saved while you were editing a draft of v
              {draft.baseVersion?.number ?? '?'}. Saving your draft replaces it.
            </BannerText>
            <BannerActions>
              <Button size="2" variant="outline" onClick={draft.discard}>
                Discard My Draft
              </Button>
              <Button size="2" variant="outline" onClick={draft.keepEditing}>
                Keep Editing
              </Button>
            </BannerActions>
          </Banner>
        )}

        {config?.disabled ? (
          <Banner $tone="red">
            <BannerText>
              The AI gateway is disabled for this instance, so every request is rejected.
              {config.disabled.reason ? ` ${config.disabled.reason}` : ''}
            </BannerText>
          </Banner>
        ) : config?.billingRestriction ? (
          <Banner $tone="orange">
            <BannerText>
              Requests billed through Metorial are paused for this instance. Requests through
              your own provider connections keep working.
              {config.billingRestriction.reason ? ` ${config.billingRestriction.reason}` : ''}
            </BannerText>
          </Banner>
        ) : null}

        {warnings.map((warning, index) => (
          <Banner key={index} $tone="orange">
            <BannerText>{warning.message}</BannerText>
          </Banner>
        ))}
      </BannerSlot>

      {historyOpen && (
        <VirtualModelHistoryPanel
          versions={versions}
          liveId={liveId}
          selectedId={previewId}
          hasDraft={draft.isDirty}
          draftBaseNumber={draft.baseVersion?.number ?? null}
          highlight={highlight}
          onHighlightChange={setHighlight}
          onSelect={selectVersion}
          onClose={closePanel}
        />
      )}

      {panel == 'settings' && (
        <VirtualModelSettingsPanel
          instanceId={instanceId}
          virtualModel={virtualModel}
          draft={draft}
          canWrite={canWrite}
          onClose={closePanel}
        />
      )}

      {showInspector && selection && (
        <VirtualModelInspector
          panelRef={inspectorRef}
          definition={draft.definition}
          update={draft.update}
          selection={selection}
          onSelect={select}
          slug={virtualModel.slug}
          issues={issues}
          readOnly={readOnly}
        />
      )}

      {!route && outlet}

      <Panel.Wrapper
        isOpen={!!route}
        width="min(960px, 94vw)"
        onOpenChange={open => {
          if (!open) closeRoute();
        }}
      >
        {routeContentRef.current && (
          <RoutePanelBody $flush={routeContentRef.current.route == 'test'}>
            <RoutePanelHead $flush={routeContentRef.current.route == 'test'}>
              <h2>{routeTitles[routeContentRef.current.route]}</h2>
              <NavIconButton icon={<RiCloseLine />} label="Close" onClick={closeRoute} />
            </RoutePanelHead>
            {routeContentRef.current.element}
          </RoutePanelBody>
        )}
      </Panel.Wrapper>
    </Root>
  );
};
