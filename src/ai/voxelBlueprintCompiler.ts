import type {
  AiBlueprintPrimitive,
  AiGeneratedVoxelResult,
  AiGeometryValidationReport,
  AiProviderId,
  AiVoxelBlueprint,
  TextToVoxelConfig,
} from './types';
import type {
  BlockFaceId,
  FaceAppearance,
  MfsAnchorPoint,
  MfsGroup,
  MfsMaterial,
  MfsProjectFile,
  VoxelBlock,
} from '../types/voxel';
import {
  blocksOverlap,
  computeModelBounds,
  computeTotalUnitVolume,
  createBlockMapFromList,
  generateBlockId,
  isBlockWithinBounds,
  MAX_BLOCK_DIM,
  WORKSPACE_MAX_X,
  WORKSPACE_MAX_Y,
  WORKSPACE_MAX_Z,
  WORKSPACE_MIN_X,
  WORKSPACE_MIN_Y,
  WORKSPACE_MIN_Z,
} from '../voxel/voxelStore';
import { BLOCK_FACE_IDS, mirrorFaceIdAcrossX } from '../voxel/facePaint';
import {
  createDefaultMaterials,
  DEFAULT_MATERIAL_ID,
  normalizeHexColor,
} from '../materials/materials';
import {
  buildMfsProject,
  exportToMfsJson,
  generateProjectId,
  parseMfsFileWithInfo,
} from '../project/mfsFormat';

interface CellEntry {
  x: number;
  y: number;
  z: number;
  color: string;
  materialId: string;
  groupId: string;
  faces?: Partial<Record<BlockFaceId, FaceAppearance>>;
}

function cellKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

function isCellInWorkspace(x: number, y: number, z: number): boolean {
  return (
    x >= WORKSPACE_MIN_X &&
    x < WORKSPACE_MAX_X &&
    y >= WORKSPACE_MIN_Y &&
    y < WORKSPACE_MAX_Y &&
    z >= WORKSPACE_MIN_Z &&
    z < WORKSPACE_MAX_Z
  );
}

function serializeFaceSignature(
  faces?: Partial<Record<BlockFaceId, FaceAppearance>>,
): string {
  if (!faces) return '';
  const parts: string[] = [];
  for (const f of BLOCK_FACE_IDS) {
    const app = faces[f];
    if (!app) continue;
    parts.push(`${f}:${app.color ?? ''}:${app.materialId ?? ''}`);
  }
  return parts.join('|');
}

