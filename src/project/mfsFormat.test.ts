import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMfsProject,
  createEmptyProject,
  exportToMfsJson,
  MFS_FORMAT_ID,
  MFS_FORMAT_VERSION,
  parseMfsFile,
  parseMfsFileWithInfo,
} from './mfsFormat';
import { createBlockMapFromList } from '../voxel/voxelStore';
import { createDefaultMaterials } from '../materials/materials';

test('export and re-import .mfs v1.2.0 preserves variable dimensions, positions, materials, groups, and spatialUnit', () => {
  const materials = createDefaultMaterials();
  const map = createBlockMapFromList([
    {
      id: 'blk_handle',
      x: 0,
      y: 0,
      z: 0,
      w: 1,
      h: 4,
      d: 1,
      color: '#78350f',
      materialId: 'mat_oak_wood',
      groupId: 'grp_cabo',
    },
    {
      id: 'blk_blade',
      x: -1,
      y: 4,
      z: 0,
      w: 3,
      h: 8,
      d: 1,
      color: '#94a3b8',
      materialId: 'mat_forged_steel',
      groupId: 'grp_lamina',
    },
  ]);

  const project = buildMfsProject({
    projectId: 'proj-machado-forja',
    projectName: 'Machado da Forja',
    assetType: 'weapon',
    voxelUnit: 1,
    createdAt: '2026-12-15T00:00:00.000Z',
    voxels: map,
    symmetryX: true,
    groups: [
      { id: 'grp_cabo', name: 'Cabo', visible: true, locked: false, role: 'handle' },
      { id: 'grp_lamina', name: 'Lâmina', visible: true, locked: false, role: 'blade' },
    ],
    materials,
  });

  const json = exportToMfsJson(project);
  const imported = parseMfsFile(json);

  assert.equal(imported.format, MFS_FORMAT_ID);
  assert.equal(imported.version, MFS_FORMAT_VERSION);
  assert.equal(imported.spatialUnit.baseUnitCm, 0.8);
  assert.equal(imported.assetType, 'weapon');
  assert.equal(imported.metadata.symmetryX, true);
  assert.equal(imported.metadata.groups.length, 2);
  assert.equal(imported.metadata.materials.length, materials.length);
  assert.equal(imported.voxels.length, 2);

  const blade = imported.voxels.find((v) => v.id === 'blk_blade')!;
  assert.equal(blade.w, 3);
  assert.equal(blade.h, 8);
  assert.equal(blade.d, 1);
  assert.equal(blade.x, -1);
  assert.equal(blade.y, 4);
  assert.equal(blade.materialId, 'mat_forged_steel');
  assert.equal(blade.groupId, 'grp_lamina');
});

test('parseMfsFile backward-compatibly upgrades legacy v1.0.0 1x1x1 files without injecting an entity rig', () => {
  const legacyJson = JSON.stringify({
    format: 'MYTHFORGE_MFS',
    version: '1.0.0',
    projectId: 'legacy-1',
    projectName: 'Golem da Forja',
    voxelUnit: 1,
    createdAt: '2026-12-15T00:00:00.000Z',
    updatedAt: '2026-12-15T00:00:00.000Z',
    voxels: [{ x: 1, y: 0, z: 0, color: '#b45309' }],
    metadata: {
      targetGame: 'MYTHFORGE FRONTIER',
      symmetryX: true,
      groups: [],
      materials: [],
      joints: [],
      skeleton: null,
      animations: [],
    },
  });

  const { project: imported, migratedFromVersion } = parseMfsFileWithInfo(legacyJson);
  assert.equal(migratedFromVersion, '1.0.0');
  assert.equal(imported.version, MFS_FORMAT_VERSION);
  assert.equal(imported.spatialUnit.baseUnitCm, 0.8);
  assert.equal(imported.metadata.entity, null);
  assert.equal(imported.metadata.joints.length, 0);
  assert.equal(imported.voxels.length, 1);
  assert.equal(imported.voxels[0].w, 1);
  assert.equal(imported.voxels[0].h, 1);
  assert.equal(imported.voxels[0].d, 1);
});

test('export and re-import .mfs v1.3.0 preserves Entity Studio humanoid components, pivots, limits, and anchors', () => {
  const base = createEmptyProject({
    studioMode: 'entity',
    entityType: 'humanoid',
    projectName: 'Paladino Articulado',
  });
  const entity = base.metadata.entity!;
  const chest = entity.components.find((c) => c.name === 'Chest')!;
  const leftHand = entity.components.find((c) => c.id === 'hum_left_hand')!;
  const updatedComponents = entity.components.map((c) =>
    c.id === chest.id
      ? {
          ...c,
          pivot: { x: 0, y: 17.5, z: 0.5 },
          rotationLimits: {
            ...c.rotationLimits,
            y: { min: -55, max: 55 },
          },
        }
      : c.id === leftHand.id
        ? { ...c, visible: false }
        : c,
  );

  const built = buildMfsProject({
    projectId: base.projectId,
    projectName: base.projectName,
    assetType: base.assetType,
    voxelUnit: base.voxelUnit,
    spatialUnit: base.spatialUnit,
    createdAt: base.createdAt,
    transform: base.transform,
    voxels: createBlockMapFromList([
      {
        id: 'chest_blk',
        x: -3,
        y: 16,
        z: -1,
        w: 6,
        h: 4,
        d: 3,
        color: '#64748b',
        materialId: 'mat_forged_steel',
        groupId: chest.groupId,
      },
    ]),
    symmetryX: false,
    groups: base.metadata.groups,
    layers: base.metadata.layers,
    materials: base.metadata.materials,
    anchors: base.metadata.anchors,
    entity: {
      ...entity,
      components: updatedComponents,
    },
  });

  const imported = parseMfsFile(exportToMfsJson(built));
  assert.equal(imported.version, MFS_FORMAT_VERSION);
  assert.equal(imported.metadata.entity?.studioMode, 'entity');
  assert.equal(imported.metadata.entity?.entityType, 'humanoid');
  assert.equal(imported.metadata.entity?.components.length, 26);
  assert.equal(imported.metadata.joints.length, 26);

  const importedChest = imported.metadata.entity?.components.find(
    (c) => c.name === 'Chest',
  )!;
  const importedLeftHand = imported.metadata.entity?.components.find(
    (c) => c.id === 'hum_left_hand',
  )!;
  assert.deepEqual(importedChest.pivot, { x: 0, y: 17.5, z: 0.5 });
  assert.deepEqual(importedChest.rotationLimits.y, { min: -55, max: 55 });
  assert.equal(importedChest.displayName, 'Tronco');
  assert.equal(importedLeftHand.visible, false);
  assert.equal(imported.voxels[0].w, 6);
  assert.equal(imported.metadata.anchors.length, base.metadata.anchors.length);
});

