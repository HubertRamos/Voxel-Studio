import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampLeftPanelWidth,
  clampRightPanelWidth,
  createDefaultWorkspacePrefs,
  loadWorkspacePrefs,
  resetWorkspaceLayoutPrefs,
  resolveCategoryForTool,
  saveWorkspacePrefs,
  WORKSPACE_CATEGORIES,
} from './workspacePreferences';
import {
  buildStarterExampleProject,
  STARTER_EXAMPLES,
} from './starterExamples';
import {
  LEARNING_ARTICLES,
  LEARNING_MODULES,
  searchLearningContent,
} from '../tutorial/learningCatalog';
import {
  ALL_INTERACTIVE_TUTORIALS,
  getInteractiveTutorialById,
} from '../tutorial/interactiveTutorials';
import {
  getToolHelp,
  TOOL_HELP_REGISTRY,
} from '../tutorial/toolHelpRegistry';
import {
  applyTutorialActionEvent,
  createInitialTutorialState,
} from '../tutorial/useTutorial';
import type {
  TutorialPersistedState,
  TutorialVerificationSnapshot,
} from '../tutorial/types';
import type { ToolId, VoxelBlock } from '../types/voxel';
import {
  createEmptyProject,
  exportToMfsJson,
  parseMfsFile,
} from '../project/mfsFormat';
import { createBlockMapFromList } from '../voxel/voxelStore';
import {
  createDefaultGltfOptions,
  exportSceneToGltfOrGlb,
} from '../export/gltfExporter';

function createMemoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

function makeSnapshot(
  state: TutorialPersistedState,
  stepId: string,
  overrides: Partial<TutorialVerificationSnapshot> = {},
): TutorialVerificationSnapshot {
  return {
    studioMode: 'asset',
    entityType: null,
    workspaceMode: 'sculpt',
    activeTool: 'build',
    paintMode: 'face',
    buildSize: { w: 1, h: 1, d: 1 },
    selectedIds: [],
    components: [],
    selectedComponentId: null,
    isolatedComponentId: null,
    activeGroupId: null,
    blockMap: new Map(),
    poseRotations: {},
    newProjectModalVisible: false,
    openModalVisible: false,
    exportModalVisible: false,
    hoveredComponentId: null,
    milestones: state.stepMilestones[stepId] ?? {},
    exploredPartIds: state.exploredPartIdsByStep[stepId] ?? [],
    ...overrides,
  };
}

const DEFAULT_CTX = {
  studioMode: 'asset' as const,
  entityType: null,
  workspaceMode: 'sculpt' as const,
  chestVisible: true,
};

// 1. Navegação entre as 5 categorias e mapeamento completo das ferramentas
test('1. Workspace exposes all 5 workflow categories and maps every ToolId cleanly', () => {
  assert.equal(WORKSPACE_CATEGORIES.length, 5);
  assert.deepEqual(
    WORKSPACE_CATEGORIES.map((c) => c.id),
    ['modeling', 'paint', 'anatomy', 'scene', 'files'],
  );

  const allTools: ToolId[] = [
    'build',
    'select',
    'erase',
    'paint',
    'eyedropper',
    'move',
    'resize',
    'subdivide',
    'merge',
    'duplicate',
    'mirror',
    'random_brush',
  ];

  for (const tool of allTools) {
    const cat = resolveCategoryForTool(tool);
    if (tool === 'paint' || tool === 'eyedropper') {
      assert.equal(cat, 'paint', `Tool ${tool} must map to paint`);
    } else {
      assert.equal(cat, 'modeling', `Tool ${tool} must map to modeling`);
    }
  }
});

