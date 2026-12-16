import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyProject } from '../project/mfsFormat';
import { createBlockMapFromList } from '../voxel/voxelStore';
import { createDefaultMaterials } from '../materials/materials';
import {
  buildExportSceneGraph,
  createDefaultGltfOptions,
  exportSceneToGltfOrGlb,
  optimizeBlockMapLossless,
} from './gltfExporter';

test('Web Asset lossless optimization merges coplanar blocks on temporary copy without mutating source BlockMap', () => {
  const source = createBlockMapFromList([
    {
      id: 'b1',
      x: 0,
      y: 0,
      z: 0,
      w: 1,
      h: 2,
      d: 1,
      color: '#cbd5e1',
      materialId: 'mat_forged_steel',
      groupId: 'grp_hum_chest',
    },
    {
      id: 'b2',
      x: 1,
      y: 0,
      z: 0,
      w: 1,
      h: 2,
      d: 1,
      color: '#cbd5e1',
      materialId: 'mat_forged_steel',
      groupId: 'grp_hum_chest',
    },
  ]);

  const optimized = optimizeBlockMapLossless(source);
  assert.equal(optimized.size, 1);
  // Original source map must remain completely untouched
  assert.equal(source.size, 2);
  assert.equal(source.get('b1')?.w, 1);
});

test('GLTF and GLB export preserves humanoid node hierarchy, pivots, joint metadata, and connection sockets', async () => {
  const project = createEmptyProject({
    studioMode: 'entity',
    entityType: 'humanoid',
    projectName: 'Cavaleiro Export',
  });
  const entity = project.metadata.entity!;
  const leftForearm = entity.components.find((c) => c.name === 'LeftForearm')!;
  const chest = entity.components.find((c) => c.name === 'Chest')!;

  const blocks = createBlockMapFromList([
    {
      id: 'blk_chest',
      x: -3,
      y: 16,
      z: -1,
      w: 6,
      h: 4,
      d: 3,
      color: '#475569',
      materialId: 'mat_forged_steel',
      groupId: chest.groupId,
    },
    {
      id: 'blk_forearm_l',
      x: 5,
      y: 11,
      z: 0,
      w: 2,
      h: 4,
      d: 2,
      color: '#f59e0b',
      materialId: 'mat_gold',
      groupId: leftForearm.groupId,
    },
  ]);

  const input = {
    projectName: project.projectName,
    blocks,
    materials: createDefaultMaterials(),
    groups: project.metadata.groups,
    components: entity.components,
    anchors: project.metadata.anchors,
    transform: project.transform,
  };

  const built = buildExportSceneGraph(input, createDefaultGltfOptions('game'));
  assert.equal(built.stats.jointCount, 26);
  assert.equal(built.stats.meshCount, 2);
  assert.equal(built.stats.anchorCount, project.metadata.anchors.length);
  built.dispose();

  const gltfOut = await exportSceneToGltfOrGlb(
    input,
    { ...createDefaultGltfOptions('game'), format: 'gltf' },
  );
  const parsed = gltfOut.data as {
    nodes: Array<{ name?: string; extras?: Record<string, unknown> }>;
    meshes: unknown[];
  };
  assert.equal(parsed.meshes.length, 2);
  assert.ok(parsed.nodes.some((n) => n.name === 'Root'));
  assert.ok(parsed.nodes.some((n) => n.name === 'LeftForearm'));
  assert.ok(parsed.nodes.some((n) => n.name?.startsWith('Socket_')));

  const glbOut = await exportSceneToGltfOrGlb(
    input,
    createDefaultGltfOptions('web'),
  );
  assert.ok(glbOut.data instanceof ArrayBuffer);
  assert.ok(glbOut.data.byteLength > 100);
  const header = new DataView(glbOut.data).getUint32(0, true);
  assert.equal(header, 0x46546c67); // 'glTF' magic bytes
});
