import assert from 'node:assert/strict';
import test from 'node:test';
import { getAiProvidersStatus } from '../server/aiProviders';
import {
  generateVoxelBlueprintFromText,
  sanitizeTextToVoxelRequest,
} from '../server/textToVoxel';
import {
  AiProviderRegistry,
  ServerGeminiProvider,
} from './providerRegistry';
import {
  compileBlueprintToVoxelResult,
  filterAiResultByGroups,
} from './voxelBlueprintCompiler';
import { mergeAiResultIntoScene } from './applyAiResult';
import type { AiClientProvider, AiVoxelBlueprint, TextToVoxelConfig } from './types';
import {
  blocksOverlap,
  createBlockMapFromList,
  isBlockWithinBounds,
} from '../voxel/voxelStore';
import { exportToMfsJson, parseMfsFileWithInfo } from '../project/mfsFormat';
import { createDefaultMaterials } from '../materials/materials';
import {
  createDefaultGltfOptions,
  exportSceneToGltfOrGlb,
} from '../export/gltfExporter';

function createSampleHelmetBlueprint(): AiVoxelBlueprint {
  return {
    projectName: 'Elmo Viking Forjado',
    assetType: 'armor',
    symmetryX: true,
    summary: 'Elmo medieval oco em aço com visor arqueado, crista dourada e chifres curvados.',
    materials: [
      {
        key: 'steel',
        name: 'Aço Forjado',
        baseColor: '#94a3b8',
        roughness: 0.28,
        metalness: 0.86,
        opacity: 1,
        emissive: '#000000',
        emissiveIntensity: 0,
      },
      {
        key: 'gold',
        name: 'Ouro Polido',
        baseColor: '#fde047',
        roughness: 0.22,
        metalness: 0.9,
        opacity: 1,
        emissive: '#000000',
        emissiveIntensity: 0,
      },
      {
        key: 'horn',
        name: 'Marfim Antigo',
        baseColor: '#f1f5f9',
        roughness: 0.65,
        metalness: 0.04,
        opacity: 1,
        emissive: '#000000',
        emissiveIntensity: 0,
      },
    ],
    groups: [
      { id: 'grp_shell', name: 'Casco Principal', role: 'shell' },
      { id: 'grp_trim', name: 'Ornamento Dourado', role: 'trim' },
      { id: 'grp_horns', name: 'Chifres Laterais', role: 'accessory' },
    ],
    parts: [
      {
        id: 'helmet_dome',
        name: 'Cúpula do Elmo',
        type: 'dome',
        groupId: 'grp_shell',
        materialKey: 'steel',
        color: '#94a3b8',
        center: [0, 6, 0],
        radiusX: 5,
        radiusY: 5,
        radiusZ: 5,
        hollow: true,
        wallThickness: 1.5,
      },
      {
        id: 'helmet_visor_wall',
        name: 'Proteção Facial Arqueada',
        type: 'arch',
        groupId: 'grp_shell',
        materialKey: 'steel',
        color: '#64748b',
        min: [-5, 0, -5],
        max: [5, 6, 5],
        archThickness: 2,
        archAxis: 'z',
      },
      {
        id: 'helmet_crest',
        name: 'Crista Dourada',
        type: 'box',
        groupId: 'grp_trim',
        materialKey: 'gold',
        color: '#fde047',
        min: [-1, 10, -5],
        max: [1, 12, 5],
        faceOverrides: {
          py: { color: '#f59e0b', materialKey: 'gold' },
        },
      },
      {
        id: 'helmet_horn_right',
        name: 'Chifre Curvado',
        type: 'curved_horn',
        groupId: 'grp_horns',
        materialKey: 'horn',
        color: '#f1f5f9',
        start: [4, 7, 0],
        control: [8, 8, 1],
        end: [10, 14, 3],
        startRadius: 1.4,
        endRadius: 0.6,
        segments: 12,
        mirrorX: true,
      },
    ],
    anchors: [
      {
        kind: 'socket',
        label: 'Encaixe da Cabeça',
        position: [0, 0, 0],
      },
    ],
  };
}

const SAMPLE_CONFIG: TextToVoxelConfig = {
  prompt: 'Elmo medieval de aço com chifres curvados e crista dourada',
  targetWidth: 22,
  targetHeight: 16,
  targetDepth: 14,
  detailDensity: 'medium',
  spatialUnitCm: 0.8,
  maxBlocks: 350,
  complexity: 'balanced',
  style: 'medieval',
  paletteColors: ['#94a3b8', '#fde047', '#f1f5f9'],
  assetType: 'armor',
};

test('server status and text-to-voxel honestly report unavailable when GEMINI_API_KEY is missing', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const status = getAiProvidersStatus();
    assert.equal(status.activeProviderId, null);
    assert.equal(status.providers.length, 1);
    assert.equal(status.providers[0].configured, false);
    assert.match(status.providers[0].statusMessage, /indisponível/i);

    const res = await generateVoxelBlueprintFromText({
      prompt: 'Elmo medieval com chifres',
      targetWidth: 14,
      targetHeight: 16,
      targetDepth: 14,
    });
    assert.equal(res.status, 503);
    assert.equal(res.body.code, 'SERVICE_UNAVAILABLE');
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});

test('sanitizeTextToVoxelRequest validates prompt bounds and clamps dimensions', () => {
  assert.throws(() => sanitizeTextToVoxelRequest({ prompt: 'ab' }), /caracteres/i);
  const clean = sanitizeTextToVoxelRequest({
    prompt: 'Espada rúnica de cristal',
    targetWidth: 99,
    targetHeight: 2,
    maxBlocks: 5000,
    paletteColors: ['#ff00aa', 'invalid'],
  });
  assert.equal(clean.targetWidth, 32);
  assert.equal(clean.targetHeight, 4);
  assert.equal(clean.maxBlocks, 800);
  assert.equal(clean.spatialUnitCm, 0.8);
  assert.deepEqual(clean.paletteColors, ['#ff00aa', '#94a3b8']);
});

