import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addColorToPaletteState,
  clearRecentColorsState,
  COLOR_FAMILIES,
  COLOR_STUDIO_STORAGE_KEY,
  createDefaultColorStudioState,
  createFavoriteSetState,
  createPaletteState,
  createStarterPalettes,
  deleteFavoriteSetState,
  deletePaletteState,
  duplicatePaletteState,
  formatHslString,
  formatRgbString,
  getContrastTextColor,
  hexToHsl,
  hexToHsv,
  hexToRgb,
  hslToHex,
  hslToRgb,
  hsvToHex,
  hsvToRgb,
  isColorInFavoriteSet,
  loadColorStudioState,
  MAX_RECENT_COLORS,
  parseHexInput,
  parseHslString,
  parseRgbString,
  recordRecentColor,
  removeColorFromPaletteState,
  renameFavoriteSetState,
  renamePaletteState,
  rgbToHex,
  rgbToHsl,
  rgbToHsv,
  saveColorStudioState,
  toggleFavoriteColorInSet,
  updateColorInPaletteState,
  type ColorFamilyId,
  type KeyValueStorageLike,
} from './colorSystem';
import { createDefaultMaterials, DEFAULT_MATERIAL_ID } from './materials';
import type { VoxelBlock } from '../types/voxel';
import {
  applyFillBlockAllFaces,
  applyFillFacesWithMode,
  applyPaintBlocks,
  applyPaintFaceCells,
  applyPaintFaces,
  createBlockMapFromList,
} from '../voxel/voxelStore';
import { resolveFaceAppearance } from '../voxel/facePaint';
import {
  buildFaceCellTextureBuffers,
  resolveCellAppearance,
} from '../voxel/faceCellPaint';
import {
  buildMfsProject,
  createDefaultLayers,
  createDefaultSpatialUnit,
  exportToMfsJson,
  parseMfsFileWithInfo,
} from '../project/mfsFormat';
import {
  createDefaultGltfOptions,
  exportSceneToGltfOrGlb,
} from '../export/gltfExporter';

