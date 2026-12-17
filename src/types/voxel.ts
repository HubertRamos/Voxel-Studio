export type ToolId =
  | 'build'
  | 'erase'
  | 'select'
  | 'paint'
  | 'eyedropper'
  | 'move'
  | 'resize'
  | 'subdivide'
  | 'merge'
  | 'duplicate'
  | 'mirror'
  | 'random_brush';

export type CameraPreset = 'iso' | 'front' | 'right' | 'top';
export type CameraProjectionMode = 'perspective' | 'orthographic';

export type StudioMode = 'asset' | 'entity';
export type WorkspaceMode = 'sculpt' | 'pivot' | 'assembly' | 'rig_test';

export type EntityTemplateId =
  | 'humanoid'
  | 'quadruped'
  | 'creature'
  | 'insect'
  | 'bird'
  | 'serpentine'
  | 'mechanical'
  | 'custom'
  | (string & {});

export type BuiltinAssetCategoryId =
  | 'character'
  | 'creature'
  | 'weapon'
  | 'tool'
  | 'armor'
  | 'accessory'
  | 'resource'
  | 'item'
  | 'furniture'
  | 'station'
  | 'structure'
  | 'environment';

export type AssetCategoryId = BuiltinAssetCategoryId | (string & {});

export interface VoxelCoord {
  x: number;
  y: number;
  z: number;
}

export interface Vector3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface BlockSize {
  w: number;
  h: number;
  d: number;
}

export interface SpatialUnitConfig {
  baseUnitCm: number;
  label: string;
}

export interface BlockTransform {
  position: Vector3Tuple;
  rotation: Vector3Tuple;
  scale: Vector3Tuple;
}

export type TransformToolMode = 'translate' | 'rotate' | 'scale';
export type TransformSpace = 'world' | 'local';
export type TransformPivotMode =
  | 'block_center'
  | 'selection_center'
  | 'cursor_3d'
  | 'custom_pivot';

export interface TransformSnapSettings {
  positionEnabled: boolean;
  positionStep: number;
  rotationEnabled: boolean;
  rotationStepDeg: number;
  scaleEnabled: boolean;
  scaleStep: number;
}

export type BlockFaceId = 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz';

export interface FaceUvConfig {
  scaleX: number;
  scaleY: number;
  offsetX: number;
  offsetY: number;
  rotationDeg: number;
}

export interface FaceCellCoord {
  col: number;
  row: number;
}

export interface FaceCellPaint {
  color?: string;
  materialId?: string;
}

export interface FaceCellGrid {
  cols: number;
  rows: number;
  cells: Record<string, FaceCellPaint>;
}

export interface FaceAppearance {
  color?: string;
  materialId?: string;
  textureMapId?: string | null;
  uv?: FaceUvConfig;
  cellGrid?: FaceCellGrid;
}

export interface FaceSelectionKey {
  blockId: string;
  face: BlockFaceId;
}

export interface FaceCellSelectionKey {
  blockId: string;
  face: BlockFaceId;
  col: number;
  row: number;
}

export type PaintMode = 'cell' | 'face' | 'block' | 'selection';
export type PaintSubTool = 'brush' | 'fill' | 'select_face' | 'select_cell' | 'eraser';
export type FillPreserveMode = 'replace' | 'preserve_painted';

export interface CopiedFaceProperties {
  color: string;
  materialId: string;
  textureMapId: string | null;
  uv?: FaceUvConfig;
  cellGrid?: FaceCellGrid;
}

export type BaseBodyArchetypeId =
  | 'humanoid'
  | 'quadruped'
  | 'creature'
  | 'animal'
  | 'fantastic'
  | (string & {});

export type BaseBodyPresetId =
  | 'humanoid_basic'
  | 'humanoid_simplified'
  | 'humanoid_robust'
  | (string & {});

export interface MfsBaseBodyRecord {
  instanceId: string;
  presetId: BaseBodyPresetId;
  archetypeId: BaseBodyArchetypeId;
  name: string;
  createdAt: string;
}