function mirrorFaceOverrides(
  faces?: Partial<Record<BlockFaceId, FaceAppearance>>,
): Partial<Record<BlockFaceId, FaceAppearance>> | undefined {
  if (!faces) return undefined;
  const out: Partial<Record<BlockFaceId, FaceAppearance>> = {};
  for (const f of BLOCK_FACE_IDS) {
    const app = faces[f];
    if (app) {
      out[mirrorFaceIdAcrossX(f)] = { ...app };
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function buildPartFaceAppearances(
  prim: AiBlueprintPrimitive,
  materialKeyMap: Map<string, string>,
): Partial<Record<BlockFaceId, FaceAppearance>> | undefined {
  if (!prim.faceOverrides) return undefined;
  const out: Partial<Record<BlockFaceId, FaceAppearance>> = {};
  for (const f of BLOCK_FACE_IDS) {
    const ov = prim.faceOverrides[f];
    if (!ov) continue;
    const mappedMat = ov.materialKey ? materialKeyMap.get(ov.materialKey) : undefined;
    out[f] = {
      ...(ov.color ? { color: normalizeHexColor(ov.color) } : {}),
      ...(mappedMat ? { materialId: mappedMat } : {}),
    };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function resolveIntBox(
  minRaw: [number, number, number] | undefined,
  maxRaw: [number, number, number] | undefined,
): { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number } {
  const minArr = minRaw ?? [-2, 0, -2];
  const maxArr = maxRaw ?? [2, 4, 2];
  const minX = Math.floor(Math.min(minArr[0], maxArr[0]));
  const maxX = Math.ceil(Math.max(minArr[0], maxArr[0]));
  const minY = Math.floor(Math.min(minArr[1], maxArr[1]));
  const maxY = Math.ceil(Math.max(minArr[1], maxArr[1]));
  const minZ = Math.floor(Math.min(minArr[2], maxArr[2]));
  const maxZ = Math.ceil(Math.max(minArr[2], maxArr[2]));
  return {
    minX,
    maxX: maxX === minX ? minX + 1 : maxX,
    minY,
    maxY: maxY === minY ? minY + 1 : maxY,
    minZ,
    maxZ: maxZ === minZ ? minZ + 1 : maxZ,
  };
}

function stampSphere(
  grid: Map<string, CellEntry>,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  base: Omit<CellEntry, 'x' | 'y' | 'z'>,
  mirrorX: boolean,
  mirroredFaces?: Partial<Record<BlockFaceId, FaceAppearance>>,
) {
  const r = Math.max(0.5, radius);
  const minX = Math.floor(cx - r);
  const maxX = Math.ceil(cx + r);
  const minY = Math.floor(cy - r);
  const maxY = Math.ceil(cy + r);
  const minZ = Math.floor(cz - r);
  const maxZ = Math.ceil(cz + r);
  const rSq = r * r;

  for (let y = minY; y <= maxY; y++) {
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const dz = z + 0.5 - cz;
        if (dx * dx + dy * dy + dz * dz <= rSq + 0.15) {
          if (isCellInWorkspace(x, y, z)) {
            grid.set(cellKey(x, y, z), { x, y, z, ...base });
          }
          if (mirrorX) {
            const mx = -(x + 1);
            if (isCellInWorkspace(mx, y, z)) {
              grid.set(cellKey(mx, y, z), {
                x: mx,
                y,
                z,
                color: base.color,
                materialId: base.materialId,
                groupId: base.groupId,
                ...(mirroredFaces ? { faces: mirroredFaces } : {}),
              });
            }
          }
        }
      }
    }
  }
}

function rasterizePrimitive(
  grid: Map<string, CellEntry>,
  prim: AiBlueprintPrimitive,
  materialId: string,
  materialKeyMap: Map<string, string>,
): void {
  const color = normalizeHexColor(prim.color);
  const faces = buildPartFaceAppearances(prim, materialKeyMap);
  const mirroredFaces = mirrorFaceOverrides(faces);
  const mirrorX = Boolean(prim.mirrorX);

  const put = (x: number, y: number, z: number) => {
    if (isCellInWorkspace(x, y, z)) {
      grid.set(cellKey(x, y, z), {
        x,
        y,
        z,
        color,
        materialId,
        groupId: prim.groupId,
        ...(faces ? { faces } : {}),
      });
    }
    if (mirrorX) {
      const mx = -(x + 1);
      if (isCellInWorkspace(mx, y, z)) {
        grid.set(cellKey(mx, y, z), {
          x: mx,
          y,
          z,
          color,
          materialId,
          groupId: prim.groupId,
          ...(mirroredFaces ? { faces: mirroredFaces } : {}),
        });
      }
    }
  };

  switch (prim.type) {
    case 'box': {
      const { minX, maxX, minY, maxY, minZ, maxZ } = resolveIntBox(prim.min, prim.max);
      for (let y = minY; y < maxY; y++) {
        for (let z = minZ; z < maxZ; z++) {
          for (let x = minX; x < maxX; x++) {
            put(x, y, z);
          }
        }
      }
      break;
    }

    case 'hollow_box': {
      const { minX, maxX, minY, maxY, minZ, maxZ } = resolveIntBox(prim.min, prim.max);
      const t = Math.max(1, Math.round(prim.wallThickness ?? 1));
      const open = new Set(prim.openFaces ?? []);
      for (let y = minY; y < maxY; y++) {
        for (let z = minZ; z < maxZ; z++) {
          for (let x = minX; x < maxX; x++) {
            const onNx = !open.has('nx') && x - minX < t;
            const onPx = !open.has('px') && maxX - 1 - x < t;
            const onNy = !open.has('ny') && y - minY < t;
            const onPy = !open.has('py') && maxY - 1 - y < t;
            const onNz = !open.has('nz') && z - minZ < t;
            const onPz = !open.has('pz') && maxZ - 1 - z < t;
            if (onNx || onPx || onNy || onPy || onNz || onPz) {
              put(x, y, z);
            }
          }
        }
      }
      break;
    }

    case 'arch': {
      const { minX, maxX, minY, maxY, minZ, maxZ } = resolveIntBox(prim.min, prim.max);
      const axis = prim.archAxis ?? 'z';
      const thickness = Math.max(1, Math.round(prim.archThickness ?? 2));
      const span = axis === 'z' ? maxX - minX : maxZ - minZ;
      const centerU = axis === 'z' ? (minX + maxX) / 2 : (minZ + maxZ) / 2;
      const innerHalf = Math.max(1, span / 2 - thickness);
      const height = maxY - minY;
      const springY = minY + Math.max(1, Math.floor(height * 0.45));
      const archRadY = Math.max(1, maxY - thickness - springY);

      for (let y = minY; y < maxY; y++) {
        for (let z = minZ; z < maxZ; z++) {
          for (let x = minX; x < maxX; x++) {
            const u = (axis === 'z' ? x : z) + 0.5;
            const du = Math.abs(u - centerU);
            let insideOpening = false;
            if (y < springY) {
              insideOpening = du < innerHalf;
            } else {
              const dy = y + 0.5 - springY;
              const norm = (du / innerHalf) ** 2 + (dy / archRadY) ** 2;
              insideOpening = norm < 1;
            }
            if (!insideOpening) {
              put(x, y, z);
            }
          }
        }
      }
      break;
    }

    case 'tapered_prism': {
      const [cx, baseY, cz] = prim.center ?? [0, 0, 0];
      const [bw, bd] = prim.baseSize ?? [6, 6];
      const [tw, td] = prim.topSize ?? [3, 3];
      const [offX, offZ] = prim.topOffset ?? [0, 0];
      const h = Math.max(1, Math.round(prim.height ?? 6));
      const y0 = Math.floor(baseY);
      for (let dy = 0; dy < h; dy++) {
        const t = h <= 1 ? 0 : dy / (h - 1);
        const curW = bw + (tw - bw) * t;
        const curD = bd + (td - bd) * t;
        const curCx = cx + offX * t;
        const curCz = cz + offZ * t;
        const x0 = Math.floor(curCx - curW / 2);
        const x1 = Math.ceil(curCx + curW / 2);
        const z0 = Math.floor(curCz - curD / 2);
        const z1 = Math.ceil(curCz + curD / 2);
        for (let z = z0; z < z1; z++) {
          for (let x = x0; x < x1; x++) {
            put(x, y0 + dy, z);
          }
        }
      }
      break;
    }

    case 'cylinder_y': {
      const [cx, baseY, cz] = prim.center ?? [0, 0, 0];
      const rx = Math.max(0.75, prim.radiusX ?? 4);
      const rz = Math.max(0.75, prim.radiusZ ?? rx);
      const h = Math.max(1, Math.round(prim.height ?? 6));
      const innerRatio = prim.hollowRadiusRatio ?? (prim.hollow ? 0.65 : 0);
      const y0 = Math.floor(baseY);
      const minX = Math.floor(cx - rx);
      const maxX = Math.ceil(cx + rx);
      const minZ = Math.floor(cz - rz);
      const maxZ = Math.ceil(cz + rz);

      for (let dy = 0; dy < h; dy++) {
        const y = y0 + dy;
        for (let z = minZ; z <= maxZ; z++) {
          for (let x = minX; x <= maxX; x++) {
            const dx = (x + 0.5 - cx) / rx;
            const dz = (z + 0.5 - cz) / rz;
            const distSq = dx * dx + dz * dz;
            if (distSq <= 1.05 && (innerRatio <= 0 || distSq >= innerRatio * innerRatio)) {
              put(x, y, z);
            }
          }
        }
      }
      break;
    }

    case 'dome': {
      const [cx, cy, cz] = prim.center ?? [0, 6, 0];
      const rx = Math.max(1, prim.radiusX ?? 5);
      const ry = Math.max(1, prim.radiusY ?? 5);
      const rz = Math.max(1, prim.radiusZ ?? 5);
      const hollow = Boolean(prim.hollow);
      const wall = Math.max(1, prim.wallThickness ?? 1.35);
      const irx = Math.max(0.2, rx - wall);
      const iry = Math.max(0.2, ry - wall);
      const irz = Math.max(0.2, rz - wall);

      const minX = Math.floor(cx - rx);
      const maxX = Math.ceil(cx + rx);
      const minY = Math.floor(cy);
      const maxY = Math.ceil(cy + ry);
      const minZ = Math.floor(cz - rz);
      const maxZ = Math.ceil(cz + rz);

      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          for (let x = minX; x <= maxX; x++) {
            const dx = x + 0.5 - cx;
            const dy = y + 0.5 - cy;
            const dz = z + 0.5 - cz;
            if (dy < 0) continue;
            const outer = (dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2;
            if (outer > 1.05) continue;
            if (hollow) {
              const inner = (dx / irx) ** 2 + (dy / iry) ** 2 + (dz / irz) ** 2;
              if (inner < 0.92) continue;
            }
            put(x, y, z);
          }
        }
      }
      break;
    }

    case 'curved_horn': {
      const p0 = prim.start ?? [3, 8, 0];
      const p1 = prim.control ?? [8, 10, 1];
      const p2 = prim.end ?? [9, 15, 3];
      const r0 = Math.max(0.45, prim.startRadius ?? 1.5);
      const r1 = Math.max(0.35, prim.endRadius ?? 0.5);
      const segments = Math.max(6, Math.min(32, Math.round(prim.segments ?? 16)));
      const base = {
        color,
        materialId,
        groupId: prim.groupId,
        ...(faces ? { faces } : {}),
      };
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const omt = 1 - t;
        const x = omt * omt * p0[0] + 2 * omt * t * p1[0] + t * t * p2[0];
        const y = omt * omt * p0[1] + 2 * omt * t * p1[1] + t * t * p2[1];
        const z = omt * omt * p0[2] + 2 * omt * t * p1[2] + t * t * p2[2];
        const r = r0 + (r1 - r0) * t;
        stampSphere(grid, x, y, z, r, base, mirrorX, mirroredFaces);
      }
      break;
    }

    case 'bevel_bar': {
      const p0 = prim.start ?? [0, 0, 0];
      const p1 = prim.end ?? [4, 4, 0];
      const r = Math.max(0.45, prim.startRadius ?? 0.85);
      const dist = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
      const steps = Math.max(4, Math.min(36, Math.ceil(dist * 2)));
      const base = {
        color,
        materialId,
        groupId: prim.groupId,
        ...(faces ? { faces } : {}),
      };
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = p0[0] + (p1[0] - p0[0]) * t;
        const y = p0[1] + (p1[1] - p0[1]) * t;
        const z = p0[2] + (p1[2] - p0[2]) * t;
        stampSphere(grid, x, y, z, r, base, mirrorX, mirroredFaces);
      }
      break;
    }
  }
}

