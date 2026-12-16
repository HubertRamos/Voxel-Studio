import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { BlockFaceId, VoxelBlock } from '../types/voxel';
import {
  applyEraseFaceCells,
  applyEraseFaceOverrides,
  applyFillBlockAllFaces,
  applyFillFacesWithMode,
  applyPaintFaceCells,
  applyPaintFaces,
  applySetBlockCellResolution,
  applySetFaceCellResolution,
  countUniqueColors,
  createBlockMapFromList,
  subdivideBlocks,
} from './voxelStore';
import {
  BLOCK_FACE_IDS,
  extractCopiedFaceProperties,
  resolveFaceAppearance,
} from './facePaint';
import {
  buildFaceCellTextureBuffers,
  computeCellWorldTransform,
  computeFaceCellFromWorldPoint,
  decodeCellTextureMapId,
  getFaceCellResolution,
  hasPaintedCellsOnFace,
  resolveCellAppearance,
} from './faceCellPaint';
import {
  buildChunkGeometryBuffers,
  computeDirtyChunks,
  SpatialOccupancyIndex,
} from './voxelMesher';
import {
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
} from '../editor/history';
import {
  buildMfsProject,
  createDefaultLayers,
  createDefaultSpatialUnit,
  exportToMfsJson,
  parseMfsFileWithInfo,
} from '../project/mfsFormat';
import { createDefaultMaterials, DEFAULT_MATERIAL_ID } from '../materials/materials';
import {
  createDefaultGltfOptions,
  exportSceneToGltfOrGlb,
} from '../export/gltfExporter';

function makeBlock(overrides: Partial<VoxelBlock> = {}): VoxelBlock {
  return {
    id: 'blk_main',
    x: 0,
    y: 0,
    z: 0,
    w: 6,
    h: 6,
    d: 6,
    color: '#6b7280',
    materialId: DEFAULT_MATERIAL_ID,
    ...overrides,
  };
}