export interface VoxelBlock {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: string;
  materialId: string;
  groupId?: string;
  layerId?: string;
  transform?: BlockTransform;
  jointComponentId?: string | null;
  secondaryJointComponentId?: string | null;
  secondaryWeight?: number;
  faces?: Partial<Record<BlockFaceId, FaceAppearance>>;
  baseBodyId?: string | null;
}

/** Legacy 1x1x1 voxel shape accepted when importing v1.0.0 / v1.1.0 .mfs files */
export interface LegacyVoxelData {
  x: number;
  y: number;
  z: number;
  color: string;
  groupId?: string;
  materialId?: string;
}

export interface MfsGroup {
  id: string;
  name: string;
  parentId?: string | null;
  visible: boolean;
  locked: boolean;
  layerId?: string;
  role?: string;
  jointComponentId?: string | null;
  secondaryJointComponentId?: string | null;
  secondaryWeight?: number;
}

export interface MfsLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
}

export interface MfsMaterial {
  id: string;
  name: string;
  baseColor: string;
  roughness: number;
  metalness: number;
  opacity: number;
  emissive: string;
  emissiveIntensity: number;
  textureMapId?: string | null;
}

export interface MfsTransform {
  origin: Vector3Tuple;
  pivot: Vector3Tuple;
  orientation: Vector3Tuple;
  scale: number;
}

export interface MfsCollider {
  id: string;
  shape: 'box' | 'capsule' | 'sphere';
  center: Vector3Tuple;
  size: Vector3Tuple;
  isTrigger?: boolean;
}

export type AnchorKind = 'grip' | 'socket' | 'interaction' | 'hinge' | 'mount' | 'custom';

export interface MfsAnchorPoint {
  id: string;
  kind: AnchorKind;
  label: string;
  position: Vector3Tuple;
  rotation?: Vector3Tuple;
  direction?: Vector3Tuple;
  parentComponentId?: string | null;
}

export interface AxisRotationLimit {
  min: number;
  max: number;
}

export interface JointRotationLimits {
  x: AxisRotationLimit;
  y: AxisRotationLimit;
  z: AxisRotationLimit;
}

export interface JointAxesConfig {
  x: boolean;
  y: boolean;
  z: boolean;
}

export interface ComponentGuideBounds {
  min: Vector3Tuple;
  max: Vector3Tuple;
}

export type ComponentKind = 'joint' | 'part' | 'group';
export type ComponentSide = 'center' | 'left' | 'right';

export interface EntityComponent {
  id: string;
  name: string;
  displayName?: string;
  parentId: string | null;
  groupId: string;
  kind: ComponentKind;
  side?: ComponentSide;
  mirrorComponentId?: string | null;
  pivot: Vector3Tuple;
  localOffset: Vector3Tuple;
  orientation: Vector3Tuple;
  localScale: Vector3Tuple;
  enabledAxes: JointAxesConfig;
  rotationLimits: JointRotationLimits;
  guideBounds?: ComponentGuideBounds | null;
  visible: boolean;
  locked: boolean;
  tags?: string[];
}

export interface MfsEntityData {
  studioMode: StudioMode;
  entityType: EntityTemplateId | null;
  components: EntityComponent[];
  assembled?: boolean;
}

export interface MfsJoint {
  id: string;
  name: string;
  parentJointId?: string | null;
  componentId?: string;
  pivot: Vector3Tuple;
  orientation?: Vector3Tuple;
  enabledAxes?: JointAxesConfig;
  rotationLimits?: JointRotationLimits;
}

export interface MfsSkeleton {
  rootJointId?: string | null;
  joints: MfsJoint[];
}

export interface MfsAnimation {
  id: string;
  name: string;
  fps: number;
  frames: number;
}

export type CategorySpecificData = Record<string, string | number | boolean | Vector3Tuple>;

