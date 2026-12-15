import { useVoxelEditor } from './editor/useVoxelEditor';
import { TopBar } from './components/TopBar';
import { LeftToolPanel } from './components/LeftToolPanel';
import { ViewportArea } from './components/ViewportArea';
import { RightInspectorPanel } from './components/RightInspectorPanel';
import { StatusBar } from './components/StatusBar';
import { OpenProjectModal } from './components/OpenProjectModal';

export default function App() {
  const editor = useVoxelEditor();

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0e1015] text-[#e6e9ef] overflow-hidden">
      <TopBar
        projectName={editor.projectName}
        onProjectNameChange={editor.setProjectName}
        isDirty={editor.isDirty}
        canUndo={editor.canUndo}
        canRedo={editor.canRedo}
        onNew={editor.createNewProject}
        onOpen={() => editor.setOpenModalVisible(true)}
        onDuplicateProject={editor.duplicateCurrentProject}
        onSave={editor.saveLocalProject}
        onUndo={editor.undo}
        onRedo={editor.redo}
        onExport={editor.exportMfs}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <LeftToolPanel
          activeTool={editor.activeTool}
          onSelectTool={editor.setActiveTool}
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
          onToggleProjectionMode={editor.toggleProjectionMode}
          onFovChange={editor.setFov}
          onToggleShowPivot={editor.toggleShowPivot}
          onCameraPreset={editor.setCameraPreset}
          onFrameModel={editor.frameModel}
          onViewportAction={editor.handleViewportAction}
          onHoverChange={editor.setHoverHit}
        />

        <RightInspectorPanel
          projectName={editor.projectName}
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
          primarySelectedBlock={editor.primarySelectedBlock}
          proportionLock={editor.proportionLock}
          onToggleProportionLock={editor.toggleProportionLock}
          activeColor={editor.activeColor}
          activeMaterialId={editor.activeMaterialId}
          materials={editor.materials}
          onUpdateSelectedGeometry={editor.updateSelectedGeometry}
          onStepSelectedPosition={editor.stepSelectedPosition}
          onStepSelectedSize={editor.stepSelectedSize}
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
        />
      </div>

      <StatusBar
        blockCount={editor.blockCount}
        totalUnitVolume={editor.totalUnitVolume}
        spatialUnit={editor.spatialUnit}
        activeTool={editor.activeTool}
        symmetryX={editor.symmetryX}
        hoverHit={editor.hoverHit}
        blockMap={editor.blockMap}
        statusMessage={editor.statusMessage}
        errorMessage={editor.errorMessage}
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
    </div>
  );
}