// 2 & 3. Abertura/fechamento, redimensionamento, inversão e persistência de preferências da UI
test('2-3. Panel open/close, clamping widths, swapping, reset and session persistence work reliably', () => {
  const storage = createMemoryStorage();
  const defaults = loadWorkspacePrefs(storage);
  assert.equal(defaults.leftPanelOpen, true);
  assert.equal(defaults.rightPanelOpen, true);
  assert.equal(defaults.experienceMode, 'beginner');
  assert.equal(defaults.swapSidePanels, false);

  // Clamp bounds
  assert.equal(clampLeftPanelWidth(100), 256);
  assert.equal(clampLeftPanelWidth(900), 420);
  assert.equal(clampLeftPanelWidth(330), 330);
  assert.equal(clampRightPanelWidth(120), 264);
  assert.equal(clampRightPanelWidth(900), 440);
  assert.equal(clampRightPanelWidth(360), 360);

  // Save customized workspace preferences
  const customized = {
    ...defaults,
    activeCategory: 'paint' as const,
    leftPanelOpen: false,
    rightPanelOpen: false,
    leftPanelWidth: 380,
    rightPanelWidth: 390,
    swapSidePanels: true,
    experienceMode: 'advanced' as const,
    hasCompletedOnboarding: true,
  };
  saveWorkspacePrefs(customized, storage);

  // Reload in a new session
  const reloaded = loadWorkspacePrefs(storage);
  assert.equal(reloaded.activeCategory, 'paint');
  assert.equal(reloaded.leftPanelOpen, false);
  assert.equal(reloaded.rightPanelOpen, false);
  assert.equal(reloaded.leftPanelWidth, 380);
  assert.equal(reloaded.rightPanelWidth, 390);
  assert.equal(reloaded.swapSidePanels, true);
  assert.equal(reloaded.experienceMode, 'advanced');
  assert.equal(reloaded.hasCompletedOnboarding, true);

  // Reset layout restores default panel geometry while preserving onboarding & experienceMode
  const afterReset = resetWorkspaceLayoutPrefs(reloaded);
  const fresh = createDefaultWorkspacePrefs();
  assert.equal(afterReset.leftPanelOpen, fresh.leftPanelOpen);
  assert.equal(afterReset.rightPanelOpen, fresh.rightPanelOpen);
  assert.equal(afterReset.leftPanelWidth, fresh.leftPanelWidth);
  assert.equal(afterReset.rightPanelWidth, fresh.rightPanelWidth);
  assert.equal(afterReset.swapSidePanels, false);
  assert.equal(afterReset.hasCompletedOnboarding, true);
  assert.equal(afterReset.experienceMode, 'advanced');
});

// 4. Inventário de ajuda contextual sem referências quebradas
test('4. Tool help registry covers all tools & key technical terms with valid tutorial/article links', () => {
  const requiredKeys = [
    'build',
    'select',
    'gizmo_translate',
    'gizmo_rotate',
    'gizmo_scale',
    'erase',
    'move',
    'resize',
    'subdivide',
    'merge',
    'duplicate',
    'mirror',
    'random_brush',
    'paint',
    'eyedropper',
    'cell_paint',
    'pbr_material',
    'pivot',
    'skeleton',
    'mfs_format',
    'glb_export',
  ];

  const validTutorialIds = new Set(ALL_INTERACTIVE_TUTORIALS.map((t) => t.id));
  const validArticleIds = new Set(LEARNING_ARTICLES.map((a) => a.id));

  for (const key of requiredKeys) {
    const help = getToolHelp(key);
    assert.ok(help, `Missing contextual help for ${key}`);
    assert.ok(help.whatItDoes.length > 10);
    assert.ok(help.whenToUse.length > 10);
    assert.ok(help.howToUse.length > 10);
    assert.ok(help.practicalExample.length > 10);
    if (help.relatedTutorialId) {
      assert.ok(
        validTutorialIds.has(help.relatedTutorialId),
        `Broken relatedTutorialId "${help.relatedTutorialId}" in help "${key}"`,
      );
    }
    if (help.relatedArticleId) {
      assert.ok(
        validArticleIds.has(help.relatedArticleId),
        `Broken relatedArticleId "${help.relatedArticleId}" in help "${key}"`,
      );
    }
  }
  assert.ok(Object.keys(TOOL_HELP_REGISTRY).length >= 20);
});

