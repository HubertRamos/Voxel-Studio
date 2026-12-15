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
  | 'mirror';

export type CameraPreset = 'iso' | 'front' | 'right' | 'top';
export type CameraProjectionMode = 'perspective' | 'orthographic';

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

export interface MfsAnchorPoint {
  id: string;
  kind: 'grip' | 'socket' | 'interaction' | 'hinge' | 'mount' | 'custom';
  label: string;
  position: Vector3Tuple;
  direction?: Vector3Tuple;
}

export interface MfsJoint {
  id: string;
  name: string;
  parentJointId?: string | null;
  pivot: VoxelCoord;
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
  categoryData: CategorySpecificData;
  extensions: Record<string, unknown>;
}

export interface MfsProjectFile {
  format: 'MYTHFORGE_MFS';
  version: '1.2.0' | '1.1.0' | '1.0.0';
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