function createMemoryStorage(): KeyValueStorageLike {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function makeBlock(overrides: Partial<VoxelBlock> = {}): VoxelBlock {
  return {
    id: 'blk_color_test',
    x: 0,
    y: 0,
    z: 0,
    w: 4,
    h: 4,
    d: 4,
    color: '#6b7280',
    materialId: DEFAULT_MATERIAL_ID,
    ...overrides,
  };
}

describe('Expanded Color & Palette System', () => {
  const materials = createDefaultMaterials();

  it('1. provides a broad library across all 13 required color families with light-to-dark shades', () => {
    const requiredFamilies: ColorFamilyId[] = [
      'vermelhos',
      'laranjas',
      'amarelos',
      'verdes',
      'cianos',
      'azuis',
      'roxos',
      'rosas',
      'marrons',
      'tons_de_pele',
      'cinzas',
      'pretos',
      'brancos',
    ];

    assert.equal(COLOR_FAMILIES.length, 13);
    const ids = COLOR_FAMILIES.map((f) => f.id);
    for (const famId of requiredFamilies) {
      assert.ok(ids.includes(famId), `Missing color family: ${famId}`);
    }

    let totalSwatches = 0;
    for (const family of COLOR_FAMILIES) {
      assert.ok(
        family.swatches.length >= 8,
        `Family ${family.name} should offer at least 8 shades, got ${family.swatches.length}`,
      );
      totalSwatches += family.swatches.length;

      const lightnesses = family.swatches.map((s) => {
        assert.match(s.hex, /^#[0-9a-f]{6}$/);
        return hexToHsl(s.hex).l;
      });
      const maxL = Math.max(...lightnesses);
      const minL = Math.min(...lightnesses);
      assert.ok(
        maxL - minL >= 6,
        `Family ${family.name} should span lighter to darker shades (delta=${maxL - minL})`,
      );
    }

    assert.ok(totalSwatches >= 110, `Expected wide palette (>=110 swatches), got ${totalSwatches}`);
  });

  it('2. supports custom visual color selection across Hue, Saturation, Value, and Lightness', () => {
    // Visual 2D SV field + Hue slider
    const crimson = hsvToHex({ h: 350, s: 82, v: 88 });
    assert.match(crimson, /^#[0-9a-f]{6}$/);
    const roundTripHsv = hexToHsv(crimson);
    assert.ok(Math.abs(roundTripHsv.h - 350) <= 2);
    assert.ok(Math.abs(roundTripHsv.s - 82) <= 2);
    assert.ok(Math.abs(roundTripHsv.v - 88) <= 2);

    // HSL sliders (hue, saturation, lightness)
    const arcaneTeal = hslToHex({ h: 174, s: 72, l: 42 });
    const roundTripHsl = hexToHsl(arcaneTeal);
    assert.ok(Math.abs(roundTripHsl.h - 174) <= 2);
    assert.ok(Math.abs(roundTripHsl.s - 72) <= 2);
    assert.ok(Math.abs(roundTripHsl.l - 42) <= 2);

    // Contrast helper for active color preview readability
    assert.equal(getContrastTextColor('#ffffff'), '#0f172a');
    assert.equal(getContrastTextColor('#111827'), '#f8fafc');
  });

  it('3. parses and bidirectionally converts HEX, RGB, and HSL inputs accurately', () => {
    // HEX parsing (short 3-digit, full 6-digit, without #, invalid)
    assert.equal(parseHexInput('#f0a'), '#ff00aa');
    assert.equal(parseHexInput('3B82F6'), '#3b82f6');
    assert.equal(parseHexInput('  #00ff88  '), '#00ff88');
    assert.equal(parseHexInput('not-a-color'), null);

    // RGB <-> HEX <-> HSL <-> HSV consistency
    const sampleHex = '#3b82f6';
    const rgb = hexToRgb(sampleHex);
    assert.deepEqual(rgb, { r: 59, g: 130, b: 246 });
    assert.equal(rgbToHex(rgb), sampleHex);
    assert.equal(formatRgbString(rgb), 'rgb(59, 130, 246)');

    const parsedRgb = parseRgbString('rgb(59, 130, 246)');
    assert.deepEqual(parsedRgb, { r: 59, g: 130, b: 246 });
    assert.deepEqual(parseRgbString('255, 128, 0'), { r: 255, g: 128, b: 0 });
    assert.equal(parseRgbString('rgb(300, 0, 0)'), null);

    const hsl = rgbToHsl(rgb);
    assert.equal(hsl.h, 217);
    assert.ok(Math.abs(hsl.s - 91) <= 1);
    assert.ok(Math.abs(hsl.l - 60) <= 1);
    assert.equal(formatHslString(hsl), `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`);

    const parsedHsl = parseHslString('hsl(217, 91%, 60%)');
    assert.deepEqual(parsedHsl, { h: 217, s: 91, l: 60 });
    assert.deepEqual(parseHslString('120 50 40'), { h: 120, s: 50, l: 40 });
    assert.equal(parseHslString('hsl(10, 140%, 50%)'), null);

    const rgbFromHsl = hslToRgb(parsedHsl!);
    assert.ok(Math.abs(rgbFromHsl.r - rgb.r) <= 2);
    assert.ok(Math.abs(rgbFromHsl.g - rgb.g) <= 2);
    assert.ok(Math.abs(rgbFromHsl.b - rgb.b) <= 2);

    const hsv = rgbToHsv(rgb);
    const rgbFromHsv = hsvToRgb(hsv);
    assert.ok(Math.abs(rgbFromHsv.r - rgb.r) <= 2);
    assert.ok(Math.abs(rgbFromHsv.g - rgb.g) <= 2);
    assert.ok(Math.abs(rgbFromHsv.b - rgb.b) <= 2);
  });

  it('4. tracks recent colors and manages persistent favorite color sets across sessions', () => {
    const storage = createMemoryStorage();
    let state = createDefaultColorStudioState();

    // Record recent colors with deduplication and MAX_RECENT_COLORS cap
    for (let i = 0; i < MAX_RECENT_COLORS + 5; i++) {
      const hex = rgbToHex({ r: (i * 11) % 256, g: (i * 23) % 256, b: (i * 37) % 256 });
      state = recordRecentColor(state, hex);
    }
    assert.equal(state.recentColors.length, MAX_RECENT_COLORS);

    state = recordRecentColor(state, '#AA11CC');
    assert.equal(state.recentColors[0], '#aa11cc');
    // Re-selecting moves it to front without duplicating
    state = recordRecentColor(state, '#123456');
    state = recordRecentColor(state, '#aa11cc');
    assert.equal(state.recentColors[0], '#aa11cc');
    assert.equal(
      state.recentColors.filter((c) => c === '#aa11cc').length,
      1,
    );

    // Favorite toggle in default set
    assert.equal(isColorInFavoriteSet(state, '#aa11cc'), false);
    state = toggleFavoriteColorInSet(state, '#aa11cc');
    assert.equal(isColorInFavoriteSet(state, '#aa11cc'), true);

    // Organize favorites in multiple sets (create, rename, add colors, delete)
    state = createFavoriteSetState(state, 'Armadura Real', ['#d97706', '#94a3b8']);
    const royalSetId = state.activeFavoriteSetId;
    state = toggleFavoriteColorInSet(state, '#1e3a8a');
    assert.equal(isColorInFavoriteSet(state, '#1e3a8a', royalSetId), true);
    state = renameFavoriteSetState(state, royalSetId, 'Armadura Dourada');
    assert.equal(
      state.favoriteSets.find((s) => s.id === royalSetId)?.name,
      'Armadura Dourada',
    );

    // Persist and reload from storage (simulating new session)
    saveColorStudioState(state, storage);
    assert.ok(storage.getItem(COLOR_STUDIO_STORAGE_KEY));
    const reloaded = loadColorStudioState(storage);
    assert.equal(reloaded.recentColors[0], '#aa11cc');
    assert.equal(reloaded.favoriteSets.length, 2);
    assert.equal(
      reloaded.favoriteSets.find((s) => s.id === royalSetId)?.name,
      'Armadura Dourada',
    );
    assert.equal(isColorInFavoriteSet(reloaded, '#1e3a8a', royalSetId), true);

    // Delete custom set & clear recent colors
    const afterDelete = deleteFavoriteSetState(reloaded, royalSetId);
    assert.equal(afterDelete.favoriteSets.length, 1);
    const afterClear = clearRecentColorsState(afterDelete);
    assert.equal(afterClear.recentColors.length, 0);
  });

  it('5. provides all 8 starter palettes and supports full custom palette CRUD with persistence', () => {
    const starter = createStarterPalettes();
    const expectedNames = [
      'Fantasia Medieval',
      'Florestas',
      'Deserto',
      'Gelo',
      'Magia',
      'Metal e Armaduras',
      'Tons de Pele',
      'Criaturas Fantásticas',
    ];
    assert.equal(starter.length, expectedNames.length);
    for (const name of expectedNames) {
      const found = starter.find((p) => p.name === name);
      assert.ok(found, `Missing starter palette: ${name}`);
      assert.ok(found!.colors.length >= 6, `Starter palette ${name} needs >= 6 colors`);
    }

    const storage = createMemoryStorage();
    let state = createDefaultColorStudioState();

    // Create custom palette
    state = createPaletteState(state, 'Vulcão Sombrio', ['#dc2626', '#1c1917']);
    const customId = state.activePaletteId;
    assert.equal(state.palettes[0].name, 'Vulcão Sombrio');
    assert.deepEqual(state.palettes[0].colors, ['#dc2626', '#1c1917']);

    // Add color
    state = addColorToPaletteState(state, customId, '#f97316');
    assert.deepEqual(
      state.palettes.find((p) => p.id === customId)?.colors,
      ['#dc2626', '#1c1917', '#f97316'],
    );

    // Edit existing color at index 1
    state = updateColorInPaletteState(state, customId, 1, '#44403c');
    assert.deepEqual(
      state.palettes.find((p) => p.id === customId)?.colors,
      ['#dc2626', '#44403c', '#f97316'],
    );

    // Remove color at index 0
    state = removeColorFromPaletteState(state, customId, 0);
    assert.deepEqual(
      state.palettes.find((p) => p.id === customId)?.colors,
      ['#44403c', '#f97316'],
    );

    // Rename palette
    state = renamePaletteState(state, customId, 'Forja Vulcânica');
    assert.equal(
      state.palettes.find((p) => p.id === customId)?.name,
      'Forja Vulcânica',
    );

    // Duplicate palette
    state = duplicatePaletteState(state, customId);
    const dupId = state.activePaletteId;
    assert.notEqual(dupId, customId);
    assert.equal(
      state.palettes.find((p) => p.id === dupId)?.name,
      'Forja Vulcânica (Cópia)',
    );
    assert.deepEqual(
      state.palettes.find((p) => p.id === dupId)?.colors,
      ['#44403c', '#f97316'],
    );

    // Save & reload across sessions (reusable in other projects)
    saveColorStudioState(state, storage);
    const reloaded = loadColorStudioState(storage);
    assert.ok(reloaded.palettes.some((p) => p.id === customId && p.name === 'Forja Vulcânica'));
    assert.ok(reloaded.palettes.some((p) => p.id === dupId && p.name === 'Forja Vulcânica (Cópia)'));

    // Delete duplicated palette
    const afterDelete = deletePaletteState(reloaded, dupId);
    assert.equal(
      afterDelete.palettes.some((p) => p.id === dupId),
      false,
    );
  });

  it('6. captures colors with eyedropper from painted cells, painted faces, and palette swatches', () => {
    const customCellHex = hslToHex({ h: 288, s: 78, l: 56 });
    const customFaceHex = '#15803d';
    const block = makeBlock({ id: 'eye_blk', w: 4, h: 4, d: 4 });
    let map = createBlockMapFromList([block]);

    // Paint face +X uniformly with customFaceHex
    map = applyFillFacesWithMode(
      map,
      [{ blockId: 'eye_blk', face: 'px' }],
      { color: customFaceHex, materialId: 'mat_oak_wood' },
      'replace',
      false,
    ).nextMap;

    // Paint cell (1,2) on face +Z with customCellHex
    map = applyPaintFaceCells(
      map,
      [{ blockId: 'eye_blk', face: 'pz', col: 1, row: 2 }],
      { color: customCellHex, materialId: 'mat_arcane_crystal' },
      4,
      4,
      false,
    ).nextMap;

    const updated = map.get('eye_blk')!;

    // Eyedropper on painted cell
    const sampledCell = resolveCellAppearance(updated, 'pz', 1, 2, materials);
    assert.equal(sampledCell.color, customCellHex);
    assert.equal(sampledCell.materialId, 'mat_arcane_crystal');
    assert.equal(sampledCell.isCellPainted, true);

    // Eyedropper on painted face
    const sampledFace = resolveFaceAppearance(updated, 'px', materials);
    assert.equal(sampledFace.color, customFaceHex);
    assert.equal(sampledFace.materialId, 'mat_oak_wood');

    // Eyedropper from palette swatch records color in recent history
    let colorState = createDefaultColorStudioState();
    const swatchHex = COLOR_FAMILIES[0].swatches[3].hex;
    colorState = recordRecentColor(colorState, swatchHex);
    assert.equal(colorState.recentColors[0], swatchHex);
  });

  it('7. integrates custom and palette colors across single-cell, multi-cell, face fill, all-faces, block, and selection paint modes', () => {
    const b1 = makeBlock({ id: 'b1', x: 0, y: 0, z: 0, w: 4, h: 4, d: 4 });
    const b2 = makeBlock({ id: 'b2', x: 6, y: 0, z: 0, w: 4, h: 4, d: 4 });
    let map = createBlockMapFromList([b1, b2]);

    const cSingleCell = '#e11d48';
    const cMultiCell = '#0284c7';
    const cFaceFill = '#eab308';
    const cAllFaces = '#7c3aed';
    const cBlockPaint = '#059669';
    const cSelectionFace = '#ea580c';

    // Single cell paint
    map = applyPaintFaceCells(
      map,
      [{ blockId: 'b1', face: 'pz', col: 0, row: 0 }],
      { color: cSingleCell, materialId: DEFAULT_MATERIAL_ID },
      4,
      4,
      false,
    ).nextMap;
    assert.equal(
      resolveCellAppearance(map.get('b1')!, 'pz', 0, 0, materials).color,
      cSingleCell,
    );

    // Multi-cell paint
    map = applyPaintFaceCells(
      map,
      [
        { blockId: 'b1', face: 'pz', col: 1, row: 0 },
        { blockId: 'b1', face: 'pz', col: 2, row: 0 },
      ],
      { color: cMultiCell, materialId: DEFAULT_MATERIAL_ID },
      4,
      4,
      false,
    ).nextMap;
    assert.equal(
      resolveCellAppearance(map.get('b1')!, 'pz', 1, 0, materials).color,
      cMultiCell,
    );
    assert.equal(
      resolveCellAppearance(map.get('b1')!, 'pz', 2, 0, materials).color,
      cMultiCell,
    );

    // Face fill preserving painted cells
    map = applyFillFacesWithMode(
      map,
      [{ blockId: 'b1', face: 'pz' }],
      { color: cFaceFill, materialId: DEFAULT_MATERIAL_ID },
      'preserve_painted',
      false,
    ).nextMap;
    assert.equal(
      resolveCellAppearance(map.get('b1')!, 'pz', 0, 0, materials).color,
      cSingleCell,
    );
    assert.equal(
      resolveCellAppearance(map.get('b1')!, 'pz', 3, 3, materials).color,
      cFaceFill,
    );

    // Fill all faces of b2
    map = applyFillBlockAllFaces(
      map,
      ['b2'],
      { color: cAllFaces, materialId: DEFAULT_MATERIAL_ID },
      'replace',
      false,
    ).nextMap;
    assert.equal(resolveFaceAppearance(map.get('b2')!, 'py', materials).color, cAllFaces);
    assert.equal(resolveFaceAppearance(map.get('b2')!, 'nx', materials).color, cAllFaces);

    // Block paint mode on b2
    map = applyPaintBlocks(map, ['b2'], cBlockPaint, 'mat_forged_steel', false).nextMap;
    assert.equal(map.get('b2')!.color, cBlockPaint);

    // Multi-face selection paint across b1 and b2
    map = applyPaintFaces(
      map,
      [
        { blockId: 'b1', face: 'py' },
        { blockId: 'b2', face: 'py' },
      ],
      { color: cSelectionFace, materialId: DEFAULT_MATERIAL_ID },
      false,
    ).nextMap;
    assert.equal(resolveFaceAppearance(map.get('b1')!, 'py', materials).color, cSelectionFace);
    assert.equal(resolveFaceAppearance(map.get('b2')!, 'py', materials).color, cSelectionFace);
  });

  it('8. preserves custom colors in MFS save/reopen without damaging existing face or cell data', () => {
    const customSkin = '#d8a484';
    const customGold = '#e6b422';
    const customRune = '#6366f1';

    let map = createBlockMapFromList([
      makeBlock({ id: 'hero_torso', w: 6, h: 6, d: 4, color: customSkin }),
    ]);

    map = applyFillFacesWithMode(
      map,
      [{ blockId: 'hero_torso', face: 'px' }],
      { color: customGold, materialId: 'mat_burnished_gold' },
      'replace',
      false,
    ).nextMap;

    map = applyPaintFaceCells(
      map,
      [
        { blockId: 'hero_torso', face: 'pz', col: 2, row: 2 },
        { blockId: 'hero_torso', face: 'pz', col: 3, row: 2 },
      ],
      { color: customRune, materialId: 'mat_arcane_crystal' },
      6,
      6,
      false,
    ).nextMap;

    const project = buildMfsProject({
      projectId: 'proj_color_mfs',
      projectName: 'Palette Compatibility Test',
      assetType: 'character_npc',
      voxelUnit: 1,
      spatialUnit: createDefaultSpatialUnit(),
      voxels: map,
      symmetryX: false,
      groups: [],
      layers: createDefaultLayers(),
      materials,
      transform: {
        pivot: { x: 0, y: 0, z: 0 },
      },
      categoryData: {},
      createdAt: new Date().toISOString(),
    });

    const json = exportToMfsJson(project);
    const parsed = parseMfsFileWithInfo(json);
    assert.equal(parsed.project.voxels.length, 1);

    const reopenedBlock = parsed.project.voxels[0];
    const reopenedMaterials = parsed.project.metadata.materials ?? materials;
    assert.equal(reopenedBlock.color, customSkin);
    assert.equal(
      resolveFaceAppearance(reopenedBlock, 'px', reopenedMaterials).color,
      customGold,
    );
    assert.equal(
      resolveCellAppearance(reopenedBlock, 'pz', 2, 2, reopenedMaterials).color,
      customRune,
    );
    assert.equal(
      resolveCellAppearance(reopenedBlock, 'pz', 3, 2, reopenedMaterials).color,
      customRune,
    );
  });

  it('9. preserves custom colors on cell-painted and face-painted blocks during GLB export', async () => {
    const customPaletteHex = '#c026d3';
    const customFaceHex = '#0d9488';

    let map = createBlockMapFromList([
      makeBlock({ id: 'glb_color_blk', w: 4, h: 4, d: 4, color: '#334155' }),
    ]);

    map = applyFillFacesWithMode(
      map,
      [{ blockId: 'glb_color_blk', face: 'py' }],
      { color: customFaceHex, materialId: DEFAULT_MATERIAL_ID },
      'replace',
      false,
    ).nextMap;

    map = applyPaintFaceCells(
      map,
      [{ blockId: 'glb_color_blk', face: 'pz', col: 1, row: 1 }],
      { color: customPaletteHex, materialId: 'mat_arcane_crystal' },
      4,
      4,
      false,
    ).nextMap;

    // Verify RGBA cell texture buffer actually contains the exact RGB of customPaletteHex (#c026d3 = 192,38,211)
    const texBuffers = buildFaceCellTextureBuffers(
      map.get('glb_color_blk')!,
      'pz',
      materials,
      4,
    );
    let foundMagentaPixel = false;
    for (let i = 0; i < texBuffers.albedoRgba.length; i += 4) {
      if (
        texBuffers.albedoRgba[i] === 192 &&
        texBuffers.albedoRgba[i + 1] === 38 &&
        texBuffers.albedoRgba[i + 2] === 211
      ) {
        foundMagentaPixel = true;
        break;
      }
    }
    assert.equal(
      foundMagentaPixel,
      true,
      'Cell texture buffer must encode exact custom color #c026d3',
    );

    const glbResult = await exportSceneToGltfOrGlb(
      {
        projectName: 'CustomColorExport',
        blocks: map,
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
    assert.equal(view.getUint32(0, true), 0x46546c67); // "glTF"
    const jsonChunkLen = view.getUint32(12, true);
    const gltf = JSON.parse(
      new TextDecoder().decode(bytes.subarray(20, 20 + jsonChunkLen)),
    );

    assert.ok(Array.isArray(gltf.images) && gltf.images.length >= 1);
    assert.ok(
      gltf.materials.some(
        (m: { pbrMetallicRoughness?: { baseColorTexture?: unknown } }) =>
          Boolean(m.pbrMetallicRoughness?.baseColorTexture),
      ),
    );
  });
});
