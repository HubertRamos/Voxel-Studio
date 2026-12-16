import { useRef } from 'react';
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
import { TutorialGuidePanel } from './components/TutorialGuidePanel';
import { TutorialSpotlightLayer } from './components/TutorialSpotlightLayer';
import {
  getComponentDisplayName,
  resolveBlockJointComponentId,
} from './entity/componentSystem';
import { resolveSelectablePartId } from './viewport/humanoidSkeletonBuilder';
import { useTutorial } from './tutorial/useTutorial';
import type { TutorialActionEvent } from './tutorial/types';

export default function App() {
  const tutorialSinkRef = useRef<(event: TutorialActionEvent) => void>(() => {});
  const editor = useVoxelEditor({
    onTutorialEvent: (ev) => tutorialSinkRef.current(ev),
  });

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

  const selectedComponent =
    editor.components.find((c) => c.id === editor.selectedComponentId) ?? null;
  const activeComponentName = selectedComponent
    ? getComponentDisplayName(selectedComponent)
    : null;
  const hasEntityRig =
    editor.studioMode === 'entity' || editor.components.length > 0;

  const activeEval = tutorial.currentEvaluation;
  const showFloatingGuide =
    tutorial.state.isRunning &&
    Boolean(tutorial.activeTutorial) &&
    Boolean(tutorial.currentStep) &&
    Boolean(activeEval);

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
        onOpenExportModal={() => editor.setExportModalVisible(true)}
        onOpenLearning={() => tutorial.openLearningCenter('tutorials')}
        tutorialActive={tutorial.state.isRunning}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <LeftToolPanel
          activeTool={editor.activeTool}
          onSelectTool={editor.setActiveTool}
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
          colorHistory={editor.colorHistory}
          materials={editor.materials}
          activeMaterialId={editor.activeMaterialId}
          onSelectMaterial={editor.setActiveMaterialId}
          onUpdateMaterial={editor.updateMaterial}
          onAddCustomMaterial={editor.addCustomMaterial}
        />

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
                onOpenFreeLearning={() => tutorial.openLearningCenter('free')}
              />
            ) : null
          }
        />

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
          suggestedTab={showFloatingGuide ? activeEval?.suggestedInspectorTab ?? null : null}
        />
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
        onCreate={editor.createNewProject}
      />

      <OpenProjectModal
        visible={editor.openModalVisible}
        savedProjects={editor.savedProjects}
        onClose={() => editor.setOpenModalVisible(false)}
        onSelectSaved={editor.loadProjectData}
        onDuplicateSaved={editor.duplicateSavedRecord}
        onDeleteSaved={editor.removeSavedProject}
        onImportMfsFile={editor.importMfsFromFile}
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
        tutorialState={tutorial.state}
        onClose={() => tutorial.setLearningModalVisible(false)}
        onStartTutorial={tutorial.startTutorial}
        onRestartTutorial={tutorial.restartTutorial}
        onSelectConcept={(id) => tutorial.setSelectedFreeConceptId(id)}
      />

      {showFloatingGuide && !tutorial.learningModalVisible && (
        <TutorialSpotlightLayer target={activeEval?.highlightTarget ?? null} />
      )}
    </div>
  );
}