export interface MfsMetadata {
  targetGame: 'MYTHFORGE FRONTIER' | (string & {});
  symmetryX: boolean;
  groups: MfsGroup[];
  layers: MfsLayer[];
  materials: MfsMaterial[];
  colliders: MfsCollider[];
  anchors: MfsAnchorPoint[];
  joints: MfsJoint[];
  skeleton: MfsSkeleton | null;
  animations: MfsAnimation[];
  entity?: MfsEntityData | null;
  baseBodies?: MfsBaseBodyRecord[];
  categoryData: CategorySpecificData;
  extensions: Record<string, unknown>;
}

export interface MfsProjectFile {
  format: 'MYTHFORGE_MFS';
  version: '1.4.0' | '1.3.0' | '1.2.0' | '1.1.0' | '1.0.0';
  projectId: string;
  projectName: string;
  assetType: AssetCategoryId;
  voxelUnit: number;
  spatialUnit: SpatialUnitConfig;
  createdAt: string;
  updatedAt: string;
  transform: MfsTransform;
  voxels: VoxelBlock[];
  metadata: MfsMetadata;
}

export interface SavedProjectRecord {
  projectId: string;
  projectName: string;
  assetType: AssetCategoryId;
  updatedAt: string;
  voxelCount: number;
  data: MfsProjectFile;
}

export interface ModelBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  width: number;
  height: number;
  depth: number;
}

export interface AssetAnalysisResult {
  category: {
    choice: string;
    confidence: number;
    probabilities: Record<string, number>;
  } | null;
  silhouette: {
    readable: boolean;
    probability: number;
    confidence: number;
  } | null;
  detail: {
    score: number;
    normalized: number;
    legend: Record<string, string>;
    confidence: number;
  } | null;
}

export type ExportProfileId = 'game' | 'web' | 'visual';
export type GltfExportFormat = 'glb' | 'gltf';
export type ImageExportFormat = 'png' | 'webp';
export type ImageExportMode = 'single' | 'spritesheet';

export interface GltfExportOptions {
  profile: 'game' | 'web';
  format: GltfExportFormat;
  includeJoints: boolean;
  includeConnectionPoints: boolean;
  includePose: boolean;
  scale: number;
  optimizeGeometry: boolean;
  embedExtensions: boolean;
}

export interface ImageExportOptions {
  format: ImageExportFormat;
  mode: ImageExportMode;
  width: number;
  height: number;
  transparentBackground: boolean;
  backgroundColor: string;
  cameraAngle: CameraPreset | 'current';
  spritesheetFrames: number;
  quality: number;
  includeHelpers: boolean;
}

export type RandomBrushOperationId =
  | 'place'
  | 'remove'
  | 'paint'
  | (string & {});

export type RandomBrushUnitMode = 'world' | 'screen';
export type RandomBrushStrokeMode = 'click' | 'continuous';
export type RandomBrushApplyMode = 'immediate' | 'confirm';
export type RandomBrushSurfaceMode = 'surface' | 'volumetric';

export type RandomBrushDistributionPattern =
  | 'uniform'
  | 'concentrated'
  | 'dispersed'
  | 'clustered'
  | 'organic'
  | 'directional';

export type RandomBrushPlaceSourceMode =
  | 'selected_block'
  | 'favorite_blocks'
  | 'random_dimensions';

export type RandomBrushRemoveSizePreference = 'any' | 'smaller' | 'larger';
export type RandomBrushRemoveDepthMode = 'surface' | 'volumetric';

export type RandomBrushPaintTargetScope = 'block' | 'face' | 'cell';
export type RandomBrushPaintColorSource =
  | 'palette'
  | 'favorites'
  | 'custom_list'
  | 'base_variation'
  | 'material_set';

export interface FavoriteBrushBlockTemplate {
  id: string;
  name: string;
  w: number;
  h: number;
  d: number;
  color: string;
  materialId: string;
}