/**
 * Greedily merges unit cells with identical visual/group properties into variable-dimension
 * VoxelBlock[] (w x h x d) compatible with MYTHFORGE VOXEL STUDIO's native block engine.
 */
function greedyMergeCells(grid: Map<string, CellEntry>): VoxelBlock[] {
  const cells = Array.from(grid.values()).sort(
    (a, b) => a.y - b.y || a.z - b.z || a.x - b.x,
  );
  const visited = new Set<string>();
  const blocks: VoxelBlock[] = [];

  const signature = (c: CellEntry) =>
    `${c.color}|${c.materialId}|${c.groupId}|${serializeFaceSignature(c.faces)}`;

  for (const start of cells) {
    const startKey = cellKey(start.x, start.y, start.z);
    if (visited.has(startKey)) continue;
    const sig = signature(start);

    // Expand along X
    let w = 1;
    while (w < MAX_BLOCK_DIM) {
      const k = cellKey(start.x + w, start.y, start.z);
      if (visited.has(k)) break;
      const cand = grid.get(k);
      if (!cand || signature(cand) !== sig) break;
      w++;
    }

    // Expand along Z
    let d = 1;
    outerZ: while (d < MAX_BLOCK_DIM) {
      for (let dx = 0; dx < w; dx++) {
        const k = cellKey(start.x + dx, start.y, start.z + d);
        if (visited.has(k)) break outerZ;
        const cand = grid.get(k);
        if (!cand || signature(cand) !== sig) break outerZ;
      }
      d++;
    }

    // Expand along Y
    let h = 1;
    outerY: while (h < MAX_BLOCK_DIM) {
      for (let dz = 0; dz < d; dz++) {
        for (let dx = 0; dx < w; dx++) {
          const k = cellKey(start.x + dx, start.y + h, start.z + dz);
          if (visited.has(k)) break outerY;
          const cand = grid.get(k);
          if (!cand || signature(cand) !== sig) break outerY;
        }
      }
      h++;
    }

    for (let dy = 0; dy < h; dy++) {
      for (let dz = 0; dz < d; dz++) {
        for (let dx = 0; dx < w; dx++) {
          visited.add(cellKey(start.x + dx, start.y + dy, start.z + dz));
        }
      }
    }

    blocks.push({
      id: generateBlockId(),
      x: start.x,
      y: start.y,
      z: start.z,
      w,
      h,
      d,
      color: start.color,
      materialId: start.materialId,
      groupId: start.groupId,
      layerId: 'layer_main',
      ...(start.faces ? { faces: start.faces } : {}),
    });
  }

  return blocks;
}