// 5. Central de Aprendizagem: 6 módulos estruturados + artigos + 8 tutoriais interativos
test('5. Learning Center contains all 6 modules, real articles per module, and all 8 interactive tutorials', () => {
  assert.equal(LEARNING_MODULES.length, 6);
  for (const mod of LEARNING_MODULES) {
    const articles = LEARNING_ARTICLES.filter((a) => a.moduleId === mod.id);
    assert.ok(
      articles.length >= 4,
      `Module ${mod.id} should have at least 4 articles (found ${articles.length})`,
    );
  }

  assert.equal(ALL_INTERACTIVE_TUTORIALS.length, 8);
  const expectedIds = [
    'tut_first_block',
    'tut_modify_dimensions',
    'tut_paint_face',
    'tut_paint_cells',
    'tut_basic_character',
    'tut_use_skeleton',
    'tut_export_model',
    'humanoid_first_character',
  ];
  for (const id of expectedIds) {
    const tut = getInteractiveTutorialById(id);
    assert.ok(tut, `Missing interactive tutorial ${id}`);
    assert.ok(tut.steps.length >= 2, `Tutorial ${id} must have >= 2 real steps`);
  }
});

// 6. Busca da Central de Aprendizagem para todas as 5 perguntas obrigatórias
test('6. Learning Center search resolves all 5 essential beginner queries accurately', () => {
  const q1 = searchLearningContent('Como pintar um bloco?');
  assert.ok(q1.articles.length > 0 && q1.tutorials.length > 0);
  assert.ok(
    q1.tutorials.some((t) => t.id === 'tut_paint_face' || t.id === 'tut_paint_cells'),
    'Query "Como pintar um bloco?" must surface painting tutorials',
  );

  const q2 = searchLearningContent('Como mudar o tamanho?');
  assert.ok(
    q2.tutorials.some((t) => t.id === 'tut_modify_dimensions'),
    'Query "Como mudar o tamanho?" must surface dimension tutorial',
  );
  assert.ok(
    q2.articles.some((a) => a.moduleId === 'mod_2_modelagem'),
    'Query "Como mudar o tamanho?" must surface modeling dimensions article',
  );

  const q3 = searchLearningContent('Como criar um personagem?');
  assert.ok(
    q3.tutorials.some(
      (t) => t.id === 'tut_basic_character' || t.id === 'humanoid_first_character',
    ),
    'Query "Como criar um personagem?" must surface character tutorials',
  );

  const q4 = searchLearningContent('Como exportar?');
  assert.ok(
    q4.tutorials.some((t) => t.id === 'tut_export_model'),
    'Query "Como exportar?" must surface export tutorial',
  );
  assert.ok(
    q4.articles.some((a) => a.moduleId === 'mod_6_importacao_exportacao'),
    'Query "Como exportar?" must surface export articles',
  );

  const q5 = searchLearningContent('Como salvar?');
  assert.ok(
    q5.articles.some((a) => a.moduleId === 'mod_6_importacao_exportacao'),
    'Query "Como salvar?" must surface saving & MFS articles',
  );
});

