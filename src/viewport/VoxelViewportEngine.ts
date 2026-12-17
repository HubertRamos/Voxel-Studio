import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  BlockFaceId,
  BlockSize,
  CameraPreset,
  CameraProjectionMode,
  EntityComponent,
  FaceCellCoord,
  FaceCellSelectionKey,
  FaceSelectionKey,
  MfsAnchorPoint,
  MfsGroup,
  MfsMaterial,
  PaintMode,
  PaintSubTool,
  RandomBrushHitContext,
  RandomBrushOperationId,
  RandomBrushPlan,
  RandomBrushStrokeMode,
  RandomBrushSymmetry,
  RandomBrushUnitMode,
  ToolId,
  TransformPivotMode,
  TransformSnapSettings,
  TransformSpace,
  TransformToolMode,
  Vector3Tuple,
  VoxelBlock,
  VoxelCoord,
  WorkspaceMode,
} from '../types/voxel';
import {
  computeEffectiveBrushRadius,
  expandSymmetryAxes,
  reflectPointAcrossAxes,
} from '../voxel/randomBrush';
import {
  applyRotationDeltaAroundPivot,
  applyScaleDeltaAroundPivot,
  applyTranslationDeltaToBlocks,
  BLOCK_EULER_ORDER,
  buildTransformedBlockGeometry,
  DEFAULT_TRANSFORM_SNAP_SETTINGS,
  getBlockQuaternion,
  getBlockScaleVector,
  getBlockTransformOrIdentity,
  getBlockWorldAABB,
  getBlockWorldCenter,
  getBlockWorldCorners,
  hasBlockTransform,
  resolveTransformPivot,
  sanitizeScaleValue,
} from '../voxel/blockTransform';
import {
  blocksOverlap,
  clampInt,
  cloneBlockMap,
  computeFacePlacement,
  findOverlappingBlock,
  findSymmetryCounterpart,
  isBlockWithinBounds,
  isCenteredOnSymmetryX,
  mirrorBlockAcrossX,
  WORKSPACE_MAX_X,
  WORKSPACE_MAX_Z,
  WORKSPACE_MIN_X,
  WORKSPACE_MIN_Z,
  type BlockMap,
  type FaceSnapMode,
} from '../voxel/voxelStore';
import {
  buildChunkGeometryBuffers,
  computeDirtyChunks,
  getCellTextureOnlyDiffFaces,
  groupBlocksByChunk,
  SpatialOccupancyIndex,
} from '../voxel/voxelMesher';
import { createDefaultMaterials } from '../materials/materials';
import { createProceduralTexture, normalizeTextureMapId } from '../materials/textures';
import {
  blockFaceIdToNormal,
  decodeBatchKey,
  getBlockFaceMaterialSlotKeys,
  mirrorFaceIdAcrossX,
  normalToBlockFaceId,
} from '../voxel/facePaint';
import {
  computeCellWorldTransform,
  computeFaceCellFromWorldPoint,
  createFaceCellMaterialBundle,
  decodeCellTextureMapId,
  DEFAULT_CELL_GRID_RES,
  faceCellSelectionKeyStr,
  getFaceCellResolution,
  getFaceSpans,
  hasPaintedCellsOnFace,
  mirrorCellCoordAcrossX,
  updateFaceCellMaterialBundleInPlace,
  type FaceCellGpuMaterialBundle,
} from '../voxel/faceCellPaint';
import {
  getGroupsBoundToComponent,
  orderComponentsTopologically,
  partitionBlocksByJointComponent,
  resolveBlockBinding,
  resolveBlockJointComponentId,
} from '../entity/componentSystem';
import {
  clampJointRotation,
  computeHierarchyWorldTransforms,
  transformModelPointWithComponent,
  type PoseMap,
} from '../entity/kinematics';
import {
  buildEntitySkeletonHierarchy,
  computeEntitySkeletonBounds,
  resolveSelectablePartId,
} from './humanoidSkeletonBuilder';

export interface ViewportHitInfo {
  blockId: string | null;
  hitCell: VoxelCoord;
  faceNormal: VoxelCoord;
  faceId?: BlockFaceId | null;
  hitPoint?: Vector3Tuple;
  faceUv?: { u: number; v: number };
  cellCoord?: FaceCellCoord | null;
  cellResolution?: { cols: number; rows: number } | null;
  isGround: boolean;
  isSkeletonSurface?: boolean;
  skeletonComponentId?: string | null;
}

export type GizmoMode = 'translate' | 'rotate';

export interface BlockGizmoPreview {
  mode: TransformToolMode;
  space: TransformSpace;
  pivotMode: TransformPivotMode;
  position: Vector3Tuple;
  rotation: Vector3Tuple;
  scale: Vector3Tuple;
  deltaAngleDeg: number;
  count: number;
}

export interface MarqueeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ViewportCallbacks {
  onViewportAction: (
    tool: ToolId,
    hit: ViewportHitInfo,
    modifiers: { shiftKey: boolean; altKey: boolean },
  ) => void;
  onHoverChange: (hit: ViewportHitInfo | null) => void;
  onCellStrokeStep?: (
    subTool: 'brush' | 'eraser' | 'select_cell',
    cells: FaceCellSelectionKey[],
    modifiers: { shiftKey: boolean },
  ) => void;
  onCellStrokeEnd?: (
    subTool: 'brush' | 'eraser' | 'select_cell',
    cells: FaceCellSelectionKey[],
    modifiers: { shiftKey: boolean },
  ) => void;
  onContextLostChange?: (lost: boolean) => void;
  onSelectComponent?: (componentId: string | null) => void;
  onSelectAnchor?: (anchorId: string | null) => void;
  onUpdateComponentPivot?: (componentId: string, pivot: Vector3Tuple) => void;
  onUpdateComponentOrientation?: (componentId: string, orientation: Vector3Tuple) => void;
  onUpdateComponentOffset?: (componentId: string, offset: Vector3Tuple) => void;
  onUpdateJointPose?: (componentId: string, poseDeg: Vector3Tuple) => void;
  onUpdateAnchorTransform?: (
    anchorId: string,
    position: Vector3Tuple,
    rotation?: Vector3Tuple,
  ) => void;
  onCommitBlockTransforms?: (updatedBlocks: VoxelBlock[]) => void;
  onBlockGizmoPreview?: (preview: BlockGizmoPreview | null) => void;
  onMarqueeChange?: (rect: MarqueeRect | null) => void;
  onMarqueeSelect?: (blockIds: string[], additive: boolean) => void;
  onClearBlockSelection?: () => void;
  onSetCursor3d?: (pos: Vector3Tuple) => void;
  onRandomBrushStrokeStart?: (
    hit: RandomBrushHitContext,
    modifiers: { shiftKey: boolean; altKey: boolean },
  ) => void;
  onRandomBrushStrokeStep?: (
    hit: RandomBrushHitContext,
    modifiers: { shiftKey: boolean; altKey: boolean },
  ) => void;
  onRandomBrushStrokeEnd?: () => void;
  onRandomBrushHoverContext?: (hit: RandomBrushHitContext | null) => void;
}

// Pre-allocated scratch helpers (zero GC inside render/raycast loops)
const _scratchTargetPos = new THREE.Vector3();
const _scratchTargetLook = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _planeHitPoint = new THREE.Vector3();
const _rayMouse = new THREE.Vector2();
const _scratchBoxCenter = new THREE.Vector3();
const _scratchGizmoEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _scratchQuatA = new THREE.Quaternion();
const _scratchQuatB = new THREE.Quaternion();
const _scratchNormal = new THREE.Vector3();
const _scratchNormalMat = new THREE.Matrix3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createVoxelUnitTextures(maxAnisotropy: number): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 128;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  cCtx.fillStyle = '#ffffff';
  cCtx.fillRect(0, 0, size, size);
  cCtx.strokeStyle = '#eceff4';
  cCtx.lineWidth = 4;
  cCtx.strokeRect(2, 2, size - 4, size - 4);
  cCtx.strokeStyle = '#d3dae4';
  cCtx.lineWidth = 1.5;
  cCtx.strokeRect(0.75, 0.75, size - 1.5, size - 1.5);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.anisotropy = maxAnisotropy;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#e8e8e8';
  bCtx.fillRect(0, 0, size, size);
  for (let y = 6; y < size - 6; y += 4) {
    for (let x = 6; x < size - 6; x += 4) {
      const v = 230 + (((x * 13 + y * 29) % 15) - 7);
      bCtx.fillStyle = `rgb(${v},${v},${v})`;
      bCtx.fillRect(x, y, 4, 4);
    }
  }
  bCtx.strokeStyle = '#909090';
  bCtx.lineWidth = 5;
  bCtx.strokeRect(2.5, 2.5, size - 5, size - 5);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#d6d6d6';
  rCtx.fillRect(0, 0, size, size);
  rCtx.strokeStyle = '#a8a8a8';
  rCtx.lineWidth = 5;
  rCtx.strokeRect(2.5, 2.5, size - 5, size - 5);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { colorMap, bumpMap, roughnessMap };
}

function createStudioFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#161a22';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#1e2430';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(64, 64);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export class VoxelViewportEngine {
  private container: HTMLElement;
  private callbacks: ViewportCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private perspectiveCamera: THREE.PerspectiveCamera;
  private orthographicCamera: THREE.OrthographicCamera;
  private activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  private projectionMode: CameraProjectionMode = 'perspective';
  private orthoFrustumHeight = 26;
  private controls: OrbitControls;
  private transformControls: TransformControls;
  private gizmoProxy = new THREE.Object3D();
  private gizmoMode: GizmoMode = 'translate';
  private gizmoDragStartPivot: Vector3Tuple = { x: 0, y: 0, z: 0 };
  private gizmoDragStartOffset: Vector3Tuple = { x: 0, y: 0, z: 0 };
  private gizmoDragStartPos = new THREE.Vector3();

  // Free 3D Block Transform state
  private blockGizmoMode: TransformToolMode = 'translate';
  private transformSpace: TransformSpace = 'world';
  private pivotMode: TransformPivotMode = 'selection_center';
  private cursor3d: Vector3Tuple = { x: 0, y: 0, z: 0 };
  private customPivot: Vector3Tuple = { x: 0, y: 0, z: 0 };
  private proportionalScale = false;
  private snapSettings: TransformSnapSettings = { ...DEFAULT_TRANSFORM_SNAP_SETTINGS };
  private marqueeMode = false;

  private dragActiveForBlocks = false;
  private dragEscCancelled = false;
  private dragInitialBlocks: VoxelBlock[] = [];
  private dragCurrentBlocks: VoxelBlock[] | null = null;
  private dragStartProxyQuat = new THREE.Quaternion();
  private dragStartProxyScale = new THREE.Vector3(1, 1, 1);
  private dragPivot: Vector3Tuple = { x: 0, y: 0, z: 0 };
  private dragGizmoQuat = new THREE.Quaternion();

  private pmremEnv: THREE.WebGLRenderTarget;

  private unitColorMap: THREE.CanvasTexture;
  private unitBumpMap: THREE.CanvasTexture;
  private unitRoughMap: THREE.CanvasTexture;
  private floorTexture: THREE.CanvasTexture;

  private modelRoot = new THREE.Group();
  private transformedBlocksGroup = new THREE.Group();
  private transformedMeshes = new Map<string, THREE.Mesh>();
  private articulatedRoot = new THREE.Group();
  private skeletonRoot = new THREE.Group();
  private chunkGroups = new Map<string, THREE.Group>();
  private raycastTargets: THREE.Mesh[] = [];
  private articulatedMeshes: THREE.Mesh[] = [];
  private skeletonPickTargets: THREE.Mesh[] = [];
  private materialCache = new Map<string, THREE.MeshStandardMaterial>();
  private cellMaterialBundles = new Map<string, FaceCellGpuMaterialBundle>();
  private proceduralTexCache = new Map<string, THREE.Texture>();
  private occupancyIndex: SpatialOccupancyIndex | null = null;

  private prevBlocks: BlockMap = new Map();
  private prevHiddenKey = '';
  private prevMaterialsSig = '';

  private blockMap: BlockMap = new Map();
  private materials: MfsMaterial[] = createDefaultMaterials();
  private hiddenGroups = new Set<string>();
  private hiddenLayers = new Set<string>();
  private lockedGroups = new Set<string>();
  private lockedLayers = new Set<string>();

  // Entity / Articulated state
  private workspaceMode: WorkspaceMode = 'sculpt';
  private components: EntityComponent[] = [];
  private groups: MfsGroup[] = [];
  private poseRotations: PoseMap = {};
  private selectedComponentId: string | null = null;
  private isolatedComponentId: string | null = null;
  private anchors: MfsAnchorPoint[] = [];
  private selectedAnchorId: string | null = null;
  private showSkeletonGuide = true;
  private showGeometry = true;
  private showJoints = true;
  private showGuides = true;
  private showConnectionPoints = false;
  private showBindingLinks = false;
  private lastEntitySignature = '';
  private tutorialHighlightId: string | null = null;
  private tutorialSecondaryIds: string[] = [];

  private componentPivotNodes = new Map<string, THREE.Group>();
  private jointOverlayGroup = new THREE.Group();
  private jointPickTargets: THREE.Mesh[] = [];
  private guideOverlayGroup = new THREE.Group();
  private guidePickTargets: THREE.Mesh[] = [];
  private anchorOverlayGroup = new THREE.Group();
  private anchorPickTargets: THREE.Mesh[] = [];
  private bindingOverlayGroup = new THREE.Group();

  private symmetryPlaneGroup: THREE.Group;
  private pivotMarkerGroup: THREE.Group;
  private cursor3dGroup: THREE.Group;
  private rotationArcGroup = new THREE.Group();
  private activePartHighlightGroup = new THREE.Group();
  private selectionGroup = new THREE.Group();
  private selectionVisualWrappers = new Map<string, THREE.Group>();
  private selectionUnitGeo: THREE.BoxGeometry;
  private selectionUnitEdgeGeo: THREE.EdgesGeometry;
  private selectionBoxMat: THREE.MeshBasicMaterial;
  private selectionEdgeMat: THREE.LineBasicMaterial;

  private hoverPrimaryGroup: THREE.Group;
  private hoverPrimaryFillMat: THREE.MeshBasicMaterial;
  private hoverPrimaryEdgeMat: THREE.LineBasicMaterial;
  private hoverMirrorGroup: THREE.Group;
  private hoverMirrorFillMat: THREE.MeshBasicMaterial;
  private hoverMirrorEdgeMat: THREE.LineBasicMaterial;
  private faceIndicatorMesh: THREE.Mesh;

  private faceQuadGeo: THREE.PlaneGeometry;
  private faceQuadEdgeGeo: THREE.EdgesGeometry;
  private faceHoverFillMat: THREE.MeshBasicMaterial;
  private faceHoverEdgeMat: THREE.LineBasicMaterial;
  private faceHoverPrimaryGroup: THREE.Group;
  private faceHoverMirrorFillMat: THREE.MeshBasicMaterial;
  private faceHoverMirrorEdgeMat: THREE.LineBasicMaterial;
  private faceHoverMirrorGroup: THREE.Group;
  private selectedFacesGroup = new THREE.Group();
  private selectedFaceFillMat: THREE.MeshBasicMaterial;
  private selectedFaceEdgeMat: THREE.LineBasicMaterial;

  // Cell painting visual overlays
  private cellGridOverlayGroup = new THREE.Group();
  private cellGridLineMat: THREE.LineBasicMaterial;
  private cellGridMirrorLineMat: THREE.LineBasicMaterial;
  private cellHoverPrimaryGroup: THREE.Group;
  private cellHoverFillMat: THREE.MeshBasicMaterial;
  private cellHoverEdgeMat: THREE.LineBasicMaterial;
  private cellHoverMirrorGroup: THREE.Group;
  private cellHoverMirrorFillMat: THREE.MeshBasicMaterial;
  private cellHoverMirrorEdgeMat: THREE.LineBasicMaterial;
  private selectedCellsGroup = new THREE.Group();
  private selectedCellFillMat: THREE.MeshBasicMaterial;
  private selectedCellEdgeMat: THREE.LineBasicMaterial;

  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0, button: -1 };
  private lastHoverTime = 0;
  private suppressNextPointerUp = false;
  private marqueePending = false;
  private marqueeDragging = false;
  private marqueeAdditive = false;
  private marqueeStart = { x: 0, y: 0 };

  // Active drag-stroke state for cell painting/erasing/selecting
  private cellStrokeActive = false;
  private cellStrokeSubTool: 'brush' | 'eraser' | 'select_cell' = 'brush';
  private cellStrokeShift = false;
  private cellStrokeCells: FaceCellSelectionKey[] = [];
  private cellStrokeSeen = new Set<string>();
  private cellStrokeLastCell: FaceCellSelectionKey | null = null;

  private activeTool: ToolId = 'build';
  private activeColor = '#f59e0b';
  private buildSize: BlockSize = { w: 1, h: 1, d: 1 };
  private snapMode: FaceSnapMode = 'cursor';
  private symmetryX = false;
  private selectedIds: string[] = [];
  private paintMode: PaintMode = 'face';
  private paintSubTool: PaintSubTool = 'brush';
  private selectedFaces: FaceSelectionKey[] = [];
  private selectedCells: FaceCellSelectionKey[] = [];
  private cellGridCols = DEFAULT_CELL_GRID_RES;
  private cellGridRows = DEFAULT_CELL_GRID_RES;
  private showCellGrid = true;
  private currentHover: ViewportHitInfo | null = null;

  // Randomizer Brush state, 3D cursor & live preview
  private randomBrushOperation: RandomBrushOperationId = 'place';
  private randomBrushRadius = 3;
  private randomBrushUnitMode: RandomBrushUnitMode = 'world';
  private randomBrushStrokeMode: RandomBrushStrokeMode = 'continuous';
  private randomBrushStrokeSpacing = 1.5;
  private randomBrushStrokeFrequencyMs = 90;
  private randomBrushSymmetry: RandomBrushSymmetry = {
    mirrorX: false,
    mirrorY: false,
    mirrorZ: false,
    center: { x: 0, y: 0, z: 0 },
  };
  private randomBrushCursorGroup = new THREE.Group();
  private randomBrushPreviewGroup = new THREE.Group();
  private randomBrushMirrorMarkersGroup = new THREE.Group();
  private randomBrushSphereGeo: THREE.SphereGeometry;
  private randomBrushRingGeo: THREE.RingGeometry;
  private randomBrushSphereMat: THREE.MeshBasicMaterial;
  private randomBrushRingMat: THREE.MeshBasicMaterial;
  private randomBrushPreviewPlan: RandomBrushPlan | null = null;
  private randomBrushStrokeActive = false;
  private randomBrushShift = false;
  private randomBrushAlt = false;
  private lastRandomBrushStepPoint: THREE.Vector3 | null = null;
  private lastRandomBrushStepTime = 0;

  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private disposed = false;

  private cameraAnimating = false;
  private lastFrameTime = performance.now();
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: ViewportCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);
    const aspect = width / height;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'voxel-webgl-canvas');

    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x11141a);
    this.scene.fog = new THREE.FogExp2(0x11141a, 0.0065);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnv = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.pmremEnv.texture;
    pmremGenerator.dispose();

    this.perspectiveCamera = new THREE.PerspectiveCamera(45, aspect, 0.1, 300);
    this.perspectiveCamera.position.set(16, 14, 20);

    const halfH = this.orthoFrustumHeight / 2;
    const halfW = halfH * aspect;
    this.orthographicCamera = new THREE.OrthographicCamera(
      -halfW,
      halfW,
      halfH,
      -halfH,
      0.1,
      300,
    );
    this.orthographicCamera.position.copy(this.perspectiveCamera.position);

    this.activeCamera = this.perspectiveCamera;

    this.controls = new OrbitControls(this.activeCamera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.enableRotate = true;
    this.controls.enableZoom = true;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 2;
    this.controls.maxDistance = 120;
    this.controls.maxPolarAngle = Math.PI * 0.88;
    this.controls.target.set(0, 2, 0);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.cameraAnimating = false;
    });
    this.controls.addEventListener('change', () => {
      if (
        this.activeTool === 'random_brush' &&
        this.randomBrushUnitMode === 'screen' &&
        this.currentHover
      ) {
        this.updateRandomBrushCursorVisuals();
      }
      this.requestRender();
    });

    this.scene.add(this.gizmoProxy);
    this.transformControls = new TransformControls(
      this.activeCamera,
      this.renderer.domElement,
    );
    this.transformControls.size = 0.78;
    this.transformControls.addEventListener('dragging-changed', (event) => {
      const dragging = Boolean((event as unknown as { value: unknown }).value);
      this.controls.enabled = !dragging;
      if (dragging) {
        this.suppressNextPointerUp = true;
        this.captureGizmoDragStart();
      } else {
        this.finishGizmoDrag();
      }
      this.requestRender();
    });
    this.transformControls.addEventListener('objectChange', () => {
      this.handleGizmoObjectChange();
    });
    this.transformControls.addEventListener('change', () => {
      this.requestRender();
    });
    const helper = this.transformControls.getHelper();
    helper.visible = false;
    this.scene.add(helper);

    this.setupLighting();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.floorTexture = createStudioFloorTexture(maxAniso);
    this.setupGridAndAxes();

    const { colorMap, bumpMap, roughnessMap } = createVoxelUnitTextures(maxAniso);
    this.unitColorMap = colorMap;
    this.unitBumpMap = bumpMap;
    this.unitRoughMap = roughnessMap;

    this.modelRoot.add(this.transformedBlocksGroup);
    this.scene.add(this.modelRoot);
    this.scene.add(this.articulatedRoot);
    this.articulatedRoot.visible = false;
    this.scene.add(this.skeletonRoot);

    this.scene.add(this.guideOverlayGroup);
    this.scene.add(this.jointOverlayGroup);
    this.scene.add(this.anchorOverlayGroup);
    this.scene.add(this.bindingOverlayGroup);

    this.symmetryPlaneGroup = this.createSymmetryPlane();
    this.symmetryPlaneGroup.visible = false;
    this.scene.add(this.symmetryPlaneGroup);

    this.pivotMarkerGroup = this.createPivotMarker();
    this.pivotMarkerGroup.visible = false;
    this.scene.add(this.pivotMarkerGroup);

    this.cursor3dGroup = this.createCursor3dMarker();
    this.cursor3dGroup.visible = false;
    this.scene.add(this.cursor3dGroup);

    this.scene.add(this.rotationArcGroup);

    this.scene.add(this.activePartHighlightGroup);

    this.selectionUnitGeo = new THREE.BoxGeometry(1, 1, 1);
    this.selectionUnitEdgeGeo = new THREE.EdgesGeometry(this.selectionUnitGeo);
    this.selectionBoxMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
    });
    this.selectionEdgeMat = new THREE.LineBasicMaterial({
      color: 0xfbbf24,
    });
    this.scene.add(this.selectionGroup);

    this.hoverPrimaryFillMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.hoverPrimaryEdgeMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
    });
    this.hoverPrimaryGroup = this.createHighlightBox(
      this.hoverPrimaryFillMat,
      this.hoverPrimaryEdgeMat,
    );
    this.hoverPrimaryGroup.visible = false;
    this.scene.add(this.hoverPrimaryGroup);

    this.hoverMirrorFillMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    this.hoverMirrorEdgeMat = new THREE.LineBasicMaterial({
      color: 0xfcd34d,
    });
    this.hoverMirrorGroup = this.createHighlightBox(
      this.hoverMirrorFillMat,
      this.hoverMirrorEdgeMat,
    );
    this.hoverMirrorGroup.visible = false;
    this.scene.add(this.hoverMirrorGroup);

    const faceGeo = new THREE.PlaneGeometry(0.92, 0.92);
    const faceMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.faceIndicatorMesh = new THREE.Mesh(faceGeo, faceMat);
    this.faceIndicatorMesh.raycast = () => {};
    this.faceIndicatorMesh.visible = false;
    this.scene.add(this.faceIndicatorMesh);

    this.faceQuadGeo = new THREE.PlaneGeometry(1, 1);
    this.faceQuadEdgeGeo = new THREE.EdgesGeometry(this.faceQuadGeo);

    this.faceHoverFillMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.faceHoverEdgeMat = new THREE.LineBasicMaterial({ color: 0xffffff });
    this.faceHoverPrimaryGroup = new THREE.Group();
    const fPrimaryFill = new THREE.Mesh(this.faceQuadGeo, this.faceHoverFillMat);
    fPrimaryFill.raycast = () => {};
    const fPrimaryEdge = new THREE.LineSegments(this.faceQuadEdgeGeo, this.faceHoverEdgeMat);
    fPrimaryEdge.raycast = () => {};
    this.faceHoverPrimaryGroup.add(fPrimaryFill, fPrimaryEdge);
    this.faceHoverPrimaryGroup.renderOrder = 18;
    this.faceHoverPrimaryGroup.visible = false;
    this.scene.add(this.faceHoverPrimaryGroup);

    this.faceHoverMirrorFillMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.faceHoverMirrorEdgeMat = new THREE.LineBasicMaterial({ color: 0xfcd34d });
    this.faceHoverMirrorGroup = new THREE.Group();
    const fMirrorFill = new THREE.Mesh(this.faceQuadGeo, this.faceHoverMirrorFillMat);
    fMirrorFill.raycast = () => {};
    const fMirrorEdge = new THREE.LineSegments(this.faceQuadEdgeGeo, this.faceHoverMirrorEdgeMat);
    fMirrorEdge.raycast = () => {};
    this.faceHoverMirrorGroup.add(fMirrorFill, fMirrorEdge);
    this.faceHoverMirrorGroup.renderOrder = 18;
    this.faceHoverMirrorGroup.visible = false;
    this.scene.add(this.faceHoverMirrorGroup);

    this.selectedFaceFillMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.selectedFaceEdgeMat = new THREE.LineBasicMaterial({ color: 0x67e8f9 });
    this.selectedFacesGroup.renderOrder = 17;
    this.scene.add(this.selectedFacesGroup);

    // Cell painting overlays (grid lines, hovered cell quad, selected cells quads)
    this.cellGridLineMat = new THREE.LineBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.cellGridMirrorLineMat = new THREE.LineBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.cellGridOverlayGroup.renderOrder = 19;
    this.scene.add(this.cellGridOverlayGroup);

    this.cellHoverFillMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.cellHoverEdgeMat = new THREE.LineBasicMaterial({ color: 0xffffff });
    this.cellHoverPrimaryGroup = new THREE.Group();
    const cPrimaryFill = new THREE.Mesh(this.faceQuadGeo, this.cellHoverFillMat);
    cPrimaryFill.raycast = () => {};
    const cPrimaryEdge = new THREE.LineSegments(this.faceQuadEdgeGeo, this.cellHoverEdgeMat);
    cPrimaryEdge.raycast = () => {};
    this.cellHoverPrimaryGroup.add(cPrimaryFill, cPrimaryEdge);
    this.cellHoverPrimaryGroup.renderOrder = 21;
    this.cellHoverPrimaryGroup.visible = false;
    this.scene.add(this.cellHoverPrimaryGroup);

    this.cellHoverMirrorFillMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.cellHoverMirrorEdgeMat = new THREE.LineBasicMaterial({ color: 0xfcd34d });
    this.cellHoverMirrorGroup = new THREE.Group();
    const cMirrorFill = new THREE.Mesh(this.faceQuadGeo, this.cellHoverMirrorFillMat);
    cMirrorFill.raycast = () => {};
    const cMirrorEdge = new THREE.LineSegments(this.faceQuadEdgeGeo, this.cellHoverMirrorEdgeMat);
    cMirrorEdge.raycast = () => {};
    this.cellHoverMirrorGroup.add(cMirrorFill, cMirrorEdge);
    this.cellHoverMirrorGroup.renderOrder = 21;
    this.cellHoverMirrorGroup.visible = false;
    this.scene.add(this.cellHoverMirrorGroup);

    this.selectedCellFillMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.selectedCellEdgeMat = new THREE.LineBasicMaterial({ color: 0x7dd3fc });
    this.selectedCellsGroup.renderOrder = 20;
    this.scene.add(this.selectedCellsGroup);

    // Randomizer Brush cursor sphere, surface ring, symmetry indicators & preview group
    this.randomBrushSphereGeo = new THREE.SphereGeometry(1, 24, 16);
    this.randomBrushRingGeo = new THREE.RingGeometry(0.94, 1.0, 48);
    this.randomBrushSphereMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.randomBrushRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rbSphereMesh = new THREE.Mesh(
      this.randomBrushSphereGeo,
      this.randomBrushSphereMat,
    );
    rbSphereMesh.name = 'rbSphere';
    rbSphereMesh.raycast = () => {};
    const rbRingMesh = new THREE.Mesh(
      this.randomBrushRingGeo,
      this.randomBrushRingMat,
    );
    rbRingMesh.name = 'rbRing';
    rbRingMesh.raycast = () => {};
    const rbCenterGeo = new THREE.SphereGeometry(0.1, 10, 10);
    const rbCenterMesh = new THREE.Mesh(rbCenterGeo, this.randomBrushRingMat);
    rbCenterMesh.name = 'rbCenter';
    rbCenterMesh.raycast = () => {};
    this.randomBrushCursorGroup.add(rbSphereMesh, rbRingMesh, rbCenterMesh);
    this.randomBrushCursorGroup.renderOrder = 22;
    this.randomBrushCursorGroup.visible = false;
    this.scene.add(this.randomBrushCursorGroup);

    this.randomBrushMirrorMarkersGroup.renderOrder = 22;
    this.scene.add(this.randomBrushMirrorMarkersGroup);

    this.randomBrushPreviewGroup.renderOrder = 23;
    this.scene.add(this.randomBrushPreviewGroup);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.activeCamera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    this.requestRender();
  }

  private setupLighting() {
    const keyLight = new THREE.DirectionalLight(0xfff6eb, 1.15);
    keyLight.position.set(20, 34, 22);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    const d = 34;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 100;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0xb8d0ff, 0x1a1e28, 0.5);
    this.scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0x9ec5ff, 0.45);
    rimLight.position.set(-20, 16, -22);
    this.scene.add(rimLight);
  }

  private setupGridAndAxes() {
    const span = WORKSPACE_MAX_X - WORKSPACE_MIN_X;
    const groundGeo = new THREE.PlaneGeometry(span, span);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.floorTexture,
      roughness: 0.9,
      metalness: 0.05,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.y = -0.008;
    groundMesh.receiveShadow = true;
    groundMesh.raycast = () => {};
    this.scene.add(groundMesh);

    const minorPositions: number[] = [];
    const majorPositions: number[] = [];

    for (let i = WORKSPACE_MIN_X; i <= WORKSPACE_MAX_X; i++) {
      const isMajor = i % 4 === 0;
      const target = isMajor ? majorPositions : minorPositions;
      target.push(i, 0.002, WORKSPACE_MIN_Z, i, 0.002, WORKSPACE_MAX_Z);
      target.push(WORKSPACE_MIN_X, 0.002, i, WORKSPACE_MAX_X, 0.002, i);
    }

    const minorGeo = new THREE.BufferGeometry();
    minorGeo.setAttribute('position', new THREE.Float32BufferAttribute(minorPositions, 3));
    const minorGrid = new THREE.LineSegments(
      minorGeo,
      new THREE.LineBasicMaterial({ color: 0x222835 }),
    );
    minorGrid.raycast = () => {};
    this.scene.add(minorGrid);

    const majorGeo = new THREE.BufferGeometry();
    majorGeo.setAttribute('position', new THREE.Float32BufferAttribute(majorPositions, 3));
    const majorGrid = new THREE.LineSegments(
      majorGeo,
      new THREE.LineBasicMaterial({ color: 0x333c4f }),
    );
    majorGrid.raycast = () => {};
    this.scene.add(majorGrid);

    const axesGroup = new THREE.Group();
    const axisLen = WORKSPACE_MAX_X + 1.2;
    const yAxisLen = 18.0;

    const addAxis = (
      start: THREE.Vector3,
      end: THREE.Vector3,
      color: number,
      coneRot: [number, number, number],
    ) => {
      const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color }));
      line.raycast = () => {};
      axesGroup.add(line);

      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.5, 12),
        new THREE.MeshBasicMaterial({ color }),
      );
      cone.position.copy(end);
      cone.rotation.set(coneRot[0], coneRot[1], coneRot[2]);
      cone.raycast = () => {};
      axesGroup.add(cone);
    };

    addAxis(
      new THREE.Vector3(WORKSPACE_MIN_X, 0.014, 0),
      new THREE.Vector3(axisLen, 0.014, 0),
      0xef4444,
      [0, 0, -Math.PI / 2],
    );
    addAxis(
      new THREE.Vector3(0, 0.014, 0),
      new THREE.Vector3(0, yAxisLen, 0),
      0x22c55e,
      [0, 0, 0],
    );
    addAxis(
      new THREE.Vector3(0, 0.014, WORKSPACE_MIN_Z),
      new THREE.Vector3(0, 0.014, axisLen),
      0x3b82f6,
      [Math.PI / 2, 0, 0],
    );

    this.scene.add(axesGroup);
  }

  private createSymmetryPlane(): THREE.Group {
    const group = new THREE.Group();
    const height = 24;
    const depth = WORKSPACE_MAX_Z - WORKSPACE_MIN_Z;

    const planeGeo = new THREE.PlaneGeometry(depth, height);
    planeGeo.rotateY(Math.PI / 2);
    const planeMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const planeMesh = new THREE.Mesh(planeGeo, planeMat);
    planeMesh.position.set(0, height / 2, 0);
    planeMesh.raycast = () => {};
    group.add(planeMesh);

    const gridPos: number[] = [];
    for (let y = 4; y < height; y += 4) {
      gridPos.push(0, y, -depth / 2, 0, y, depth / 2);
    }
    for (let z = WORKSPACE_MIN_Z; z <= WORKSPACE_MAX_Z; z += 4) {
      gridPos.push(0, 0, z, 0, height, z);
    }
    const symGridGeo = new THREE.BufferGeometry();
    symGridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPos, 3));
    const symGrid = new THREE.LineSegments(
      symGridGeo,
      new THREE.LineBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.34,
      }),
    );
    symGrid.raycast = () => {};
    group.add(symGrid);

    const edgeGeo = new THREE.EdgesGeometry(planeGeo);
    const edgeLines = new THREE.LineSegments(
      edgeGeo,
      new THREE.LineBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.85,
      }),
    );
    edgeLines.position.set(0, height / 2, 0);
    edgeLines.raycast = () => {};
    group.add(edgeLines);

    const floorLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.028, -depth / 2),
      new THREE.Vector3(0, 0.028, depth / 2),
    ]);
    const floorLine = new THREE.Line(
      floorLineGeo,
      new THREE.LineBasicMaterial({ color: 0xfbbf24 }),
    );
    floorLine.raycast = () => {};
    group.add(floorLine);

    return group;
  }

  private createPivotMarker(): THREE.Group {
    const group = new THREE.Group();
    group.renderOrder = 25;

    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      }),
    );
    diamond.renderOrder = 25;
    diamond.raycast = () => {};
    group.add(diamond);

    const ringGeo = new THREE.RingGeometry(0.42, 0.52, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthTest: false,
      }),
    );
    ring.renderOrder = 25;
    ring.raycast = () => {};
    group.add(ring);

    const crossPts = [
      new THREE.Vector3(-0.85, 0, 0),
      new THREE.Vector3(0.85, 0, 0),
      new THREE.Vector3(0, -0.85, 0),
      new THREE.Vector3(0, 0.85, 0),
      new THREE.Vector3(0, 0, -0.85),
      new THREE.Vector3(0, 0, 0.85),
    ];
    const crossLines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(crossPts),
      new THREE.LineBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.95,
        depthTest: false,
      }),
    );
    crossLines.renderOrder = 25;
    crossLines.raycast = () => {};
    group.add(crossLines);

    return group;
  }

  private createCursor3dMarker(): THREE.Group {
    const group = new THREE.Group();
    group.renderOrder = 26;

    const ringGeo = new THREE.RingGeometry(0.45, 0.56, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthTest: false,
      }),
    );
    ring.renderOrder = 26;
    ring.raycast = () => {};
    group.add(ring);

    const vRingGeo = new THREE.RingGeometry(0.45, 0.54, 28);
    const vRing = new THREE.Mesh(
      vRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0xe879f9,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthTest: false,
      }),
    );
    vRing.renderOrder = 26;
    vRing.raycast = () => {};
    group.add(vRing);

    const pts = [
      new THREE.Vector3(-0.95, 0, 0),
      new THREE.Vector3(0.95, 0, 0),
      new THREE.Vector3(0, -0.95, 0),
      new THREE.Vector3(0, 0.95, 0),
      new THREE.Vector3(0, 0, -0.95),
      new THREE.Vector3(0, 0, 0.95),
    ];
    const cross = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.95,
        depthTest: false,
      }),
    );
    cross.renderOrder = 26;
    cross.raycast = () => {};
    group.add(cross);

    return group;
  }

  private createHighlightBox(
    fillMat: THREE.MeshBasicMaterial,
    edgeMat: THREE.LineBasicMaterial,
  ): THREE.Group {
    const group = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const fill = new THREE.Mesh(boxGeo, fillMat);
    fill.raycast = () => {};
    group.add(fill);

    const edgeGeo = new THREE.EdgesGeometry(boxGeo);
    const edges = new THREE.LineSegments(edgeGeo, edgeMat);
    edges.raycast = () => {};
    group.add(edges);
    return group;
  }

  private resolveMapForTextureId(textureMapId?: string | null): THREE.Texture | null {
    const texKey = normalizeTextureMapId(textureMapId);
    if (texKey === 'none') return null;
    if (!texKey || texKey === 'voxel_grid') return this.unitColorMap;
    let cached = this.proceduralTexCache.get(texKey);
    if (!cached) {
      const created = createProceduralTexture(texKey, this.unitColorMap);
      if (created) {
        cached = created;
        this.proceduralTexCache.set(texKey, created);
      } else {
        return this.unitColorMap;
      }
    }
    return cached;
  }

  private getOrUpdateThreeMaterial(
    matDef: MfsMaterial,
    textureMapId?: string | null,
  ): THREE.MeshStandardMaterial {
    const cellTarget = decodeCellTextureMapId(textureMapId);
    if (cellTarget && textureMapId) {
      const blk = this.blockMap.get(cellTarget.blockId);
      let bundle = this.cellMaterialBundles.get(textureMapId);
      if (blk) {
        if (!bundle) {
          bundle = createFaceCellMaterialBundle(blk, cellTarget.face, this.materials, {
            pixelScale: 1,
            preferCanvas: true,
          });
          this.cellMaterialBundles.set(textureMapId, bundle);
        } else {
          updateFaceCellMaterialBundleInPlace(bundle, blk, cellTarget.face, this.materials, {
            pixelScale: 1,
            preferCanvas: true,
          });
        }
        return bundle.material;
      }
      if (bundle) {
        return bundle.material;
      }
    }

    const texKey = normalizeTextureMapId(textureMapId);
    const cacheKey = texKey === 'voxel_grid' ? matDef.id : `${matDef.id}@@${texKey}`;
    let mat = this.materialCache.get(cacheKey);
    const isTransparent = matDef.opacity < 0.999;

    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: this.resolveMapForTextureId(texKey),
        bumpMap: this.unitBumpMap,
        bumpScale: 0.04,
        roughnessMap: this.unitRoughMap,
      });
      this.materialCache.set(cacheKey, mat);
    }

    mat.roughness = matDef.roughness;
    mat.metalness = matDef.metalness;
    mat.envMapIntensity = matDef.metalness > 0.4 ? 0.85 : 0.28;
    mat.opacity = matDef.opacity;
    mat.transparent = isTransparent;
    mat.depthWrite = !isTransparent;
    mat.emissive.set(matDef.emissive || '#000000');
    mat.emissiveIntensity = matDef.emissiveIntensity ?? 0;
    mat.needsUpdate = true;

    return mat;
  }

  private pruneStaleCellMaterialBundles(blocks: BlockMap) {
    for (const [key, bundle] of this.cellMaterialBundles.entries()) {
      const decoded = decodeCellTextureMapId(key);
      if (!decoded) continue;
      const blk = blocks.get(decoded.blockId);
      if (!blk || !hasPaintedCellsOnFace(blk.faces?.[decoded.face])) {
        bundle.dispose();
        this.cellMaterialBundles.delete(key);
      }
    }
  }

  private updateCellMaterialBundlesInPlace(
    targets: Array<{ blockId: string; face: BlockFaceId }>,
    blocks: BlockMap,
    materials: MfsMaterial[],
  ) {
    for (const item of targets) {
      const blk = blocks.get(item.blockId);
      if (!blk) continue;
      const key = `__cellgrid__:${item.blockId}:${item.face}`;
      const bundle = this.cellMaterialBundles.get(key);
      if (bundle) {
        updateFaceCellMaterialBundleInPlace(bundle, blk, item.face, materials, {
          pixelScale: 1,
          preferCanvas: true,
        });
      }
    }
  }

  private getMaterialsForTransformedBlock(
    blk: VoxelBlock,
    materials: MfsMaterial[],
  ): {
    material: THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[];
    allOpaque: boolean;
  } {
    const { slots } = getBlockFaceMaterialSlotKeys(blk, materials);
    const resolved = slots.map((slot) => {
      const matDef = materials.find((m) => m.id === slot.materialId) ?? materials[0];
      return {
        matDef,
        threeMat: this.getOrUpdateThreeMaterial(matDef, slot.textureMapId),
      };
    });
    const allOpaque = resolved.every((item) => item.matDef.opacity >= 0.999);
    if (resolved.length === 1) {
      return { material: resolved[0].threeMat, allOpaque };
    }
    return {
      material: resolved.map((item) => item.threeMat),
      allOpaque,
    };
  }

  private isArticulatedRenderActive(): boolean {
    return (
      this.components.length > 0 &&
      (this.workspaceMode === 'assembly' || this.workspaceMode === 'rig_test')
    );
  }

  private computeEffectiveHiddenGroups(): Set<string> {
    const next = new Set(this.hiddenGroups);
    for (const c of this.components) {
      if (!c.visible) {
        next.add(c.groupId);
        for (const boundGrp of getGroupsBoundToComponent(this.groups, this.components, c.id)) {
          next.add(boundGrp.id);
        }
      }
    }
    if (this.isolatedComponentId) {
      const isolated = this.components.find((c) => c.id === this.isolatedComponentId);
      if (isolated) {
        for (const c of this.components) {
          if (c.id !== isolated.id) {
            next.add(c.groupId);
            for (const boundGrp of getGroupsBoundToComponent(this.groups, this.components, c.id)) {
              next.add(boundGrp.id);
            }
          }
        }
      }
    }
    return next;
  }

  private isBlockLocked(b: VoxelBlock): boolean {
    if (b.groupId && this.lockedGroups.has(b.groupId)) return true;
    if (b.layerId && this.lockedLayers.has(b.layerId)) return true;
    return false;
  }

  private isBlockVisible(b: VoxelBlock, effectiveHiddenGroups: Set<string>): boolean {
    if (b.groupId && effectiveHiddenGroups.has(b.groupId)) return false;
    if (b.layerId && this.hiddenLayers.has(b.layerId)) return false;
    if (this.components.length > 0 && typeof b.jointComponentId === 'string') {
      const target = this.components.find((c) => c.id === b.jointComponentId);
      if (target && !target.visible) return false;
      if (this.isolatedComponentId && b.jointComponentId !== this.isolatedComponentId) {
        return false;
      }
    }
    return true;
  }

  private rebuildTransformedMeshes(
    blocks: BlockMap,
    materials: MfsMaterial[],
    effectiveHiddenGroups: Set<string>,
    extraIds?: Set<string>,
  ) {
    this.clearGroupDisposing(this.transformedBlocksGroup);
    this.transformedMeshes.clear();

    for (const blk of blocks.values()) {
      if (!hasBlockTransform(blk) && !(extraIds && extraIds.has(blk.id))) continue;
      if (!this.isBlockVisible(blk, effectiveHiddenGroups)) continue;

      const geo = buildTransformedBlockGeometry(blk, materials);
      const { material: threeMat, allOpaque } = this.getMaterialsForTransformedBlock(
        blk,
        materials,
      );

      const mesh = new THREE.Mesh(geo, threeMat);
      mesh.castShadow = !this.isSoftwareGl && allOpaque;
      mesh.receiveShadow = !this.isSoftwareGl;
      if (!allOpaque) {
        mesh.renderOrder = 5;
      }
      mesh.userData.blockId = blk.id;

      const center = getBlockWorldCenter(blk);
      mesh.position.copy(center);
      mesh.quaternion.copy(getBlockQuaternion(blk));
      mesh.scale.copy(getBlockScaleVector(blk));

      this.transformedBlocksGroup.add(mesh);
      this.transformedMeshes.set(blk.id, mesh);
    }
  }

  private refreshRaycastTargets() {
    const targets: THREE.Mesh[] = [];
    for (const group of this.chunkGroups.values()) {
      for (const child of group.children) {
        if (child instanceof THREE.Mesh) targets.push(child);
      }
    }
    for (const mesh of this.transformedMeshes.values()) {
      targets.push(mesh);
    }
    this.raycastTargets = targets;
  }

  private rebuildChunksForMap(
    chunkSourceBlocks: BlockMap,
    materials: MfsMaterial[],
    effectiveHiddenGroups: Set<string>,
    hiddenLayers: Set<string>,
    hiddenKey: string,
    materialsChanged: boolean,
  ): { structuralChanged: boolean } {
    const diff = computeDirtyChunks(
      this.prevBlocks,
      chunkSourceBlocks,
      this.prevHiddenKey,
      hiddenKey,
      materialsChanged,
    );

    if (diff.cellTextureOnlyFaces.length > 0) {
      this.updateCellMaterialBundlesInPlace(
        diff.cellTextureOnlyFaces,
        chunkSourceBlocks,
        materials,
      );
    }

    const structuralChanged = diff.dirtyChunkKeys.size > 0 || diff.fullRebuild;
    if (structuralChanged) {
      this.occupancyIndex = new SpatialOccupancyIndex(
        chunkSourceBlocks,
        materials,
        effectiveHiddenGroups,
        hiddenLayers,
      );
      const chunksMap = groupBlocksByChunk(
        chunkSourceBlocks,
        effectiveHiddenGroups,
        hiddenLayers,
      );

      for (const cKey of diff.dirtyChunkKeys) {
        const existingGroup = this.chunkGroups.get(cKey);
        if (existingGroup) {
          existingGroup.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              child.geometry.dispose();
            }
          });
          this.modelRoot.remove(existingGroup);
          this.chunkGroups.delete(cKey);
        }

        const chunkBlocks = chunksMap.get(cKey);
        if (!chunkBlocks || chunkBlocks.length === 0) continue;

        const built = buildChunkGeometryBuffers(
          cKey,
          chunkBlocks,
          this.occupancyIndex,
          materials,
        );

        const group = new THREE.Group();
        for (const batch of built.batches) {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(batch.positions, 3));
          geo.setAttribute('normal', new THREE.BufferAttribute(batch.normals, 3));
          geo.setAttribute('uv', new THREE.BufferAttribute(batch.uvs, 2));
          geo.setAttribute('color', new THREE.BufferAttribute(batch.colors, 3));
          geo.setIndex(new THREE.BufferAttribute(batch.indices, 1));
          geo.computeBoundingSphere();

          const matDef =
            materials.find((m) => m.id === batch.materialId) ?? materials[0];
          const threeMat = this.getOrUpdateThreeMaterial(matDef, batch.textureMapId);

          const mesh = new THREE.Mesh(geo, threeMat);
          mesh.castShadow = !this.isSoftwareGl && matDef.opacity >= 0.999;
          mesh.receiveShadow = !this.isSoftwareGl;
          if (matDef.opacity < 0.999) {
            mesh.renderOrder = 5;
          }
          group.add(mesh);
        }

        this.modelRoot.add(group);
        this.chunkGroups.set(cKey, group);
      }
    }

    this.prevBlocks = cloneBlockMap(chunkSourceBlocks);
    return { structuralChanged };
  }

  private transformedBlocksNeedGeometryRebuild(
    prevBlocks: BlockMap,
    nextBlocks: BlockMap,
    materialsChanged: boolean,
    hiddenChanged: boolean,
  ): boolean {
    if (materialsChanged || hiddenChanged) return true;
    for (const [id, prevBlk] of prevBlocks.entries()) {
      const nextBlk = nextBlocks.get(id);
      const prevTrans = hasBlockTransform(prevBlk);
      const nextTrans = nextBlk ? hasBlockTransform(nextBlk) : false;
      if (!prevTrans && !nextTrans) continue;
      if (!nextBlk || prevTrans !== nextTrans) return true;
      const cellOnly = getCellTextureOnlyDiffFaces(prevBlk, nextBlk);
      if (cellOnly === null) return true;
    }
    for (const [id, nextBlk] of nextBlocks.entries()) {
      if (!prevBlocks.has(id) && hasBlockTransform(nextBlk)) return true;
    }
    return false;
  }

  public syncSceneData(params: {
    blocks: BlockMap;
    materials: MfsMaterial[];
    hiddenGroups: Set<string>;
    hiddenLayers: Set<string>;
    lockedGroups?: Set<string>;
    lockedLayers?: Set<string>;
    groups?: MfsGroup[];
  }) {
    const prevSnapshot = this.prevBlocks;
    this.blockMap = params.blocks;
    this.materials = params.materials;
    this.hiddenGroups = params.hiddenGroups;
    this.hiddenLayers = params.hiddenLayers;
    if (params.lockedGroups) this.lockedGroups = params.lockedGroups;
    if (params.lockedLayers) this.lockedLayers = params.lockedLayers;
    if (params.groups) this.groups = params.groups;

    const effectiveHiddenGroups = this.computeEffectiveHiddenGroups();
    const matSig = params.materials
      .map(
        (m) =>
          `${m.id}:${m.roughness}:${m.metalness}:${m.opacity}:${m.emissive}:${m.emissiveIntensity}`,
      )
      .join('|');
    const hiddenKey = `${Array.from(effectiveHiddenGroups).sort().join(',')}|${Array.from(
      params.hiddenLayers,
    )
      .sort()
      .join(',')}|${this.isolatedComponentId ?? ''}`;

    const materialsChanged = matSig !== this.prevMaterialsSig;
    const hiddenChanged = hiddenKey !== this.prevHiddenKey;
    if (materialsChanged) {
      for (const m of params.materials) {
        this.getOrUpdateThreeMaterial(m);
        const prefix = `${m.id}@@`;
        for (const cachedKey of this.materialCache.keys()) {
          if (cachedKey.startsWith(prefix)) {
            this.getOrUpdateThreeMaterial(m, cachedKey.slice(prefix.length));
          }
        }
      }
      // Refresh all existing cell material bundles when base material properties change
      for (const key of this.cellMaterialBundles.keys()) {
        const decoded = decodeCellTextureMapId(key);
        if (!decoded) continue;
        const blk = params.blocks.get(decoded.blockId);
        const bundle = this.cellMaterialBundles.get(key);
        if (blk && bundle) {
          updateFaceCellMaterialBundleInPlace(bundle, blk, decoded.face, params.materials, {
            pixelScale: 1,
            preferCanvas: true,
          });
        }
      }
    }

    const needsTransformedRebuild = this.transformedBlocksNeedGeometryRebuild(
      prevSnapshot,
      params.blocks,
      materialsChanged,
      hiddenChanged,
    );

    const { structuralChanged } = this.rebuildChunksForMap(
      params.blocks,
      params.materials,
      effectiveHiddenGroups,
      params.hiddenLayers,
      hiddenKey,
      materialsChanged,
    );

    if (needsTransformedRebuild) {
      this.rebuildTransformedMeshes(params.blocks, params.materials, effectiveHiddenGroups);
    }

    if (structuralChanged || needsTransformedRebuild) {
      this.pruneStaleCellMaterialBundles(params.blocks);
      this.refreshRaycastTargets();
    }

    this.prevHiddenKey = hiddenKey;
    this.prevMaterialsSig = matSig;

    if (structuralChanged || needsTransformedRebuild || this.isArticulatedRenderActive()) {
      this.rebuildArticulatedHierarchy();
    }
    this.rebuildSkeletonVisuals();
    this.updateActivePartHighlight();
    this.updateOverlays();
    this.updateSelectionVisual();
    this.updateSelectedFacesVisual();
    this.updateSelectedCellsVisual();
    this.updateHoverVisuals();
    this.syncTransformGizmo();
    this.requestRender();
  }

  public syncEntityState(params: {
    workspaceMode: WorkspaceMode;
    components: EntityComponent[];
    groups?: MfsGroup[];
    poseRotations: PoseMap;
    selectedComponentId: string | null;
    isolatedComponentId: string | null;
    anchors: MfsAnchorPoint[];
    selectedAnchorId: string | null;
    showSkeletonGuide?: boolean;
    showGeometry?: boolean;
    showJoints: boolean;
    showGuides: boolean;
    showConnectionPoints: boolean;
    showBindingLinks?: boolean;
    gizmoMode: GizmoMode;
  }) {
    const isolationChanged = this.isolatedComponentId !== params.isolatedComponentId;
    const visibilitySigBefore = this.components
      .map((c) => `${c.id}:${c.visible ? 1 : 0}`)
      .join('|');
    const visibilitySigAfter = params.components
      .map((c) => `${c.id}:${c.visible ? 1 : 0}`)
      .join('|');
    const visibilityChanged = visibilitySigBefore !== visibilitySigAfter;
    const groupsSigBefore = this.groups
      .map((g) => `${g.id}:${g.jointComponentId ?? ''}:${g.visible ? 1 : 0}`)
      .join('|');
    const groupsSigAfter = (params.groups ?? this.groups)
      .map((g) => `${g.id}:${g.jointComponentId ?? ''}:${g.visible ? 1 : 0}`)
      .join('|');
    const groupBindingChanged = groupsSigBefore !== groupsSigAfter;
    const entitySignature =
      params.components.length > 0
        ? `${params.components.length}:${params.components[0].id}`
        : '';
    const entityJustActivated =
      entitySignature !== '' && entitySignature !== this.lastEntitySignature;
    this.lastEntitySignature = entitySignature;

    const modeChanged = this.workspaceMode !== params.workspaceMode;
    const geometryVisChanged =
      this.showGeometry !== (params.showGeometry ?? true);
    this.workspaceMode = params.workspaceMode;
    this.components = params.components;
    if (params.groups) this.groups = params.groups;
    this.poseRotations = params.poseRotations;
    this.selectedComponentId = params.selectedComponentId;
    this.isolatedComponentId = params.isolatedComponentId;
    this.anchors = params.anchors;
    this.selectedAnchorId = params.selectedAnchorId;
    this.showSkeletonGuide = params.showSkeletonGuide ?? true;
    this.showGeometry = params.showGeometry ?? true;
    this.showJoints = params.showJoints;
    this.showGuides = params.showGuides;
    this.showConnectionPoints = params.showConnectionPoints;
    this.showBindingLinks = params.showBindingLinks ?? false;
    this.gizmoMode = params.gizmoMode;

    if (isolationChanged || visibilityChanged || groupBindingChanged) {
      this.syncSceneData({
        blocks: this.blockMap,
        materials: this.materials,
        hiddenGroups: this.hiddenGroups,
        hiddenLayers: this.hiddenLayers,
        groups: this.groups,
      });
      this.syncTransformGizmo();
      if (entityJustActivated) {
        this.frameEntityHeroView();
      }
      return;
    }

    if (modeChanged || geometryVisChanged || this.isArticulatedRenderActive()) {
      this.rebuildArticulatedHierarchy();
    } else {
      const articulated = this.isArticulatedRenderActive();
      this.modelRoot.visible = this.showGeometry && !articulated;
      this.articulatedRoot.visible = this.showGeometry && articulated;
    }
    this.selectionGroup.visible = this.showGeometry;
    this.rebuildSkeletonVisuals();
    this.updateActivePartHighlight();
    this.updateOverlays();
    this.syncTransformGizmo();
    this.updateHoverVisuals();

    if (entityJustActivated) {
      this.frameEntityHeroView();
    } else {
      this.requestRender();
    }
  }

  public setTutorialHighlights(primaryId: string | null, secondaryIds: string[] = []) {
    const nextSec = secondaryIds ?? [];
    const samePrimary = this.tutorialHighlightId === primaryId;
    const sameSec =
      this.tutorialSecondaryIds.length === nextSec.length &&
      this.tutorialSecondaryIds.every((id, i) => id === nextSec[i]);
    if (samePrimary && sameSec) return;

    this.tutorialHighlightId = primaryId;
    this.tutorialSecondaryIds = [...nextSec];
    if (this.components.length > 0) {
      this.rebuildSkeletonVisuals();
      this.updateActivePartHighlight();
      this.requestRender();
    }
  }

  private clearGroupDisposing(group: THREE.Group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.Line ||
          obj instanceof THREE.LineSegments
        ) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => {
              if (!this.isCachedMaterial(m)) m.dispose();
            });
          } else if (obj.material && !this.isCachedMaterial(obj.material)) {
            obj.material.dispose();
          }
        }
      });
    }
  }

  private isCachedMaterial(mat: THREE.Material): boolean {
    for (const m of this.materialCache.values()) {
      if (m === mat) return true;
    }
    for (const bundle of this.cellMaterialBundles.values()) {
      if (bundle.material === mat) return true;
    }
    if (
      mat === this.cellGridLineMat ||
      mat === this.cellGridMirrorLineMat ||
      mat === this.selectedCellFillMat ||
      mat === this.selectedCellEdgeMat
    ) {
      return true;
    }
    return false;
  }

  private rebuildArticulatedHierarchy() {
    const articulated = this.isArticulatedRenderActive();
    this.modelRoot.visible = this.showGeometry && !articulated;
    this.articulatedRoot.visible = this.showGeometry && articulated;

    if (!articulated) {
      this.clearGroupDisposing(this.articulatedRoot);
      this.componentPivotNodes.clear();
      this.articulatedMeshes = [];
      return;
    }

    this.clearGroupDisposing(this.articulatedRoot);
    this.componentPivotNodes.clear();
    this.articulatedMeshes = [];

    const effectiveHidden = this.computeEffectiveHiddenGroups();
    const { byComponentId, unassigned } = partitionBlocksByJointComponent(
      this.blockMap,
      this.components,
      this.groups,
    );
    const ordered = orderComponentsTopologically(this.components);
    const byId = new Map(this.components.map((c) => [c.id, c]));

    for (const comp of ordered) {
      const pivotNode = new THREE.Group();
      pivotNode.name = comp.name;
      pivotNode.userData.componentId = comp.id;

      const parentComp = comp.parentId ? byId.get(comp.parentId) ?? null : null;
      const parentPivot = parentComp ? parentComp.pivot : { x: 0, y: 0, z: 0 };

      pivotNode.position.set(
        comp.pivot.x - parentPivot.x + comp.localOffset.x,
        comp.pivot.y - parentPivot.y + comp.localOffset.y,
        comp.pivot.z - parentPivot.z + comp.localOffset.z,
      );

      const pose = clampJointRotation(comp, this.poseRotations[comp.id] ?? { x: 0, y: 0, z: 0 });
      pivotNode.rotation.order = 'YXZ';
      pivotNode.rotation.set(
        THREE.MathUtils.degToRad(comp.orientation.x + pose.x),
        THREE.MathUtils.degToRad(comp.orientation.y + pose.y),
        THREE.MathUtils.degToRad(comp.orientation.z + pose.z),
      );
      pivotNode.scale.set(comp.localScale.x, comp.localScale.y, comp.localScale.z);

      const rawBlocks = byComponentId.get(comp.id);
      const visibleCompBlocks = new Map<string, VoxelBlock>();
      if (rawBlocks && comp.visible) {
        for (const [bid, blk] of rawBlocks.entries()) {
          if (this.isBlockVisible(blk, effectiveHidden)) {
            visibleCompBlocks.set(bid, blk);
          }
        }
      }

      if (visibleCompBlocks.size > 0 && comp.visible) {
        const occ = new SpatialOccupancyIndex(
          visibleCompBlocks,
          this.materials,
          undefined,
          this.hiddenLayers,
        );
        const chunks = groupBlocksByChunk(visibleCompBlocks, undefined, this.hiddenLayers);
        for (const [ck, cBlocks] of chunks.entries()) {
          const built = buildChunkGeometryBuffers(ck, cBlocks, occ, this.materials);
          for (const batch of built.batches) {
            // Shift vertices by -comp.pivot so the part mesh rotates cleanly around comp.pivot
            const shifted = new Float32Array(batch.positions.length);
            for (let i = 0; i < batch.positions.length; i += 3) {
              shifted[i] = batch.positions[i] - comp.pivot.x;
              shifted[i + 1] = batch.positions[i + 1] - comp.pivot.y;
              shifted[i + 2] = batch.positions[i + 2] - comp.pivot.z;
            }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(shifted, 3));
            geo.setAttribute('normal', new THREE.BufferAttribute(batch.normals, 3));
            geo.setAttribute('uv', new THREE.BufferAttribute(batch.uvs, 2));
            geo.setAttribute('color', new THREE.BufferAttribute(batch.colors, 3));
            geo.setIndex(new THREE.BufferAttribute(batch.indices, 1));
            geo.computeBoundingSphere();

            const matDef =
              this.materials.find((m) => m.id === batch.materialId) ?? this.materials[0];
            const threeMat = this.getOrUpdateThreeMaterial(matDef, batch.textureMapId);

            const mesh = new THREE.Mesh(geo, threeMat);
            mesh.castShadow = !this.isSoftwareGl && matDef.opacity >= 0.999;
            mesh.receiveShadow = !this.isSoftwareGl;
            mesh.userData.componentId = comp.id;
            if (matDef.opacity < 0.999) mesh.renderOrder = 5;
            pivotNode.add(mesh);
            this.articulatedMeshes.push(mesh);
          }
        }

        // Also render free-transformed blocks bound to this component around its pivot
        for (const blk of visibleCompBlocks.values()) {
          if (!hasBlockTransform(blk)) continue;
          const geo = buildTransformedBlockGeometry(blk, this.materials);
          const { material: threeMat, allOpaque } = this.getMaterialsForTransformedBlock(
            blk,
            this.materials,
          );
          const mesh = new THREE.Mesh(geo, threeMat);
          mesh.castShadow = !this.isSoftwareGl && allOpaque;
          mesh.receiveShadow = !this.isSoftwareGl;
          mesh.userData.componentId = comp.id;
          if (!allOpaque) mesh.renderOrder = 5;
          const center = getBlockWorldCenter(blk);
          mesh.position.set(
            center.x - comp.pivot.x,
            center.y - comp.pivot.y,
            center.z - comp.pivot.z,
          );
          mesh.quaternion.copy(getBlockQuaternion(blk));
          mesh.scale.copy(getBlockScaleVector(blk));
          pivotNode.add(mesh);
          this.articulatedMeshes.push(mesh);
        }
      }

      const parentNode =
        comp.parentId && this.componentPivotNodes.has(comp.parentId)
          ? this.componentPivotNodes.get(comp.parentId)!
          : this.articulatedRoot;
      parentNode.add(pivotNode);
      this.componentPivotNodes.set(comp.id, pivotNode);
    }

    const visibleUnassigned = new Map<string, VoxelBlock>();
    if (!this.isolatedComponentId) {
      for (const [bid, blk] of unassigned.entries()) {
        if (this.isBlockVisible(blk, effectiveHidden)) {
          visibleUnassigned.set(bid, blk);
        }
      }
    }

    if (visibleUnassigned.size > 0 && !this.isolatedComponentId) {
      const occ = new SpatialOccupancyIndex(
        visibleUnassigned,
        this.materials,
        undefined,
        this.hiddenLayers,
      );
      const chunks = groupBlocksByChunk(visibleUnassigned, undefined, this.hiddenLayers);
      for (const [ck, cBlocks] of chunks.entries()) {
        const built = buildChunkGeometryBuffers(ck, cBlocks, occ, this.materials);
        for (const batch of built.batches) {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(batch.positions, 3));
          geo.setAttribute('normal', new THREE.BufferAttribute(batch.normals, 3));
          geo.setAttribute('uv', new THREE.BufferAttribute(batch.uvs, 2));
          geo.setAttribute('color', new THREE.BufferAttribute(batch.colors, 3));
          geo.setIndex(new THREE.BufferAttribute(batch.indices, 1));
          geo.computeBoundingSphere();
          const matDef =
            this.materials.find((m) => m.id === batch.materialId) ?? this.materials[0];
          const mesh = new THREE.Mesh(
            geo,
            this.getOrUpdateThreeMaterial(matDef, batch.textureMapId),
          );
          this.articulatedRoot.add(mesh);
          this.articulatedMeshes.push(mesh);
        }
      }
      for (const blk of visibleUnassigned.values()) {
        if (!hasBlockTransform(blk)) continue;
        const geo = buildTransformedBlockGeometry(blk, this.materials);
        const { material: threeMat } = this.getMaterialsForTransformedBlock(
          blk,
          this.materials,
        );
        const mesh = new THREE.Mesh(geo, threeMat);
        mesh.position.copy(getBlockWorldCenter(blk));
        mesh.quaternion.copy(getBlockQuaternion(blk));
        mesh.scale.copy(getBlockScaleVector(blk));
        this.articulatedRoot.add(mesh);
        this.articulatedMeshes.push(mesh);
      }
    }
  }

  private rebuildSkeletonVisuals() {
    this.clearGroupDisposing(this.skeletonRoot);
    this.skeletonPickTargets = [];

    if (this.components.length === 0 || !this.showSkeletonGuide) {
      this.skeletonRoot.visible = false;
      return;
    }

    this.skeletonRoot.visible = true;
    const effectiveHidden = this.computeEffectiveHiddenGroups();
    const built = buildEntitySkeletonHierarchy(this.skeletonRoot, {
      components: this.components,
      poseRotations: this.isArticulatedRenderActive() ? this.poseRotations : {},
      selectedComponentId: this.selectedComponentId,
      isolatedComponentId: this.isolatedComponentId,
      hiddenGroups: effectiveHidden,
      workspaceMode: this.workspaceMode,
      isSoftwareGl: this.isSoftwareGl,
      tutorialHighlightId: this.tutorialHighlightId,
      tutorialSecondaryIds: this.tutorialSecondaryIds,
    });
    this.skeletonPickTargets = built.pickTargets;
    this.skeletonRoot.updateMatrixWorld(true);
  }

  private updateActivePartHighlight() {
    this.clearGroupDisposing(this.activePartHighlightGroup);
    if (!this.showGeometry || !this.selectedComponentId || this.components.length === 0) return;

    const comp = this.components.find((c) => c.id === this.selectedComponentId);
    if (!comp || !comp.visible) return;
    const effectiveHidden = this.computeEffectiveHiddenGroups();
    const compById = new Map(this.components.map((c) => [c.id, c]));
    const compByGrp = new Map(this.components.map((c) => [c.groupId, c]));
    const grpById = new Map(this.groups.map((g) => [g.id, g]));

    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;

    for (const blk of this.blockMap.values()) {
      if (!this.isBlockVisible(blk, effectiveHidden)) continue;
      const boundId = resolveBlockBinding(
        blk,
        this.components,
        this.groups,
        compById,
        compByGrp,
        grpById,
      ).primaryComponentId;
      if (boundId !== comp.id) continue;
      const aabb = getBlockWorldAABB(blk);
      minX = Math.min(minX, aabb.min.x);
      minY = Math.min(minY, aabb.min.y);
      minZ = Math.min(minZ, aabb.min.z);
      maxX = Math.max(maxX, aabb.max.x);
      maxY = Math.max(maxY, aabb.max.y);
      maxZ = Math.max(maxZ, aabb.max.z);
    }

    // Only outline actual sculpted blocks so empty limbs keep the ultra-clean thin skeleton look
    if (Number.isFinite(minX)) {
      const w = Math.max(0.5, maxX - minX) + 0.08;
      const h = Math.max(0.5, maxY - minY) + 0.08;
      const d = Math.max(0.5, maxZ - minZ) + 0.08;

      const boxGeo = new THREE.BoxGeometry(w, h, d);
      const edgesGeo = new THREE.EdgesGeometry(boxGeo);
      boxGeo.dispose();

      const edgeMat = new THREE.LineBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.88,
      });
      const outline = new THREE.LineSegments(edgesGeo, edgeMat);
      outline.renderOrder = 16;
      outline.raycast = () => {};

      const centerLocal: Vector3Tuple = {
        x: (minX + maxX) / 2,
        y: (minY + maxY) / 2,
        z: (minZ + maxZ) / 2,
      };

      if (this.isArticulatedRenderActive()) {
        const transforms = computeHierarchyWorldTransforms(this.components, this.poseRotations);
        const wt = transforms.get(comp.id);
        if (wt) {
          const wp = transformModelPointWithComponent(centerLocal, comp, wt);
          outline.position.set(wp.x, wp.y, wp.z);
          outline.quaternion.set(
            wt.worldQuaternion[0],
            wt.worldQuaternion[1],
            wt.worldQuaternion[2],
            wt.worldQuaternion[3],
          );
          outline.scale.set(comp.localScale.x, comp.localScale.y, comp.localScale.z);
        } else {
          outline.position.set(centerLocal.x, centerLocal.y, centerLocal.z);
        }
      } else {
        outline.position.set(centerLocal.x, centerLocal.y, centerLocal.z);
      }

      this.activePartHighlightGroup.add(outline);
    }
  }

  private updateOverlays() {
    this.clearGroupDisposing(this.jointOverlayGroup);
    this.clearGroupDisposing(this.guideOverlayGroup);
    this.clearGroupDisposing(this.anchorOverlayGroup);
    this.clearGroupDisposing(this.bindingOverlayGroup);
    this.jointPickTargets = [];
    this.guidePickTargets = [];
    this.anchorPickTargets = [];

    const poseToUse = this.isArticulatedRenderActive() ? this.poseRotations : {};
    const transforms = computeHierarchyWorldTransforms(this.components, poseToUse);
    const byId = new Map(this.components.map((c) => [c.id, c]));
    const { byComponentId } = partitionBlocksByJointComponent(
      this.blockMap,
      this.components,
      this.groups,
    );

    // 1. Guide bounding volumes (only in pivot/assembly when guide skeleton is shown)
    if (
      this.showSkeletonGuide &&
      this.components.length > 0 &&
      this.showGuides &&
      this.workspaceMode !== 'rig_test'
    ) {
      for (const comp of this.components) {
        if (!comp.guideBounds || !comp.visible) continue;
        if (this.isolatedComponentId && this.isolatedComponentId !== comp.id) continue;
        const hasSkeletonMesh = this.skeletonPickTargets.some(
          (m) => m.userData.componentId === comp.id,
        );
        const hasBlocks = (byComponentId.get(comp.id)?.size ?? 0) > 0;
        const isSelected = comp.id === this.selectedComponentId;
        if ((hasSkeletonMesh || hasBlocks) && (this.workspaceMode === 'sculpt' || !isSelected)) {
          continue;
        }

        const min = comp.guideBounds.min;
        const max = comp.guideBounds.max;
        const w = Math.max(0.5, max.x - min.x);
        const h = Math.max(0.5, max.y - min.y);
        const d = Math.max(0.5, max.z - min.z);
        const centerLocal: Vector3Tuple = {
          x: (min.x + max.x) / 2,
          y: (min.y + max.y) / 2,
          z: (min.z + max.z) / 2,
        };

        const wt = transforms.get(comp.id);
        const boxGeo = new THREE.BoxGeometry(w, h, d);
        const edgesGeo = new THREE.EdgesGeometry(boxGeo);
        const edgeMat = new THREE.LineBasicMaterial({
          color: isSelected ? 0xf59e0b : comp.side === 'left' ? 0x38bdf8 : comp.side === 'right' ? 0xfb7185 : 0x64748b,
          transparent: true,
          opacity: isSelected ? 0.9 : 0.45,
        });
        const wire = new THREE.LineSegments(edgesGeo, edgeMat);

        const pickMesh = new THREE.Mesh(
          boxGeo,
          new THREE.MeshBasicMaterial({
            color: isSelected ? 0xf59e0b : 0x38bdf8,
            transparent: true,
            opacity: isSelected ? 0.08 : 0.02,
            depthWrite: false,
          }),
        );
        pickMesh.userData.componentId = comp.id;

        const holder = new THREE.Group();
        if (wt && this.isArticulatedRenderActive()) {
          const wp = transformModelPointWithComponent(centerLocal, comp, wt);
          holder.position.set(wp.x, wp.y, wp.z);
          holder.quaternion.set(
            wt.worldQuaternion[0],
            wt.worldQuaternion[1],
            wt.worldQuaternion[2],
            wt.worldQuaternion[3],
          );
        } else {
          holder.position.set(centerLocal.x, centerLocal.y, centerLocal.z);
        }

        holder.add(wire, pickMesh);
        this.guideOverlayGroup.add(holder);
        this.guidePickTargets.push(pickMesh);
      }
    }

    // 2. Technical joint axis lines & gizmo spheres (independent from skeleton guide limbs!)
    const showTechnicalJointLines =
      this.components.length > 0 &&
      this.showJoints &&
      (this.workspaceMode !== 'sculpt' || this.showBindingLinks);

    if (showTechnicalJointLines) {
      const bonePts: number[] = [];
      for (const comp of this.components) {
        if (!comp.visible) continue;
        if (this.isolatedComponentId && this.isolatedComponentId !== comp.id) continue;
        const wt = transforms.get(comp.id);
        const worldPos = wt ? wt.worldPosition : comp.pivot;

        if (comp.parentId && !this.isolatedComponentId) {
          const parentWt = transforms.get(comp.parentId);
          const parentComp = byId.get(comp.parentId);
          const pPos = parentWt ? parentWt.worldPosition : parentComp?.pivot;
          if (pPos) {
            bonePts.push(pPos.x, pPos.y, pPos.z, worldPos.x, worldPos.y, worldPos.z);
          }
        }

        const isSel = comp.id === this.selectedComponentId;
        const colorHex = isSel
          ? 0xfbbf24
          : comp.side === 'left'
            ? 0x38bdf8
            : comp.side === 'right'
              ? 0xf472b6
              : 0x34d399;

        const marker = new THREE.Mesh(
          new THREE.SphereGeometry(isSel ? 0.34 : 0.22, 12, 12),
          new THREE.MeshBasicMaterial({
            color: colorHex,
            depthTest: false,
            transparent: true,
            opacity: isSel ? 1 : 0.85,
          }),
        );
        marker.position.set(worldPos.x, worldPos.y, worldPos.z);
        marker.renderOrder = 30;
        marker.userData.componentId = comp.id;
        this.jointOverlayGroup.add(marker);
        this.jointPickTargets.push(marker);
      }

      if (bonePts.length > 0) {
        const boneGeo = new THREE.BufferGeometry();
        boneGeo.setAttribute('position', new THREE.Float32BufferAttribute(bonePts, 3));
        const boneLines = new THREE.LineSegments(
          boneGeo,
          new THREE.LineBasicMaterial({
            color: 0x94a3b8,
            transparent: true,
            opacity: 0.72,
            depthTest: false,
          }),
        );
        boneLines.renderOrder = 28;
        boneLines.raycast = () => {};
        this.jointOverlayGroup.add(boneLines);
      }
    }

    // 3. Connection points (anchors / sockets)
    if (this.anchors.length > 0 && this.showConnectionPoints) {
      for (const anchor of this.anchors) {
        let pos = anchor.position;
        if (anchor.parentComponentId && this.isArticulatedRenderActive()) {
          const parentComp = byId.get(anchor.parentComponentId);
          const wt = transforms.get(anchor.parentComponentId);
          if (parentComp && wt) {
            pos = transformModelPointWithComponent(anchor.position, parentComp, wt);
          }
        }

        const isSel = anchor.id === this.selectedAnchorId;
        const diamond = new THREE.Mesh(
          new THREE.OctahedronGeometry(isSel ? 0.36 : 0.25, 0),
          new THREE.MeshBasicMaterial({
            color: isSel ? 0xfef08a : 0xa855f7,
            depthTest: false,
            transparent: true,
            opacity: 0.95,
          }),
        );
        diamond.position.set(pos.x, pos.y, pos.z);
        diamond.renderOrder = 32;
        diamond.userData.anchorId = anchor.id;
        this.anchorOverlayGroup.add(diamond);
        this.anchorPickTargets.push(diamond);
      }
    }

    // 4. Anatomical binding visualization links (geometry/groups <-> joints + unbound warnings)
    if (this.components.length > 0 && this.showBindingLinks) {
      const effectiveHidden = this.computeEffectiveHiddenGroups();
      const compByGrp = new Map(this.components.map((c) => [c.groupId, c]));
      const grpById = new Map(this.groups.map((g) => [g.id, g]));
      const articulated = this.isArticulatedRenderActive();

      const activeLinkPts: number[] = [];
      const passiveLinkPts: number[] = [];
      const directLinkPts: number[] = [];
      const secondaryLinkPts: number[] = [];

      const bucketSums = new Map<
        string,
        {
          compId: string;
          secondaryId: string | null;
          isDirect: boolean;
          sumX: number;
          sumY: number;
          sumZ: number;
          count: number;
        }
      >();

      for (const blk of this.blockMap.values()) {
        if (!this.isBlockVisible(blk, effectiveHidden)) continue;
        const resolved = resolveBlockBinding(
          blk,
          this.components,
          this.groups,
          byId,
          compByGrp,
          grpById,
        );
        const centerLocal = getBlockWorldCenter(blk);

        if (!resolved.primaryComponentId) {
          // Highlight unbound block cleanly
          const aabb = getBlockWorldAABB(blk);
          const boxGeo = new THREE.BoxGeometry(
            Math.max(0.25, aabb.max.x - aabb.min.x) + 0.08,
            Math.max(0.25, aabb.max.y - aabb.min.y) + 0.08,
            Math.max(0.25, aabb.max.z - aabb.min.z) + 0.08,
          );
          const wire = new THREE.LineSegments(
            new THREE.EdgesGeometry(boxGeo),
            new THREE.LineBasicMaterial({
              color: 0xf43f5e,
              transparent: true,
              opacity: 0.85,
              depthTest: false,
            }),
          );
          boxGeo.dispose();
          wire.position.set(
            (aabb.min.x + aabb.max.x) / 2,
            (aabb.min.y + aabb.max.y) / 2,
            (aabb.min.z + aabb.max.z) / 2,
          );
          wire.renderOrder = 33;
          wire.raycast = () => {};
          this.bindingOverlayGroup.add(wire);
          continue;
        }

        const targetComp = byId.get(resolved.primaryComponentId);
        if (!targetComp) continue;

        let worldPt: Vector3Tuple = { x: centerLocal.x, y: centerLocal.y, z: centerLocal.z };
        if (articulated) {
          const wt = transforms.get(targetComp.id);
          if (wt) {
            worldPt = transformModelPointWithComponent(worldPt, targetComp, wt);
          }
        }

        const bucketKey = `${resolved.primaryComponentId}|${
          resolved.source === 'block' ? `blk_${blk.id}` : blk.groupId ?? 'none'
        }|${resolved.secondaryComponentId ?? ''}`;

        let entry = bucketSums.get(bucketKey);
        if (!entry) {
          entry = {
            compId: resolved.primaryComponentId,
            secondaryId: resolved.secondaryComponentId,
            isDirect: resolved.source === 'block',
            sumX: 0,
            sumY: 0,
            sumZ: 0,
            count: 0,
          };
          bucketSums.set(bucketKey, entry);
        }
        entry.sumX += worldPt.x;
        entry.sumY += worldPt.y;
        entry.sumZ += worldPt.z;
        entry.count += 1;
      }

      for (const entry of bucketSums.values()) {
        if (entry.count === 0) continue;
        const comp = byId.get(entry.compId);
        if (!comp) continue;
        const wt = transforms.get(comp.id);
        const jPos = wt ? wt.worldPosition : comp.pivot;

        const cx = entry.sumX / entry.count;
        const cy = entry.sumY / entry.count;
        const cz = entry.sumZ / entry.count;

        const isSelectedComp = comp.id === this.selectedComponentId;
        if (entry.isDirect) {
          directLinkPts.push(cx, cy, cz, jPos.x, jPos.y, jPos.z);
        } else if (isSelectedComp) {
          activeLinkPts.push(cx, cy, cz, jPos.x, jPos.y, jPos.z);
        } else {
          passiveLinkPts.push(cx, cy, cz, jPos.x, jPos.y, jPos.z);
        }

        if (entry.secondaryId) {
          const secComp = byId.get(entry.secondaryId);
          if (secComp) {
            const secWt = transforms.get(secComp.id);
            const secPos = secWt ? secWt.worldPosition : secComp.pivot;
            secondaryLinkPts.push(cx, cy, cz, secPos.x, secPos.y, secPos.z);
          }
        }

        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(isSelectedComp ? 0.16 : 0.11, 8, 8),
          new THREE.MeshBasicMaterial({
            color: entry.isDirect ? 0xa78bfa : isSelectedComp ? 0xfbbf24 : 0x2dd4bf,
            depthTest: false,
          }),
        );
        dot.position.set(cx, cy, cz);
        dot.renderOrder = 34;
        dot.raycast = () => {};
        this.bindingOverlayGroup.add(dot);
      }

      const addLineBatch = (pts: number[], color: number, opacity: number) => {
        if (pts.length === 0) return;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        const lines = new THREE.LineSegments(
          geo,
          new THREE.LineBasicMaterial({
            color,
            transparent: true,
            opacity,
            depthTest: false,
          }),
        );
        lines.renderOrder = 33;
        lines.raycast = () => {};
        this.bindingOverlayGroup.add(lines);
      };

      addLineBatch(passiveLinkPts, 0x2dd4bf, 0.7);
      addLineBatch(activeLinkPts, 0xfbbf24, 0.95);
      addLineBatch(directLinkPts, 0xa78bfa, 0.92);
      addLineBatch(secondaryLinkPts, 0xf472b6, 0.72);
    }
  }

  private getSelectedEditableBlocks(): VoxelBlock[] {
    const effectiveHidden = this.computeEffectiveHiddenGroups();
    const list: VoxelBlock[] = [];
    for (const id of this.selectedIds) {
      const b = this.blockMap.get(id);
      if (!b) continue;
      if (!this.isBlockVisible(b, effectiveHidden)) continue;
      if (this.isBlockLocked(b)) continue;
      list.push(b);
    }
    return list;
  }

  private getSelectedVisibleBlocks(): VoxelBlock[] {
    const effectiveHidden = this.computeEffectiveHiddenGroups();
    const list: VoxelBlock[] = [];
    for (const id of this.selectedIds) {
      const b = this.blockMap.get(id);
      if (!b) continue;
      if (!this.isBlockVisible(b, effectiveHidden)) continue;
      list.push(b);
    }
    return list;
  }

  private syncTransformGizmo() {
    if (this.transformControls.dragging) return;

    const helper = this.transformControls.getHelper();

    if (this.workspaceMode === 'sculpt') {
      const selectedBlocks = this.getSelectedEditableBlocks();
      const visibleSelected = selectedBlocks.length > 0 ? selectedBlocks : this.getSelectedVisibleBlocks();
      const shouldShow =
        this.activeTool === 'select' &&
        selectedBlocks.length > 0 &&
        visibleSelected.length > 0;

      if (!shouldShow) {
        this.transformControls.detach();
        helper.visible = false;
        this.updateCustomPivotVisibility();
        return;
      }

      const pivot = resolveTransformPivot({
        selectedBlocks,
        pivotMode: this.pivotMode,
        cursor3d: this.cursor3d,
        customPivot: this.customPivot,
      });

      this.gizmoProxy.position.set(pivot.x, pivot.y, pivot.z);
      if (this.transformSpace === 'local' || this.blockGizmoMode === 'scale') {
        if (this.transformSpace === 'local') {
          this.gizmoProxy.quaternion.copy(getBlockQuaternion(selectedBlocks[0]));
        } else {
          this.gizmoProxy.quaternion.identity();
        }
      } else {
        this.gizmoProxy.quaternion.identity();
      }
      this.gizmoProxy.scale.set(1, 1, 1);

      this.transformControls.mode = this.blockGizmoMode;
      this.transformControls.space = this.transformSpace;
      this.transformControls.translationSnap = this.snapSettings.positionEnabled
        ? Math.max(0.01, this.snapSettings.positionStep)
        : null;
      this.transformControls.rotationSnap = this.snapSettings.rotationEnabled
        ? THREE.MathUtils.degToRad(Math.max(0.1, this.snapSettings.rotationStepDeg))
        : null;
      this.transformControls.scaleSnap = this.snapSettings.scaleEnabled
        ? Math.max(0.01, this.snapSettings.scaleStep)
        : null;
      this.transformControls.showX = true;
      this.transformControls.showY = true;
      this.transformControls.showZ = true;
      this.transformControls.attach(this.gizmoProxy);
      helper.visible = true;
      this.updateCustomPivotVisibility();
      return;
    }

    const showInMode =
      this.workspaceMode === 'pivot' ||
      this.workspaceMode === 'assembly' ||
      this.workspaceMode === 'rig_test';

    if (!showInMode) {
      this.transformControls.detach();
      helper.visible = false;
      return;
    }

    const transforms = computeHierarchyWorldTransforms(
      this.components,
      this.isArticulatedRenderActive() ? this.poseRotations : {},
    );

    if (this.workspaceMode === 'pivot' && this.selectedAnchorId) {
      const anchor = this.anchors.find((a) => a.id === this.selectedAnchorId);
      if (!anchor) {
        this.transformControls.detach();
        helper.visible = false;
        return;
      }
      this.gizmoProxy.position.set(anchor.position.x, anchor.position.y, anchor.position.z);
      _scratchGizmoEuler.set(
        THREE.MathUtils.degToRad(anchor.rotation?.x ?? 0),
        THREE.MathUtils.degToRad(anchor.rotation?.y ?? 0),
        THREE.MathUtils.degToRad(anchor.rotation?.z ?? 0),
        'YXZ',
      );
      this.gizmoProxy.rotation.copy(_scratchGizmoEuler);
      this.gizmoProxy.scale.set(1, 1, 1);
      this.transformControls.mode = this.gizmoMode;
      this.transformControls.space = 'world';
      this.transformControls.translationSnap = this.gizmoMode === 'translate' ? 0.5 : null;
      this.transformControls.rotationSnap =
        this.gizmoMode === 'rotate' ? THREE.MathUtils.degToRad(5) : null;
      this.transformControls.scaleSnap = null;
      this.transformControls.showX = true;
      this.transformControls.showY = true;
      this.transformControls.showZ = true;
      this.transformControls.attach(this.gizmoProxy);
      helper.visible = true;
      return;
    }

    const comp = this.selectedComponentId
      ? this.components.find((c) => c.id === this.selectedComponentId) ?? null
      : null;

    if (!comp) {
      this.transformControls.detach();
      helper.visible = false;
      return;
    }

    this.gizmoProxy.scale.set(1, 1, 1);
    this.transformControls.scaleSnap = null;

    if (this.workspaceMode === 'pivot') {
      this.gizmoProxy.position.set(comp.pivot.x, comp.pivot.y, comp.pivot.z);
      _scratchGizmoEuler.set(
        THREE.MathUtils.degToRad(comp.orientation.x),
        THREE.MathUtils.degToRad(comp.orientation.y),
        THREE.MathUtils.degToRad(comp.orientation.z),
        'YXZ',
      );
      this.gizmoProxy.rotation.copy(_scratchGizmoEuler);
      this.transformControls.mode = this.gizmoMode;
      this.transformControls.space = this.gizmoMode === 'rotate' ? 'local' : 'world';
      this.transformControls.translationSnap = 0.5;
      this.transformControls.rotationSnap = THREE.MathUtils.degToRad(5);
      this.transformControls.showX = true;
      this.transformControls.showY = true;
      this.transformControls.showZ = true;
      this.transformControls.attach(this.gizmoProxy);
      helper.visible = true;
      return;
    }

    if (this.workspaceMode === 'assembly') {
      const wt = transforms.get(comp.id);
      const wp = wt ? wt.worldPosition : comp.pivot;
      this.gizmoProxy.position.set(wp.x, wp.y, wp.z);
      this.gizmoProxy.rotation.set(0, 0, 0);
      this.transformControls.mode = 'translate';
      this.transformControls.space = 'world';
      this.transformControls.translationSnap = 0.5;
      this.transformControls.rotationSnap = null;
      this.transformControls.showX = true;
      this.transformControls.showY = true;
      this.transformControls.showZ = true;
      this.transformControls.attach(this.gizmoProxy);
      helper.visible = true;
      return;
    }

    if (this.workspaceMode === 'rig_test') {
      const wt = transforms.get(comp.id);
      if (wt) {
        this.gizmoProxy.position.set(wt.worldPosition.x, wt.worldPosition.y, wt.worldPosition.z);
        this.gizmoProxy.quaternion.set(
          wt.worldQuaternion[0],
          wt.worldQuaternion[1],
          wt.worldQuaternion[2],
          wt.worldQuaternion[3],
        );
      } else {
        this.gizmoProxy.position.set(comp.pivot.x, comp.pivot.y, comp.pivot.z);
        this.gizmoProxy.rotation.set(0, 0, 0);
      }
      this.transformControls.mode = 'rotate';
      this.transformControls.space = 'local';
      this.transformControls.rotationSnap = THREE.MathUtils.degToRad(2);
      this.transformControls.showX = comp.enabledAxes.x;
      this.transformControls.showY = comp.enabledAxes.y;
      this.transformControls.showZ = comp.enabledAxes.z;
      this.transformControls.attach(this.gizmoProxy);
      helper.visible = true;
    }
  }

  private captureGizmoDragStart() {
    this.gizmoDragStartPos.copy(this.gizmoProxy.position);
    this.dragStartProxyQuat.copy(this.gizmoProxy.quaternion);
    this.dragStartProxyScale.copy(this.gizmoProxy.scale);

    if (this.workspaceMode === 'sculpt') {
      const editable = this.getSelectedEditableBlocks();
      if (editable.length === 0) return;

      this.dragActiveForBlocks = true;
      this.dragEscCancelled = false;
      this.dragInitialBlocks = editable.map((b) => ({
        ...b,
        transform: b.transform
          ? {
              position: { ...b.transform.position },
              rotation: { ...b.transform.rotation },
              scale: { ...b.transform.scale },
            }
          : undefined,
      }));
      this.dragCurrentBlocks = null;
      this.dragPivot = {
        x: this.gizmoProxy.position.x,
        y: this.gizmoProxy.position.y,
        z: this.gizmoProxy.position.z,
      };
      this.dragGizmoQuat.copy(this.gizmoProxy.quaternion);

      // Promote any chunk-baked dragged block into transformedMeshes once for 60fps drag
      const draggedIdSet = new Set(editable.map((b) => b.id));
      const needsChunkSplit = editable.some((b) => !this.transformedMeshes.has(b.id));
      if (needsChunkSplit) {
        const chunkSource = cloneBlockMap(this.blockMap);
        for (const id of draggedIdSet) {
          chunkSource.delete(id);
        }
        const effectiveHidden = this.computeEffectiveHiddenGroups();
        this.rebuildChunksForMap(
          chunkSource,
          this.materials,
          effectiveHidden,
          this.hiddenLayers,
          this.prevHiddenKey,
          false,
        );
        this.rebuildTransformedMeshes(
          this.blockMap,
          this.materials,
          effectiveHidden,
          draggedIdSet,
        );
        this.refreshRaycastTargets();
      }
      return;
    }

    this.dragActiveForBlocks = false;
    if (this.selectedComponentId) {
      const comp = this.components.find((c) => c.id === this.selectedComponentId);
      if (comp) {
        this.gizmoDragStartPivot = { ...comp.pivot };
        this.gizmoDragStartOffset = { ...comp.localOffset };
      }
    }
  }

  private updateRotationArcVisual(
    pivot: Vector3Tuple,
    axis: THREE.Vector3,
    angleRad: number,
  ) {
    this.clearGroupDisposing(this.rotationArcGroup);
    if (Math.abs(angleRad) < 0.005 || axis.lengthSq() < 0.0001) return;

    const radius = 1.6;
    const segments = Math.max(8, Math.min(64, Math.ceil((Math.abs(angleRad) / (Math.PI * 2)) * 64)));
    const normAxis = axis.clone().normalize();
    const ref = Math.abs(normAxis.y) < 0.9
      ? new THREE.Vector3(0, 1, 0)
      : new THREE.Vector3(1, 0, 0);
    const tangent = new THREE.Vector3().crossVectors(ref, normAxis).normalize();
    const bitangent = new THREE.Vector3().crossVectors(normAxis, tangent).normalize();

    const arcPts: THREE.Vector3[] = [];
    const fillVerts: number[] = [];
    const origin = new THREE.Vector3(pivot.x, pivot.y, pivot.z);

    for (let i = 0; i <= segments; i++) {
      const t = (i / segments) * angleRad;
      const cos = Math.cos(t);
      const sin = Math.sin(t);
      const pt = origin
        .clone()
        .addScaledVector(tangent, cos * radius)
        .addScaledVector(bitangent, sin * radius);
      arcPts.push(pt);
    }

    for (let i = 0; i < segments; i++) {
      const a = arcPts[i];
      const b = arcPts[i + 1];
      fillVerts.push(origin.x, origin.y, origin.z, a.x, a.y, a.z, b.x, b.y, b.z);
    }

    const sectorGeo = new THREE.BufferGeometry();
    sectorGeo.setAttribute('position', new THREE.Float32BufferAttribute(fillVerts, 3));
    const sectorMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    const sectorMesh = new THREE.Mesh(sectorGeo, sectorMat);
    sectorMesh.renderOrder = 29;
    sectorMesh.raycast = () => {};

    const lineGeo = new THREE.BufferGeometry().setFromPoints([origin, ...arcPts, origin]);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    });
    const line = new THREE.Line(lineGeo, lineMat);
    line.renderOrder = 30;
    line.raycast = () => {};

    this.rotationArcGroup.add(sectorMesh, line);
  }

  private clearRotationArcVisual() {
    this.clearGroupDisposing(this.rotationArcGroup);
  }

  private finishGizmoDrag() {
    this.clearRotationArcVisual();
    this.callbacks.onBlockGizmoPreview?.(null);

    if (!this.dragActiveForBlocks) return;
    this.dragActiveForBlocks = false;

    if (this.dragEscCancelled) {
      this.dragEscCancelled = false;
      this.dragCurrentBlocks = null;
      this.syncSceneData({
        blocks: this.blockMap,
        materials: this.materials,
        hiddenGroups: this.hiddenGroups,
        hiddenLayers: this.hiddenLayers,
      });
      return;
    }

    const committed = this.dragCurrentBlocks;
    this.dragCurrentBlocks = null;
    if (committed && committed.length > 0) {
      const nextMap = cloneBlockMap(this.blockMap);
      for (const blk of committed) {
        nextMap.set(blk.id, blk);
      }
      this.blockMap = nextMap;
      this.callbacks.onCommitBlockTransforms?.(committed);
    } else {
      // Restore chunks if drag started & ended with zero delta
      this.syncSceneData({
        blocks: this.blockMap,
        materials: this.materials,
        hiddenGroups: this.hiddenGroups,
        hiddenLayers: this.hiddenLayers,
      });
    }
    this.syncTransformGizmo();
  }

  public cancelActiveGizmoDrag(): boolean {
    if (!this.transformControls.dragging || !this.dragActiveForBlocks) {
      return false;
    }
    this.dragEscCancelled = true;
    this.dragCurrentBlocks = null;
    this.clearRotationArcVisual();
    this.callbacks.onBlockGizmoPreview?.(null);

    this.gizmoProxy.position.copy(this.gizmoDragStartPos);
    this.gizmoProxy.quaternion.copy(this.dragStartProxyQuat);
    this.gizmoProxy.scale.copy(this.dragStartProxyScale);

    this.transformControls.detach();
    this.controls.enabled = true;
    this.dragActiveForBlocks = false;

    this.syncSceneData({
      blocks: this.blockMap,
      materials: this.materials,
      hiddenGroups: this.hiddenGroups,
      hiddenLayers: this.hiddenLayers,
    });
    return true;
  }

  private handleGizmoObjectChange() {
    if (this.workspaceMode === 'sculpt') {
      if (!this.dragActiveForBlocks || this.dragInitialBlocks.length === 0 || this.dragEscCancelled) {
        return;
      }

      let nextBlocks: VoxelBlock[] = this.dragInitialBlocks;
      let deltaAngleDeg = 0;

      if (this.blockGizmoMode === 'translate') {
        const delta = this.gizmoProxy.position.clone().sub(this.gizmoDragStartPos);
        nextBlocks = applyTranslationDeltaToBlocks(this.dragInitialBlocks, {
          x: delta.x,
          y: delta.y,
          z: delta.z,
        });
      } else if (this.blockGizmoMode === 'rotate') {
        const invStart = this.dragStartProxyQuat.clone().invert();
        const deltaQuat = this.gizmoProxy.quaternion.clone().multiply(invStart).normalize();
        const wClamped = Math.min(1, Math.max(-1, deltaQuat.w));
        let angleRad = 2 * Math.acos(wClamped);
        if (angleRad > Math.PI) angleRad -= Math.PI * 2;
        const sinHalf = Math.sqrt(Math.max(0, 1 - wClamped * wClamped));
        const rotAxis =
          sinHalf > 1e-5
            ? new THREE.Vector3(deltaQuat.x / sinHalf, deltaQuat.y / sinHalf, deltaQuat.z / sinHalf)
            : new THREE.Vector3(0, 1, 0);
        deltaAngleDeg = THREE.MathUtils.radToDeg(angleRad);
        this.updateRotationArcVisual(this.dragPivot, rotAxis, angleRad);
        nextBlocks = applyRotationDeltaAroundPivot(
          this.dragInitialBlocks,
          this.dragPivot,
          deltaQuat,
        );
      } else if (this.blockGizmoMode === 'scale') {
        let sx = sanitizeScaleValue(this.gizmoProxy.scale.x);
        let sy = sanitizeScaleValue(this.gizmoProxy.scale.y);
        let sz = sanitizeScaleValue(this.gizmoProxy.scale.z);

        if (this.proportionalScale) {
          const dx = Math.abs(sx - 1);
          const dy = Math.abs(sy - 1);
          const dz = Math.abs(sz - 1);
          const uniform = dx >= dy && dx >= dz ? sx : dy >= dz ? sy : sz;
          sx = sy = sz = sanitizeScaleValue(uniform);
          this.gizmoProxy.scale.set(uniform, uniform, uniform);
        }

        nextBlocks = applyScaleDeltaAroundPivot(
          this.dragInitialBlocks,
          this.dragPivot,
          this.dragGizmoQuat,
          { x: sx, y: sy, z: sz },
        );
      }

      this.dragCurrentBlocks = nextBlocks;

      for (const blk of nextBlocks) {
        const mesh = this.transformedMeshes.get(blk.id);
        const center = getBlockWorldCenter(blk);
        const quat = getBlockQuaternion(blk);
        const scl = getBlockScaleVector(blk);
        if (mesh) {
          mesh.position.copy(center);
          mesh.quaternion.copy(quat);
          mesh.scale.copy(scl);
        }
        const selWrapper = this.selectionVisualWrappers.get(blk.id);
        if (selWrapper) {
          selWrapper.position.copy(center);
          selWrapper.quaternion.copy(quat);
          selWrapper.scale.set(
            blk.w * scl.x + 0.04,
            blk.h * scl.y + 0.04,
            blk.d * scl.z + 0.04,
          );
        }
      }

      if (this.selectedFaces.length > 0) {
        const overrideMap = new Map(nextBlocks.map((b) => [b.id, b]));
        this.updateSelectedFacesVisual(overrideMap);
      }

      const primary = nextBlocks[0];
      const t = getBlockTransformOrIdentity(primary);
      this.callbacks.onBlockGizmoPreview?.({
        mode: this.blockGizmoMode,
        space: this.transformSpace,
        pivotMode: this.pivotMode,
        position: {
          x: primary.x + t.position.x,
          y: primary.y + t.position.y,
          z: primary.z + t.position.z,
        },
        rotation: { ...t.rotation },
        scale: { ...t.scale },
        deltaAngleDeg,
        count: nextBlocks.length,
      });

      this.requestRender();
      return;
    }

    const roundHalf = (n: number) => Math.round(n * 2) / 2;

    if (this.workspaceMode === 'pivot' && this.selectedAnchorId) {
      const pos: Vector3Tuple = {
        x: roundHalf(this.gizmoProxy.position.x),
        y: roundHalf(this.gizmoProxy.position.y),
        z: roundHalf(this.gizmoProxy.position.z),
      };
      _scratchGizmoEuler.setFromQuaternion(this.gizmoProxy.quaternion, 'YXZ');
      const rot: Vector3Tuple = {
        x: Math.round(THREE.MathUtils.radToDeg(_scratchGizmoEuler.x)),
        y: Math.round(THREE.MathUtils.radToDeg(_scratchGizmoEuler.y)),
        z: Math.round(THREE.MathUtils.radToDeg(_scratchGizmoEuler.z)),
      };
      this.callbacks.onUpdateAnchorTransform?.(this.selectedAnchorId, pos, rot);
      return;
    }

    if (!this.selectedComponentId) return;
    const comp = this.components.find((c) => c.id === this.selectedComponentId);
    if (!comp) return;

    if (this.workspaceMode === 'pivot') {
      if (this.gizmoMode === 'translate') {
        const deltaX = roundHalf(this.gizmoProxy.position.x - this.gizmoDragStartPos.x);
        const deltaY = roundHalf(this.gizmoProxy.position.y - this.gizmoDragStartPos.y);
        const deltaZ = roundHalf(this.gizmoProxy.position.z - this.gizmoDragStartPos.z);
        this.callbacks.onUpdateComponentPivot?.(comp.id, {
          x: this.gizmoDragStartPivot.x + deltaX,
          y: this.gizmoDragStartPivot.y + deltaY,
          z: this.gizmoDragStartPivot.z + deltaZ,
        });
      } else {
        _scratchGizmoEuler.setFromQuaternion(this.gizmoProxy.quaternion, 'YXZ');
        this.callbacks.onUpdateComponentOrientation?.(comp.id, {
          x: Math.round(THREE.MathUtils.radToDeg(_scratchGizmoEuler.x)),
          y: Math.round(THREE.MathUtils.radToDeg(_scratchGizmoEuler.y)),
          z: Math.round(THREE.MathUtils.radToDeg(_scratchGizmoEuler.z)),
        });
      }
      return;
    }

    if (this.workspaceMode === 'assembly') {
      const deltaX = roundHalf(this.gizmoProxy.position.x - this.gizmoDragStartPos.x);
      const deltaY = roundHalf(this.gizmoProxy.position.y - this.gizmoDragStartPos.y);
      const deltaZ = roundHalf(this.gizmoProxy.position.z - this.gizmoDragStartPos.z);
      this.callbacks.onUpdateComponentOffset?.(comp.id, {
        x: this.gizmoDragStartOffset.x + deltaX,
        y: this.gizmoDragStartOffset.y + deltaY,
        z: this.gizmoDragStartOffset.z + deltaZ,
      });
      return;
    }

    if (this.workspaceMode === 'rig_test') {
      const transforms = computeHierarchyWorldTransforms(this.components, this.poseRotations);
      const parentWt = comp.parentId ? transforms.get(comp.parentId) : null;
      _scratchQuatA.copy(this.gizmoProxy.quaternion);
      if (parentWt) {
        _scratchQuatB.set(
          parentWt.worldQuaternion[0],
          parentWt.worldQuaternion[1],
          parentWt.worldQuaternion[2],
          parentWt.worldQuaternion[3],
        );
        _scratchQuatB.invert();
        _scratchQuatA.premultiply(_scratchQuatB);
      }
      _scratchGizmoEuler.setFromQuaternion(_scratchQuatA, 'YXZ');
      const rawDeg = {
        x: Math.round(THREE.MathUtils.radToDeg(_scratchGizmoEuler.x) - comp.orientation.x),
        y: Math.round(THREE.MathUtils.radToDeg(_scratchGizmoEuler.y) - comp.orientation.y),
        z: Math.round(THREE.MathUtils.radToDeg(_scratchGizmoEuler.z) - comp.orientation.z),
      };
      const clamped = clampJointRotation(comp, rawDeg);
      this.callbacks.onUpdateJointPose?.(comp.id, clamped);
    }
  }

  public setTool(tool: ToolId) {
    this.activeTool = tool;
    this.randomBrushPreviewGroup.visible = tool === 'random_brush';
    this.updateHoverVisuals();
    this.syncTransformGizmo();
    this.requestRender();
  }

  public setActiveColor(hex: string) {
    this.activeColor = hex;
    this.updateHoverVisuals();
    this.requestRender();
  }

  public setBuildSize(size: BlockSize) {
    this.buildSize = size;
    this.updateHoverVisuals();
    this.requestRender();
  }

  public setSnapMode(mode: FaceSnapMode) {
    this.snapMode = mode;
    this.updateHoverVisuals();
    this.requestRender();
  }

  public setSymmetryX(enabled: boolean) {
    this.symmetryX = enabled;
    this.symmetryPlaneGroup.visible = enabled;
    this.updateHoverVisuals();
    this.requestRender();
  }

  public setSelectedIds(ids: string[]) {
    this.selectedIds = ids;
    this.updateSelectionVisual();
    this.syncTransformGizmo();
    this.requestRender();
  }

  public setPaintConfig(config: {
    paintMode: PaintMode;
    paintSubTool: PaintSubTool;
    selectedFaces: FaceSelectionKey[];
    selectedCells?: FaceCellSelectionKey[];
    cellGridCols?: number;
    cellGridRows?: number;
    showCellGrid?: boolean;
  }) {
    this.paintMode = config.paintMode;
    this.paintSubTool = config.paintSubTool;
    this.selectedFaces = config.selectedFaces;
    if (config.selectedCells !== undefined) {
      this.selectedCells = config.selectedCells;
    }
    if (config.cellGridCols !== undefined) {
      this.cellGridCols = config.cellGridCols;
    }
    if (config.cellGridRows !== undefined) {
      this.cellGridRows = config.cellGridRows;
    }
    if (config.showCellGrid !== undefined) {
      this.showCellGrid = config.showCellGrid;
    }
    this.updateSelectedFacesVisual();
    this.updateSelectedCellsVisual();
    this.updateHoverVisuals();
    this.requestRender();
  }

  public setRandomBrushConfig(config: {
    operation: RandomBrushOperationId;
    radius: number;
    unitMode: RandomBrushUnitMode;
    strokeMode: RandomBrushStrokeMode;
    strokeSpacing: number;
    strokeFrequencyMs: number;
    symmetry: RandomBrushSymmetry;
  }) {
    this.randomBrushOperation = config.operation;
    this.randomBrushRadius = config.radius;
    this.randomBrushUnitMode = config.unitMode;
    this.randomBrushStrokeMode = config.strokeMode;
    this.randomBrushStrokeSpacing = config.strokeSpacing;
    this.randomBrushStrokeFrequencyMs = config.strokeFrequencyMs;
    this.randomBrushSymmetry = {
      ...config.symmetry,
      center: { ...config.symmetry.center },
    };
    this.updateHoverVisuals();
    this.requestRender();
  }

  public setRandomBrushPreviewPlan(plan: RandomBrushPlan | null) {
    this.randomBrushPreviewPlan = plan;
    this.rebuildRandomBrushPreviewVisuals();
    this.requestRender();
  }

  private computeBrushCameraMetrics(anchorPoint: Vector3Tuple) {
    const dist = this.activeCamera.position.distanceTo(
      new THREE.Vector3(anchorPoint.x, anchorPoint.y, anchorPoint.z),
    );
    return {
      distance: dist,
      fovDeg: this.perspectiveCamera.fov,
      isOrthographic: this.activeCamera === this.orthographicCamera,
      orthoHalfHeight: Math.abs(
        this.orthographicCamera.top / Math.max(0.05, this.orthographicCamera.zoom),
      ),
    };
  }

  public buildRandomBrushHitContext(
    hit: ViewportHitInfo | null,
  ): RandomBrushHitContext | null {
    if (!hit) return null;
    const worldPoint: Vector3Tuple = hit.hitPoint
      ? { ...hit.hitPoint }
      : {
          x: hit.hitCell.x + 0.5 + hit.faceNormal.x * 0.5,
          y: hit.isGround ? 0 : hit.hitCell.y + 0.5 + hit.faceNormal.y * 0.5,
          z: hit.hitCell.z + 0.5 + hit.faceNormal.z * 0.5,
        };
    const effectiveRadius = computeEffectiveBrushRadius(
      this.randomBrushRadius,
      this.randomBrushUnitMode,
      this.computeBrushCameraMetrics(worldPoint),
    );
    return {
      worldPoint,
      faceNormal: { ...hit.faceNormal },
      hitCell: { ...hit.hitCell },
      blockId: hit.blockId,
      faceId: hit.faceId ?? null,
      isGround: hit.isGround,
      effectiveRadius,
    };
  }

  private rebuildRandomBrushPreviewVisuals() {
    this.clearGroupDisposing(this.randomBrushPreviewGroup);
    const plan = this.randomBrushPreviewPlan;
    if (!plan || this.activeTool !== 'random_brush' || this.workspaceMode !== 'sculpt') {
      return;
    }

    // 1. Preview blocks to place
    for (const blk of plan.addBlocks) {
      const center = getBlockWorldCenter(blk);
      const quat = getBlockQuaternion(blk);
      const scl = getBlockScaleVector(blk);
      const w = blk.w * scl.x;
      const h = blk.h * scl.y;
      const d = blk.d * scl.z;

      const mesh = new THREE.Mesh(
        this.selectionUnitGeo,
        new THREE.MeshBasicMaterial({
          color: blk.color,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        }),
      );
      mesh.position.copy(center);
      mesh.quaternion.copy(quat);
      mesh.scale.set(w, h, d);
      mesh.raycast = () => {};

      const edge = new THREE.LineSegments(
        this.selectionUnitEdgeGeo,
        new THREE.LineBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.85,
        }),
      );
      edge.position.copy(center);
      edge.quaternion.copy(quat);
      edge.scale.set(w + 0.015, h + 0.015, d + 0.015);
      edge.raycast = () => {};
      this.randomBrushPreviewGroup.add(mesh, edge);
    }

    // 2. Preview blocks to remove
    for (const id of plan.removeBlockIds) {
      const blk = this.blockMap.get(id);
      if (!blk) continue;
      const center = getBlockWorldCenter(blk);
      const quat = getBlockQuaternion(blk);
      const scl = getBlockScaleVector(blk);
      const w = blk.w * scl.x + 0.04;
      const h = blk.h * scl.y + 0.04;
      const d = blk.d * scl.z + 0.04;

      const mesh = new THREE.Mesh(
        this.selectionUnitGeo,
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
        }),
      );
      mesh.position.copy(center);
      mesh.quaternion.copy(quat);
      mesh.scale.set(w, h, d);
      mesh.raycast = () => {};

      const edge = new THREE.LineSegments(
        this.selectionUnitEdgeGeo,
        new THREE.LineBasicMaterial({ color: 0xfca5a5 }),
      );
      edge.position.copy(center);
      edge.quaternion.copy(quat);
      edge.scale.set(w + 0.02, h + 0.02, d + 0.02);
      edge.raycast = () => {};
      this.randomBrushPreviewGroup.add(mesh, edge);
    }

    // 3. Preview block-level paints
    for (const pb of plan.paintBlocks) {
      const blk = this.blockMap.get(pb.blockId);
      if (!blk) continue;
      const center = getBlockWorldCenter(blk);
      const quat = getBlockQuaternion(blk);
      const scl = getBlockScaleVector(blk);
      const mesh = new THREE.Mesh(
        this.selectionUnitGeo,
        new THREE.MeshBasicMaterial({
          color: pb.color,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        }),
      );
      mesh.position.copy(center);
      mesh.quaternion.copy(quat);
      mesh.scale.set(blk.w * scl.x + 0.03, blk.h * scl.y + 0.03, blk.d * scl.z + 0.03);
      mesh.raycast = () => {};
      this.randomBrushPreviewGroup.add(mesh);
    }

    // 4. Preview per-face paints
    const zForward = new THREE.Vector3(0, 0, 1);
    for (const pf of plan.paintFaces) {
      const nVec = new THREE.Vector3(pf.normal.x, pf.normal.y, pf.normal.z).normalize();
      const quad = new THREE.Mesh(
        this.faceQuadGeo,
        new THREE.MeshBasicMaterial({
          color: pf.color ?? '#22d3ee',
          transparent: true,
          opacity: 0.62,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      quad.position.set(
        pf.worldCenter.x + nVec.x * 0.018,
        pf.worldCenter.y + nVec.y * 0.018,
        pf.worldCenter.z + nVec.z * 0.018,
      );
      quad.quaternion.setFromUnitVectors(zForward, nVec);
      quad.scale.set(Math.max(0.05, pf.size.u * 0.96), Math.max(0.05, pf.size.v * 0.96), 1);
      quad.raycast = () => {};
      this.randomBrushPreviewGroup.add(quad);
    }

    // 5. Preview per-cell paints
    for (const pc of plan.paintCells) {
      const nVec = new THREE.Vector3(pc.normal.x, pc.normal.y, pc.normal.z).normalize();
      const quad = new THREE.Mesh(
        this.faceQuadGeo,
        new THREE.MeshBasicMaterial({
          color: pc.color,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      quad.position.set(
        pc.worldCenter.x + nVec.x * 0.016,
        pc.worldCenter.y + nVec.y * 0.016,
        pc.worldCenter.z + nVec.z * 0.016,
      );
      quad.quaternion.setFromUnitVectors(zForward, nVec);
      quad.scale.set(
        Math.max(0.02, pc.cellWidth * 0.92),
        Math.max(0.02, pc.cellHeight * 0.92),
        1,
      );
      quad.raycast = () => {};
      this.randomBrushPreviewGroup.add(quad);
    }
  }

  private updateRandomBrushCursorVisuals() {
    this.clearGroupDisposing(this.randomBrushMirrorMarkersGroup);
    if (
      this.workspaceMode !== 'sculpt' ||
      this.activeTool !== 'random_brush' ||
      !this.currentHover
    ) {
      this.randomBrushCursorGroup.visible = false;
      return;
    }

    const hitCtx = this.buildRandomBrushHitContext(this.currentHover);
    if (!hitCtx) {
      this.randomBrushCursorGroup.visible = false;
      return;
    }

    const radius = hitCtx.effectiveRadius ?? this.randomBrushRadius;
    const colorHex =
      this.randomBrushOperation === 'remove'
        ? 0xef4444
        : this.randomBrushOperation === 'paint'
          ? 0x22d3ee
          : 0xf59e0b;
    this.randomBrushSphereMat.color.setHex(colorHex);
    this.randomBrushRingMat.color.setHex(colorHex);

    const nVec = new THREE.Vector3(
      hitCtx.faceNormal.x,
      hitCtx.faceNormal.y,
      hitCtx.faceNormal.z,
    );
    if (nVec.lengthSq() < 1e-6) nVec.set(0, 1, 0);
    else nVec.normalize();

    this.randomBrushCursorGroup.position.set(
      hitCtx.worldPoint.x,
      hitCtx.worldPoint.y,
      hitCtx.worldPoint.z,
    );
    const rbSphere = this.randomBrushCursorGroup.getObjectByName('rbSphere');
    if (rbSphere) {
      rbSphere.scale.setScalar(radius);
    }
    const rbRing = this.randomBrushCursorGroup.getObjectByName('rbRing');
    if (rbRing) {
      rbRing.scale.setScalar(radius);
      rbRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nVec);
      rbRing.position.copy(nVec).multiplyScalar(0.02);
    }
    this.randomBrushCursorGroup.visible = true;

    // Render symmetry mirror brush indicators
    const symAxes = expandSymmetryAxes(this.randomBrushSymmetry);
    for (let i = 1; i < symAxes.length; i++) {
      const { sx, sy, sz } = symAxes[i];
      const mp = reflectPointAcrossAxes(
        hitCtx.worldPoint,
        this.randomBrushSymmetry.center,
        sx,
        sy,
        sz,
      );
      const mNormal = new THREE.Vector3(
        nVec.x * sx,
        nVec.y * sy,
        nVec.z * sz,
      ).normalize();
      const ring = new THREE.Mesh(
        this.randomBrushRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfcd34d,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      ring.position.set(
        mp.x + mNormal.x * 0.02,
        mp.y + mNormal.y * 0.02,
        mp.z + mNormal.z * 0.02,
      );
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), mNormal);
      ring.scale.setScalar(radius);
      ring.raycast = () => {};
      this.randomBrushMirrorMarkersGroup.add(ring);
    }
  }

  public setFreeTransformConfig(config: {
    mode: TransformToolMode;
    space: TransformSpace;
    pivotMode: TransformPivotMode;
    cursor3d: Vector3Tuple;
    customPivot: Vector3Tuple;
    proportionalScale: boolean;
    snapSettings: TransformSnapSettings;
    marqueeMode: boolean;
  }) {
    this.blockGizmoMode = config.mode;
    this.transformSpace = config.space;
    this.pivotMode = config.pivotMode;
    this.cursor3d = { ...config.cursor3d };
    this.customPivot = { ...config.customPivot };
    this.proportionalScale = config.proportionalScale;
    this.snapSettings = { ...config.snapSettings };
    this.marqueeMode = config.marqueeMode;

    this.cursor3dGroup.position.set(
      this.cursor3d.x,
      this.cursor3d.y,
      this.cursor3d.z,
    );
    this.cursor3dGroup.visible =
      this.workspaceMode === 'sculpt' && this.pivotMode === 'cursor_3d';
    this.updateCustomPivotVisibility();
    this.syncTransformGizmo();
    this.requestRender();
  }

  private updateCustomPivotVisibility() {
    if (this.workspaceMode !== 'sculpt') return;
    if (this.pivotMode === 'custom_pivot' && this.selectedIds.length > 0) {
      this.pivotMarkerGroup.position.set(
        this.customPivot.x,
        this.customPivot.y,
        this.customPivot.z,
      );
      this.pivotMarkerGroup.visible = true;
    } else if (this.workspaceMode === 'sculpt') {
      this.pivotMarkerGroup.visible = false;
    }
  }

  public setFov(fov: number) {
    this.perspectiveCamera.fov = THREE.MathUtils.clamp(fov, 25, 85);
    this.perspectiveCamera.updateProjectionMatrix();
    this.requestRender();
  }

  public setProjectionMode(mode: CameraProjectionMode) {
    if (this.projectionMode === mode) return;
    this.projectionMode = mode;
    const prevCam = this.activeCamera;
    const target = this.controls.target;
    const dist = prevCam.position.distanceTo(target);

    if (mode === 'orthographic') {
      const fovRad = THREE.MathUtils.degToRad(this.perspectiveCamera.fov);
      this.orthoFrustumHeight = Math.max(4, 2 * dist * Math.tan(fovRad / 2));
      this.orthographicCamera.position.copy(prevCam.position);
      this.orthographicCamera.zoom = 1;
      this.updateOrthoFrustum();
      this.activeCamera = this.orthographicCamera;
    } else {
      const fovRad = THREE.MathUtils.degToRad(this.perspectiveCamera.fov);
      const effectiveHeight =
        this.orthoFrustumHeight / Math.max(0.1, this.orthographicCamera.zoom);
      const desiredDist = effectiveHeight / (2 * Math.tan(fovRad / 2));
      const dir = prevCam.position.clone().sub(target).normalize();
      this.perspectiveCamera.position.copy(target).addScaledVector(dir, desiredDist);
      this.activeCamera = this.perspectiveCamera;
    }

    this.controls.object = this.activeCamera;
    this.controls.update();
    this.transformControls.camera = this.activeCamera;
    this.requestRender();
  }

  private updateOrthoFrustum() {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const aspect = width / height;
    const halfH = this.orthoFrustumHeight / 2;
    const halfW = halfH * aspect;
    this.orthographicCamera.left = -halfW;
    this.orthographicCamera.right = halfW;
    this.orthographicCamera.top = halfH;
    this.orthographicCamera.bottom = -halfH;
    this.orthographicCamera.updateProjectionMatrix();
  }

  public setPivotMarker(pivot: Vector3Tuple, visible: boolean) {
    this.pivotMarkerGroup.position.set(pivot.x, pivot.y, pivot.z);
    this.pivotMarkerGroup.visible = visible;
    this.requestRender();
  }

  private getModelCenterAndSpan(): { center: THREE.Vector3; span: number } {
    const center = new THREE.Vector3(0, 6, 0);
    let span = 16;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    const effectiveHidden = this.computeEffectiveHiddenGroups();

    if (this.blockMap.size > 0) {
      for (const b of this.blockMap.values()) {
        if (b.groupId && effectiveHidden.has(b.groupId)) continue;
        if (b.layerId && this.hiddenLayers.has(b.layerId)) continue;
        const aabb = getBlockWorldAABB(b);
        minX = Math.min(minX, aabb.min.x);
        maxX = Math.max(maxX, aabb.max.x);
        minY = Math.min(minY, aabb.min.y);
        maxY = Math.max(maxY, aabb.max.y);
        minZ = Math.min(minZ, aabb.min.z);
        maxZ = Math.max(maxZ, aabb.max.z);
      }
    }

    if (this.components.length > 0) {
      const skelBounds = computeEntitySkeletonBounds(
        this.components,
        effectiveHidden,
        this.isolatedComponentId,
      );
      if (skelBounds) {
        minX = Math.min(minX, skelBounds.min.x);
        minY = Math.min(minY, skelBounds.min.y);
        minZ = Math.min(minZ, skelBounds.min.z);
        maxX = Math.max(maxX, skelBounds.max.x);
        maxY = Math.max(maxY, skelBounds.max.y);
        maxZ = Math.max(maxZ, skelBounds.max.z);
      }
    }

    if (Number.isFinite(minX)) {
      center.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
      span = Math.max(10, maxX - minX, maxY - minY, maxZ - minZ);
    }
    return { center, span };
  }

  private frameEntityHeroView() {
    const { center, span } = this.getModelCenterAndSpan();
    const dist = Math.max(36, span * 1.55);
    _scratchTargetLook.copy(center);
    _scratchTargetPos.set(
      center.x + dist * 0.38,
      center.y + dist * 0.22,
      center.z + dist * 0.9,
    );

    if (this.projectionMode === 'orthographic') {
      this.orthoFrustumHeight = Math.max(18, span * 1.35);
      this.orthographicCamera.zoom = 1;
      this.updateOrthoFrustum();
    }

    this.activeCamera.position.copy(_scratchTargetPos);
    this.controls.target.copy(_scratchTargetLook);
    this.controls.update();
    this.cameraAnimating = false;
    this.requestRender();
  }

  public frameModel() {
    const { center, span } = this.getModelCenterAndSpan();
    const dist = Math.max(10, span * 1.65);
    const dir = this.activeCamera.position
      .clone()
      .sub(this.controls.target)
      .normalize();
    if (dir.lengthSq() < 0.001) dir.set(0.38, 0.22, 0.9).normalize();

    _scratchTargetLook.copy(center);
    _scratchTargetPos.copy(center).addScaledVector(dir, dist);

    if (this.projectionMode === 'orthographic') {
      this.orthoFrustumHeight = Math.max(8, span * 1.45);
      this.orthographicCamera.zoom = 1;
      this.updateOrthoFrustum();
    }

    this.applyCameraTarget();
  }

  public setCameraPreset(preset: CameraPreset) {
    const { center, span } = this.getModelCenterAndSpan();
    const dist = Math.max(16, span * 1.9);
    _scratchTargetLook.copy(center);

    switch (preset) {
      case 'front':
        _scratchTargetPos.set(center.x, center.y + 1, center.z + dist);
        break;
      case 'right':
        _scratchTargetPos.set(center.x + dist, center.y + 1, center.z);
        break;
      case 'top':
        _scratchTargetPos.set(center.x, center.y + dist, center.z + 0.01);
        break;
      case 'iso':
      default:
        _scratchTargetPos.set(
          center.x + dist * 0.65,
          center.y + dist * 0.55,
          center.z + dist * 0.75,
        );
        break;
    }

    if (this.projectionMode === 'orthographic') {
      this.orthoFrustumHeight = Math.max(10, span * 1.6);
      this.orthographicCamera.zoom = 1;
      this.updateOrthoFrustum();
    }

    this.applyCameraTarget();
  }

  private applyCameraTarget() {
    if (this.isSoftwareGl) {
      this.activeCamera.position.copy(_scratchTargetPos);
      this.controls.target.copy(_scratchTargetLook);
      this.controls.update();
      this.cameraAnimating = false;
      this.requestRender();
    } else {
      this.cameraAnimating = true;
      this.lastFrameTime = performance.now();
      this.requestRender();
    }
  }

  public capturePngBase64(): string {
    this.controls.update();
    this.renderer.render(this.scene, this.activeCamera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  private updateSelectionVisual() {
    while (this.selectionGroup.children.length > 0) {
      this.selectionGroup.remove(this.selectionGroup.children[0]);
    }
    this.selectionVisualWrappers.clear();
    this.selectionGroup.visible = this.showGeometry;
    if (this.isArticulatedRenderActive() || !this.showGeometry) return;

    const effectiveHidden = this.computeEffectiveHiddenGroups();
    for (const id of this.selectedIds) {
      const b = this.blockMap.get(id);
      if (!b) continue;
      if (!this.isBlockVisible(b, effectiveHidden)) continue;

      const wrapper = new THREE.Group();
      const center = getBlockWorldCenter(b);
      const quat = getBlockQuaternion(b);
      const scl = getBlockScaleVector(b);
      wrapper.position.copy(center);
      wrapper.quaternion.copy(quat);
      wrapper.scale.set(
        b.w * scl.x + 0.04,
        b.h * scl.y + 0.04,
        b.d * scl.z + 0.04,
      );

      const fill = new THREE.Mesh(this.selectionUnitGeo, this.selectionBoxMat);
      fill.raycast = () => {};
      const edges = new THREE.LineSegments(
        this.selectionUnitEdgeGeo,
        this.selectionEdgeMat,
      );
      edges.raycast = () => {};

      wrapper.add(fill, edges);
      this.selectionGroup.add(wrapper);
      this.selectionVisualWrappers.set(id, wrapper);
    }
  }

  private positionBoxGroup(
    group: THREE.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    _scratchBoxCenter.set(x + w / 2, y + h / 2, z + d / 2);
    group.position.copy(_scratchBoxCenter);
    group.quaternion.identity();
    group.scale.set(w + 0.02, h + 0.02, d + 0.02);
  }

  private positionBoxGroupForBlock(group: THREE.Group, block: VoxelBlock) {
    const center = getBlockWorldCenter(block);
    const quat = getBlockQuaternion(block);
    const scl = getBlockScaleVector(block);
    group.position.copy(center);
    group.quaternion.copy(quat);
    group.scale.set(
      block.w * scl.x + 0.02,
      block.h * scl.y + 0.02,
      block.d * scl.z + 0.02,
    );
  }

  private positionFaceQuadOnBlock(
    obj: THREE.Object3D,
    block: VoxelBlock,
    faceId: BlockFaceId,
  ) {
    const center = getBlockWorldCenter(block);
    const quat = getBlockQuaternion(block);
    const scl = getBlockScaleVector(block);
    const effW = block.w * scl.x;
    const effH = block.h * scl.y;
    const effD = block.d * scl.z;

    const normal = blockFaceIdToNormal(faceId);
    const localOffset = new THREE.Vector3(
      normal.x * (effW * 0.5 + 0.016),
      normal.y * (effH * 0.5 + 0.016),
      normal.z * (effD * 0.5 + 0.016),
    ).applyQuaternion(quat);

    obj.position.copy(center).add(localOffset);

    let spanX = effW;
    let spanY = effH;
    const faceLocalQuat = new THREE.Quaternion();
    switch (faceId) {
      case 'px':
        faceLocalQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
        spanX = effD;
        spanY = effH;
        break;
      case 'nx':
        faceLocalQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
        spanX = effD;
        spanY = effH;
        break;
      case 'py':
        faceLocalQuat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
        spanX = effW;
        spanY = effD;
        break;
      case 'ny':
        faceLocalQuat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
        spanX = effW;
        spanY = effD;
        break;
      case 'pz':
        spanX = effW;
        spanY = effH;
        break;
      case 'nz':
        faceLocalQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
        spanX = effW;
        spanY = effH;
        break;
    }

    obj.quaternion.copy(quat).multiply(faceLocalQuat);
    obj.scale.set(Math.max(0.08, spanX * 0.96), Math.max(0.08, spanY * 0.96), 1);
  }

  private updateSelectedFacesVisual(overrideBlocks?: Map<string, VoxelBlock>) {
    while (this.selectedFacesGroup.children.length > 0) {
      this.selectedFacesGroup.remove(this.selectedFacesGroup.children[0]);
    }
    this.selectedFacesGroup.visible = this.showGeometry;
    if (this.isArticulatedRenderActive() || !this.showGeometry || this.selectedFaces.length === 0) {
      return;
    }

    const effectiveHidden = this.computeEffectiveHiddenGroups();
    for (const item of this.selectedFaces) {
      const blk = overrideBlocks?.get(item.blockId) ?? this.blockMap.get(item.blockId);
      if (!blk || !this.isBlockVisible(blk, effectiveHidden)) continue;

      const wrapper = new THREE.Group();
      const fill = new THREE.Mesh(this.faceQuadGeo, this.selectedFaceFillMat);
      fill.raycast = () => {};
      const edge = new THREE.LineSegments(this.faceQuadEdgeGeo, this.selectedFaceEdgeMat);
      edge.raycast = () => {};
      wrapper.add(fill, edge);
      this.positionFaceQuadOnBlock(wrapper, blk, item.face);
      this.selectedFacesGroup.add(wrapper);
    }
  }

  private buildCellGridLinesOnFace(
    block: VoxelBlock,
    faceId: BlockFaceId,
    cols: number,
    rows: number,
    lineMat: THREE.LineBasicMaterial,
  ): THREE.LineSegments {
    const positions: number[] = [];
    // Unit plane in [-0.5, 0.5] x [-0.5, 0.5]
    for (let c = 0; c <= cols; c++) {
      const x = c / cols - 0.5;
      positions.push(x, -0.5, 0, x, 0.5, 0);
    }
    for (let r = 0; r <= rows; r++) {
      const y = r / rows - 0.5;
      positions.push(-0.5, y, 0, 0.5, y, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const lines = new THREE.LineSegments(geo, lineMat);
    lines.raycast = () => {};
    this.positionFaceQuadOnBlock(lines, block, faceId);
    // Exact full face coverage (override 0.96 inset used by face selection fills)
    const scl = getBlockScaleVector(block);
    const spans = getFaceSpans(block, faceId);
    let uScale = scl.x;
    let vScale = scl.y;
    if (faceId === 'px' || faceId === 'nx') {
      uScale = scl.z;
      vScale = scl.y;
    } else if (faceId === 'py' || faceId === 'ny') {
      uScale = scl.x;
      vScale = scl.z;
    }
    lines.scale.set(spans.uSpan * uScale, spans.vSpan * vScale, 1);
    return lines;
  }

  private updateCellGridOverlay(
    hoverBlock: VoxelBlock | null,
    hoverFace: BlockFaceId | null,
  ) {
    this.clearGroupDisposing(this.cellGridOverlayGroup);
    const shouldShow =
      this.workspaceMode === 'sculpt' &&
      this.activeTool === 'paint' &&
      this.paintMode === 'cell' &&
      this.showCellGrid &&
      this.showGeometry &&
      !this.isArticulatedRenderActive();
    this.cellGridOverlayGroup.visible = shouldShow;
    if (!shouldShow) return;

    const added = new Set<string>();
    const addFaceGrid = (
      blk: VoxelBlock,
      faceId: BlockFaceId,
      isMirror: boolean,
    ) => {
      const key = `${blk.id}:${faceId}`;
      if (added.has(key)) return;
      added.add(key);
      const { cols, rows } = getFaceCellResolution(
        blk,
        faceId,
        this.cellGridCols,
        this.cellGridRows,
      );
      const lines = this.buildCellGridLinesOnFace(
        blk,
        faceId,
        cols,
        rows,
        isMirror ? this.cellGridMirrorLineMat : this.cellGridLineMat,
      );
      this.cellGridOverlayGroup.add(lines);
    };

    if (hoverBlock && hoverFace) {
      addFaceGrid(hoverBlock, hoverFace, false);
      if (this.symmetryX && this.paintSubTool !== 'select_face') {
        const mirrorFace = mirrorFaceIdAcrossX(hoverFace);
        if (isCenteredOnSymmetryX(hoverBlock)) {
          if (mirrorFace !== hoverFace) {
            addFaceGrid(hoverBlock, mirrorFace, true);
          }
        } else {
          const counter = findSymmetryCounterpart(this.blockMap, hoverBlock);
          if (counter) {
            addFaceGrid(counter, mirrorFace, true);
          }
        }
      }
    }

    const effectiveHidden = this.computeEffectiveHiddenGroups();
    for (const sel of this.selectedFaces) {
      const blk = this.blockMap.get(sel.blockId);
      if (!blk || !this.isBlockVisible(blk, effectiveHidden)) continue;
      addFaceGrid(blk, sel.face, false);
    }
  }

  private updateSelectedCellsVisual() {
    while (this.selectedCellsGroup.children.length > 0) {
      this.selectedCellsGroup.remove(this.selectedCellsGroup.children[0]);
    }
    const visible =
      this.showGeometry &&
      !this.isArticulatedRenderActive() &&
      this.selectedCells.length > 0;
    this.selectedCellsGroup.visible = visible;
    if (!visible) return;

    const effectiveHidden = this.computeEffectiveHiddenGroups();
    for (const item of this.selectedCells) {
      const blk = this.blockMap.get(item.blockId);
      if (!blk || !this.isBlockVisible(blk, effectiveHidden)) continue;
      const { cols, rows } = getFaceCellResolution(
        blk,
        item.face,
        this.cellGridCols,
        this.cellGridRows,
      );
      if (item.col < 0 || item.col >= cols || item.row < 0 || item.row >= rows) continue;
      const xform = computeCellWorldTransform(
        blk,
        item.face,
        cols,
        rows,
        item.col,
        item.row,
        0.02,
      );
      const wrapper = new THREE.Group();
      const fill = new THREE.Mesh(this.faceQuadGeo, this.selectedCellFillMat);
      fill.raycast = () => {};
      const edge = new THREE.LineSegments(this.faceQuadEdgeGeo, this.selectedCellEdgeMat);
      edge.raycast = () => {};
      wrapper.add(fill, edge);
      wrapper.position.copy(xform.position);
      wrapper.quaternion.copy(xform.quaternion);
      wrapper.scale.set(
        Math.max(0.02, xform.cellWidth * 0.94),
        Math.max(0.02, xform.cellHeight * 0.94),
        1,
      );
      this.selectedCellsGroup.add(wrapper);
    }
  }

  private positionCellHoverGroup(
    group: THREE.Group,
    block: VoxelBlock,
    faceId: BlockFaceId,
    cols: number,
    rows: number,
    col: number,
    row: number,
  ) {
    const xform = computeCellWorldTransform(block, faceId, cols, rows, col, row, 0.024);
    group.position.copy(xform.position);
    group.quaternion.copy(xform.quaternion);
    group.scale.set(
      Math.max(0.02, xform.cellWidth * 0.95),
      Math.max(0.02, xform.cellHeight * 0.95),
      1,
    );
  }

  private updateHoverVisuals() {
    if (this.workspaceMode !== 'sculpt') {
      this.hoverPrimaryGroup.visible = false;
      this.hoverMirrorGroup.visible = false;
      this.faceIndicatorMesh.visible = false;
      this.faceHoverPrimaryGroup.visible = false;
      this.faceHoverMirrorGroup.visible = false;
      this.cellHoverPrimaryGroup.visible = false;
      this.cellHoverMirrorGroup.visible = false;
      this.randomBrushCursorGroup.visible = false;
      this.clearGroupDisposing(this.randomBrushMirrorMarkersGroup);
      this.updateCellGridOverlay(null, null);
      return;
    }

    if (this.activeTool === 'random_brush') {
      this.hoverPrimaryGroup.visible = false;
      this.hoverMirrorGroup.visible = false;
      this.faceIndicatorMesh.visible = false;
      this.faceHoverPrimaryGroup.visible = false;
      this.faceHoverMirrorGroup.visible = false;
      this.cellHoverPrimaryGroup.visible = false;
      this.cellHoverMirrorGroup.visible = false;
      this.updateCellGridOverlay(null, null);
      this.updateRandomBrushCursorVisuals();
      return;
    }

    this.randomBrushCursorGroup.visible = false;
    this.clearGroupDisposing(this.randomBrushMirrorMarkersGroup);

    const hit = this.currentHover;
    if (!hit) {
      this.hoverPrimaryGroup.visible = false;
      this.hoverMirrorGroup.visible = false;
      this.faceIndicatorMesh.visible = false;
      this.faceHoverPrimaryGroup.visible = false;
      this.faceHoverMirrorGroup.visible = false;
      this.cellHoverPrimaryGroup.visible = false;
      this.cellHoverMirrorGroup.visible = false;
      this.updateCellGridOverlay(null, null);
      return;
    }

    const anchorBlock = hit.blockId ? this.blockMap.get(hit.blockId) ?? null : null;

    if (this.activeTool === 'build') {
      this.faceHoverPrimaryGroup.visible = false;
      this.faceHoverMirrorGroup.visible = false;
      this.cellHoverPrimaryGroup.visible = false;
      this.cellHoverMirrorGroup.visible = false;
      this.updateCellGridOverlay(null, null);
      const pos = computeFacePlacement({
        isGround: hit.isGround,
        hitCell: hit.hitCell,
        faceNormal: hit.faceNormal,
        anchorBlock,
        isSkeletonSurface: hit.isSkeletonSurface,
        buildSize: this.buildSize,
        snapMode: this.snapMode,
      });

      const candidate: Pick<VoxelBlock, 'x' | 'y' | 'z' | 'w' | 'h' | 'd'> = {
        x: pos.x,
        y: pos.y,
        z: pos.z,
        w: this.buildSize.w,
        h: this.buildSize.h,
        d: this.buildSize.d,
      };
      const valid =
        isBlockWithinBounds(candidate) && !findOverlappingBlock(this.blockMap, candidate);

      this.hoverPrimaryFillMat.color.set(valid ? this.activeColor : '#ef4444');
      this.hoverPrimaryEdgeMat.color.setHex(valid ? 0xffffff : 0xfca5a5);
      this.positionBoxGroup(
        this.hoverPrimaryGroup,
        candidate.x,
        candidate.y,
        candidate.z,
        candidate.w,
        candidate.h,
        candidate.d,
      );
      this.hoverPrimaryGroup.visible = true;

      if (this.symmetryX && valid && !isCenteredOnSymmetryX(candidate)) {
        const mirrorBox = mirrorBlockAcrossX({
          ...candidate,
          id: 'preview_mirror',
          color: this.activeColor,
          materialId: 'mat_matte_clay',
        });
        const mirrorValid =
          isBlockWithinBounds(mirrorBox) &&
          !blocksOverlap(candidate, mirrorBox) &&
          !findOverlappingBlock(this.blockMap, mirrorBox);

        if (mirrorValid) {
          this.hoverMirrorFillMat.color.set(this.activeColor);
          this.hoverMirrorEdgeMat.color.setHex(0xfcd34d);
          this.positionBoxGroup(
            this.hoverMirrorGroup,
            mirrorBox.x,
            mirrorBox.y,
            mirrorBox.z,
            mirrorBox.w,
            mirrorBox.h,
            mirrorBox.d,
          );
          this.hoverMirrorGroup.visible = true;
        } else {
          this.hoverMirrorGroup.visible = false;
        }
      } else {
        this.hoverMirrorGroup.visible = false;
      }

      if (!hit.isGround && !hit.isSkeletonSurface) {
        this.faceIndicatorMesh.position.set(
          hit.hitCell.x + 0.5 + hit.faceNormal.x * 0.506,
          hit.hitCell.y + 0.5 + hit.faceNormal.y * 0.506,
          hit.hitCell.z + 0.5 + hit.faceNormal.z * 0.506,
        );
        this.faceIndicatorMesh.lookAt(
          hit.hitCell.x + 0.5 + hit.faceNormal.x * 2,
          hit.hitCell.y + 0.5 + hit.faceNormal.y * 2,
          hit.hitCell.z + 0.5 + hit.faceNormal.z * 2,
        );
        this.faceIndicatorMesh.visible = true;
      } else {
        this.faceIndicatorMesh.visible = false;
      }
      return;
    }

    this.faceIndicatorMesh.visible = false;

    if (hit.isGround || !anchorBlock) {
      this.hoverPrimaryGroup.visible = false;
      this.hoverMirrorGroup.visible = false;
      this.faceHoverPrimaryGroup.visible = false;
      this.faceHoverMirrorGroup.visible = false;
      this.cellHoverPrimaryGroup.visible = false;
      this.cellHoverMirrorGroup.visible = false;
      this.updateCellGridOverlay(null, null);
      return;
    }

    const hitFaceId =
      hit.faceId ??
      normalToBlockFaceId(hit.faceNormal.x, hit.faceNormal.y, hit.faceNormal.z);

    // Cell painting mode: show cell grid overlay + exact cell highlight under cursor
    if (
      this.activeTool === 'paint' &&
      this.paintMode === 'cell' &&
      this.paintSubTool !== 'select_face' &&
      this.paintSubTool !== 'fill'
    ) {
      this.hoverPrimaryGroup.visible = false;
      this.hoverMirrorGroup.visible = false;
      this.faceHoverPrimaryGroup.visible = false;
      this.faceHoverMirrorGroup.visible = false;

      this.updateCellGridOverlay(anchorBlock, hitFaceId);

      const { cols, rows } = getFaceCellResolution(
        anchorBlock,
        hitFaceId,
        this.cellGridCols,
        this.cellGridRows,
      );
      const cellCoord = hit.cellCoord ?? { col: 0, row: 0 };
      const cellColorHex =
        this.paintSubTool === 'eraser'
          ? 0xef4444
          : this.paintSubTool === 'select_cell'
            ? 0x38bdf8
            : new THREE.Color(this.activeColor).getHex();

      this.cellHoverFillMat.color.setHex(cellColorHex);
      this.cellHoverEdgeMat.color.setHex(
        this.paintSubTool === 'eraser' ? 0xfca5a5 : 0xffffff,
      );
      this.positionCellHoverGroup(
        this.cellHoverPrimaryGroup,
        anchorBlock,
        hitFaceId,
        cols,
        rows,
        cellCoord.col,
        cellCoord.row,
      );
      this.cellHoverPrimaryGroup.visible = true;

      if (this.symmetryX && this.paintSubTool !== 'select_cell') {
        const mirrorFace = mirrorFaceIdAcrossX(hitFaceId);
        const mc = mirrorCellCoordAcrossX(cellCoord.col, cellCoord.row, cols);
        if (isCenteredOnSymmetryX(anchorBlock)) {
          if (mirrorFace !== hitFaceId || mc.col !== cellCoord.col) {
            const mRes = getFaceCellResolution(
              anchorBlock,
              mirrorFace,
              this.cellGridCols,
              this.cellGridRows,
            );
            const mCoord = mirrorCellCoordAcrossX(cellCoord.col, cellCoord.row, mRes.cols);
            this.cellHoverMirrorFillMat.color.setHex(cellColorHex);
            this.cellHoverMirrorEdgeMat.color.setHex(0xfcd34d);
            this.positionCellHoverGroup(
              this.cellHoverMirrorGroup,
              anchorBlock,
              mirrorFace,
              mRes.cols,
              mRes.rows,
              Math.min(mRes.cols - 1, mCoord.col),
              Math.min(mRes.rows - 1, mCoord.row),
            );
            this.cellHoverMirrorGroup.visible = true;
          } else {
            this.cellHoverMirrorGroup.visible = false;
          }
        } else {
          const counter = findSymmetryCounterpart(this.blockMap, anchorBlock);
          if (counter) {
            const mRes = getFaceCellResolution(
              counter,
              mirrorFace,
              this.cellGridCols,
              this.cellGridRows,
            );
            const mCoord = mirrorCellCoordAcrossX(cellCoord.col, cellCoord.row, mRes.cols);
            this.cellHoverMirrorFillMat.color.setHex(cellColorHex);
            this.cellHoverMirrorEdgeMat.color.setHex(0xfcd34d);
            this.positionCellHoverGroup(
              this.cellHoverMirrorGroup,
              counter,
              mirrorFace,
              mRes.cols,
              mRes.rows,
              Math.min(mRes.cols - 1, mCoord.col),
              Math.min(mRes.rows - 1, mCoord.row),
            );
            this.cellHoverMirrorGroup.visible = true;
          } else {
            this.cellHoverMirrorGroup.visible = false;
          }
        }
      } else {
        this.cellHoverMirrorGroup.visible = false;
      }
      return;
    }

    this.cellHoverPrimaryGroup.visible = false;
    this.cellHoverMirrorGroup.visible = false;
    this.updateCellGridOverlay(
      this.activeTool === 'paint' && this.paintMode === 'cell' ? anchorBlock : null,
      this.activeTool === 'paint' && this.paintMode === 'cell' ? hitFaceId : null,
    );

    // Per-face hover highlight when painting faces, filling faces, selecting faces, or erasing face paint
    const showFaceOnlyHover =
      this.activeTool === 'paint' &&
      (this.paintSubTool === 'select_face' ||
        this.paintSubTool === 'eraser' ||
        this.paintSubTool === 'fill' ||
        this.paintMode === 'face' ||
        this.paintMode === 'selection');

    if (showFaceOnlyHover) {
      this.hoverPrimaryGroup.visible = false;
      this.hoverMirrorGroup.visible = false;

      const faceColorHex =
        this.paintSubTool === 'eraser'
          ? 0xef4444
          : this.paintSubTool === 'select_face'
            ? 0x22d3ee
            : new THREE.Color(this.activeColor).getHex();

      this.faceHoverFillMat.color.setHex(faceColorHex);
      this.faceHoverEdgeMat.color.setHex(
        this.paintSubTool === 'eraser' ? 0xfca5a5 : 0xffffff,
      );
      this.positionFaceQuadOnBlock(this.faceHoverPrimaryGroup, anchorBlock, hitFaceId);
      this.faceHoverPrimaryGroup.visible = true;

      if (this.symmetryX && this.paintSubTool !== 'select_face') {
        const mirrorFace = mirrorFaceIdAcrossX(hitFaceId);
        if (isCenteredOnSymmetryX(anchorBlock)) {
          if (mirrorFace !== hitFaceId) {
            this.faceHoverMirrorFillMat.color.setHex(faceColorHex);
            this.faceHoverMirrorEdgeMat.color.setHex(0xfcd34d);
            this.positionFaceQuadOnBlock(
              this.faceHoverMirrorGroup,
              anchorBlock,
              mirrorFace,
            );
            this.faceHoverMirrorGroup.visible = true;
          } else {
            this.faceHoverMirrorGroup.visible = false;
          }
        } else {
          const counter = findSymmetryCounterpart(this.blockMap, anchorBlock);
          if (counter) {
            this.faceHoverMirrorFillMat.color.setHex(faceColorHex);
            this.faceHoverMirrorEdgeMat.color.setHex(0xfcd34d);
            this.positionFaceQuadOnBlock(
              this.faceHoverMirrorGroup,
              counter,
              mirrorFace,
            );
            this.faceHoverMirrorGroup.visible = true;
          } else {
            this.faceHoverMirrorGroup.visible = false;
          }
        }
      } else {
        this.faceHoverMirrorGroup.visible = false;
      }
      return;
    }

    this.faceHoverPrimaryGroup.visible = false;
    this.faceHoverMirrorGroup.visible = false;

    const primaryColor =
      this.activeTool === 'erase'
        ? 0xef4444
        : this.activeTool === 'paint'
          ? new THREE.Color(this.activeColor).getHex()
          : this.activeTool === 'resize' || this.activeTool === 'move'
            ? 0x22c55e
            : 0x38bdf8;

    this.hoverPrimaryFillMat.color.setHex(primaryColor);
    this.hoverPrimaryEdgeMat.color.setHex(
      this.activeTool === 'erase' ? 0xfca5a5 : 0xffffff,
    );
    this.positionBoxGroupForBlock(this.hoverPrimaryGroup, anchorBlock);
    this.hoverPrimaryGroup.visible = true;

    const showsSymmetry =
      this.symmetryX &&
      (this.activeTool === 'erase' ||
        this.activeTool === 'paint' ||
        this.activeTool === 'resize' ||
        this.activeTool === 'move' ||
        this.activeTool === 'subdivide');

    const counter = showsSymmetry
      ? findSymmetryCounterpart(this.blockMap, anchorBlock)
      : null;

    if (counter) {
      this.hoverMirrorFillMat.color.setHex(primaryColor);
      this.hoverMirrorEdgeMat.color.setHex(
        this.activeTool === 'erase' ? 0xfca5a5 : 0xfcd34d,
      );
      this.positionBoxGroupForBlock(this.hoverMirrorGroup, counter);
      this.hoverMirrorGroup.visible = true;
    } else {
      this.hoverMirrorGroup.visible = false;
    }
  }

  private computeHit(clientX: number, clientY: number): ViewportHitInfo | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    _rayMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _rayMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_rayMouse, this.activeCamera);

    const voxelHits =
      this.showGeometry && this.raycastTargets.length > 0 && this.occupancyIndex
        ? this.raycaster.intersectObjects(this.raycastTargets, false)
        : [];
    const skeletonHits =
      this.showSkeletonGuide && this.skeletonPickTargets.length > 0
        ? this.raycaster.intersectObjects(this.skeletonPickTargets, false)
        : [];

    const firstVoxel = voxelHits[0] ?? null;
    const firstSkel = skeletonHits[0] ?? null;
    const isColliderHit = Boolean(firstSkel?.object.userData.isSkeletonCollider);
    const useVoxel =
      firstVoxel !== null &&
      (firstSkel === null || isColliderHit || firstVoxel.distance <= firstSkel.distance + 0.05);

    if (useVoxel && firstVoxel?.face) {
      const hitPoint: Vector3Tuple = {
        x: firstVoxel.point.x,
        y: firstVoxel.point.y,
        z: firstVoxel.point.z,
      };
      const directBlockId = firstVoxel.object.userData.blockId as string | undefined;
      if (directBlockId) {
        const localFaceId = normalToBlockFaceId(
          firstVoxel.face.normal.x,
          firstVoxel.face.normal.y,
          firstVoxel.face.normal.z,
        );
        _scratchNormalMat.getNormalMatrix(firstVoxel.object.matrixWorld);
        _scratchNormal
          .copy(firstVoxel.face.normal)
          .applyMatrix3(_scratchNormalMat)
          .normalize();
        const ax = Math.abs(_scratchNormal.x);
        const ay = Math.abs(_scratchNormal.y);
        const az = Math.abs(_scratchNormal.z);
        let nx = 0;
        let ny = 0;
        let nz = 0;
        if (ax >= ay && ax >= az) nx = _scratchNormal.x >= 0 ? 1 : -1;
        else if (ay >= ax && ay >= az) ny = _scratchNormal.y >= 0 ? 1 : -1;
        else nz = _scratchNormal.z >= 0 ? 1 : -1;

        const cx = Math.floor(firstVoxel.point.x - nx * 0.05);
        const cy = Math.floor(firstVoxel.point.y - ny * 0.05);
        const cz = Math.floor(firstVoxel.point.z - nz * 0.05);

        const blk = this.blockMap.get(directBlockId);
        let faceUv: { u: number; v: number } | undefined;
        let cellCoord: FaceCellCoord | null = null;
        let cellResolution: { cols: number; rows: number } | null = null;
        if (blk) {
          const res = getFaceCellResolution(
            blk,
            localFaceId,
            this.cellGridCols,
            this.cellGridRows,
          );
          const mapped = computeFaceCellFromWorldPoint(
            blk,
            localFaceId,
            hitPoint,
            res.cols,
            res.rows,
          );
          faceUv = { u: mapped.u, v: mapped.v };
          cellCoord = { col: mapped.col, row: mapped.row };
          cellResolution = { cols: res.cols, rows: res.rows };
        }

        return {
          blockId: directBlockId,
          hitCell: { x: cx, y: cy, z: cz },
          faceNormal: { x: nx, y: ny, z: nz },
          faceId: localFaceId,
          hitPoint,
          faceUv,
          cellCoord,
          cellResolution,
          isGround: false,
          isSkeletonSurface: false,
        };
      }

      if (this.occupancyIndex) {
        const nx = Math.round(firstVoxel.face.normal.x);
        const ny = Math.round(firstVoxel.face.normal.y);
        const nz = Math.round(firstVoxel.face.normal.z);
        const localFaceId = normalToBlockFaceId(nx, ny, nz);

        const cx = Math.floor(firstVoxel.point.x - nx * 0.05);
        const cy = Math.floor(firstVoxel.point.y - ny * 0.05);
        const cz = Math.floor(firstVoxel.point.z - nz * 0.05);

        const occ = this.occupancyIndex.get(cx, cy, cz);
        if (occ) {
          const blk = this.blockMap.get(occ.blockId);
          let faceUv: { u: number; v: number } | undefined;
          let cellCoord: FaceCellCoord | null = null;
          let cellResolution: { cols: number; rows: number } | null = null;
          if (blk) {
            const res = getFaceCellResolution(
              blk,
              localFaceId,
              this.cellGridCols,
              this.cellGridRows,
            );
            const mapped = computeFaceCellFromWorldPoint(
              blk,
              localFaceId,
              hitPoint,
              res.cols,
              res.rows,
            );
            faceUv = { u: mapped.u, v: mapped.v };
            cellCoord = { col: mapped.col, row: mapped.row };
            cellResolution = { cols: res.cols, rows: res.rows };
          }
          return {
            blockId: occ.blockId,
            hitCell: { x: cx, y: cy, z: cz },
            faceNormal: { x: nx, y: ny, z: nz },
            faceId: localFaceId,
            hitPoint,
            faceUv,
            cellCoord,
            cellResolution,
            isGround: false,
            isSkeletonSurface: false,
          };
        }
      }
    }

    if (firstSkel && firstSkel.face) {
      const compId = (firstSkel.object.userData.componentId as string | undefined) ?? null;
      _scratchNormalMat.getNormalMatrix(firstSkel.object.matrixWorld);
      _scratchNormal.copy(firstSkel.face.normal).applyMatrix3(_scratchNormalMat).normalize();
      const ax = Math.abs(_scratchNormal.x);
      const ay = Math.abs(_scratchNormal.y);
      const az = Math.abs(_scratchNormal.z);
      let nx = 0;
      let ny = 0;
      let nz = 0;
      if (ax >= ay && ax >= az) nx = _scratchNormal.x >= 0 ? 1 : -1;
      else if (ay >= ax && ay >= az) ny = _scratchNormal.y >= 0 ? 1 : -1;
      else nz = _scratchNormal.z >= 0 ? 1 : -1;

      const cx = clampInt(
        Math.floor(firstSkel.point.x - nx * 0.1),
        WORKSPACE_MIN_X,
        WORKSPACE_MAX_X - 1,
      );
      const cy = Math.max(0, Math.floor(firstSkel.point.y - ny * 0.1));
      const cz = clampInt(
        Math.floor(firstSkel.point.z - nz * 0.1),
        WORKSPACE_MIN_Z,
        WORKSPACE_MAX_Z - 1,
      );

      return {
        blockId: null,
        hitCell: { x: cx, y: cy, z: cz },
        faceNormal: { x: nx, y: ny, z: nz },
        isGround: false,
        isSkeletonSurface: true,
        skeletonComponentId: compId,
      };
    }

    if (this.activeTool === 'build' || this.activeTool === 'random_brush') {
      const hitPlane = this.raycaster.ray.intersectPlane(_groundPlane, _planeHitPoint);
      if (hitPlane) {
        const gx = Math.floor(_planeHitPoint.x);
        const gz = Math.floor(_planeHitPoint.z);
        if (
          gx >= WORKSPACE_MIN_X &&
          gx < WORKSPACE_MAX_X &&
          gz >= WORKSPACE_MIN_Z &&
          gz < WORKSPACE_MAX_Z
        ) {
          return {
            blockId: null,
            hitCell: { x: gx, y: 0, z: gz },
            faceNormal: { x: 0, y: 1, z: 0 },
            hitPoint: {
              x: _planeHitPoint.x,
              y: 0,
              z: _planeHitPoint.z,
            },
            isGround: true,
            isSkeletonSurface: false,
          };
        }
      }
    }

    return null;
  }

  private pickEntityPartFromBlockId(blockId: string | null): boolean {
    if (!blockId || this.components.length === 0) return false;
    const block = this.blockMap.get(blockId);
    if (!block) return false;
    const resolvedId = resolveBlockJointComponentId(block, this.components, this.groups);
    if (!resolvedId) return false;
    const comp = this.components.find((c) => c.id === resolvedId);
    if (!comp || !comp.visible) return false;
    this.callbacks.onSelectComponent?.(comp.id);
    return true;
  }

  private pickOverlayTarget(clientX: number, clientY: number): boolean {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    _rayMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _rayMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_rayMouse, this.activeCamera);

    // 1. Anchors / connection points (when enabled)
    if (this.showConnectionPoints && this.anchorPickTargets.length > 0) {
      const hits = this.raycaster.intersectObjects(this.anchorPickTargets, false);
      if (hits.length > 0) {
        const anchorId = hits[0].object.userData.anchorId as string | undefined;
        if (anchorId) {
          this.callbacks.onSelectAnchor?.(anchorId);
          return true;
        }
      }
    }

    // 2. In rig_test / assembly, clicking a visible voxel mesh or skeleton segment selects that component
    if (this.showGeometry && this.isArticulatedRenderActive() && this.articulatedMeshes.length > 0) {
      const hits = this.raycaster.intersectObjects(this.articulatedMeshes, false);
      if (hits.length > 0) {
        const componentId = hits[0].object.userData.componentId as string | undefined;
        if (componentId) {
          this.callbacks.onSelectComponent?.(componentId);
          return true;
        }
      }
    }

    if (this.showSkeletonGuide && this.skeletonPickTargets.length > 0) {
      const hits = this.raycaster.intersectObjects(this.skeletonPickTargets, false);
      if (hits.length > 0) {
        const rawId = hits[0].object.userData.componentId as string | undefined;
        const resolved = resolveSelectablePartId(
          this.components,
          rawId ?? null,
          this.workspaceMode,
        );
        if (resolved) {
          this.callbacks.onSelectComponent?.(resolved);
          return true;
        }
      }
    }

    // 3. Joint pivot spheres (when enabled, even if skeleton guide limbs are hidden)
    if (this.showJoints && this.jointPickTargets.length > 0) {
      const hits = this.raycaster.intersectObjects(this.jointPickTargets, false);
      if (hits.length > 0) {
        const componentId = hits[0].object.userData.componentId as string | undefined;
        if (componentId) {
          this.callbacks.onSelectComponent?.(componentId);
          return true;
        }
      }
    }

    // 4. Guide bounds fallback
    if (
      this.guidePickTargets.length > 0 &&
      (this.workspaceMode !== 'sculpt' || this.activeTool === 'select')
    ) {
      const hits = this.raycaster.intersectObjects(this.guidePickTargets, false);
      if (hits.length > 0) {
        const componentId = hits[0].object.userData.componentId as string | undefined;
        if (componentId) {
          this.callbacks.onSelectComponent?.(componentId);
          return true;
        }
      }
    }

    return false;
  }

  private computeCursor3dHit(clientX: number, clientY: number): Vector3Tuple | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    _rayMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _rayMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_rayMouse, this.activeCamera);

    if (this.raycastTargets.length > 0) {
      const hits = this.raycaster.intersectObjects(this.raycastTargets, false);
      if (hits.length > 0) {
        const p = hits[0].point;
        return {
          x: Math.round(p.x * 100) / 100,
          y: Math.round(p.y * 100) / 100,
          z: Math.round(p.z * 100) / 100,
        };
      }
    }
    const hitPlane = this.raycaster.ray.intersectPlane(_groundPlane, _planeHitPoint);
    if (hitPlane) {
      return {
        x: Math.round(_planeHitPoint.x * 100) / 100,
        y: 0,
        z: Math.round(_planeHitPoint.z * 100) / 100,
      };
    }
    return null;
  }

  private collectBlocksInMarqueeRect(rectPx: MarqueeRect): string[] {
    const canvasRect = this.renderer.domElement.getBoundingClientRect();
    if (canvasRect.width === 0 || canvasRect.height === 0) return [];

    const left = rectPx.x;
    const right = rectPx.x + rectPx.width;
    const top = rectPx.y;
    const bottom = rectPx.y + rectPx.height;

    const effectiveHidden = this.computeEffectiveHiddenGroups();
    this.activeCamera.updateMatrixWorld();

    const hits: string[] = [];
    for (const blk of this.blockMap.values()) {
      if (!this.isBlockVisible(blk, effectiveHidden)) continue;
      if (this.isBlockLocked(blk)) continue;

      const corners = getBlockWorldCorners(blk);
      corners.push(getBlockWorldCenter(blk));

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let anyInFront = false;

      for (const pt of corners) {
        const proj = pt.clone().project(this.activeCamera);
        if (proj.z >= -1 && proj.z <= 1) {
          anyInFront = true;
        }
        const sx = (proj.x * 0.5 + 0.5) * canvasRect.width;
        const sy = (-proj.y * 0.5 + 0.5) * canvasRect.height;
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
      }

      if (!anyInFront) continue;
      if (maxX >= left && minX <= right && maxY >= top && minY <= bottom) {
        hits.push(blk.id);
      }
    }
    return hits;
  }

  private buildMarqueeRect(x1: number, y1: number, x2: number, y2: number): MarqueeRect {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const lx1 = x1 - rect.left;
    const ly1 = y1 - rect.top;
    const lx2 = x2 - rect.left;
    const ly2 = y2 - rect.top;
    return {
      x: Math.min(lx1, lx2),
      y: Math.min(ly1, ly2),
      width: Math.abs(lx2 - lx1),
      height: Math.abs(ly2 - ly1),
    };
  }

  private pushCellStrokeHit(hit: ViewportHitInfo | null) {
    if (!hit || hit.isGround || !hit.blockId || !hit.faceId || !hit.cellCoord) return;
    const target: FaceCellSelectionKey = {
      blockId: hit.blockId,
      face: hit.faceId,
      col: hit.cellCoord.col,
      row: hit.cellCoord.row,
    };

    const newlyAdded: FaceCellSelectionKey[] = [];
    const enqueue = (item: FaceCellSelectionKey) => {
      const k = faceCellSelectionKeyStr(item);
      if (this.cellStrokeSeen.has(k)) return;
      this.cellStrokeSeen.add(k);
      this.cellStrokeCells.push(item);
      newlyAdded.push(item);
    };

    // Interpolate Bresenham line when dragging rapidly across cells on the same face
    const prev = this.cellStrokeLastCell;
    if (prev && prev.blockId === target.blockId && prev.face === target.face) {
      let c0 = prev.col;
      let r0 = prev.row;
      const c1 = target.col;
      const r1 = target.row;
      const dc = Math.abs(c1 - c0);
      const dr = Math.abs(r1 - r0);
      const sc = c0 < c1 ? 1 : -1;
      const sr = r0 < r1 ? 1 : -1;
      let err = dc - dr;
      let guard = 0;
      while (guard++ < 128) {
        enqueue({ blockId: target.blockId, face: target.face, col: c0, row: r0 });
        if (c0 === c1 && r0 === r1) break;
        const e2 = 2 * err;
        if (e2 > -dr) {
          err -= dr;
          c0 += sc;
        }
        if (e2 < dc) {
          err += dc;
          r0 += sr;
        }
      }
    } else {
      enqueue(target);
    }

    this.cellStrokeLastCell = target;
    if (newlyAdded.length > 0) {
      this.callbacks.onCellStrokeStep?.(this.cellStrokeSubTool, newlyAdded, {
        shiftKey: this.cellStrokeShift,
      });
    }
  }

  private finishActiveCellStroke() {
    if (!this.cellStrokeActive) return;
    const subTool = this.cellStrokeSubTool;
    const cells = [...this.cellStrokeCells];
    const shiftKey = this.cellStrokeShift;
    this.cellStrokeActive = false;
    this.cellStrokeCells = [];
    this.cellStrokeSeen.clear();
    this.cellStrokeLastCell = null;
    this.controls.enabled = true;
    this.callbacks.onCellStrokeEnd?.(subTool, cells, { shiftKey });
  }

  private finishActiveRandomBrushStroke() {
    if (!this.randomBrushStrokeActive) return;
    this.randomBrushStrokeActive = false;
    this.lastRandomBrushStepPoint = null;
    this.controls.enabled = true;
    this.callbacks.onRandomBrushStrokeEnd?.();
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY, button: e.button };

    const gizmoActive =
      this.transformControls.dragging || this.transformControls.axis !== null;

    // Randomizer Brush click / continuous stroke start
    if (
      e.button === 0 &&
      !e.altKey &&
      !gizmoActive &&
      this.workspaceMode === 'sculpt' &&
      this.activeTool === 'random_brush'
    ) {
      const hit = this.computeHit(e.clientX, e.clientY);
      const hitCtx = this.buildRandomBrushHitContext(hit);
      if (hit && hitCtx) {
        this.randomBrushStrokeActive = true;
        this.randomBrushShift = e.shiftKey;
        this.randomBrushAlt = e.altKey;
        this.lastRandomBrushStepPoint = new THREE.Vector3(
          hitCtx.worldPoint.x,
          hitCtx.worldPoint.y,
          hitCtx.worldPoint.z,
        );
        this.lastRandomBrushStepTime = performance.now();
        this.controls.enabled = false;
        this.currentHover = hit;
        this.updateHoverVisuals();
        this.callbacks.onHoverChange(hit);
        this.callbacks.onRandomBrushHoverContext?.(hitCtx);
        this.callbacks.onRandomBrushStrokeStart?.(hitCtx, {
          shiftKey: e.shiftKey,
          altKey: e.altKey,
        });
        this.requestRender();
        return;
      }
    }

    // Direct cell-stroke drag painting / erasing / cell-selection on block surface
    if (
      e.button === 0 &&
      !e.altKey &&
      !gizmoActive &&
      this.workspaceMode === 'sculpt' &&
      this.activeTool === 'paint' &&
      this.paintMode === 'cell' &&
      (this.paintSubTool === 'brush' ||
        this.paintSubTool === 'eraser' ||
        this.paintSubTool === 'select_cell')
    ) {
      const hit = this.computeHit(e.clientX, e.clientY);
      if (hit && !hit.isGround && hit.blockId && hit.faceId && hit.cellCoord) {
        this.cellStrokeActive = true;
        this.cellStrokeSubTool = this.paintSubTool;
        this.cellStrokeShift = e.shiftKey;
        this.cellStrokeCells = [];
        this.cellStrokeSeen.clear();
        this.cellStrokeLastCell = null;
        this.controls.enabled = false;
        this.currentHover = hit;
        this.updateHoverVisuals();
        this.callbacks.onHoverChange(hit);
        this.pushCellStrokeHit(hit);
        this.requestRender();
        return;
      }
    }

    if (
      e.button === 0 &&
      this.workspaceMode === 'sculpt' &&
      this.activeTool === 'select' &&
      !gizmoActive &&
      (this.marqueeMode || e.shiftKey)
    ) {
      this.marqueePending = true;
      this.marqueeDragging = this.marqueeMode;
      this.marqueeAdditive = e.shiftKey;
      this.marqueeStart = { x: e.clientX, y: e.clientY };
      this.controls.enabled = false;
      if (this.marqueeDragging) {
        this.callbacks.onMarqueeChange?.({
          x: e.clientX - this.renderer.domElement.getBoundingClientRect().left,
          y: e.clientY - this.renderer.domElement.getBoundingClientRect().top,
          width: 0,
          height: 0,
        });
      }
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.randomBrushStrokeActive) {
      const hit = this.computeHit(e.clientX, e.clientY);
      this.currentHover = hit;
      this.updateHoverVisuals();
      this.callbacks.onHoverChange(hit);
      const hitCtx = this.buildRandomBrushHitContext(hit);
      this.callbacks.onRandomBrushHoverContext?.(hitCtx);
      if (hitCtx && this.randomBrushStrokeMode === 'continuous') {
        const now = performance.now();
        const pt = new THREE.Vector3(
          hitCtx.worldPoint.x,
          hitCtx.worldPoint.y,
          hitCtx.worldPoint.z,
        );
        const distOk =
          !this.lastRandomBrushStepPoint ||
          pt.distanceTo(this.lastRandomBrushStepPoint) >=
            Math.max(0.15, this.randomBrushStrokeSpacing);
        const timeOk =
          now - this.lastRandomBrushStepTime >=
          Math.max(16, this.randomBrushStrokeFrequencyMs);
        if (distOk && timeOk) {
          this.lastRandomBrushStepPoint = pt;
          this.lastRandomBrushStepTime = now;
          this.callbacks.onRandomBrushStrokeStep?.(hitCtx, {
            shiftKey: this.randomBrushShift,
            altKey: this.randomBrushAlt,
          });
        }
      }
      this.requestRender();
      return;
    }

    if (this.cellStrokeActive) {
      const hit = this.computeHit(e.clientX, e.clientY);
      this.currentHover = hit;
      this.updateHoverVisuals();
      this.callbacks.onHoverChange(hit);
      this.pushCellStrokeHit(hit);
      this.requestRender();
      return;
    }

    if (this.marqueePending) {
      const dx = e.clientX - this.marqueeStart.x;
      const dy = e.clientY - this.marqueeStart.y;
      if (!this.marqueeDragging && dx * dx + dy * dy > 25) {
        this.marqueeDragging = true;
      }
      if (this.marqueeDragging) {
        this.callbacks.onMarqueeChange?.(
          this.buildMarqueeRect(
            this.marqueeStart.x,
            this.marqueeStart.y,
            e.clientX,
            e.clientY,
          ),
        );
      }
      return;
    }

    if (this.workspaceMode !== 'sculpt' || this.transformControls.dragging) {
      if (this.currentHover !== null) {
        this.currentHover = null;
        this.updateHoverVisuals();
        this.callbacks.onHoverChange(null);
        this.callbacks.onRandomBrushHoverContext?.(null);
        this.requestRender();
      }
      return;
    }

    const now = performance.now();
    const minInterval =
      this.activeTool === 'random_brush'
        ? 24
        : this.activeTool === 'paint' && this.paintMode === 'cell'
          ? 14
          : 28;
    if (now - this.lastHoverTime < minInterval) return;
    this.lastHoverTime = now;

    const hit = this.computeHit(e.clientX, e.clientY);
    const prev = this.currentHover;
    const hitPointMoved =
      this.activeTool === 'random_brush' &&
      hit?.hitPoint &&
      prev?.hitPoint &&
      Math.hypot(
        hit.hitPoint.x - prev.hitPoint.x,
        hit.hitPoint.y - prev.hitPoint.y,
        hit.hitPoint.z - prev.hitPoint.z,
      ) > 0.08;
    const changed =
      (hit === null) !== (prev === null) ||
      Boolean(hitPointMoved) ||
      (hit !== null &&
        prev !== null &&
        (hit.blockId !== prev.blockId ||
          hit.faceId !== prev.faceId ||
          hit.cellCoord?.col !== prev.cellCoord?.col ||
          hit.cellCoord?.row !== prev.cellCoord?.row ||
          hit.skeletonComponentId !== prev.skeletonComponentId ||
          hit.isSkeletonSurface !== prev.isSkeletonSurface ||
          hit.hitCell.x !== prev.hitCell.x ||
          hit.hitCell.y !== prev.hitCell.y ||
          hit.hitCell.z !== prev.hitCell.z ||
          hit.faceNormal.x !== prev.faceNormal.x ||
          hit.faceNormal.y !== prev.faceNormal.y ||
          hit.faceNormal.z !== prev.faceNormal.z ||
          hit.isGround !== prev.isGround));

    if (changed) {
      this.currentHover = hit;
      this.updateHoverVisuals();
      this.callbacks.onHoverChange(hit);
      if (this.activeTool === 'random_brush') {
        this.callbacks.onRandomBrushHoverContext?.(
          this.buildRandomBrushHitContext(hit),
        );
      }
      this.requestRender();
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.randomBrushStrokeActive) {
      this.finishActiveRandomBrushStroke();
      return;
    }

    if (this.cellStrokeActive) {
      this.finishActiveCellStroke();
      return;
    }

    if (this.marqueePending) {
      const wasDragging = this.marqueeDragging;
      const additive = this.marqueeAdditive || e.shiftKey;
      this.marqueePending = false;
      this.marqueeDragging = false;
      this.controls.enabled = true;
      this.callbacks.onMarqueeChange?.(null);

      const dx = e.clientX - this.marqueeStart.x;
      const dy = e.clientY - this.marqueeStart.y;
      if (wasDragging && dx * dx + dy * dy > 25) {
        const rect = this.buildMarqueeRect(
          this.marqueeStart.x,
          this.marqueeStart.y,
          e.clientX,
          e.clientY,
        );
        const ids = this.collectBlocksInMarqueeRect(rect);
        this.callbacks.onMarqueeSelect?.(ids, additive);
        return;
      }
    }

    if (this.suppressNextPointerUp) {
      this.suppressNextPointerUp = false;
      return;
    }

    // Alt + Right-Click places 3D Cursor cleanly
    if (e.button === 2 && this.pointerDownPos.button === 2 && e.altKey && this.workspaceMode === 'sculpt') {
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (dx * dx + dy * dy <= 25) {
        const cursorPos = this.computeCursor3dHit(e.clientX, e.clientY);
        if (cursorPos) {
          this.callbacks.onSetCursor3d?.(cursorPos);
        }
      }
      return;
    }

    if (e.button !== 0 || this.pointerDownPos.button !== 0) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 25) return;

    if (this.workspaceMode !== 'sculpt') {
      this.pickOverlayTarget(e.clientX, e.clientY);
      return;
    }

    const hit = this.computeHit(e.clientX, e.clientY);

    if (this.components.length > 0) {
      if ((e.altKey || this.activeTool === 'select') && hit && !hit.isGround) {
        if (hit.blockId) {
          this.pickEntityPartFromBlockId(hit.blockId);
          if (e.altKey && this.activeTool !== 'select') return;
        } else if (hit.skeletonComponentId) {
          const resolved = resolveSelectablePartId(
            this.components,
            hit.skeletonComponentId,
            this.workspaceMode,
          );
          if (resolved) {
            this.callbacks.onSelectComponent?.(resolved);
          }
          if (e.altKey && this.activeTool !== 'select') return;
        }
      }
      if (this.activeTool === 'select' && (!hit || hit.isGround)) {
        if (this.pickOverlayTarget(e.clientX, e.clientY)) return;
      }
    }

    if (hit) {
      this.callbacks.onViewportAction(this.activeTool, hit, {
        shiftKey: e.shiftKey,
        altKey: e.altKey,
      });
    } else if (this.activeTool === 'select' && !e.shiftKey && this.selectedIds.length > 0) {
      this.callbacks.onClearBlockSelection?.();
    }
  };

  private onPointerLeave = () => {
    if (this.randomBrushStrokeActive) {
      this.finishActiveRandomBrushStroke();
    }
    if (this.cellStrokeActive) {
      this.finishActiveCellStroke();
    }
    if (this.marqueePending) {
      this.marqueePending = false;
      this.marqueeDragging = false;
      this.controls.enabled = true;
      this.callbacks.onMarqueeChange?.(null);
    }
    if (this.currentHover !== null) {
      this.currentHover = null;
      this.updateHoverVisuals();
      this.callbacks.onHoverChange(null);
      this.callbacks.onRandomBrushHoverContext?.(null);
      this.requestRender();
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLostChange?.(true);
  };

  private onContextRestored = () => {
    this.callbacks.onContextLostChange?.(false);
    this.requestRender();
  };

  private bindEvents() {
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointerleave', this.onPointerLeave);
    el.addEventListener('webglcontextlost', this.onContextLost);
    el.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.perspectiveCamera.aspect = width / height;
    this.perspectiveCamera.updateProjectionMatrix();
    this.updateOrthoFrustum();
    this.renderer.setSize(width, height);
    this.requestRender();
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public requestRender = () => {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;

      const now = performance.now();
      const dt = Math.min((now - this.lastFrameTime) / 1000, 0.1);
      this.lastFrameTime = now;

      if (this.cameraAnimating) {
        const factor = 1 - Math.exp(-9 * dt);
        this.activeCamera.position.lerp(_scratchTargetPos, factor);
        this.controls.target.lerp(_scratchTargetLook, factor);
        if (
          this.activeCamera.position.distanceTo(_scratchTargetPos) < 0.02 &&
          this.controls.target.distanceTo(_scratchTargetLook) < 0.02
        ) {
          this.activeCamera.position.copy(_scratchTargetPos);
          this.controls.target.copy(_scratchTargetLook);
          this.cameraAnimating = false;
        } else {
          this.renderDirty = true;
        }
      }

      const dampingMoved = this.controls.update();
      if (dampingMoved && !this.isSoftwareGl) {
        this.renderDirty = true;
      }

      this.renderer.render(this.scene, this.activeCamera);

      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty && !this.disposed) {
          this.requestRender();
        }
      };

      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('pointerleave', this.onPointerLeave);
    el.removeEventListener('webglcontextlost', this.onContextLost);
    el.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.transformControls.dispose();
    this.controls.dispose();
    for (const group of this.chunkGroups.values()) {
      group.traverse((child) => {
        if (child instanceof THREE.Mesh) child.geometry.dispose();
      });
    }
    this.clearGroupDisposing(this.transformedBlocksGroup);
    this.clearGroupDisposing(this.rotationArcGroup);
    this.clearGroupDisposing(this.articulatedRoot);
    this.clearGroupDisposing(this.skeletonRoot);
    this.clearGroupDisposing(this.activePartHighlightGroup);
    this.clearGroupDisposing(this.jointOverlayGroup);
    this.clearGroupDisposing(this.guideOverlayGroup);
    this.clearGroupDisposing(this.anchorOverlayGroup);
    this.clearGroupDisposing(this.bindingOverlayGroup);

    this.clearGroupDisposing(this.cellGridOverlayGroup);
    for (const bundle of this.cellMaterialBundles.values()) {
      bundle.dispose();
    }
    this.cellMaterialBundles.clear();
    for (const mat of this.materialCache.values()) {
      mat.dispose();
    }
    for (const tex of this.proceduralTexCache.values()) {
      tex.dispose();
    }
    this.unitColorMap.dispose();
    this.unitBumpMap.dispose();
    this.unitRoughMap.dispose();
    this.floorTexture.dispose();
    this.pmremEnv.dispose();
    this.selectionUnitGeo.dispose();
    this.selectionUnitEdgeGeo.dispose();
    this.selectionBoxMat.dispose();
    this.selectionEdgeMat.dispose();
    this.hoverPrimaryFillMat.dispose();
    this.hoverPrimaryEdgeMat.dispose();
    this.hoverMirrorFillMat.dispose();
    this.hoverMirrorEdgeMat.dispose();
    this.faceQuadGeo.dispose();
    this.faceQuadEdgeGeo.dispose();
    this.faceHoverFillMat.dispose();
    this.faceHoverEdgeMat.dispose();
    this.faceHoverMirrorFillMat.dispose();
    this.faceHoverMirrorEdgeMat.dispose();
    this.selectedFaceFillMat.dispose();
    this.selectedFaceEdgeMat.dispose();
    this.cellGridLineMat.dispose();
    this.cellGridMirrorLineMat.dispose();
    this.cellHoverFillMat.dispose();
    this.cellHoverEdgeMat.dispose();
    this.cellHoverMirrorFillMat.dispose();
    this.cellHoverMirrorEdgeMat.dispose();
    this.selectedCellFillMat.dispose();
    this.selectedCellEdgeMat.dispose();
    this.faceIndicatorMesh.geometry.dispose();
    (this.faceIndicatorMesh.material as THREE.Material).dispose();
    for (const markerGroup of [this.pivotMarkerGroup, this.cursor3dGroup]) {
      markerGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
    }

    this.clearGroupDisposing(this.randomBrushPreviewGroup);
    this.clearGroupDisposing(this.randomBrushMirrorMarkersGroup);
    this.clearGroupDisposing(this.randomBrushCursorGroup);
    this.randomBrushSphereGeo.dispose();
    this.randomBrushRingGeo.dispose();
    this.randomBrushSphereMat.dispose();
    this.randomBrushRingMat.dispose();

    this.renderer.dispose();
    if (el.parentElement === this.container) {
      this.container.removeChild(el);
    }
  }
}