function areBoxesAdjacentOrTouching(a: VoxelBlock, b: VoxelBlock): boolean {
  const gapX = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
  const gapY = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
  const gapZ = Math.max(0, Math.max(a.z, b.z) - Math.min(a.z + a.d, b.z + b.d));
  // Face-sharing or diagonal corner/edge touching within 1 unit
  return gapX <= 1 && gapY <= 1 && gapZ <= 1 && gapX + gapY + gapZ <= 1;
}

function countConnectedComponents(blocks: VoxelBlock[]): number {
  if (blocks.length === 0) return 0;
  const visited = new Array<boolean>(blocks.length).fill(false);
  let components = 0;

  for (let i = 0; i < blocks.length; i++) {
    if (visited[i]) continue;
    components++;
    const queue = [i];
    visited[i] = true;
    while (queue.length > 0) {
      const curIdx = queue.pop()!;
      const cur = blocks[curIdx];
      for (let j = 0; j < blocks.length; j++) {
        if (visited[j]) continue;
        if (areBoxesAdjacentOrTouching(cur, blocks[j])) {
          visited[j] = true;
          queue.push(j);
        }
      }
    }
  }
  return components;
}

export function validateAiVoxelBlocks(
  blocks: VoxelBlock[],
  project: MfsProjectFile,
): AiGeometryValidationReport {
  let outOfBoundsCount = 0;
  let overlapCount = 0;

  for (let i = 0; i < blocks.length; i++) {
    if (!isBlockWithinBounds(blocks[i])) {
      outOfBoundsCount++;
    }
    for (let j = i + 1; j < blocks.length; j++) {
      if (blocksOverlap(blocks[i], blocks[j])) {
        overlapCount++;
      }
    }
  }

  const blockMap = createBlockMapFromList(blocks);
  const bounds = computeModelBounds(blockMap);
  const totalUnitVolume = computeTotalUnitVolume(blockMap);
  const connectedComponents = countConnectedComponents(blocks);

  let mfsRoundTripOk = false;
  try {
    const json = exportToMfsJson(project);
    const parsed = parseMfsFileWithInfo(json);
    mfsRoundTripOk = parsed.project.voxels.length === blocks.length;
  } catch {
    mfsRoundTripOk = false;
  }

  const warnings: string[] = [];
  if (blocks.length === 0) {
    warnings.push('Nenhum bloco sólido foi gerado a partir da planta 3D.');
  }
  if (outOfBoundsCount > 0) {
    warnings.push(`${outOfBoundsCount} bloco(s) excederam os limites do workspace.`);
  }
  if (overlapCount > 0) {
    warnings.push(`${overlapCount} sobreposição(ões) detectada(s).`);
  }
  if (connectedComponents > 1) {
    warnings.push(
      `Modelo composto por ${connectedComponents} sub-volumes separados — revise se peças devem estar conectadas.`,
    );
  }
  if (!mfsRoundTripOk) {
    warnings.push('Falha na verificação de compatibilidade .mfs v1.4.0.');
  }

  return {
    valid:
      blocks.length > 0 &&
      outOfBoundsCount === 0 &&
      overlapCount === 0 &&
      mfsRoundTripOk,
    blockCount: blocks.length,
    totalUnitVolume,
    bounds,
    outOfBoundsCount,
    overlapCount,
    connectedComponents,
    warnings,
    mfsRoundTripOk,
  };
}