export interface RandomBrushPlaceSettings {
  sourceMode: RandomBrushPlaceSourceMode;
  minCount: number;
  maxCount: number;
  minW: number;
  maxW: number;
  minH: number;
  maxH: number;
  minD: number;
  maxD: number;
  randomRotation: boolean;
  maxRotationDeg: number;
  minSpacing: number;
  placementProbability: number;
  allowOverlap: boolean;
}

export interface RandomBrushRemoveSettings {
  removalProbability: number;
  minCount: number;
  maxCount: number;
  sizePreference: RandomBrushRemoveSizePreference;
  depthMode: RandomBrushRemoveDepthMode;
  maxDepth: number;
  preserveMaterials: string[];
}

export interface RandomBrushPaintSettings {
  targetScope: RandomBrushPaintTargetScope;
  colorSource: RandomBrushPaintColorSource;
  customColors: string[];
  baseColor: string;
  variationCount: number;
  variationIntensity: number;
  satMin: number;
  satMax: number;
  lightMin: number;
  lightMax: number;
  hueJitter: number;
  varyMaterial: boolean;
  allowedMaterials: string[];
}

export interface RandomBrushFilters {
  selectedBlocksOnly: boolean;
  allowedMaterials: string[];
  allowedColors: string[];
  visibleFacesOnly: boolean;
  upwardFacesOnly: boolean;
  minBlockDim: number | null;
  maxBlockDim: number | null;
  ignoreLocked: boolean;
  ignoredGroupIds: string[];
}

export interface RandomBrushSymmetry {
  mirrorX: boolean;
  mirrorY: boolean;
  mirrorZ: boolean;
  center: Vector3Tuple;
}

export interface RandomBrushSettings {
  operation: RandomBrushOperationId;
  radius: number;
  unitMode: RandomBrushUnitMode;
  intensity: number;
  density: number;
  strokeMode: RandomBrushStrokeMode;
  strokeSpacing: number;
  strokeFrequencyMs: number;
  applyMode: RandomBrushApplyMode;
  surfaceMode: RandomBrushSurfaceMode;
  distribution: RandomBrushDistributionPattern;
  distributionIntensity: number;
  directionalAngleDeg: number;
  seed: number;
  lockSeed: boolean;
  place: RandomBrushPlaceSettings;
  remove: RandomBrushRemoveSettings;
  paint: RandomBrushPaintSettings;
  filters: RandomBrushFilters;
  symmetry: RandomBrushSymmetry;
}

export interface RandomBrushHitContext {
  worldPoint: Vector3Tuple;
  faceNormal: Vector3Tuple;
  hitCell: VoxelCoord;
  blockId: string | null;
  faceId: BlockFaceId | null;
  isGround: boolean;
  effectiveRadius?: number;
}

export interface RandomBrushPlannedFacePaint {
  blockId: string;
  face: BlockFaceId;
  color?: string;
  materialId?: string;
  worldCenter: Vector3Tuple;
  normal: Vector3Tuple;
  size: { u: number; v: number };
}

export interface RandomBrushPlannedCellPaint {
  blockId: string;
  face: BlockFaceId;
  col: number;
  row: number;
  cols: number;
  rows: number;
  color: string;
  materialId: string;
  worldCenter: Vector3Tuple;
  normal: Vector3Tuple;
  cellWidth: number;
  cellHeight: number;
}

export interface RandomBrushPlannedBlockPaint {
  blockId: string;
  color: string;
  materialId: string;
}

export interface RandomBrushPlan {
  operation: RandomBrushOperationId;
  seedUsed: number;
  effectiveRadius: number;
  anchorPoint: Vector3Tuple;
  anchorNormal: Vector3Tuple;
  addBlocks: VoxelBlock[];
  removeBlockIds: string[];
  paintBlocks: RandomBrushPlannedBlockPaint[];
  paintFaces: RandomBrushPlannedFacePaint[];
  paintCells: RandomBrushPlannedCellPaint[];
  touchedTargetKeys: string[];
}
