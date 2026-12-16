import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  BlockSize,
  CameraPreset,
  CameraProjectionMode,
  EntityComponent,
  MfsAnchorPoint,
  MfsMaterial,
  ToolId,
  Vector3Tuple,
  VoxelBlock,
  VoxelCoord,
  WorkspaceMode,
} from '../types/voxel';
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
  groupBlocksByChunk,
  SpatialOccupancyIndex,
} from '../voxel/voxelMesher';
import { createDefaultMaterials } from '../materials/materials';
import {
  orderComponentsTopologically,
  partitionBlocksByGroup,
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
  isGround: boolean;
  isSkeletonSurface?: boolean;
  skeletonComponentId?: string | null;
}

export type GizmoMode = 'translate' | 'rotate';

export interface ViewportCallbacks {
  onViewportAction: (
    tool: ToolId,
    hit: ViewportHitInfo,
    modifiers: { shiftKey: boolean; altKey: boolean },
  ) => void;
  onHoverChange: (hit: ViewportHitInfo | null) => void;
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
  private pmremEnv: THREE.WebGLRenderTarget;

  private unitColorMap: THREE.CanvasTexture;
  private unitBumpMap: THREE.CanvasTexture;
  private unitRoughMap: THREE.CanvasTexture;
  private floorTexture: THREE.CanvasTexture;

  private modelRoot = new THREE.Group();
  private articulatedRoot = new THREE.Group();
  private skeletonRoot = new THREE.Group();
  private chunkGroups = new Map<string, THREE.Group>();
  private raycastTargets: THREE.Mesh[] = [];
  private articulatedMeshes: THREE.Mesh[] = [];
  private skeletonPickTargets: THREE.Mesh[] = [];
  private materialCache = new Map<string, THREE.MeshStandardMaterial>();
  private occupancyIndex: SpatialOccupancyIndex | null = null;

  private prevBlocks: BlockMap = new Map();
  private prevHiddenKey = '';
  private prevMaterialsSig = '';

  private blockMap: BlockMap = new Map();
  private materials: MfsMaterial[] = createDefaultMaterials();
  private hiddenGroups = new Set<string>();
  private hiddenLayers = new Set<string>();

  // Entity / Articulated state
  private workspaceMode: WorkspaceMode = 'sculpt';
  private components: EntityComponent[] = [];
  private poseRotations: PoseMap = {};
  private selectedComponentId: string | null = null;
  private isolatedComponentId: string | null = null;
  private anchors: MfsAnchorPoint[] = [];
  private selectedAnchorId: string | null = null;
  private showSkeletonGuide = true;
  private showJoints = true;
  private showGuides = true;
  private showConnectionPoints = false;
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