// 7. Execução real orientada a eventos de TODOS os 7 novos tutoriais interativos
test('7. All 7 new interactive tutorials validate real editor states and events (no simulation)', () => {
  // 7a. Criar o primeiro bloco (3 steps)
  {
    const tut = getInteractiveTutorialById('tut_first_block')!;
    let state: TutorialPersistedState = {
      ...createInitialTutorialState(),
      activeTutorialId: tut.id,
      isRunning: true,
      currentStepIndex: 0,
    };
    assert.equal(
      tut.steps[0].evaluate(makeSnapshot(state, tut.steps[0].id, { activeTool: 'select' }))
        .completed,
      false,
    );
    assert.equal(
      tut.steps[0].evaluate(makeSnapshot(state, tut.steps[0].id, { activeTool: 'build' }))
        .completed,
      true,
    );

    state = { ...state, currentStepIndex: 1 };
    assert.equal(
      tut.steps[1].evaluate(makeSnapshot(state, tut.steps[1].id)).completed,
      false,
    );
    state = applyTutorialActionEvent(state, { type: 'built_voxel' }, DEFAULT_CTX);
    assert.equal(
      tut.steps[1].evaluate(makeSnapshot(state, tut.steps[1].id)).completed,
      true,
    );

    state = { ...state, currentStepIndex: 2 };
    assert.equal(
      tut.steps[2].evaluate(makeSnapshot(state, tut.steps[2].id)).completed,
      false,
    );
    state = applyTutorialActionEvent(state, { type: 'framed_or_camera' }, DEFAULT_CTX);
    assert.equal(
      tut.steps[2].evaluate(makeSnapshot(state, tut.steps[2].id)).completed,
      true,
    );
  }

  // 7b. Modificar dimensões (2 steps)
  {
    const tut = getInteractiveTutorialById('tut_modify_dimensions')!;
    let state: TutorialPersistedState = {
      ...createInitialTutorialState(),
      activeTutorialId: tut.id,
      isRunning: true,
      currentStepIndex: 0,
    };
    assert.equal(
      tut.steps[0].evaluate(
        makeSnapshot(state, tut.steps[0].id, { buildSize: { w: 1, h: 1, d: 1 } }),
      ).completed,
      false,
    );
    assert.equal(
      tut.steps[0].evaluate(
        makeSnapshot(state, tut.steps[0].id, { buildSize: { w: 2, h: 2, d: 2 } }),
      ).completed,
      true,
    );

    state = { ...state, currentStepIndex: 1 };
    assert.equal(
      tut.steps[1].evaluate(makeSnapshot(state, tut.steps[1].id)).completed,
      false,
    );
    const blockMap = new Map<string, VoxelBlock>([
      [
        'b1',
        {
          id: 'b1',
          x: 0,
          y: 0,
          z: 0,
          w: 2,
          h: 2,
          d: 2,
          color: '#cccccc',
          materialId: 'mat_stone',
        },
      ],
    ]);
    assert.equal(
      tut.steps[1].evaluate(makeSnapshot(state, tut.steps[1].id, { blockMap })).completed,
      true,
    );
  }

  // 7c. Pintar uma face (2 steps)
  {
    const tut = getInteractiveTutorialById('tut_paint_face')!;
    let state: TutorialPersistedState = {
      ...createInitialTutorialState(),
      activeTutorialId: tut.id,
      isRunning: true,
      currentStepIndex: 0,
    };
    assert.equal(
      tut.steps[0].evaluate(makeSnapshot(state, tut.steps[0].id, { activeTool: 'build' }))
        .completed,
      false,
    );
    assert.equal(
      tut.steps[0].evaluate(
        makeSnapshot(state, tut.steps[0].id, { activeTool: 'paint', paintMode: 'face' }),
      ).completed,
      true,
    );

    state = { ...state, currentStepIndex: 1 };
    assert.equal(
      tut.steps[1].evaluate(makeSnapshot(state, tut.steps[1].id)).completed,
      false,
    );
    state = applyTutorialActionEvent(state, { type: 'painted_face' }, DEFAULT_CTX);
    assert.equal(
      tut.steps[1].evaluate(makeSnapshot(state, tut.steps[1].id)).completed,
      true,
    );
  }

  // 7d. Pintar células individuais (2 steps)
  {
    const tut = getInteractiveTutorialById('tut_paint_cells')!;
    let state: TutorialPersistedState = {
      ...createInitialTutorialState(),
      activeTutorialId: tut.id,
      isRunning: true,
      currentStepIndex: 0,
    };
    assert.equal(
      tut.steps[0].evaluate(
        makeSnapshot(state, tut.steps[0].id, { activeTool: 'paint', paintMode: 'face' }),
      ).completed,
      false,
    );
    assert.equal(
      tut.steps[0].evaluate(
        makeSnapshot(state, tut.steps[0].id, { activeTool: 'paint', paintMode: 'cell' }),
      ).completed,
      true,
    );

    state = { ...state, currentStepIndex: 1 };
    assert.equal(
      tut.steps[1].evaluate(makeSnapshot(state, tut.steps[1].id)).completed,
      false,
    );
    state = applyTutorialActionEvent(state, { type: 'painted_cell' }, DEFAULT_CTX);
    assert.equal(
      tut.steps[1].evaluate(makeSnapshot(state, tut.steps[1].id)).completed,
      true,
    );
  }

  // 7e. Criar um personagem básico (3 steps)
  {
    const tut = getInteractiveTutorialById('tut_basic_character')!;
    const humanoid = createEmptyProject({
      projectName: 'Herói Teste',
      studioMode: 'entity',
      entityType: 'humanoid',
      assetType: 'character',
    });
    const components = humanoid.metadata.entity?.components ?? [];
    const headComp = components.find((c) => c.id === 'hum_head') ?? components[0];
    const headGroupId = headComp?.groupId;

    const blockMap = new Map<string, VoxelBlock>([
      [
        'h1',
        {
          id: 'h1',
          x: 0,
          y: 16,
          z: 0,
          w: 2,
          h: 2,
          d: 2,
          color: '#e6c2a0',
          materialId: 'mat_clay',
          groupId: headGroupId,
        },
      ],
      [
        'h2',
        {
          id: 'h2',
          x: 2,
          y: 16,
          z: 0,
          w: 2,
          h: 2,
          d: 2,
          color: '#e6c2a0',
          materialId: 'mat_clay',
          groupId: headGroupId,
        },
      ],
    ]);

    let state: TutorialPersistedState = {
      ...createInitialTutorialState(),
      activeTutorialId: tut.id,
      isRunning: true,
      currentStepIndex: 0,
    };

    const humSnap = (stepIndex: number, blocks = blockMap) =>
      makeSnapshot(state, tut.steps[stepIndex].id, {
        studioMode: 'entity',
        entityType: 'humanoid',
        components,
        selectedComponentId: headComp?.id ?? null,
        blockMap: blocks,
      });

    assert.equal(tut.steps[0].evaluate(humSnap(0)).completed, true);
    state = { ...state, currentStepIndex: 1 };
    assert.equal(tut.steps[1].evaluate(humSnap(1)).completed, true);
    state = { ...state, currentStepIndex: 2 };
    // Empty scene must block completion
    assert.equal(tut.steps[2].evaluate(humSnap(2, new Map())).completed, false);
    // 2+ blocks bound to an anatomical part complete it
    assert.equal(tut.steps[2].evaluate(humSnap(2, blockMap)).completed, true);
  }

  // 7f. Utilizar o esqueleto (2 steps)
  {
    const tut = getInteractiveTutorialById('tut_use_skeleton')!;
    const humanoid = createEmptyProject({
      projectName: 'Rig Teste',
      studioMode: 'entity',
      entityType: 'humanoid',
      assetType: 'character',
    });
    const components = humanoid.metadata.entity?.components ?? [];
    let state: TutorialPersistedState = {
      ...createInitialTutorialState(),
      activeTutorialId: tut.id,
      isRunning: true,
      currentStepIndex: 0,
    };
    const humCtx = {
      studioMode: 'entity' as const,
      entityType: 'humanoid' as const,
      workspaceMode: 'rig_test' as const,
      chestVisible: true,
    };

    // Step 1: must be in rig_test mode
    assert.equal(
      tut.steps[0].evaluate(
        makeSnapshot(state, tut.steps[0].id, {
          studioMode: 'entity',
          entityType: 'humanoid',
          workspaceMode: 'sculpt',
          components,
        }),
      ).completed,
      false,
    );
    assert.equal(
      tut.steps[0].evaluate(
        makeSnapshot(state, tut.steps[0].id, {
          studioMode: 'entity',
          entityType: 'humanoid',
          workspaceMode: 'rig_test',
          components,
        }),
      ).completed,
      true,
    );

    // Step 2: move joint and reset pose
    state = { ...state, currentStepIndex: 1 };
    assert.equal(
      tut.steps[1].evaluate(
        makeSnapshot(state, tut.steps[1].id, {
          studioMode: 'entity',
          entityType: 'humanoid',
          workspaceMode: 'rig_test',
          components,
        }),
      ).completed,
      false,
    );
    state = applyTutorialActionEvent(
      state,
      { type: 'moved_joint', componentId: 'hum_right_upper_arm' },
      humCtx,
    );
    state = applyTutorialActionEvent(state, { type: 'reset_pose' }, humCtx);
    assert.equal(
      tut.steps[1].evaluate(
        makeSnapshot(state, tut.steps[1].id, {
          studioMode: 'entity',
          entityType: 'humanoid',
          workspaceMode: 'rig_test',
          components,
        }),
      ).completed,
      true,
    );
  }

  // 7g. Exportar um modelo (2 steps)
  {
    const tut = getInteractiveTutorialById('tut_export_model')!;
    let state: TutorialPersistedState = {
      ...createInitialTutorialState(),
      activeTutorialId: tut.id,
      isRunning: true,
      currentStepIndex: 0,
    };
    assert.equal(
      tut.steps[0].evaluate(makeSnapshot(state, tut.steps[0].id)).completed,
      false,
    );
    state = applyTutorialActionEvent(state, { type: 'saved_local' }, DEFAULT_CTX);
    assert.equal(
      tut.steps[0].evaluate(makeSnapshot(state, tut.steps[0].id)).completed,
      true,
    );

    state = { ...state, currentStepIndex: 1 };
    assert.equal(
      tut.steps[1].evaluate(makeSnapshot(state, tut.steps[1].id)).completed,
      false,
    );
    state = applyTutorialActionEvent(state, { type: 'exported_glb' }, DEFAULT_CTX);
    assert.equal(
      tut.steps[1].evaluate(makeSnapshot(state, tut.steps[1].id)).completed,
      true,
    );
  }
});