export function compileBlueprintToVoxelResult(params: {
  taskId: string;
  providerId: AiProviderId;
  providerName: string;
  config: TextToVoxelConfig;
  blueprint: AiVoxelBlueprint;
}): AiGeneratedVoxelResult {
  const { taskId, providerId, providerName, config, blueprint } = params;

  const baseMaterials = createDefaultMaterials();
  const materials: MfsMaterial[] = [...baseMaterials];
  const materialKeyMap = new Map<string, string>();

  for (const spec of blueprint.materials) {
    const matId = `mat_ai_${spec.key.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    materialKeyMap.set(spec.key, matId);
    if (!materials.some((m) => m.id === matId)) {
      materials.push({
        id: matId,
        name: spec.name,
        baseColor: normalizeHexColor(spec.baseColor),
        roughness: Math.max(0.05, Math.min(1, spec.roughness)),
        metalness: Math.max(0, Math.min(1, spec.metalness)),
        opacity: Math.max(0.1, Math.min(1, spec.opacity)),
        emissive: normalizeHexColor(spec.emissive),
        emissiveIntensity: Math.max(0, Math.min(2, spec.emissiveIntensity)),
        textureMapId: null,
      });
    }
  }

  const groups: MfsGroup[] = blueprint.groups.map((g) => ({
    id: g.id,
    name: g.name,
    parentId: null,
    visible: true,
    locked: false,
    layerId: 'layer_main',
    ...(g.role ? { role: g.role } : {}),
  }));

  const grid = new Map<string, CellEntry>();
  for (const part of blueprint.parts) {
    const matId = materialKeyMap.get(part.materialKey) ?? materials[0]?.id ?? DEFAULT_MATERIAL_ID;
    rasterizePrimitive(grid, part, matId, materialKeyMap);
  }

  // Align base of generated asset to Y = 0 if it sits above or below ground
  if (grid.size > 0) {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const c of grid.values()) {
      if (c.y < minY) minY = c.y;
      if (c.y > maxY) maxY = c.y;
    }
    if (Number.isFinite(minY) && minY !== 0) {
      const shiftY = -minY;
      if (minY + shiftY >= WORKSPACE_MIN_Y && maxY + shiftY < WORKSPACE_MAX_Y) {
        const shifted = new Map<string, CellEntry>();
        for (const c of grid.values()) {
          const ny = c.y + shiftY;
          shifted.set(cellKey(c.x, ny, c.z), { ...c, y: ny });
        }
        grid.clear();
        for (const [k, v] of shifted.entries()) {
          grid.set(k, v);
        }
      }
    }
  }

  let blocks = greedyMergeCells(grid);

  // Enforce maxBlocks budget if greedy merge produced more than requested
  if (blocks.length > config.maxBlocks && blocks.length > 0) {
    // Keep largest structural blocks first so silhouette stays intact
    blocks = [...blocks]
      .sort((a, b) => b.w * b.h * b.d - a.w * a.h * a.d)
      .slice(0, config.maxBlocks);
  }

  const anchors: MfsAnchorPoint[] = (blueprint.anchors ?? []).map((a, idx) => ({
    id: `anchor_ai_${idx + 1}`,
    kind: a.kind,
    label: a.label,
    position: {
      x: a.position[0],
      y: a.position[1],
      z: a.position[2],
    },
  }));

  const now = new Date().toISOString();
  const blockMap = createBlockMapFromList(blocks);
  const cleanBlocks = Array.from(blockMap.values());

  const project = buildMfsProject({
    projectId: generateProjectId(),
    projectName: blueprint.projectName,
    assetType: blueprint.assetType,
    voxelUnit: 1,
    spatialUnit: {
      baseUnitCm: config.spatialUnitCm,
      label: `${String(config.spatialUnitCm).replace('.', ',')} cm`,
    },
    createdAt: now,
    voxels: blockMap,
    symmetryX: blueprint.symmetryX,
    groups,
    materials,
    anchors,
    existingMetadata: {
      extensions: {
        aiLab: {
          generatedByProvider: providerId,
          prompt: config.prompt,
          style: config.style,
          complexity: config.complexity,
        },
      },
    },
  });

  const validation = validateAiVoxelBlocks(cleanBlocks, project);

  return {
    id: taskId,
    prompt: config.prompt,
    providerId,
    providerName,
    createdAt: now,
    config,
    blueprint,
    blocks: cleanBlocks,
    materials,
    groups,
    anchors,
    validation,
    project,
  };
}

export function filterAiResultByGroups(
  result: AiGeneratedVoxelResult,
  selectedGroupIds: string[],
): {
  blocks: VoxelBlock[];
  groups: MfsGroup[];
  materials: MfsMaterial[];
  anchors: MfsAnchorPoint[];
} {
  const allowed = new Set(selectedGroupIds);
  const blocks = result.blocks.filter(
    (b) => !b.groupId || allowed.has(b.groupId),
  );
  const groups = result.groups.filter((g) => allowed.has(g.id));
  const usedMatIds = new Set(blocks.map((b) => b.materialId));
  const materials = result.materials.filter((m) => usedMatIds.has(m.id));
  return {
    blocks,
    groups,
    materials,
    anchors: result.anchors,
  };
}