describe('Per-cell surface painting system', () => {
  const materials = createDefaultMaterials();

  it('1. paints individual cells on a 6x6 block without altering block geometry', () => {
    const base = makeBlock({ id: 'cube_6', w: 6, h: 6, d: 6 });
    const map0 = createBlockMapFromList([base]);

    const res = applyPaintFaceCells(
      map0,
      [{ blockId: 'cube_6', face: 'pz', col: 2, row: 3 }],
      { color: '#ef4444', materialId: 'mat_forged_steel' },
      6,
      6,
      false,
    );

    assert.equal(res.changed, true);
    assert.equal(res.nextMap.size, 1);
    const updated = res.nextMap.get('cube_6')!;
    // Geometry & dimensions remain completely unchanged
    assert.equal(updated.x, 0);
    assert.equal(updated.y, 0);
    assert.equal(updated.z, 0);
    assert.equal(updated.w, 6);
    assert.equal(updated.h, 6);
    assert.equal(updated.d, 6);

    assert.equal(hasPaintedCellsOnFace(updated.faces?.pz), true);
    assert.deepEqual(getFaceCellResolution(updated, 'pz'), {
      cols: 6,
      rows: 6,
      configured: true,
    });

    const paintedCell = resolveCellAppearance(updated, 'pz', 2, 3, materials);
    assert.equal(paintedCell.color, '#ef4444');
    assert.equal(paintedCell.materialId, 'mat_forged_steel');
    assert.equal(paintedCell.isCellPainted, true);

    // Adjacent cell remains untouched
    const neighborCell = resolveCellAppearance(updated, 'pz', 1, 3, materials);
    assert.equal(neighborCell.color, '#6b7280');
    assert.equal(neighborCell.materialId, DEFAULT_MATERIAL_ID);
    assert.equal(neighborCell.isCellPainted, false);

    // Other faces remain unaffected
    assert.equal(hasPaintedCellsOnFace(updated.faces?.px), false);
    assert.equal(countUniqueColors(res.nextMap), 2);
  });

  it('2. supports drag-painting multiple cells and cell/face erasing', () => {
    const map0 = createBlockMapFromList([makeBlock({ id: 'b1', w: 4, h: 4, d: 4 })]);

    // Simulate dragging across a diagonal of 4 cells
    const strokeCells = [
      { blockId: 'b1', face: 'py' as BlockFaceId, col: 0, row: 0 },
      { blockId: 'b1', face: 'py' as BlockFaceId, col: 1, row: 1 },
      { blockId: 'b1', face: 'py' as BlockFaceId, col: 2, row: 2 },
      { blockId: 'b1', face: 'py' as BlockFaceId, col: 3, row: 3 },
    ];
    const r1 = applyPaintFaceCells(
      map0,
      strokeCells,
      { color: '#22c55e', materialId: DEFAULT_MATERIAL_ID },
      4,
      4,
      false,
    );
    assert.equal(r1.changed, true);

    // Paint cell (1,1) with a distinct second color & emissive material
    const r2 = applyPaintFaceCells(
      r1.nextMap,
      [{ blockId: 'b1', face: 'py', col: 1, row: 1 }],
      { color: '#3b82f6', materialId: 'mat_ember_glow' },
      4,
      4,
      false,
    );
    const blk2 = r2.nextMap.get('b1')!;
    assert.equal(resolveCellAppearance(blk2, 'py', 0, 0, materials).color, '#22c55e');
    assert.equal(resolveCellAppearance(blk2, 'py', 1, 1, materials).color, '#3b82f6');
    assert.equal(
      resolveCellAppearance(blk2, 'py', 1, 1, materials).materialId,
      'mat_ember_glow',
    );
    assert.equal(resolveCellAppearance(blk2, 'py', 3, 3, materials).color, '#22c55e');

    // Erase single cell (1,1)
    const r3 = applyEraseFaceCells(
      r2.nextMap,
      [{ blockId: 'b1', face: 'py', col: 1, row: 1 }],
      false,
    );
    assert.equal(r3.changed, true);
    const blk3 = r3.nextMap.get('b1')!;
    assert.equal(resolveCellAppearance(blk3, 'py', 1, 1, materials).isCellPainted, false);
    assert.equal(resolveCellAppearance(blk3, 'py', 1, 1, materials).color, '#6b7280');
    assert.equal(resolveCellAppearance(blk3, 'py', 0, 0, materials).color, '#22c55e');

    // Erase entire face back to default block material
    const r4 = applyEraseFaceOverrides(
      r3.nextMap,
      [{ blockId: 'b1', face: 'py' }],
      false,
    );
    assert.equal(r4.changed, true);
    const blk4 = r4.nextMap.get('b1')!;
    assert.equal(hasPaintedCellsOnFace(blk4.faces?.py), false);
    assert.equal(blk4.faces, undefined);
  });

  it('3. fills entire face or all 6 faces with replace or preserve_painted modes', () => {
    const map0 = createBlockMapFromList([makeBlock({ id: 'b_fill', w: 4, h: 4, d: 4 })]);

    const r1 = applyPaintFaceCells(
      map0,
      [{ blockId: 'b_fill', face: 'pz', col: 1, row: 1 }],
      { color: '#f59e0b', materialId: 'mat_forged_steel' },
      4,
      4,
      false,
    );

    // Fill face with preserve_painted -> unpainted cells take new background, painted cell stays intact
    const rPreserve = applyFillFacesWithMode(
      r1.nextMap,
      [{ blockId: 'b_fill', face: 'pz' }],
      { color: '#1e3a8a', materialId: DEFAULT_MATERIAL_ID },
      'preserve_painted',
      false,
    );
    const blkPres = rPreserve.nextMap.get('b_fill')!;
    assert.equal(resolveCellAppearance(blkPres, 'pz', 1, 1, materials).color, '#f59e0b');
    assert.equal(
      resolveCellAppearance(blkPres, 'pz', 1, 1, materials).materialId,
      'mat_forged_steel',
    );
    assert.equal(resolveCellAppearance(blkPres, 'pz', 0, 0, materials).color, '#1e3a8a');

    // Fill all 6 faces preserving painted cells
    const rAllPreserve = applyFillBlockAllFaces(
      rPreserve.nextMap,
      ['b_fill'],
      { color: '#14532d', materialId: DEFAULT_MATERIAL_ID },
      'preserve_painted',
      false,
    );
    const blkAllPres = rAllPreserve.nextMap.get('b_fill')!;
    assert.equal(resolveCellAppearance(blkAllPres, 'pz', 1, 1, materials).color, '#f59e0b');
    assert.equal(resolveCellAppearance(blkAllPres, 'pz', 0, 0, materials).color, '#14532d');
    assert.equal(resolveFaceAppearance(blkAllPres, 'px', materials).color, '#14532d');
    assert.equal(resolveFaceAppearance(blkAllPres, 'ny', materials).color, '#14532d');

    // Fill entire face with replace -> wipes cellGrid and becomes uniform face
    const rReplace = applyFillFacesWithMode(
      rAllPreserve.nextMap,
      [{ blockId: 'b_fill', face: 'pz' }],
      { color: '#dc2626', materialId: DEFAULT_MATERIAL_ID },
      'replace',
      false,
    );
    const blkRep = rReplace.nextMap.get('b_fill')!;
    assert.equal(hasPaintedCellsOnFace(blkRep.faces?.pz), false);
    assert.equal(resolveFaceAppearance(blkRep, 'pz', materials).color, '#dc2626');
  });

  it('4. supports independent cell grids and resolutions across all 6 faces plus copy/paste', () => {
    let map = createBlockMapFromList([makeBlock({ id: 'six_faces', w: 6, h: 6, d: 6 })]);

    const perFaceConfig: Record<
      BlockFaceId,
      { cols: number; rows: number; col: number; row: number; color: string }
    > = {
      px: { cols: 4, rows: 4, col: 1, row: 2, color: '#ef4444' },
      nx: { cols: 2, rows: 2, col: 0, row: 1, color: '#f97316' },
      py: { cols: 1, rows: 1, col: 0, row: 0, color: '#eab308' },
      ny: { cols: 8, rows: 8, col: 7, row: 5, color: '#22c55e' },
      pz: { cols: 6, rows: 6, col: 3, row: 4, color: '#3b82f6' },
      nz: { cols: 16, rows: 16, col: 12, row: 9, color: '#a855f7' },
    };

    for (const face of BLOCK_FACE_IDS) {
      const cfg = perFaceConfig[face];
      const r = applyPaintFaceCells(
        map,
        [{ blockId: 'six_faces', face, col: cfg.col, row: cfg.row }],
        { color: cfg.color, materialId: DEFAULT_MATERIAL_ID },
        cfg.cols,
        cfg.rows,
        false,
      );
      map = r.nextMap;
    }

    const blk = map.get('six_faces')!;
    for (const face of BLOCK_FACE_IDS) {
      const cfg = perFaceConfig[face];
      const res = getFaceCellResolution(blk, face);
      assert.equal(res.cols, cfg.cols);
      assert.equal(res.rows, cfg.rows);
      assert.equal(res.configured, true);
      const cell = resolveCellAppearance(blk, face, cfg.col, cfg.row, materials);
      assert.equal(cell.color, cfg.color);
    }

    // Copy face pz (6x6) and paste onto face py (was 1x1)
    const copied = extractCopiedFaceProperties(blk, 'pz', materials);
    assert.ok(copied.cellGrid);
    assert.equal(copied.cellGrid?.cols, 6);
    assert.equal(copied.cellGrid?.rows, 6);

    const rPaste = applyPaintFaces(
      map,
      [{ blockId: 'six_faces', face: 'py' }],
      {
        color: copied.color,
        materialId: copied.materialId,
        textureMapId: copied.textureMapId,
        uv: copied.uv,
        cellGrid: copied.cellGrid,
      },
      false,
    );
    const afterPaste = rPaste.nextMap.get('six_faces')!;
    assert.deepEqual(getFaceCellResolution(afterPaste, 'py'), {
      cols: 6,
      rows: 6,
      configured: true,
    });
    assert.equal(
      resolveCellAppearance(afterPaste, 'py', 3, 4, materials).color,
      '#3b82f6',
    );

    // Resize pz from 6x6 to custom 12x6 and verify artwork scales cleanly
    const rResize = applySetFaceCellResolution(
      rPaste.nextMap,
      [{ blockId: 'six_faces', face: 'pz' }],
      12,
      6,
      false,
    );
    const afterResize = rResize.nextMap.get('six_faces')!;
    assert.deepEqual(getFaceCellResolution(afterResize, 'pz'), {
      cols: 12,
      rows: 6,
      configured: true,
    });
    assert.equal(
      resolveCellAppearance(afterResize, 'pz', 6, 4, materials).color,
      '#3b82f6',
    );
  });

  it('5. accurately maps world-space clicks to cells on rectangular, rotated, scaled, subdivided, and mirrored blocks', () => {
    const rectRotated = makeBlock({
      id: 'rect_rot',
      x: 2,
      y: 1,
      z: -3,
      w: 6,
      h: 3,
      d: 2,
      transform: {
        position: { x: 4.5, y: 2.25, z: -1.5 },
        rotation: { x: 25, y: 45, z: -30 },
        scale: { x: 1.5, y: 0.8, z: 2.0 },
      },
    });

    const cols = 6;
    const rows = 4;
    const sampleCoords = [
      { col: 0, row: 0 },
      { col: 5, row: 0 },
      { col: 0, row: 3 },
      { col: 5, row: 3 },
      { col: 2, row: 1 },
      { col: 4, row: 2 },
    ];

    for (const face of BLOCK_FACE_IDS) {
      for (const { col, row } of sampleCoords) {
        const xf = computeCellWorldTransform(rectRotated, face, cols, rows, col, row, 0);
        const picked = computeFaceCellFromWorldPoint(
          rectRotated,
          face,
          xf.position,
          cols,
          rows,
        );
        assert.equal(
          picked.col,
          col,
          `Face ${face} col mismatch for (${col},${row})`,
        );
        assert.equal(
          picked.row,
          row,
          `Face ${face} row mismatch for (${col},${row})`,
        );
      }
    }

    // Subdivide a 4x4x4 block with 4x4 cell art on pz -> sub-blocks preserve sliced quadrants
    const subBase = makeBlock({ id: 'sub_blk', x: 0, y: 0, z: 0, w: 4, h: 4, d: 4 });
    let subMap = createBlockMapFromList([subBase]);
    subMap = applyPaintFaceCells(
      subMap,
      [
        { blockId: 'sub_blk', face: 'pz', col: 0, row: 0 }, // bottom-left
        { blockId: 'sub_blk', face: 'pz', col: 3, row: 3 }, // top-right
      ],
      { color: '#ec4899', materialId: DEFAULT_MATERIAL_ID },
      4,
      4,
      false,
    ).nextMap;

    const subRes = subdivideBlocks(subMap, ['sub_blk'], false);
    assert.equal(subRes.changed, true);
    assert.equal(subRes.nextMap.size, 8);
    // Find front-bottom-left (x=0,y=0,z=2) and front-top-right (x=2,y=2,z=2)
    const frontBL = Array.from(subRes.nextMap.values()).find(
      (b) => b.x === 0 && b.y === 0 && b.z === 2,
    )!;
    const frontTR = Array.from(subRes.nextMap.values()).find(
      (b) => b.x === 2 && b.y === 2 && b.z === 2,
    )!;
    assert.equal(resolveCellAppearance(frontBL, 'pz', 0, 0, materials).color, '#ec4899');
    assert.equal(resolveCellAppearance(frontTR, 'pz', 1, 1, materials).color, '#ec4899');

    // Symmetry X mirrors cell horizontal coordinate
    const leftBlk = makeBlock({ id: 'sym_l', x: -4, y: 0, z: 0, w: 2, h: 2, d: 2 });
    const rightBlk = makeBlock({ id: 'sym_r', x: 2, y: 0, z: 0, w: 2, h: 2, d: 2 });
    const symMap = createBlockMapFromList([leftBlk, rightBlk]);
    const symRes = applyPaintFaceCells(
      symMap,
      [{ blockId: 'sym_l', face: 'pz', col: 0, row: 1 }],
      { color: '#06b6d4', materialId: DEFAULT_MATERIAL_ID },
      4,
      4,
      true,
    );
    const mirroredRight = symRes.nextMap.get('sym_r')!;
    assert.equal(resolveCellAppearance(mirroredRight, 'pz', 3, 1, materials).color, '#06b6d4');
  });

  it('6. integrates cleanly with Undo and Redo history', () => {
    const layers = createDefaultLayers();
    const map0 = createBlockMapFromList([makeBlock({ id: 'hist_blk', w: 4, h: 4, d: 4 })]);
    let hist = createHistory(map0, [], layers, materials, ['hist_blk']);

    // Step 1: paint cell (0,0)
    const map1 = applyPaintFaceCells(
      map0,
      [{ blockId: 'hist_blk', face: 'pz', col: 0, row: 0 }],
      { color: '#ef4444', materialId: DEFAULT_MATERIAL_ID },
      4,
      4,
      false,
    ).nextMap;
    hist = pushHistory(hist, map1, [], layers, materials, ['hist_blk']);

    // Step 2: paint drag stroke (1,0) & (2,0)
    const map2 = applyPaintFaceCells(
      map1,
      [
        { blockId: 'hist_blk', face: 'pz', col: 1, row: 0 },
        { blockId: 'hist_blk', face: 'pz', col: 2, row: 0 },
      ],
      { color: '#22c55e', materialId: DEFAULT_MATERIAL_ID },
      4,
      4,
      false,
    ).nextMap;
    hist = pushHistory(hist, map2, [], layers, materials, ['hist_blk']);

    // Step 3: change resolution of whole block to 8x8
    const map3 = applySetBlockCellResolution(map2, ['hist_blk'], 8, 8, false).nextMap;
    hist = pushHistory(hist, map3, [], layers, materials, ['hist_blk']);

    // Undo 1 -> back to 4x4 with both colors
    const u1 = undoHistory(hist);
    assert.equal(u1.didChange, true);
    hist = u1.history;
    assert.deepEqual(getFaceCellResolution(u1.map.get('hist_blk')!, 'pz'), {
      cols: 4,
      rows: 4,
      configured: true,
    });
    assert.equal(
      resolveCellAppearance(u1.map.get('hist_blk')!, 'pz', 2, 0, materials).color,
      '#22c55e',
    );

    // Undo 2 -> back to only (0,0) painted
    const u2 = undoHistory(hist);
    hist = u2.history;
    assert.equal(
      resolveCellAppearance(u2.map.get('hist_blk')!, 'pz', 0, 0, materials).color,
      '#ef4444',
    );
    assert.equal(
      resolveCellAppearance(u2.map.get('hist_blk')!, 'pz', 1, 0, materials).isCellPainted,
      false,
    );

    // Undo 3 -> back to unpainted
    const u3 = undoHistory(hist);
    hist = u3.history;
    assert.equal(hasPaintedCellsOnFace(u3.map.get('hist_blk')!.faces?.pz), false);

    // Redo twice -> restored to map2
    const r1 = redoHistory(hist);
    hist = r1.history;
    const r2 = redoHistory(hist);
    hist = r2.history;
    assert.equal(
      resolveCellAppearance(r2.map.get('hist_blk')!, 'pz', 0, 0, materials).color,
      '#ef4444',
    );
    assert.equal(
      resolveCellAppearance(r2.map.get('hist_blk')!, 'pz', 2, 0, materials).color,
      '#22c55e',
    );
  });

  it('7. persists and restores cell resolutions, colors, and materials in .mfs files', () => {
    let map = createBlockMapFromList([
      makeBlock({
        id: 'mfs_blk',
        w: 6,
        h: 4,
        d: 2,
        transform: {
          position: { x: 1, y: 2, z: 3 },
          rotation: { x: 0, y: 30, z: 0 },
          scale: { x: 1, y: 1, z: 1 },
        },
      }),
    ]);

    map = applyPaintFaceCells(
      map,
      [
        { blockId: 'mfs_blk', face: 'pz', col: 1, row: 2 },
        { blockId: 'mfs_blk', face: 'pz', col: 5, row: 5 },
      ],
      { color: '#f43f5e', materialId: 'mat_forged_steel' },
      6,
      6,
      false,
    ).nextMap;

    map = applyPaintFaceCells(
      map,
      [{ blockId: 'mfs_blk', face: 'py', col: 0, row: 0 }],
      { color: '#10b981', materialId: 'mat_ember_glow' },
      2,
      2,
      false,
    ).nextMap;

    const project = buildMfsProject({
      projectId: 'proj_cells',
      projectName: 'Cell Paint Test',
      assetType: 'prop',
      voxelUnit: 1,
      spatialUnit: createDefaultSpatialUnit(),
      createdAt: new Date().toISOString(),
      transform: { pivot: { x: 0, y: 0, z: 0 } },
      categoryData: {},
      voxels: map,
      symmetryX: false,
      groups: [],
      layers: createDefaultLayers(),
      materials,
    });

    const json = exportToMfsJson(project);
    const { project: loaded } = parseMfsFileWithInfo(json);
    assert.equal(loaded.voxels.length, 1);

    const restored = loaded.voxels[0];
    assert.equal(restored.w, 6);
    assert.equal(restored.h, 4);
    assert.equal(restored.d, 2);
    assert.deepEqual(restored.transform?.rotation, { x: 0, y: 30, z: 0 });
    assert.deepEqual(getFaceCellResolution(restored, 'pz'), {
      cols: 6,
      rows: 6,
      configured: true,
    });
    assert.deepEqual(getFaceCellResolution(restored, 'py'), {
      cols: 2,
      rows: 2,
      configured: true,
    });

    const c1 = resolveCellAppearance(restored, 'pz', 1, 2, materials);
    assert.equal(c1.color, '#f43f5e');
    assert.equal(c1.materialId, 'mat_forged_steel');
    const c2 = resolveCellAppearance(restored, 'py', 0, 0, materials);
    assert.equal(c2.color, '#10b981');
    assert.equal(c2.materialId, 'mat_ember_glow');
  });

  it('8. updates textures in-place without rebuilding chunk geometry and exports valid textured GLB without cell-mesh explosion', async () => {
    const map0 = createBlockMapFromList([makeBlock({ id: 'perf_blk', w: 4, h: 4, d: 4 })]);

    // First cell paint: creates cellGrid on face pz (chunk rebuilds once)
    const map1 = applyPaintFaceCells(
      map0,
      [{ blockId: 'perf_blk', face: 'pz', col: 0, row: 0 }],
      { color: '#ef4444', materialId: DEFAULT_MATERIAL_ID },
      16,
      16,
      false,
    ).nextMap;

    const diff1 = computeDirtyChunks(map0, map1, '', '', false);
    assert.ok(diff1.dirtyChunkKeys.size >= 1);

    // Subsequent cell paint on same face: ZERO chunk geometry rebuilds, texture-only update!
    const map2 = applyPaintFaceCells(
      map1,
      [
        { blockId: 'perf_blk', face: 'pz', col: 15, row: 15 },
        { blockId: 'perf_blk', face: 'pz', col: 8, row: 8 },
      ],
      { color: '#38bdf8', materialId: 'mat_forged_steel' },
      16,
      16,
      false,
    ).nextMap;

    const diff2 = computeDirtyChunks(map1, map2, '', '', false);
    assert.equal(
      diff2.dirtyChunkKeys.size,
      0,
      'Subsequent cell paint must not rebuild chunk geometry',
    );
    assert.equal(diff2.cellTextureOnlyFaces.length, 1);
    assert.deepEqual(diff2.cellTextureOnlyFaces[0], {
      blockId: 'perf_blk',
      face: 'pz',
    });

    // Verify chunk mesh for 16x16 (256 cells) still uses only 1 quad (2 triangles = 6 indices) for face pz!
    const occupancy = new SpatialOccupancyIndex(map2, materials);
    const chunkData = buildChunkGeometryBuffers(
      '0,0,0',
      [map2.get('perf_blk')!],
      occupancy,
      materials,
    );
    const cellBatch = chunkData.batches.find(
      (b) => decodeCellTextureMapId(b.textureMapId) !== null,
    );
    assert.ok(cellBatch, 'Expected a texture-backed cell batch');
    assert.equal(
      cellBatch!.indices.length,
      6,
      'A 16x16 cell-painted face must still be a single quad (2 triangles), not 256 quads',
    );

    // Verify mixed-material texture buffers generate metallic/roughness map
    const buffers = buildFaceCellTextureBuffers(
      map2.get('perf_blk')!,
      'pz',
      materials,
      4,
    );
    assert.equal(buffers.width, 64);
    assert.equal(buffers.height, 64);
    assert.equal(buffers.hasMixedMaterials, true);
    assert.ok(buffers.metalnessRgba);
    assert.ok(buffers.roughnessRgba);

    // Export to GLB binary and verify embedded PNG texture + compact mesh count
    const glbResult = await exportSceneToGltfOrGlb(
      {
        projectName: 'CellArtCube',
        blocks: map2,
        materials,
        groups: [],
        components: [],
        anchors: [],
        transform: {
          origin: { x: 0, y: 0, z: 0 },
          pivot: { x: 0, y: 0, z: 0 },
          orientation: { x: 0, y: 0, z: 0 },
          scale: 1,
        },
      },
      { ...createDefaultGltfOptions('web'), format: 'glb' },
    );

    assert.ok(glbResult.data instanceof ArrayBuffer);
    const bytes = new Uint8Array(glbResult.data as ArrayBuffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    // Check GLB header magic "glTF" (0x46546C67) and version 2
    assert.equal(view.getUint32(0, true), 0x46546c67);
    assert.equal(view.getUint32(4, true), 2);

    // Read JSON chunk
    const jsonChunkLen = view.getUint32(12, true);
    const jsonChunkType = view.getUint32(16, true);
    assert.equal(jsonChunkType, 0x4e4f534a); // "JSON"
    const jsonStr = new TextDecoder().decode(bytes.subarray(20, 20 + jsonChunkLen));
    const gltf = JSON.parse(jsonStr);

    // Compact geometry: no mesh-per-cell explosion (16x16 = 256 cells -> at most a couple meshes)
    assert.ok(
      Array.isArray(gltf.meshes) && gltf.meshes.length <= 4,
      `Expected compact mesh count, got ${gltf.meshes?.length}`,
    );
    assert.ok(
      Array.isArray(gltf.images) && gltf.images.length >= 1,
      'Expected embedded cell-paint image(s) in GLB',
    );
    assert.ok(
      Array.isArray(gltf.textures) && gltf.textures.length >= 1,
      'Expected cell-paint texture(s) in GLB',
    );
    assert.ok(
      gltf.materials.some(
        (m: { pbrMetallicRoughness?: { baseColorTexture?: unknown } }) =>
          Boolean(m.pbrMetallicRoughness?.baseColorTexture),
      ),
      'Expected GLB material referencing baseColorTexture for cell-painted face',
    );

    // Check BIN chunk contains genuine PNG magic bytes (\x89PNG\r\n\x1a\n)
    const binHeaderOffset = 20 + jsonChunkLen;
    const binChunkType = view.getUint32(binHeaderOffset + 4, true);
    assert.equal(binChunkType, 0x004e4942); // "BIN\0"
    const binData = bytes.subarray(binHeaderOffset + 8);
    const firstImg = gltf.images[0];
    const bv = gltf.bufferViews[firstImg.bufferView];
    const imgSlice = binData.subarray(
      bv.byteOffset ?? 0,
      (bv.byteOffset ?? 0) + bv.byteLength,
    );
    assert.deepEqual(
      Array.from(imgSlice.subarray(0, 8)),
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      'Embedded GLB texture must be a valid PNG image',
    );
  });
});
