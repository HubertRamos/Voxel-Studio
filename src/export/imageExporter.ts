import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { ImageExportOptions } from '../types/voxel';
import {
  buildExportSceneGraph,
  createDefaultGltfOptions,
  type ExportSceneInput,
} from './gltfExporter';

export interface RenderedImageResult {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Falha ao codificar imagem a partir do canvas.'));
      },
      mimeType,
      quality,
    );
  });
}

function computeObjectBounds(obj: THREE.Object3D): {
  center: THREE.Vector3;
  span: number;
} {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) {
    return { center: new THREE.Vector3(0, 6, 0), span: 12 };
  }
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  const span = Math.max(4, size.x, size.y, size.z);
  return { center, span };
}

function positionCameraForAngle(
  camera: THREE.PerspectiveCamera,
  center: THREE.Vector3,
  span: number,
  angle: ImageExportOptions['cameraAngle'],
  turntableAzimuthRad?: number,
) {
  const dist = Math.max(8, span * 1.85);
  if (typeof turntableAzimuthRad === 'number') {
    const elev = 0.45;
    camera.position.set(
      center.x + Math.sin(turntableAzimuthRad) * Math.cos(elev) * dist,
      center.y + Math.sin(elev) * dist,
      center.z + Math.cos(turntableAzimuthRad) * Math.cos(elev) * dist,
    );
    camera.lookAt(center);
    return;
  }

  switch (angle) {
    case 'front':
      camera.position.set(center.x, center.y + span * 0.08, center.z + dist);
      break;
    case 'right':
      camera.position.set(center.x + dist, center.y + span * 0.08, center.z);
      break;
    case 'top':
      camera.position.set(center.x, center.y + dist, center.z + 0.01);
      break;
    case 'iso':
    case 'current':
    default:
      camera.position.set(
        center.x + dist * 0.65,
        center.y + dist * 0.5,
        center.z + dist * 0.78,
      );
      break;
  }
  camera.lookAt(center);
}

/**
 * Renders the model in an isolated offscreen WebGLRenderer without altering the active editor scene or viewport.
 */
export async function renderVisualAssetExport(
  input: ExportSceneInput,
  options: ImageExportOptions,
): Promise<RenderedImageResult> {
  const frameWidth = Math.max(64, Math.min(2048, Math.round(options.width)));
  const frameHeight = Math.max(64, Math.min(2048, Math.round(options.height)));
  const mimeType = options.format === 'webp' ? 'image/webp' : 'image/png';
  const quality = Math.max(0.1, Math.min(1, options.quality));

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.setPixelRatio(1);
  renderer.setSize(frameWidth, frameHeight, false);

  const scene = new THREE.Scene();
  if (options.transparentBackground) {
    scene.background = null;
    renderer.setClearColor(0x000000, 0);
  } else {
    scene.background = new THREE.Color(options.backgroundColor || '#11141a');
    renderer.setClearColor(options.backgroundColor || '#11141a', 1);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  pmrem.dispose();

  const keyLight = new THREE.DirectionalLight(0xfff6eb, 1.25);
  keyLight.position.set(20, 34, 22);
  scene.add(keyLight);

  const hemiLight = new THREE.HemisphereLight(0xb8d0ff, 0x1a1e28, 0.55);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(0x9ec5ff, 0.5);
  rimLight.position.set(-20, 16, -22);
  scene.add(rimLight);

  const built = buildExportSceneGraph(input, {
    ...createDefaultGltfOptions('game'),
    includePose: true,
    includeConnectionPoints: options.includeHelpers,
  });
  scene.add(built.root);

  const { center, span } = computeObjectBounds(built.root);
  const camera = new THREE.PerspectiveCamera(40, frameWidth / frameHeight, 0.1, 300);

  try {
    if (options.mode === 'spritesheet') {
      const frames = Math.max(2, Math.min(16, Math.round(options.spritesheetFrames)));
      const sheetCanvas = document.createElement('canvas');
      sheetCanvas.width = frameWidth * frames;
      sheetCanvas.height = frameHeight;
      const ctx = sheetCanvas.getContext('2d')!;
      if (!options.transparentBackground) {
        ctx.fillStyle = options.backgroundColor || '#11141a';
        ctx.fillRect(0, 0, sheetCanvas.width, sheetCanvas.height);
      }

      for (let i = 0; i < frames; i++) {
        const azimuth = (i / frames) * Math.PI * 2;
        positionCameraForAngle(camera, center, span, 'iso', azimuth);
        renderer.render(scene, camera);
        ctx.drawImage(renderer.domElement, i * frameWidth, 0, frameWidth, frameHeight);
      }

      const dataUrl = sheetCanvas.toDataURL(mimeType, quality);
      const blob = await canvasToBlob(sheetCanvas, mimeType, quality);
      return {
        dataUrl,
        blob,
        width: sheetCanvas.width,
        height: sheetCanvas.height,
      };
    }

    positionCameraForAngle(camera, center, span, options.cameraAngle);
    renderer.render(scene, camera);

    const dataUrl = renderer.domElement.toDataURL(mimeType, quality);
    const blob = await canvasToBlob(renderer.domElement, mimeType, quality);
    return {
      dataUrl,
      blob,
      width: frameWidth,
      height: frameHeight,
    };
  } finally {
    built.dispose();
    envTarget.dispose();
    renderer.dispose();
  }
}

export function createDefaultImageExportOptions(): ImageExportOptions {
  return {
    format: 'png',
    mode: 'single',
    width: 1024,
    height: 1024,
    transparentBackground: true,
    backgroundColor: '#11141a',
    cameraAngle: 'iso',
    spritesheetFrames: 8,
    quality: 0.94,
    includeHelpers: false,
  };
}
