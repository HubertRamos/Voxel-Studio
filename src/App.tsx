import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useVoxelEditor } from './editor/useVoxelEditor';
import { TopBar } from './components/TopBar';
import { LeftToolPanel } from './components/LeftToolPanel';
import { ViewportArea } from './components/ViewportArea';
import { RightInspectorPanel } from './components/RightInspectorPanel';
import { StatusBar } from './components/StatusBar';
import { OpenProjectModal } from './components/OpenProjectModal';
import { NewProjectModal } from './components/NewProjectModal';
import { ExportModal } from './components/ExportModal';
import { LearningCenterModal } from './components/LearningCenterModal';
import { WelcomeStartModal } from './components/WelcomeStartModal';
import { TutorialGuidePanel } from './components/TutorialGuidePanel';
import { TutorialSpotlightLayer } from './components/TutorialSpotlightLayer';
import { AiLabDrawer } from './components/AiLabDrawer';
import { useAiLab } from './ai/useAiLab';
import {
  getComponentDisplayName,
  resolveBlockJointComponentId,
} from './entity/componentSystem';
import { resolveSelectablePartId } from './viewport/humanoidSkeletonBuilder';
import { useTutorial } from './tutorial/useTutorial';
import type { TutorialActionEvent } from './tutorial/types';
import type { TransformToolMode } from './types/voxel';
import {
  clampLeftPanelWidth,
  clampRightPanelWidth,
  loadWorkspacePrefs,
  resetWorkspaceLayoutPrefs,
  resolveCategoryForTool,
  saveWorkspacePrefs,
  type ExperienceMode,
  type WorkspaceCategoryId,
  type WorkspaceLayoutPrefs,
} from './ui/workspacePreferences';
import {
  buildStarterExampleProject,
  type StarterExampleId,
} from './ui/starterExamples';

type InspectorTab = 'selection' | 'entity' | 'groups' | 'asset';