test('compileBlueprintToVoxelResult produces non-overlapping multi-dimension blocks, MFS v1.4.0 round-trip, and GLB export compatibility', async () => {
  const blueprint = createSampleHelmetBlueprint();
  const result = compileBlueprintToVoxelResult({
    taskId: 'task_test_helmet',
    providerId: 'gemini',
    providerName: 'Gemini AI (Servidor)',
    config: SAMPLE_CONFIG,
    blueprint,
  });

  assert.equal(result.validation.valid, true);
  assert.equal(result.validation.outOfBoundsCount, 0);
  assert.equal(result.validation.overlapCount, 0);
  assert.equal(result.validation.mfsRoundTripOk, true);
  assert.ok(result.blocks.length > 10);

  // Verify true multi-dimension block merging happened (not only 1x1x1 cubes)
  assert.ok(
    result.blocks.some((b) => b.w > 1 || b.h > 1 || b.d > 1),
    'Expected greedy merging to produce multi-dimension blocks',
  );

  // Verify mirrorX stamped bilateral horn blocks on both +X and -X
  const hornBlocks = result.blocks.filter((b) => b.groupId === 'grp_horns');
  assert.ok(hornBlocks.some((b) => b.x >= 3));
  assert.ok(hornBlocks.some((b) => b.x + b.w <= -3));

  // Verify every block satisfies workspace bounds and pairwise non-overlap
  for (let i = 0; i < result.blocks.length; i++) {
    assert.equal(isBlockWithinBounds(result.blocks[i]), true);
    for (let j = i + 1; j < result.blocks.length; j++) {
      assert.equal(blocksOverlap(result.blocks[i], result.blocks[j]), false);
    }
  }

  // Verify MFS v1.4.0 serialization round-trip
  const mfsJson = exportToMfsJson(result.project);
  const reparsed = parseMfsFileWithInfo(mfsJson);
  assert.equal(reparsed.project.version, '1.4.0');
  assert.equal(reparsed.project.voxels.length, result.blocks.length);
  assert.equal(reparsed.project.spatialUnit.baseUnitCm, 0.8);

  // Verify GLB export works seamlessly on AI-generated blocks
  const glbRes = await exportSceneToGltfOrGlb(
    {
      projectName: result.project.projectName,
      blocks: createBlockMapFromList(result.blocks),
      materials: result.materials,
      groups: result.groups,
      components: [],
      anchors: result.anchors,
      transform: result.project.transform,
    },
    createDefaultGltfOptions('game'),
  );
  assert.ok(glbRes.stats.meshCount >= 1);
  assert.ok((glbRes.data as ArrayBuffer).byteLength > 100);
});

test('filterAiResultByGroups and mergeAiResultIntoScene preserve existing scene without overlap', () => {
  const result = compileBlueprintToVoxelResult({
    taskId: 'task_test_merge',
    providerId: 'gemini',
    providerName: 'Gemini AI (Servidor)',
    config: SAMPLE_CONFIG,
    blueprint: createSampleHelmetBlueprint(),
  });

  // Selective filter: only horns
  const onlyHorns = filterAiResultByGroups(result, ['grp_horns']);
  assert.ok(onlyHorns.blocks.length > 0);
  assert.ok(onlyHorns.blocks.every((b) => b.groupId === 'grp_horns'));

  // Create an occupied existing scene near origin that overlaps incoming blocks
  const existingMap = createBlockMapFromList([
    {
      id: 'existing_1',
      x: -2,
      y: 0,
      z: -2,
      w: 5,
      h: 6,
      d: 5,
      color: '#f59e0b',
      materialId: 'mat_matte_clay',
      groupId: 'grp_shell',
    },
  ]);

  const merged = mergeAiResultIntoScene({
    existingBlocks: existingMap,
    existingGroups: [
      { id: 'grp_shell', name: 'Original', visible: true, locked: false },
    ],
    existingMaterials: createDefaultMaterials(),
    existingAnchors: [],
    activeLayerId: 'layer_main',
    result,
    selectedGroupIds: ['grp_shell'],
  });

  assert.ok(merged.importedBlockIds.length > 0);
  assert.ok(merged.nextMap.has('existing_1'));
  assert.ok(merged.offsetApplied.x !== 0 || merged.offsetApplied.z !== 0);
  // Ensure no overlapping pairs in merged map
  const all = Array.from(merged.nextMap.values());
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      assert.equal(blocksOverlap(all[i], all[j]), false);
    }
  }
});

test('AiProviderRegistry supports pluggable provider registration and capability lookup', async () => {
  const registry = new AiProviderRegistry([new ServerGeminiProvider()]);
  const customProvider: AiClientProvider = {
    id: 'custom_mesh_service',
    name: 'Provedor Externo Custom',
    capabilities: ['text_to_voxel'],
    async generateBlueprintFromText() {
      return {
        blueprint: createSampleHelmetBlueprint(),
        providerId: 'custom_mesh_service',
        providerName: 'Provedor Externo Custom',
      };
    },
  };
  registry.register(customProvider);

  const resolved = registry.getDefaultForCapability(
    'text_to_voxel',
    'custom_mesh_service',
  );
  assert.equal(resolved?.id, 'custom_mesh_service');
  const out = await resolved!.generateBlueprintFromText(SAMPLE_CONFIG);
  assert.equal(out.providerId, 'custom_mesh_service');
  assert.equal(out.blueprint.projectName, 'Elmo Viking Forjado');
});
