import type {
  AnchorKind,
  AssetCategoryId,
  BlockFaceId,
  MfsAnchorPoint,
  MfsGroup,
  MfsMaterial,
  MfsProjectFile,
  ModelBounds,
  VoxelBlock,
} from '../types/voxel';

export type AiLabCategoryId =
  | 'generate'
  | 'modify'
  | 'image_ref'
  | 'materials_paint'
  | 'analysis'
  | 'anatomy';

export type AiTaskStatus =
  | 'queued'
  | 'processing'
  | 'ready'
  | 'error'
  | 'unavailable'
  | 'cancelled';

export type AiProviderCapability =
  | 'text_to_voxel'
  | 'model_analysis'
  | 'image_to_voxel'
  | 'smart_modify'
  | 'smart_paint'
  | 'anatomy_assist';

export type AiProviderId = 'gemini' | (string & {});

export interface AiProviderDescriptor {
  id: AiProviderId;
  name: string;
  description: string;
  configured: boolean;
  capabilities: AiProviderCapability[];
  statusMessage: string;
}

export interface AiProviderStatusResponse {
  activeProviderId: AiProviderId | null;
  providers: AiProviderDescriptor[];
  checkedAt: string;
}

export type AiDetailDensity = 'low' | 'medium' | 'high';
export type AiComplexityLevel = 'simple' | 'balanced' | 'detailed';
export type AiVisualStyle =
  | 'medieval'
  | 'stylized'
  | 'realistic_voxel'
  | 'fantasy'
  | 'sci_fi';

export interface TextToVoxelConfig {
  prompt: string;
  targetWidth: number;
  targetHeight: number;
  targetDepth: number;
  detailDensity: AiDetailDensity;
  spatialUnitCm: number;
  maxBlocks: number;
  complexity: AiComplexityLevel;
  style: AiVisualStyle;
  paletteColors: string[];
  assetType?: AssetCategoryId;
}

export interface AiBlueprintMaterialSpec {
  key: string;
  name: string;
  baseColor: string;
  roughness: number;
  metalness: number;
  opacity: number;
  emissive: string;
  emissiveIntensity: number;
}

export interface AiBlueprintGroupSpec {
  id: string;
  name: string;
  role?: string;
}

export type AiBlueprintPrimitiveType =
  | 'box'
  | 'hollow_box'
  | 'arch'
  | 'tapered_prism'
  | 'cylinder_y'
  | 'dome'
  | 'curved_horn'
  | 'bevel_bar';

export interface AiBlueprintFaceOverride {
  color?: string;
  materialKey?: string;
}

export interface AiBlueprintPrimitive {
  id: string;
  name: string;
  type: AiBlueprintPrimitiveType;
  groupId: string;
  materialKey: string;
  color: string;
  mirrorX?: boolean;
  /** Min/max normalized integer or voxel coords in local [0..W, 0..H, 0..D] */
  min?: [number, number, number];
  max?: [number, number, number];
  /** Hollow box parameters */
  wallThickness?: number;
  openFaces?: BlockFaceId[];
  /** Arch parameters */
  archThickness?: number;
  archAxis?: 'x' | 'z';
  /** Tapered prism / cylinder / dome parameters */
  center?: [number, number, number];
  baseSize?: [number, number];
  topSize?: [number, number];
  topOffset?: [number, number];
  height?: number;
  radiusX?: number;
  radiusY?: number;
  radiusZ?: number;
  hollow?: boolean;
  hollowRadiusRatio?: number;
  /** Curved horn (quadratic Bezier) & bevel_bar */
  start?: [number, number, number];
  control?: [number, number, number];
  end?: [number, number, number];
  startRadius?: number;
  endRadius?: number;
  segments?: number;
  faceOverrides?: Partial<Record<BlockFaceId, AiBlueprintFaceOverride>>;
}

export interface AiBlueprintAnchorSpec {
  kind: AnchorKind;
  label: string;
  position: [number, number, number];
}

export interface AiVoxelBlueprint {
  projectName: string;
  assetType: AssetCategoryId;
  symmetryX: boolean;
  summary: string;
  materials: AiBlueprintMaterialSpec[];
  groups: AiBlueprintGroupSpec[];
  parts: AiBlueprintPrimitive[];
  anchors?: AiBlueprintAnchorSpec[];
}

export interface AiGeometryValidationReport {
  valid: boolean;
  blockCount: number;
  totalUnitVolume: number;
  bounds: ModelBounds | null;
  outOfBoundsCount: number;
  overlapCount: number;
  connectedComponents: number;
  warnings: string[];
  mfsRoundTripOk: boolean;
}

export interface AiGeneratedVoxelResult {
  id: string;
  prompt: string;
  providerId: AiProviderId;
  providerName: string;
  createdAt: string;
  config: TextToVoxelConfig;
  blueprint: AiVoxelBlueprint;
  blocks: VoxelBlock[];
  materials: MfsMaterial[];
  groups: MfsGroup[];
  anchors: MfsAnchorPoint[];
  validation: AiGeometryValidationReport;
  project: MfsProjectFile;
  previewIsoDataUrl?: string | null;
  previewFrontDataUrl?: string | null;
}

export interface AiTaskRecord {
  id: string;
  category: AiLabCategoryId;
  toolId: 'text_to_voxel' | 'model_analysis';
  title: string;
  prompt: string;
  providerId: AiProviderId | null;
  status: AiTaskStatus;
  statusDetail: string;
  createdAt: string;
  updatedAt: string;
  result?: AiGeneratedVoxelResult;
  errorMessage?: string;
}

export type AiApplyMode =
  | 'new_project'
  | 'replace_with_backup'
  | 'merge_into_scene';

export interface AiClientProvider {
  id: AiProviderId;
  name: string;
  capabilities: AiProviderCapability[];
  generateBlueprintFromText(
    config: TextToVoxelConfig,
    signal?: AbortSignal,
  ): Promise<{
    blueprint: AiVoxelBlueprint;
    providerId: AiProviderId;
    providerName: string;
  }>;
}