export default function App() {
  const tutorialSinkRef = useRef<(event: TutorialActionEvent) => void>(() => {});
  const editor = useVoxelEditor({
    onTutorialEvent: (ev) => tutorialSinkRef.current(ev),
  });
  const aiLab = useAiLab();

  const [workspacePrefs, setWorkspacePrefs] = useState<WorkspaceLayoutPrefs>(() =>
    loadWorkspacePrefs(),
  );
  const [welcomeVisible, setWelcomeVisible] = useState<boolean>(
    () => !loadWorkspacePrefs().hasCompletedOnboarding,
  );
  const [requestedInspectorTab, setRequestedInspectorTab] = useState<{
    tab: InspectorTab;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    saveWorkspacePrefs(workspacePrefs);
  }, [workspacePrefs]);

  // Sync left workspace category automatically when user changes tool (e.g., via keyboard shortcut)
  const prevToolRef = useRef(editor.activeTool);
  useEffect(() => {
    if (prevToolRef.current !== editor.activeTool) {
      prevToolRef.current = editor.activeTool;
      const targetCat = resolveCategoryForTool(editor.activeTool);
      setWorkspacePrefs((prev) =>
        prev.activeCategory === targetCat
          ? prev
          : { ...prev, activeCategory: targetCat },
      );
    }
  }, [editor.activeTool]);

  const hoveredRawCompId = editor.hoverHit?.skeletonComponentId
    ? resolveSelectablePartId(
        editor.components,
        editor.hoverHit.skeletonComponentId,
        editor.workspaceMode,
      )
    : editor.hoverHit?.blockId
      ? (() => {
          const blk = editor.blockMap.get(editor.hoverHit.blockId);
          return blk
            ? resolveBlockJointComponentId(blk, editor.components, editor.groups)
            : null;
        })()
      : null;

  const hoveredComp = hoveredRawCompId
    ? editor.components.find((c) => c.id === hoveredRawCompId) ?? null
    : null;
  const hoveredPartLabel = hoveredComp ? getComponentDisplayName(hoveredComp) : null;

  const tutorial = useTutorial({
    studioMode: editor.studioMode,
    entityType: editor.entityType,
    workspaceMode: editor.workspaceMode,
    activeTool: editor.activeTool,
    paintMode: editor.paintMode,
    buildSize: editor.buildSize,
    selectedIds: editor.selectedIds,
    components: editor.components,
    selectedComponentId: editor.selectedComponentId,
    isolatedComponentId: editor.isolatedComponentId,
    activeGroupId: editor.activeGroupId,
    blockMap: editor.blockMap,
    poseRotations: editor.poseRotations,
    newProjectModalVisible: editor.newProjectModalVisible,
    openModalVisible: editor.openModalVisible,
    exportModalVisible: editor.exportModalVisible,
    hoveredComponentId: hoveredRawCompId,
  });
  tutorialSinkRef.current = tutorial.recordEvent;

  const activeEval = tutorial.currentEvaluation;
  const showFloatingGuide =
    tutorial.state.isRunning &&
    Boolean(tutorial.activeTutorial) &&
    Boolean(tutorial.currentStep) &&
    Boolean(activeEval);

  // Align panels gently when an active tutorial step points to a specific category or inspector tab
  const suggestedCategory = showFloatingGuide
    ? activeEval?.suggestedCategory ?? null
    : null;
  const suggestedInspectorTab = showFloatingGuide
    ? activeEval?.suggestedInspectorTab ?? null
    : null;

  useEffect(() => {
    if (!suggestedCategory) return;
    setWorkspacePrefs((prev) => ({
      ...prev,
      activeCategory: suggestedCategory,
      leftPanelOpen: true,
    }));
  }, [suggestedCategory]);

  useEffect(() => {
    if (!suggestedInspectorTab) return;
    setWorkspacePrefs((prev) =>
      prev.rightPanelOpen ? prev : { ...prev, rightPanelOpen: true },
    );
  }, [suggestedInspectorTab]);

  const markOnboardingDone = useCallback(() => {
    setWelcomeVisible(false);
    setWorkspacePrefs((prev) =>
      prev.hasCompletedOnboarding ? prev : { ...prev, hasCompletedOnboarding: true },
    );
  }, []);

  const handleSelectCategory = useCallback((category: WorkspaceCategoryId) => {
    setWorkspacePrefs((prev) => ({
      ...prev,
      activeCategory: category,
      leftPanelOpen: true,
    }));
  }, []);

  const handleToggleLeftPanel = useCallback(() => {
    setWorkspacePrefs((prev) => ({ ...prev, leftPanelOpen: !prev.leftPanelOpen }));
  }, []);

  const handleToggleRightPanel = useCallback(() => {
    setWorkspacePrefs((prev) => ({ ...prev, rightPanelOpen: !prev.rightPanelOpen }));
  }, []);

  const handleToggleSwapPanels = useCallback(() => {
    setWorkspacePrefs((prev) => ({ ...prev, swapSidePanels: !prev.swapSidePanels }));
  }, []);

  const handleExperienceModeChange = useCallback((mode: ExperienceMode) => {
    setWorkspacePrefs((prev) => ({ ...prev, experienceMode: mode }));
  }, []);

  const handleResetLayout = useCallback(() => {
    setWorkspacePrefs((prev) => resetWorkspaceLayoutPrefs(prev));
  }, []);

  const handleOpenInspectorTab = useCallback((tab: InspectorTab) => {
    setWorkspacePrefs((prev) =>
      prev.rightPanelOpen ? prev : { ...prev, rightPanelOpen: true },
    );
    setRequestedInspectorTab({ tab, nonce: Date.now() });
  }, []);

  const handleSelectTransformGizmo = useCallback(
    (mode: TransformToolMode) => {
      editor.setBlockGizmoMode(mode);
      if (editor.activeTool !== 'select') {
        editor.setActiveTool('select');
      }
    },
    [editor],
  );

  const handleOpenExportModal = useCallback(() => {
    editor.setExportModalVisible(true);
    tutorial.recordEvent({ type: 'opened_export_modal' });
  }, [editor, tutorial]);

  const handleCreateHumanoidQuick = useCallback(() => {
    editor.createNewProject({
      studioMode: 'entity',
      entityType: 'humanoid',
      assetType: 'character',
      projectName: 'Novo Personagem Humanoide',
    });
    handleOpenInspectorTab('entity');
  }, [editor, handleOpenInspectorTab]);

  const handleLoadStarterExample = useCallback(
    (exampleId: StarterExampleId) => {
      const project = buildStarterExampleProject(exampleId);
      editor.loadProjectData(project, `Exemplo: ${project.projectName}`);
      markOnboardingDone();
      if (project.metadata.entity?.studioMode === 'entity') {
        handleOpenInspectorTab('entity');
      }
      window.setTimeout(() => editor.frameModel(), 80);
    },
    [editor, handleOpenInspectorTab, markOnboardingDone],
  );

  // Pointer-capture drag-to-resize for left & right side panels
  const startResizeDrag = useCallback(
    (side: 'left' | 'right', e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const startX = e.clientX;
      const startWidth =
        side === 'left'
          ? workspacePrefs.leftPanelWidth
          : workspacePrefs.rightPanelWidth;
      const isSwapped = workspacePrefs.swapSidePanels;

      // Determine whether dragging right (+dx) increases or decreases panel width
      const deltaSign =
        side === 'left' ? (isSwapped ? -1 : 1) : isSwapped ? 1 : -1;

      const handleMove = (ev: PointerEvent) => {
        const dx = (ev.clientX - startX) * deltaSign;
        setWorkspacePrefs((prev) =>
          side === 'left'
            ? { ...prev, leftPanelWidth: clampLeftPanelWidth(startWidth + dx) }
            : { ...prev, rightPanelWidth: clampRightPanelWidth(startWidth + dx) },
        );
      };

      const handleUp = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
    },
    [
      workspacePrefs.leftPanelWidth,
      workspacePrefs.rightPanelWidth,
      workspacePrefs.swapSidePanels,
    ],
  );

  const selectedComponent =
    editor.components.find((c) => c.id === editor.selectedComponentId) ?? null;
  const activeComponentName = selectedComponent
    ? getComponentDisplayName(selectedComponent)
    : null;
  const hasEntityRig =
    editor.studioMode === 'entity' || editor.components.length > 0;

  const leftPanelElement = (
    <LeftToolPanel
      activeCategory={workspacePrefs.activeCategory}
      onSelectCategory={handleSelectCategory}
      panelOpen={workspacePrefs.leftPanelOpen}
      onTogglePanelOpen={handleToggleLeftPanel}
      panelWidth={workspacePrefs.leftPanelWidth}
      swapSidePanels={workspacePrefs.swapSidePanels}
      experienceMode={workspacePrefs.experienceMode}
      activeTool={editor.activeTool}
      onSelectTool={editor.setActiveTool}
      blockGizmoMode={editor.blockGizmoMode}
      onSelectTransformGizmo={handleSelectTransformGizmo}
      transformSpace={editor.transformSpace}
      onTransformSpaceChange={editor.setTransformSpace}
      pivotMode={editor.pivotMode}
      onPivotModeChange={editor.setPivotMode}
      proportionLock={editor.proportionLock}
      onToggleProportionLock={editor.toggleProportionLock}
      marqueeMode={editor.marqueeMode}
      onToggleMarqueeMode={() => editor.setMarqueeMode((v) => !v)}
      showPivot={editor.showPivot}
      onToggleShowPivot={editor.toggleShowPivot}
      paintMode={editor.paintMode}
      onPaintModeChange={editor.setPaintMode}
      paintSubTool={editor.paintSubTool}
      onPaintSubToolChange={editor.setPaintSubTool}
      activeTextureMapId={editor.activeTextureMapId}
      onSelectTextureMapId={editor.setActiveTextureMapId}
      activeFaceUv={editor.activeFaceUv}
      onActiveFaceUvChange={editor.setActiveFaceUv}
      selectedFacesCount={editor.selectedFaces.length}
      selectedCellsCount={editor.selectedCells.length}
      selectedBlocksCount={editor.selectedIds.length}
      hasCopiedFaceAppearance={Boolean(editor.copiedFaceAppearance)}
      cellGridCols={editor.cellGridCols}
      cellGridRows={editor.cellGridRows}
      onCellGridResolutionChange={editor.setCellGridResolution}
      showCellGrid={editor.showCellGrid}
      onToggleShowCellGrid={editor.toggleShowCellGrid}
      fillPreserveMode={editor.fillPreserveMode}
      onFillPreserveModeChange={editor.setFillPreserveMode}
      onApplyCellResolutionToFaces={editor.applyCellResolutionToSelectedFaces}
      onApplyCellResolutionToBlocks={editor.applyCellResolutionToSelectedBlocks}
      onFillSelectedBlocksAllFaces={editor.fillSelectedBlocksAllFaces}
      onPaintSelectedCells={editor.paintSelectedCells}
      onEraseSelectedCells={editor.eraseSelectedCells}
      onClearCellSelection={editor.clearCellSelection}
      onPaintSelectedFaces={editor.paintSelectedFaces}
      onEraseSelectedFacesPaint={editor.eraseSelectedFacesPaint}
      onCopyFaceProperties={editor.copyFaceProperties}
      onPasteFaceProperties={editor.pasteFaceProperties}
      onSelectAllFacesOfSelectedBlocks={editor.selectAllFacesOfSelectedBlocks}
      onClearFaceSelection={editor.clearFaceSelection}
      buildSize={editor.buildSize}
      onBuildSizeChange={editor.setBuildSize}
      snapMode={editor.snapMode}
      onSnapModeChange={editor.setSnapMode}
      symmetryX={editor.symmetryX}
      onToggleSymmetryX={editor.toggleSymmetryX}
      activeColor={editor.activeColor}
      onSelectColor={editor.selectColor}
      colorStudio={editor.colorStudio}
      onToggleFavoriteColor={editor.toggleFavoriteColor}
      onSetActiveFavoriteSet={editor.setActiveFavoriteSet}
      onCreateFavoriteSet={editor.createFavoriteSet}
      onRenameFavoriteSet={editor.renameFavoriteSet}
      onDeleteFavoriteSet={editor.deleteFavoriteSet}
      onClearRecentColors={editor.clearRecentColors}
      onSetActivePalette={editor.setActivePalette}
      onCreatePalette={editor.createPalette}
      onRenamePalette={editor.renamePalette}
      onDuplicatePalette={editor.duplicatePalette}
      onDeletePalette={editor.deletePalette}
      onAddColorToPalette={editor.addColorToPalette}
      onUpdateColorInPalette={editor.updateColorInPalette}
      onRemoveColorFromPalette={editor.removeColorFromPalette}
      materials={editor.materials}
      activeMaterialId={editor.activeMaterialId}
      onSelectMaterial={editor.setActiveMaterialId}
      onUpdateMaterial={editor.updateMaterial}
      onAddCustomMaterial={editor.addCustomMaterial}
      hasEntityRig={hasEntityRig}
      activeComponentName={hasEntityRig ? activeComponentName : null}
      workspaceMode={editor.workspaceMode}
      onWorkspaceModeChange={editor.setWorkspaceMode}
      showSkeletonGuide={editor.showSkeletonGuide}
      showGeometry={editor.showGeometry}
      showJoints={editor.showJoints}
      showGuides={editor.showGuides}
      showConnectionPoints={editor.showConnectionPoints}
      showBindingLinks={editor.showBindingLinks}
      onToggleShowSkeletonGuide={editor.toggleShowSkeletonGuide}
      onToggleShowGeometry={editor.toggleShowGeometry}
      onToggleShowJoints={editor.toggleShowJoints}
      onToggleShowGuides={editor.toggleShowGuides}
      onToggleShowConnectionPoints={editor.toggleShowConnectionPoints}
      onToggleShowBindingLinks={editor.toggleShowBindingLinks}
      onResetAllPoses={editor.resetAllJointPoses}
      onAddBaseBody={editor.addBaseBodyToProject}
      onCreateHumanoidQuick={handleCreateHumanoidQuick}
      blockCount={editor.blockCount}
      totalUnitVolume={editor.totalUnitVolume}
      uniqueColorsCount={editor.uniqueColorsCount}
      groups={editor.groups}
      layers={editor.layers}
      onCreateGroup={editor.createGroup}
      onToggleGroupVisible={editor.toggleGroupVisible}
      onToggleGroupLocked={editor.toggleGroupLocked}
      onSelectGroupBlocks={editor.selectGroupBlocks}
      onToggleLayerVisible={editor.toggleLayerVisible}
      onToggleLayerLocked={editor.toggleLayerLocked}
      onOpenInspectorTab={handleOpenInspectorTab}
      onNewProject={() => editor.setNewProjectModalVisible(true)}
      onOpenProject={() => editor.setOpenModalVisible(true)}
      onSaveProject={editor.saveLocalProject}
      onDuplicateProject={editor.duplicateCurrentProject}
      onExportMfs={editor.exportMfs}
      onOpenExportModal={handleOpenExportModal}
      onOpenWelcome={() => setWelcomeVisible(true)}
      onStartTutorial={(tutId) => {
        markOnboardingDone();
        tutorial.startTutorial(tutId);
      }}
      onOpenLearningArticle={(articleId) =>
        tutorial.openLearningCenter('modules', articleId)
      }
      onOpenLearningCenter={() => tutorial.openLearningCenter('modules')}
      randomBrushSettings={editor.randomBrushSettings}
      onRandomBrushSettingsChange={editor.setRandomBrushSettings}
      favoriteBrushBlocks={editor.favoriteBrushBlocks}
      onAddSelectedBlockToBrushFavorites={editor.addSelectedBlockToBrushFavorites}
      onRemoveBrushFavoriteBlock={editor.removeBrushFavoriteBlock}
      hasStagedRandomBrush={editor.hasStagedRandomBrush}
      randomBrushPreviewPlan={editor.randomBrushPreviewPlan}
      onConfirmStagedRandomBrush={editor.confirmStagedRandomBrush}
      onCancelStagedRandomBrush={editor.cancelStagedRandomBrush}
      onRepeatLastRandomBrush={editor.repeatLastRandomBrush}
      canRepeatLastRandomBrush={editor.canRepeatLastRandomBrush}
      onGenerateNewRandomBrushSeed={editor.generateNewRandomBrushSeed}
    />
  );

  const leftResizeHandle = workspacePrefs.leftPanelOpen ? (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Redimensionar painel de ferramentas"
      data-testid="resize-left-panel-handle"
      onPointerDown={(e) => startResizeDrag('left', e)}
      className="w-1 shrink-0 cursor-col-resize bg-transparent hover:bg-amber-500/50 active:bg-amber-400 transition-colors"
    />
  ) : null;

  const rightResizeHandle = workspacePrefs.rightPanelOpen ? (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Redimensionar inspetor"
      data-testid="resize-right-panel-handle"
      onPointerDown={(e) => startResizeDrag('right', e)}
      className="w-1 shrink-0 cursor-col-resize bg-transparent hover:bg-amber-500/50 active:bg-amber-400 transition-colors"
    />
  ) : null;

  const rightPanelElement = (
    <RightInspectorPanel
      projectName={editor.projectName}
      studioMode={editor.studioMode}
      entityType={editor.entityType}
      activeComponentLabel={hasEntityRig ? activeComponentName : null}
      workspaceMode={editor.workspaceMode}
      onWorkspaceModeChange={editor.setWorkspaceMode}
      components={editor.components}
      selectedComponentId={editor.selectedComponentId}
      isolatedComponentId={editor.isolatedComponentId}
      blockMap={editor.blockMap}
      poseRotations={editor.poseRotations}
      anchors={editor.anchors}
      selectedAnchorId={editor.selectedAnchorId}
      onSelectComponent={editor.selectComponent}
      onToggleComponentVisible={editor.toggleComponentVisible}
      onSetComponentsVisibility={editor.setComponentsVisibilityByIds}
      onRestoreAllVisibility={editor.restoreAllVisibility}
      onToggleComponentLocked={editor.toggleComponentLocked}
      onIsolateComponent={editor.isolateComponent}
      onAddChildComponent={editor.addChildComponent}
      onRenameComponent={editor.renameComponent}
      onReparentComponent={editor.reparentComponentById}
      onReorderComponent={editor.reorderComponent}
      onRemoveComponent={editor.removeComponent}
      onSelectComponentBlocks={editor.selectComponentBlocks}
      onAssignSelectedToComponent={editor.assignSelectedToComponent}
      bindingDiagnostics={editor.bindingDiagnostics}
      onCreateAnatomicalSubGroup={editor.createAnatomicalSubGroup}
      onBindGroupToComponent={editor.bindGroupToComponent}
      onSetGroupSecondaryBinding={editor.setGroupSecondaryBinding}
      onBindSelectedBlocksToComponent={editor.bindSelectedBlocksToComponent}
      onSetSelectedBlocksSecondaryBinding={editor.setSelectedBlocksSecondaryBinding}
      onTransferSelectedBlocksToGroup={editor.transferSelectedBlocksToGroup}
      onSplitSelectedBlocksToSubGroup={editor.splitSelectedBlocksToSubGroup}
      onSelectUnboundBlocks={() => {
        if (editor.bindingDiagnostics.unboundBlockIds.length > 0) {
          editor.setSelectedIds(editor.bindingDiagnostics.unboundBlockIds);
        }
      }}
      onInsertStarterBlock={editor.insertStarterBlockInComponent}
      onDuplicateComponentGeometry={editor.duplicateComponentGeometry}
      onMirrorComponentGeometry={editor.mirrorComponentGeometry}
      onClearComponentGeometry={editor.clearComponentGeometry}
      onReplaceComponentFromSelection={editor.replaceComponentGeometryFromSelection}
      onUpdateComponentPivot={editor.updateComponentPivot}
      onUpdateComponentOrientation={editor.updateComponentOrientation}
      onUpdateComponentOffset={editor.updateComponentOffset}
      onUpdateComponentAxes={editor.updateComponentAxes}
      onUpdateComponentLimits={editor.updateComponentLimits}
      onAutoCenterComponentPivot={editor.autoCenterPivotOnPart}
      onSetPoseRotation={editor.setJointPoseRotation}
      onResetJointPose={editor.resetJointPose}
      onResetAllPoses={editor.resetAllJointPoses}
      onSelectAnchor={editor.selectAnchor}
      onAddAnchor={editor.addAnchorPoint}
      onUpdateAnchor={editor.updateAnchorPoint}
      onDeleteAnchor={editor.deleteAnchorPoint}
      baseBodies={editor.baseBodies}
      onAddBaseBody={editor.addBaseBodyToProject}
      onReplaceBaseBody={editor.replaceBaseBody}
      onRemoveBaseBodyGeometry={editor.removeBaseBodyGeometry}
      assetType={editor.assetType}
      onAssetTypeChange={editor.setAssetType}
      spatialUnit={editor.spatialUnit}
      transform={editor.transform}
      showPivot={editor.showPivot}
      onToggleShowPivot={editor.toggleShowPivot}
      onPivotCoordChange={editor.setPivotCoord}
      onResetPivotToOrigin={editor.resetPivotToOrigin}
      onSnapPivotToBase={editor.snapPivotToModelBase}
      categoryData={editor.categoryData}
      onUpdateCategoryField={editor.updateCategoryField}
      blockCount={editor.blockCount}
      totalUnitVolume={editor.totalUnitVolume}
      uniqueColorsCount={editor.uniqueColorsCount}
      bounds={editor.modelBounds}
      isDirty={editor.isDirty}
      selectedIds={editor.selectedIds}
      selectedFaces={editor.selectedFaces}
      onDeselectFace={editor.deselectFace}
      onClearFaceSelection={editor.clearFaceSelection}
      onPaintSelectedFaces={editor.paintSelectedFaces}
      onEraseSelectedFacesPaint={editor.eraseSelectedFacesPaint}
      onCopyFaceProperties={editor.copyFaceProperties}
      onPasteFaceProperties={editor.pasteFaceProperties}
      hasCopiedFaceAppearance={Boolean(editor.copiedFaceAppearance)}
      primarySelectedBlock={editor.primarySelectedBlock}
      proportionLock={editor.proportionLock}
      onToggleProportionLock={editor.toggleProportionLock}
      activeColor={editor.activeColor}
      activeMaterialId={editor.activeMaterialId}
      materials={editor.materials}
      onUpdateSelectedGeometry={editor.updateSelectedGeometry}
      onStepSelectedPosition={editor.stepSelectedPosition}
      onStepSelectedSize={editor.stepSelectedSize}
      pivotMode={editor.pivotMode}
      cursor3d={editor.cursor3d}
      onCursor3dChange={editor.setCursor3d}
      onSnapCursor3dToSelection={editor.snapCursor3dToSelection}
      customPivot={editor.customPivot}
      onCustomPivotChange={editor.setCustomPivot}
      onSnapCustomPivotToSelection={editor.snapCustomPivotToSelection}
      onUpdateSelectedTransform={editor.updateSelectedTransform}
      onResetSelectedTransform={editor.resetSelectedTransform}
      onDeselectBlockId={editor.deselectBlockId}
      onClearBlockSelection={editor.clearBlockSelection}
      onAddAdjacentToSelected={editor.addAdjacentToSelected}
      onPaintSelected={editor.paintSelectedBlocks}
      onApplyMaterialToSelected={editor.applyMaterialToSelected}
      onSubdivideSelected={editor.subdivideSelected}
      onMergeSelected={editor.mergeSelected}
      onDuplicateSelected={editor.duplicateSelected}
      onMirrorSelected={editor.mirrorSelected}
      onDeleteSelected={editor.deleteSelectedBlocks}
      groups={editor.groups}
      layers={editor.layers}
      activeGroupId={editor.activeGroupId}
      onSetActiveGroupId={editor.setActiveGroupId}
      activeLayerId={editor.activeLayerId}
      onSetActiveLayerId={editor.setActiveLayerId}
      onCreateGroup={editor.createGroup}
      onRenameGroup={editor.renameGroup}
      onReorderGroup={editor.reorderGroup}
      onToggleGroupVisible={editor.toggleGroupVisible}
      onToggleGroupLocked={editor.toggleGroupLocked}
      onSelectGroupBlocks={editor.selectGroupBlocks}
      onAssignSelectedToGroup={editor.assignSelectedToGroup}
      onMoveGroupBlocks={editor.moveGroupBlocks}
      onDuplicateGroup={editor.duplicateGroup}
      onApplyMaterialToGroup={editor.applyMaterialToGroup}
      onToggleLayerVisible={editor.toggleLayerVisible}
      onToggleLayerLocked={editor.toggleLayerLocked}
      analyzing={editor.analyzing}
      analysisResult={editor.analysisResult}
      analysisError={editor.analysisError}
      onAnalyzeModel={editor.analyzeModel}
      suggestedTab={suggestedInspectorTab}
      requestedTab={requestedInspectorTab}
      panelOpen={workspacePrefs.rightPanelOpen}
      onTogglePanelOpen={handleToggleRightPanel}
      panelWidth={workspacePrefs.rightPanelWidth}
      swapSidePanels={workspacePrefs.swapSidePanels}
      experienceMode={workspacePrefs.experienceMode}
    />
  );

  const viewportElement = (
    <ViewportArea
      engineRef={editor.engineRef}
      initialBlocks={editor.blockMap}
      initialMaterials={editor.materials}
      initialHiddenGroups={editor.hiddenGroupIds}
      initialHiddenLayers={editor.hiddenLayerIds}
      initialTool={editor.activeTool}
      initialColor={editor.activeColor}
      initialBuildSize={editor.buildSize}
      initialSnapMode={editor.snapMode}
      initialSymmetryX={editor.symmetryX}
      initialProjectionMode={editor.projectionMode}
      initialFov={editor.fov}
      initialPivot={editor.transform.pivot}
      initialShowPivot={editor.showPivot}
      projectionMode={editor.projectionMode}
      fov={editor.fov}
      showPivot={editor.showPivot}
      hasEntityRig={hasEntityRig}
      activeComponentLabel={hasEntityRig ? activeComponentName : null}
      activeTool={editor.activeTool}
      onSelectTool={editor.setActiveTool}
      workspaceMode={editor.workspaceMode}
      gizmoMode={editor.gizmoMode}
      showSkeletonGuide={editor.showSkeletonGuide}
      showGeometry={editor.showGeometry}
      showJoints={editor.showJoints}
      showGuides={editor.showGuides}
      showConnectionPoints={editor.showConnectionPoints}
      showBindingLinks={editor.showBindingLinks}
      unboundBlockCount={editor.bindingDiagnostics.unboundBlockIds.length}
      onWorkspaceModeChange={editor.setWorkspaceMode}
      onGizmoModeChange={editor.setGizmoMode}
      onToggleShowSkeletonGuide={editor.toggleShowSkeletonGuide}
      onToggleShowGeometry={editor.toggleShowGeometry}
      onToggleShowJoints={editor.toggleShowJoints}
      onToggleShowGuides={editor.toggleShowGuides}
      onToggleShowConnectionPoints={editor.toggleShowConnectionPoints}
      onToggleShowBindingLinks={editor.toggleShowBindingLinks}
      onFocusUnboundBlocks={() => {
        if (!editor.showBindingLinks) editor.toggleShowBindingLinks();
        if (editor.bindingDiagnostics.unboundBlockIds.length > 0) {
          editor.setSelectedIds(editor.bindingDiagnostics.unboundBlockIds);
        }
      }}
      onResetAllPoses={editor.resetAllJointPoses}
      onToggleProjectionMode={editor.toggleProjectionMode}
      onFovChange={editor.setFov}
      onToggleShowPivot={editor.toggleShowPivot}
      onCameraPreset={editor.setCameraPreset}
      onFrameModel={editor.frameModel}
      onViewportAction={editor.handleViewportAction}
      onHoverChange={editor.setHoverHit}
      onCellStrokeStep={editor.handleCellStrokeStep}
      onCellStrokeEnd={editor.handleCellStrokeEnd}
      onSelectComponent={editor.selectComponent}
      onSelectAnchor={editor.selectAnchor}
      onUpdateComponentPivot={editor.updateComponentPivot}
      onUpdateComponentOrientation={editor.updateComponentOrientation}
      onUpdateComponentOffset={editor.updateComponentOffset}
      onUpdateJointPose={editor.setJointPoseTuple}
      onUpdateAnchorTransform={editor.updateAnchorTransformFromViewport}
      blockGizmoMode={editor.blockGizmoMode}
      onBlockGizmoModeChange={editor.setBlockGizmoMode}
      transformSpace={editor.transformSpace}
      onTransformSpaceChange={editor.setTransformSpace}
      pivotMode={editor.pivotMode}
      onPivotModeChange={editor.setPivotMode}
      proportionLock={editor.proportionLock}
      onToggleProportionLock={editor.toggleProportionLock}
      snapSettings={editor.snapSettings}
      onSnapSettingsChange={editor.setSnapSettings}
      marqueeMode={editor.marqueeMode}
      onToggleMarqueeMode={() => editor.setMarqueeMode((v) => !v)}
      selectedCount={editor.selectedIds.length}
      gizmoDragPreview={editor.gizmoDragPreview}
      onBlockGizmoPreview={editor.setGizmoDragPreview}
      onCommitBlockTransforms={editor.commitFreeBlockTransforms}
      onMarqueeSelect={editor.handleMarqueeSelect}
      onClearBlockSelection={editor.clearBlockSelection}
      onSetCursor3d={editor.setCursor3d}
      onRandomBrushStrokeStart={editor.handleRandomBrushStrokeStart}
      onRandomBrushStrokeStep={editor.handleRandomBrushStrokeStep}
      onRandomBrushStrokeEnd={editor.handleRandomBrushStrokeEnd}
      onRandomBrushHoverContext={editor.handleRandomBrushHoverContext}
      hasStagedRandomBrush={editor.hasStagedRandomBrush}
      randomBrushPreviewPlan={editor.randomBrushPreviewPlan}
      onConfirmStagedRandomBrush={editor.confirmStagedRandomBrush}
      onCancelStagedRandomBrush={editor.cancelStagedRandomBrush}
      tutorialHighlightId={
        showFloatingGuide ? activeEval?.skeletonHighlightId ?? null : null
      }
      tutorialSecondaryIds={
        showFloatingGuide ? activeEval?.skeletonSecondaryIds : undefined
      }
      tutorialOverlay={
        showFloatingGuide &&
        tutorial.activeTutorial &&
        tutorial.currentStep &&
        activeEval ? (
          <TutorialGuidePanel
            tutorial={tutorial.activeTutorial}
            step={tutorial.currentStep}
            stepIndex={tutorial.state.currentStepIndex}
            evaluation={activeEval}
            isMinimized={tutorial.state.isMinimized}
            isTutorialCompleted={tutorial.isTutorialCompleted}
            blockedAdvanceHint={tutorial.blockedAdvanceHint}
            hoveredPartLabel={hoveredPartLabel}
            activePartLabel={activeComponentName}
            onPrev={tutorial.prevStep}
            onNext={tutorial.nextStep}
            onRepeatStep={tutorial.repeatCurrentStep}
            onRestartTutorial={() =>
              tutorial.restartTutorial(tutorial.activeTutorial!.id)
            }
            onToggleMinimize={tutorial.toggleMinimizeTutorial}
            onExit={tutorial.pauseAndExitTutorial}
            onOpenFreeLearning={() => tutorial.openLearningCenter('modules')}
          />
        ) : null
      }
    />
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0e1015] text-[#e6e9ef] overflow-hidden">
      <TopBar
        projectName={editor.projectName}
        onProjectNameChange={editor.setProjectName}
        studioMode={editor.studioMode}
        entityType={editor.entityType}
        isDirty={editor.isDirty}
        canUndo={editor.canUndo}
        canRedo={editor.canRedo}
        onNew={() => editor.setNewProjectModalVisible(true)}
        onOpen={() => editor.setOpenModalVisible(true)}
        onDuplicateProject={editor.duplicateCurrentProject}
        onSave={editor.saveLocalProject}
        onUndo={editor.undo}
        onRedo={editor.redo}
        onExport={editor.exportMfs}
        onOpenExportModal={handleOpenExportModal}
        onOpenLearning={() => tutorial.openLearningCenter('modules')}
        onOpenWelcome={() => setWelcomeVisible(true)}
        tutorialActive={tutorial.state.isRunning}
        experienceMode={workspacePrefs.experienceMode}
        onExperienceModeChange={handleExperienceModeChange}
        leftPanelOpen={workspacePrefs.leftPanelOpen}
        onToggleLeftPanel={handleToggleLeftPanel}
        rightPanelOpen={workspacePrefs.rightPanelOpen}
        onToggleRightPanel={handleToggleRightPanel}
        swapSidePanels={workspacePrefs.swapSidePanels}
        onToggleSwapSidePanels={handleToggleSwapPanels}
        onResetLayout={handleResetLayout}
        aiLabOpen={aiLab.isOpen}
        aiLabProcessingCount={aiLab.activeProcessingCount}
        aiLabReadyCount={aiLab.readyCount}
        onToggleAiLab={() => {
          if (aiLab.isOpen) {
            if (aiLab.isMinimized) aiLab.setIsMinimized(false);
            else aiLab.closeAiLab();
          } else {
            aiLab.openAiLab();
          }
        }}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {workspacePrefs.swapSidePanels ? (
          <>
            {rightPanelElement}
            {rightResizeHandle}
            {viewportElement}
            {leftResizeHandle}
            {leftPanelElement}
          </>
        ) : (
          <>
            {leftPanelElement}
            {leftResizeHandle}
            {viewportElement}
            {rightResizeHandle}
            {rightPanelElement}
          </>
        )}
      </div>

      <StatusBar
        blockCount={editor.blockCount}
        totalUnitVolume={editor.totalUnitVolume}
        spatialUnit={editor.spatialUnit}
        activeTool={editor.activeTool}
        paintMode={editor.paintMode}
        paintSubTool={editor.paintSubTool}
        selectedFacesCount={editor.selectedFaces.length}
        selectedCellsCount={editor.selectedCells.length}
        blockGizmoMode={editor.blockGizmoMode}
        transformSpace={editor.transformSpace}
        symmetryX={editor.symmetryX}
        activeComponentName={hasEntityRig ? activeComponentName : null}
        workspaceMode={hasEntityRig ? editor.workspaceMode : undefined}
        hoverHit={editor.hoverHit}
        blockMap={editor.blockMap}
        statusMessage={editor.statusMessage}
        errorMessage={editor.errorMessage}
      />

      <NewProjectModal
        visible={editor.newProjectModalVisible}
        defaultAssetType={editor.assetType}
        onClose={() => editor.setNewProjectModalVisible(false)}
        onCreate={(payload) => {
          markOnboardingDone();
          editor.createNewProject(payload);
        }}
      />

      <OpenProjectModal
        visible={editor.openModalVisible}
        savedProjects={editor.savedProjects}
        onClose={() => editor.setOpenModalVisible(false)}
        onSelectSaved={(proj, label) => {
          markOnboardingDone();
          editor.loadProjectData(proj, label);
        }}
        onDuplicateSaved={editor.duplicateSavedRecord}
        onDeleteSaved={editor.removeSavedProject}
        onImportMfsFile={async (file) => {
          markOnboardingDone();
          await editor.importMfsFromFile(file);
        }}
      />

      <ExportModal
        visible={editor.exportModalVisible}
        projectName={editor.projectName}
        blockCount={editor.blockCount}
        componentCount={editor.components.length}
        anchorCount={editor.anchors.length}
        onClose={() => editor.setExportModalVisible(false)}
        onExportMfs={editor.exportMfs}
        onExportGltf={editor.exportGltfOrGlb}
        onPreviewImage={editor.previewVisualImage}
        onExportImage={editor.exportVisualImage}
      />

      <LearningCenterModal
        visible={tutorial.learningModalVisible}
        initialTab={tutorial.learningInitialTab}
        selectedConceptId={tutorial.selectedFreeConceptId}
        selectedArticleId={tutorial.selectedArticleId}
        tutorialState={tutorial.state}
        onClose={() => tutorial.setLearningModalVisible(false)}
        onStartTutorial={(tutId) => {
          markOnboardingDone();
          tutorial.startTutorial(tutId);
        }}
        onRestartTutorial={(tutId) => {
          markOnboardingDone();
          tutorial.restartTutorial(tutId);
        }}
        onSelectConcept={(id) => tutorial.setSelectedFreeConceptId(id)}
        onSelectArticle={(id) => tutorial.setSelectedArticleId(id)}
      />

      <WelcomeStartModal
        visible={welcomeVisible && !tutorial.state.isRunning}
        experienceMode={workspacePrefs.experienceMode}
        savedProjectCount={editor.savedProjects.length}
        onChangeExperienceMode={handleExperienceModeChange}
        onCreateProject={() => {
          markOnboardingDone();
          editor.setNewProjectModalVisible(true);
        }}
        onOpenProject={() => {
          markOnboardingDone();
          editor.setOpenModalVisible(true);
        }}
        onLoadExample={handleLoadStarterExample}
        onOpenLearningCenter={() => {
          markOnboardingDone();
          tutorial.openLearningCenter('modules');
        }}
        onStartFirstTutorial={() => {
          markOnboardingDone();
          tutorial.startTutorial('tut_first_block');
        }}
        onSkip={markOnboardingDone}
      />

      {showFloatingGuide && !tutorial.learningModalVisible && (
        <TutorialSpotlightLayer target={activeEval?.highlightTarget ?? null} />
      )}

      <AiLabDrawer
        isOpen={aiLab.isOpen}
        isMinimized={aiLab.isMinimized}
        onClose={aiLab.closeAiLab}
        onToggleMinimize={aiLab.toggleMinimized}
        activeCategory={aiLab.activeCategory}
        onSelectCategory={aiLab.setActiveCategory}
        providerStatus={aiLab.providerStatus}
        statusLoading={aiLab.statusLoading}
        statusError={aiLab.statusError}
        onRefreshStatus={aiLab.refreshProviderStatus}
        tasks={aiLab.tasks}
        selectedTask={aiLab.selectedTask}
        onSelectTask={aiLab.setSelectedTaskId}
        onStartTextToVoxel={aiLab.startTextToVoxelTask}
        onCancelTask={aiLab.cancelTask}
        onRemoveTask={aiLab.removeTask}
        onApplyResult={editor.applyAiVoxelResult}
        currentBlockCount={editor.blockCount}
        currentUnitVolume={editor.totalUnitVolume}
        currentUniqueColors={editor.uniqueColorsCount}
        currentBounds={editor.modelBounds}
        currentSelectedCount={editor.selectedIds.length}
        spatialUnit={editor.spatialUnit}
        activePaletteColors={
          editor.colorStudio.palettes.find(
            (p) => p.id === editor.colorStudio.activePaletteId,
          )?.colors ?? []
        }
        analyzing={editor.analyzing}
        analysisResult={editor.analysisResult}
        analysisError={editor.analysisError}
        onAnalyzeModel={editor.analyzeModel}
      />
    </div>
  );
}