  private symmetryPlaneGroup: THREE.Group;
  private pivotMarkerGroup: THREE.Group;
  private activePartHighlightGroup = new THREE.Group();
  private selectionGroup = new THREE.Group();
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

  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0, button: -1 };
  private lastHoverTime = 0;
  private suppressNextPointerUp = false;

  private activeTool: ToolId = 'build';
  private activeColor = '#f59e0b';
  private buildSize: BlockSize = { w: 1, h: 1, d: 1 };
  private snapMode: FaceSnapMode = 'cursor';
  private symmetryX = false;
  private selectedIds: string[] = [];
  private currentHover: ViewportHitInfo | null = null;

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
      this.requestRender();
    });

    this.scene.add(this.gizmoProxy);
    this.transformControls = new TransformControls(
      this.activeCamera,
      this.renderer.domElement,
    );
    this.transformControls.size = 0.72;
    this.transformControls.addEventListener('dragging-changed', (event) => {
      const dragging = Boolean((event as unknown as { value: unknown }).value);
      this.controls.enabled = !dragging;
      if (dragging) {
        this.suppressNextPointerUp = true;
        this.captureGizmoDragStart();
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

    this.scene.add(this.modelRoot);
    this.scene.add(this.articulatedRoot);
    this.articulatedRoot.visible = false;
    this.scene.add(this.skeletonRoot);

    this.scene.add(this.guideOverlayGroup);
    this.scene.add(this.jointOverlayGroup);
    this.scene.add(this.anchorOverlayGroup);

    this.symmetryPlaneGroup = this.createSymmetryPlane();
    this.symmetryPlaneGroup.visible = false;
    this.scene.add(this.symmetryPlaneGroup);

    this.pivotMarkerGroup = this.createPivotMarker();
    this.pivotMarkerGroup.visible = false;
    this.scene.add(this.pivotMarkerGroup);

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

  private getOrUpdateThreeMaterial(matDef: MfsMaterial): THREE.MeshStandardMaterial {
    let mat = this.materialCache.get(matDef.id);
    const isTransparent = matDef.opacity < 0.999;

    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        map: this.unitColorMap,
        bumpMap: this.unitBumpMap,
        bumpScale: 0.04,
        roughnessMap: this.unitRoughMap,
      });
      this.materialCache.set(matDef.id, mat);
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
      }
    }
    if (this.isolatedComponentId) {
      const isolated = this.components.find((c) => c.id === this.isolatedComponentId);
      if (isolated) {
        for (const c of this.components) {
          if (c.id !== isolated.id) {
            next.add(c.groupId);
          }
        }
      }
    }
    return next;
  }

  public syncSceneData(params: {
    blocks: BlockMap;
    materials: MfsMaterial[];
    hiddenGroups: Set<string>;
    hiddenLayers: Set<string>;
  }) {
    this.blockMap = params.blocks;
    this.materials = params.materials;
    this.hiddenGroups = params.hiddenGroups;
    this.hiddenLayers = params.hiddenLayers;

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
    if (materialsChanged) {
      for (const m of params.materials) {
        this.getOrUpdateThreeMaterial(m);
      }
    }

    const diff = computeDirtyChunks(
      this.prevBlocks,
      params.blocks,
      this.prevHiddenKey,
      hiddenKey,
      materialsChanged,
    );

    if (diff.dirtyChunkKeys.size > 0 || diff.fullRebuild) {
      this.occupancyIndex = new SpatialOccupancyIndex(
        params.blocks,
        params.materials,
        effectiveHiddenGroups,
        params.hiddenLayers,
      );
      const chunksMap = groupBlocksByChunk(
        params.blocks,
        effectiveHiddenGroups,
        params.hiddenLayers,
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
          params.materials,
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
            params.materials.find((m) => m.id === batch.materialId) ?? params.materials[0];
          const threeMat = this.getOrUpdateThreeMaterial(matDef);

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

      const targets: THREE.Mesh[] = [];
      for (const group of this.chunkGroups.values()) {
        for (const child of group.children) {
          if (child instanceof THREE.Mesh) targets.push(child);
        }
      }
      this.raycastTargets = targets;
    }

    this.prevBlocks = cloneBlockMap(params.blocks);
    this.prevHiddenKey = hiddenKey;
    this.prevMaterialsSig = matSig;

    this.rebuildArticulatedHierarchy();
    this.rebuildSkeletonVisuals();
    this.updateActivePartHighlight();
    this.updateOverlays();
    this.updateSelectionVisual();
    this.updateHoverVisuals();
    this.requestRender();
  }

  public syncEntityState(params: {
    workspaceMode: WorkspaceMode;
    components: EntityComponent[];
    poseRotations: PoseMap;
    selectedComponentId: string | null;
    isolatedComponentId: string | null;
    anchors: MfsAnchorPoint[];
    selectedAnchorId: string | null;
    showSkeletonGuide?: boolean;
    showJoints: boolean;
    showGuides: boolean;
    showConnectionPoints: boolean;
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
    const entitySignature =
      params.components.length > 0
        ? `${params.components.length}:${params.components[0].id}`
        : '';
    const entityJustActivated =
      entitySignature !== '' && entitySignature !== this.lastEntitySignature;
    this.lastEntitySignature = entitySignature;

    const modeChanged = this.workspaceMode !== params.workspaceMode;
    this.workspaceMode = params.workspaceMode;
    this.components = params.components;
    this.poseRotations = params.poseRotations;
    this.selectedComponentId = params.selectedComponentId;
    this.isolatedComponentId = params.isolatedComponentId;
    this.anchors = params.anchors;
    this.selectedAnchorId = params.selectedAnchorId;
    this.showSkeletonGuide = params.showSkeletonGuide ?? true;
    this.showJoints = params.showJoints;
    this.showGuides = params.showGuides;
    this.showConnectionPoints = params.showConnectionPoints;
    this.gizmoMode = params.gizmoMode;

    if (isolationChanged || visibilityChanged) {
      this.syncSceneData({
        blocks: this.blockMap,
        materials: this.materials,
        hiddenGroups: this.hiddenGroups,
        hiddenLayers: this.hiddenLayers,
      });
      this.syncTransformGizmo();
      if (entityJustActivated) {
        this.frameEntityHeroView();
      }
      return;
    }

    if (modeChanged || this.isArticulatedRenderActive()) {
      this.rebuildArticulatedHierarchy();
    }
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
    return false;
  }

  private rebuildArticulatedHierarchy() {
    const articulated = this.isArticulatedRenderActive();
    this.modelRoot.visible = !articulated;
    this.articulatedRoot.visible = articulated;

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
    const { byGroup, unassigned } = partitionBlocksByGroup(this.blockMap);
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

      const gBlocks = byGroup.get(comp.groupId);
      if (gBlocks && gBlocks.size > 0 && comp.visible && !effectiveHidden.has(comp.groupId)) {
        const occ = new SpatialOccupancyIndex(
          gBlocks,
          this.materials,
          undefined,
          this.hiddenLayers,
        );
        const chunks = groupBlocksByChunk(gBlocks, undefined, this.hiddenLayers);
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
            const threeMat = this.getOrUpdateThreeMaterial(matDef);

            const mesh = new THREE.Mesh(geo, threeMat);
            mesh.castShadow = !this.isSoftwareGl && matDef.opacity >= 0.999;
            mesh.receiveShadow = !this.isSoftwareGl;
            mesh.userData.componentId = comp.id;
            if (matDef.opacity < 0.999) mesh.renderOrder = 5;
            pivotNode.add(mesh);
            this.articulatedMeshes.push(mesh);
          }
        }
      }

      const parentNode =
        comp.parentId && this.componentPivotNodes.has(comp.parentId)
          ? this.componentPivotNodes.get(comp.parentId)!
          : this.articulatedRoot;
      parentNode.add(pivotNode);
      this.componentPivotNodes.set(comp.id, pivotNode);
    }

    if (unassigned.size > 0 && !this.isolatedComponentId) {
      const occ = new SpatialOccupancyIndex(unassigned, this.materials, undefined, this.hiddenLayers);
      const chunks = groupBlocksByChunk(unassigned, undefined, this.hiddenLayers);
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
          const mesh = new THREE.Mesh(geo, this.getOrUpdateThreeMaterial(matDef));
          this.articulatedRoot.add(mesh);
          this.articulatedMeshes.push(mesh);
        }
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
    if (!this.selectedComponentId || this.components.length === 0) return;

    const comp = this.components.find((c) => c.id === this.selectedComponentId);
    if (!comp || !comp.visible) return;
    const effectiveHidden = this.computeEffectiveHiddenGroups();
    if (effectiveHidden.has(comp.groupId)) return;

    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;

    for (const blk of this.blockMap.values()) {
      if (blk.groupId !== comp.groupId) continue;
      if (blk.layerId && this.hiddenLayers.has(blk.layerId)) continue;
      minX = Math.min(minX, blk.x);
      minY = Math.min(minY, blk.y);
      minZ = Math.min(minZ, blk.z);
      maxX = Math.max(maxX, blk.x + blk.w);
      maxY = Math.max(maxY, blk.y + blk.h);
      maxZ = Math.max(maxZ, blk.z + blk.d);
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
    this.jointPickTargets = [];
    this.guidePickTargets = [];
    this.anchorPickTargets = [];

    const poseToUse = this.isArticulatedRenderActive() ? this.poseRotations : {};
    const transforms = computeHierarchyWorldTransforms(this.components, poseToUse);
    const byId = new Map(this.components.map((c) => [c.id, c]));
    const { byGroup } = partitionBlocksByGroup(this.blockMap);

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
        const hasBlocks = (byGroup.get(comp.groupId)?.size ?? 0) > 0;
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

    // 2. Technical joint axis lines & gizmo spheres (in pivot/assembly/rig_test when guide skeleton is shown)
    const showTechnicalJointLines =
      this.showSkeletonGuide &&
      this.components.length > 0 &&
      this.showJoints &&
      this.workspaceMode !== 'sculpt';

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
  }

  private syncTransformGizmo() {
    const helper = this.transformControls.getHelper();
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
      this.transformControls.mode = this.gizmoMode;
      this.transformControls.space = 'world';
      this.transformControls.translationSnap = this.gizmoMode === 'translate' ? 0.5 : null;
      this.transformControls.rotationSnap =
        this.gizmoMode === 'rotate' ? THREE.MathUtils.degToRad(5) : null;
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
    if (this.selectedComponentId) {
      const comp = this.components.find((c) => c.id === this.selectedComponentId);
      if (comp) {
        this.gizmoDragStartPivot = { ...comp.pivot };
        this.gizmoDragStartOffset = { ...comp.localOffset };
      }
    }
  }

  private handleGizmoObjectChange() {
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
    this.updateHoverVisuals();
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
    this.requestRender();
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
        minX = Math.min(minX, b.x);
        maxX = Math.max(maxX, b.x + b.w);
        minY = Math.min(minY, b.y);
        maxY = Math.max(maxY, b.y + b.h);
        minZ = Math.min(minZ, b.z);
        maxZ = Math.max(maxZ, b.z + b.d);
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
    if (this.isArticulatedRenderActive()) return;

    const effectiveHidden = this.computeEffectiveHiddenGroups();
    for (const id of this.selectedIds) {
      const b = this.blockMap.get(id);
      if (!b) continue;
      if (b.groupId && effectiveHidden.has(b.groupId)) continue;
      if (b.layerId && this.hiddenLayers.has(b.layerId)) continue;

      const wrapper = new THREE.Group();
      wrapper.position.set(b.x + b.w / 2, b.y + b.h / 2, b.z + b.d / 2);
      wrapper.scale.set(b.w + 0.04, b.h + 0.04, b.d + 0.04);

      const fill = new THREE.Mesh(this.selectionUnitGeo, this.selectionBoxMat);
      fill.raycast = () => {};
      const edges = new THREE.LineSegments(
        this.selectionUnitEdgeGeo,
        this.selectionEdgeMat,
      );
      edges.raycast = () => {};

      wrapper.add(fill, edges);
      this.selectionGroup.add(wrapper);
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
    group.scale.set(w + 0.02, h + 0.02, d + 0.02);
  }

  private updateHoverVisuals() {
    if (this.workspaceMode !== 'sculpt') {
      this.hoverPrimaryGroup.visible = false;
      this.hoverMirrorGroup.visible = false;
      this.faceIndicatorMesh.visible = false;
      return;
    }

    const hit = this.currentHover;
    if (!hit) {
      this.hoverPrimaryGroup.visible = false;
      this.hoverMirrorGroup.visible = false;
      this.faceIndicatorMesh.visible = false;
      return;
    }

    const anchorBlock = hit.blockId ? this.blockMap.get(hit.blockId) ?? null : null;

    if (this.activeTool === 'build') {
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
      return;
    }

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
    this.positionBoxGroup(
      this.hoverPrimaryGroup,
      anchorBlock.x,
      anchorBlock.y,
      anchorBlock.z,
      anchorBlock.w,
      anchorBlock.h,
      anchorBlock.d,
    );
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
      this.positionBoxGroup(
        this.hoverMirrorGroup,
        counter.x,
        counter.y,
        counter.z,
        counter.w,
        counter.h,
        counter.d,
      );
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
      this.raycastTargets.length > 0 && this.occupancyIndex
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

    if (useVoxel && firstVoxel?.face && this.occupancyIndex) {
      const nx = Math.round(firstVoxel.face.normal.x);
      const ny = Math.round(firstVoxel.face.normal.y);
      const nz = Math.round(firstVoxel.face.normal.z);

      const cx = Math.floor(firstVoxel.point.x - nx * 0.05);
      const cy = Math.floor(firstVoxel.point.y - ny * 0.05);
      const cz = Math.floor(firstVoxel.point.z - nz * 0.05);

      const occ = this.occupancyIndex.get(cx, cy, cz);
      if (occ) {
        return {
          blockId: occ.blockId,
          hitCell: { x: cx, y: cy, z: cz },
          faceNormal: { x: nx, y: ny, z: nz },
          isGround: false,
          isSkeletonSurface: false,
        };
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

    if (this.activeTool === 'build') {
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
    if (!block?.groupId) return false;
    const comp = this.components.find((c) => c.groupId === block.groupId);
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
    if (this.isArticulatedRenderActive() && this.articulatedMeshes.length > 0) {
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

    // 3. Joint pivot spheres (when enabled)
    if (this.showSkeletonGuide && this.showJoints && this.jointPickTargets.length > 0) {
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

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY, button: e.button };
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.workspaceMode !== 'sculpt' || this.transformControls.dragging) {
      if (this.currentHover !== null) {
        this.currentHover = null;
        this.updateHoverVisuals();
        this.callbacks.onHoverChange(null);
        this.requestRender();
      }
      return;
    }

    const now = performance.now();
    if (now - this.lastHoverTime < 28) return;
    this.lastHoverTime = now;

    const hit = this.computeHit(e.clientX, e.clientY);
    const prev = this.currentHover;
    const changed =
      (hit === null) !== (prev === null) ||
      (hit !== null &&
        prev !== null &&
        (hit.blockId !== prev.blockId ||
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
      this.requestRender();
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.suppressNextPointerUp) {
      this.suppressNextPointerUp = false;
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
    }
  };

  private onPointerLeave = () => {
    if (this.currentHover !== null) {
      this.currentHover = null;
      this.updateHoverVisuals();
      this.callbacks.onHoverChange(null);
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
    this.clearGroupDisposing(this.articulatedRoot);
    this.clearGroupDisposing(this.skeletonRoot);
    this.clearGroupDisposing(this.activePartHighlightGroup);
    this.clearGroupDisposing(this.jointOverlayGroup);
    this.clearGroupDisposing(this.guideOverlayGroup);
    this.clearGroupDisposing(this.anchorOverlayGroup);

    for (const mat of this.materialCache.values()) {
      mat.dispose();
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
    this.pivotMarkerGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (el.parentElement === this.container) {
      this.container.removeChild(el);
    }
  }
}