test('parseMfsFile rejects malformed or wrong-format files', () => {
  assert.throws(() => parseMfsFile('not json'), /JSON válido/);
  assert.throws(
    () =>
      parseMfsFile(
        JSON.stringify({
          format: 'OTHER_FORMAT',
          version: '1.0.0',
          projectName: 'Test',
          voxels: [],
        }),
      ),
    /Identificador de formato inválido/,
  );
});

test('export and re-import .mfs v1.4.0 preserves per-face color, material, textureMapId, UV, baseBodyId, and baseBodies', () => {
  const proj = createEmptyProject({
    studioMode: 'entity',
    entityType: 'humanoid',
    baseBodyPresetId: 'humanoid_robust',
    projectName: 'Colosso Rúnico',
  });
  assert.equal(proj.version, MFS_FORMAT_VERSION);
  assert.ok(proj.voxels.length > 0);
  assert.equal(proj.metadata.baseBodies?.length, 1);
  assert.equal(proj.metadata.baseBodies?.[0].presetId, 'humanoid_robust');

  const modifiedVoxels = proj.voxels.map((v, idx) =>
    idx === 0
      ? {
          ...v,
          faces: {
            px: {
              color: '#38bdf8',
              materialId: 'mat_emissive_rune',
              textureMapId: 'scales_runic',
              uv: { scaleX: 2, scaleY: 1.5, offsetX: 0.25, offsetY: -0.1, rotationDeg: 90 },
            },
            ny: {
              color: '#0f172a',
              materialId: 'mat_matte_clay',
              textureMapId: 'none',
            },
          },
        }
      : v,
  );

  const built = buildMfsProject({
    projectId: proj.projectId,
    projectName: proj.projectName,
    assetType: proj.assetType,
    voxelUnit: proj.voxelUnit,
    spatialUnit: proj.spatialUnit,
    createdAt: proj.createdAt,
    transform: proj.transform,
    voxels: createBlockMapFromList(modifiedVoxels),
    symmetryX: true,
    groups: proj.metadata.groups,
    layers: proj.metadata.layers,
    materials: proj.metadata.materials,
    anchors: proj.metadata.anchors,
    entity: proj.metadata.entity,
    baseBodies: proj.metadata.baseBodies,
  });

  const { project: imported, migratedFromVersion } = parseMfsFileWithInfo(
    exportToMfsJson(built),
  );
  assert.equal(migratedFromVersion, null);
  assert.equal(imported.version, '1.4.0');
  assert.equal(imported.metadata.baseBodies?.length, 1);
  assert.equal(imported.metadata.baseBodies?.[0].presetId, 'humanoid_robust');

  const first = imported.voxels.find((v) => v.id === modifiedVoxels[0].id)!;
  assert.equal(first.baseBodyId, proj.metadata.baseBodies?.[0].instanceId);
  assert.equal(first.faces?.px?.color, '#38bdf8');
  assert.equal(first.faces?.px?.materialId, 'mat_emissive_rune');
  assert.equal(first.faces?.px?.textureMapId, 'scales_runic');
  assert.deepEqual(first.faces?.px?.uv, {
    scaleX: 2,
    scaleY: 1.5,
    offsetX: 0.25,
    offsetY: -0.1,
    rotationDeg: 90,
  });
  assert.equal(first.faces?.ny?.textureMapId, 'none');
  assert.equal(first.faces?.pz, undefined);
});

test('parseMfsFile migrates v1.3.0 project cleanly without faces or baseBodies', () => {
  const v130 = JSON.stringify({
    format: 'MYTHFORGE_MFS',
    version: '1.3.0',
    projectId: 'p130',
    projectName: 'Legado 1.3',
    assetType: 'weapon',
    voxelUnit: 1,
    spatialUnit: { baseUnitCm: 0.8, label: '0.8 cm' },
    createdAt: '2026-12-15T00:00:00.000Z',
    updatedAt: '2026-12-15T00:00:00.000Z',
    voxels: [
      { id: 'b1', x: 0, y: 0, z: 0, w: 2, h: 2, d: 2, color: '#94a3b8', materialId: 'mat_forged_steel' },
    ],
    metadata: {
      targetGame: 'MYTHFORGE FRONTIER',
      symmetryX: false,
      groups: [],
      layers: [],
      materials: createDefaultMaterials(),
      joints: [],
      skeleton: null,
      anchors: [],
      entity: null,
      animations: [],
    },
  });

  const { project, migratedFromVersion } = parseMfsFileWithInfo(v130);
  assert.equal(migratedFromVersion, '1.3.0');
  assert.equal(project.version, '1.4.0');
  assert.equal(project.voxels[0].faces, undefined);
  assert.equal(project.metadata.baseBodies?.length, 0);
});