// 8. Exemplos prontos: criação, compatibilidade .mfs e preservação em exportação GLB
test('8. Starter examples serialize to .mfs, re-open cleanly, and export to valid GLB', async () => {
  assert.equal(STARTER_EXAMPLES.length, 3);

  for (const meta of STARTER_EXAMPLES) {
    const project = buildStarterExampleProject(meta.id);
    if (meta.id !== 'example_humanoid') {
      assert.ok(project.voxels.length > 0, `Example ${meta.id} must have real voxel blocks`);
    }

    // Roundtrip .mfs serialization
    const serialized = exportToMfsJson(project);
    const parsed = parseMfsFile(serialized);
    assert.equal(parsed.projectName, project.projectName);
    assert.equal(parsed.voxels.length, project.voxels.length);

    if (meta.id === 'example_sword') {
      const blade = parsed.voxels.find((b) => b.id === 'sw_blade_main');
      assert.ok(blade?.faces?.pz?.cellGrid, 'Sword blade must preserve cell-painted runes in .mfs');
      assert.equal(blade?.faces?.pz?.cellGrid?.cols, 4);
      assert.equal(blade?.faces?.pz?.cellGrid?.rows, 8);
    }

    if (meta.id === 'example_humanoid') {
      assert.equal(parsed.metadata.entity?.studioMode, 'entity');
      assert.ok((parsed.metadata.entity?.components.length ?? 0) >= 10);
      continue;
    }

    // Real GLB export check on geometric starter examples
    const blockMap = createBlockMapFromList(parsed.voxels);
    const glb = await exportSceneToGltfOrGlb(
      {
        projectName: parsed.projectName,
        blocks: blockMap,
        materials: parsed.metadata.materials,
        groups: parsed.metadata.groups ?? [],
        components: parsed.metadata.entity?.components ?? [],
        anchors: parsed.metadata.anchors ?? [],
        transform: parsed.transform,
      },
      createDefaultGltfOptions('game'),
    );

    assert.ok(glb.data instanceof ArrayBuffer);
    assert.ok((glb.data as ArrayBuffer).byteLength > 200);
    assert.ok(glb.stats.meshCount >= 1);
  }
});
