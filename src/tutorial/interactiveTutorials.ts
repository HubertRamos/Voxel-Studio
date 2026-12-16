import { hasPaintedCellsOnFace } from '../voxel/faceCellPaint';
import { countPopulatedParts, HUMANOID_TUTORIAL } from './humanoidTutorial';
import type { TutorialDefinition, TutorialVerificationSnapshot } from './types';

function hasAnyFaceOverride(snap: TutorialVerificationSnapshot): boolean {
  for (const block of snap.blockMap.values()) {
    if (block.faces && Object.keys(block.faces).length > 0) return true;
  }
  return false;
}

function hasAnyCellPaint(snap: TutorialVerificationSnapshot): boolean {
  for (const block of snap.blockMap.values()) {
    if (!block.faces) continue;
    for (const face of Object.values(block.faces)) {
      if (face && hasPaintedCellsOnFace(face)) return true;
    }
  }
  return false;
}

function hasNonUnitBlock(snap: TutorialVerificationSnapshot): boolean {
  for (const block of snap.blockMap.values()) {
    if (block.w !== 1 || block.h !== 1 || block.d !== 1) return true;
  }
  return false;
}

export const TUT_FIRST_BLOCK: TutorialDefinition = {
  id: 'tut_first_block',
  title: 'Criar o primeiro bloco',
  subtitle:
    'Aprenda na prática a ativar a ferramenta Construir, posicionar seu primeiro bloco na viewport 3D e selecioná-lo para inspeção.',
  category: 'Primeiros Passos',
  moduleId: 'mod_1_primeiros_passos',
  estimatedMinutes: 3,
  beginnerFriendly: true,
  steps: [
    {
      id: 'fb_step_activate_build',
      number: 1,
      title: 'Ativar a ferramenta Construir',
      shortTitle: 'Ativar Construir',
      explanation:
        'A ferramenta Construir (tecla B) permite adicionar blocos sólidos diretamente sobre a grade ou encaixados em outros blocos.',
      instruction:
        'Na categoria Modelagem à esquerda, clique em "Construir" (ou pressione a tecla B).',
      tip: 'Sempre que quiser voltar a adicionar blocos, basta pressionar B.',
      illustrationId: 'build_voxels',
      uiTargetHint: 'Categoria Modelagem → Construir (B)',
      evaluate: (snap) => {
        const active = snap.activeTool === 'build';
        return {
          completed: active,
          subChecks: [
            { id: 'tool_build', label: 'Ferramenta Construir (B) ativa', done: active },
          ],
          missingHint: active ? null : 'Selecione a ferramenta "Construir" (atalho B).',
          highlightTarget: active
            ? null
            : {
                selector: '[data-testid="tool-btn-build"]',
                label: 'Clique em Construir (B)',
                placement: 'right',
              },
          skeletonHighlightId: null,
          suggestedCategory: 'modeling',
        };
      },
    },
    {
      id: 'fb_step_place_block',
      number: 2,
      title: 'Colocar o primeiro bloco na viewport 3D',
      shortTitle: 'Colocar bloco',
      explanation:
        'Ao mover o mouse sobre o piso quadriculado, o Studio mostra uma prévia exata de onde o novo bloco será encaixado.',
      instruction:
        'Clique em qualquer ponto da grade na viewport 3D para criar pelo menos 1 bloco.',
      tip: 'Arraste com o botão direito do mouse para girar a câmera e observar seu bloco de todos os ângulos.',
      illustrationId: 'build_voxels',
      uiTargetHint: 'Viewport 3D central → clique sobre a grade',
      evaluate: (snap) => {
        const built = snap.blockMap.size >= 1 || Boolean(snap.milestones.builtVoxel);
        return {
          completed: built,
          subChecks: [
            {
              id: 'has_block',
              label: `Pelo menos 1 bloco criado na cena (${snap.blockMap.size}/1)`,
              done: built,
            },
          ],
          missingHint: built
            ? null
            : 'Clique na grade da viewport 3D com a ferramenta Construir ativa.',
          highlightTarget: built
            ? null
            : {
                selector: '[data-testid="voxel-viewport-container"]',
                label: 'Clique na grade para posicionar seu primeiro bloco',
                placement: 'top',
              },
          skeletonHighlightId: null,
          suggestedCategory: 'modeling',
        };
      },
    },
    {
      id: 'fb_step_select_and_frame',
      number: 3,
      title: 'Selecionar e inspecionar o bloco',
      shortTitle: 'Selecionar bloco',
      explanation:
        'Com a ferramenta Selecionar (S), você escolhe qualquer bloco para mover, girar, escalar ou ajustar suas medidas no Inspetor à direita.',
      instruction:
        'Ative "Selecionar (S)" e clique sobre o bloco criado (ou enquadre a câmera em F).',
      tip: 'No Inspetor à direita você vê as coordenadas X, Y, Z e o tamanho real em centímetros.',
      illustrationId: 'part_selection',
      uiTargetHint: 'Modelagem → Selecionar (S) → clique no bloco',
      evaluate: (snap) => {
        const hasSelection = (snap.selectedIds?.length ?? 0) >= 1;
        const toolSelect = snap.activeTool === 'select';
        const done = (toolSelect && hasSelection) || Boolean(snap.milestones.framedOrCamera);
        return {
          completed: done,
          subChecks: [
            { id: 'select_tool', label: 'Ferramenta Selecionar (S) ativa', done: toolSelect },
            { id: 'selected_blk', label: 'Bloco selecionado na viewport', done: hasSelection },
          ],
          missingHint: done
            ? null
            : !toolSelect
              ? 'Ative a ferramenta Selecionar (S).'
              : 'Clique sobre o bloco na viewport 3D para selecioná-lo.',
          highlightTarget: !toolSelect
            ? {
                selector: '[data-testid="tool-btn-select"]',
                label: 'Ative Selecionar (S)',
                placement: 'right',
              }
            : null,
          skeletonHighlightId: null,
          suggestedCategory: 'modeling',
          suggestedInspectorTab: 'selection',
        };
      },
    },
  ],
};

export const TUT_MODIFY_DIMENSIONS: TutorialDefinition = {
  id: 'tut_modify_dimensions',
  title: 'Modificar dimensões',
  subtitle:
    'Descubra como combinar cubos e blocos retangulares (L×A×P) e ajustar tamanhos diretamente na cena.',
  category: 'Fundamentos da Modelagem',
  moduleId: 'mod_2_modelagem',
  estimatedMinutes: 3,
  beginnerFriendly: true,
  steps: [
    {
      id: 'dim_step_choose_size',
      number: 1,
      title: 'Escolher uma dimensão retangular (L × A × P)',
      shortTitle: 'Definir dimensão',
      explanation:
        'Um bloco não precisa ser 1×1×1. Você pode configurar Largura, Altura e Profundidade antes de construir — como 2×2×2, 1×2×4 ou 2×4×8.',
      instruction:
        'Na categoria Modelagem (com Construir ativo), clique em um preset diferente de 1×1×1 (ex.: 2×2×2 ou 1×2×4) ou ajuste os campos L, A, P.',
      tip: 'Cada unidade (1 u) equivale a 0,8 cm reais no Studio.',
      illustrationId: 'voxel_vs_block',
      uiTargetHint: 'Modelagem → Dimensão do Bloco (L × A × P)',
      evaluate: (snap) => {
        const b = snap.buildSize;
        const changedSize =
          Boolean(snap.milestones.changedBuildSize) ||
          Boolean(b && (b.w !== 1 || b.h !== 1 || b.d !== 1));
        return {
          completed: changedSize,
          subChecks: [
            {
              id: 'size_changed',
              label: 'Dimensão de construção alterada para um tamanho maior que 1×1×1',
              done: changedSize,
            },
          ],
          missingHint: changedSize
            ? null
            : 'Selecione um preset como 2×2×2 ou altere L, A ou P no painel esquerdo.',
          highlightTarget: changedSize
            ? null
            : {
                selector: '[data-testid="size-preset-2×2×2"]',
                label: 'Clique em 2×2×2 ou escolha outra dimensão',
                placement: 'right',
              },
          skeletonHighlightId: null,
          suggestedCategory: 'modeling',
        };
      },
    },
    {
      id: 'dim_step_place_or_resize',
      number: 2,
      title: 'Construir ou redimensionar um bloco retangular',
      shortTitle: 'Aplicar dimensão',
      explanation:
        'Agora aplique essa dimensão na cena clicando na viewport com Construir, ou use a ferramenta Redimensionar Face (T) para esticar um bloco já existente.',
      instruction:
        'Crie um bloco com a nova dimensão na viewport 3D ou redimensione uma face existente.',
      tip: 'A ferramenta Redimensionar (T) expande +1u ao clicar na face e reduz -1u com Shift+Clique.',
      illustrationId: 'voxel_vs_block',
      uiTargetHint: 'Viewport 3D → clique para construir ou use Redimensionar (T)',
      evaluate: (snap) => {
        const done = hasNonUnitBlock(snap) || Boolean(snap.milestones.resizedBlock);
        return {
          completed: done,
          subChecks: [
            {
              id: 'non_unit_block',
              label: 'Cena contém bloco com dimensão personalizada (não 1×1×1)',
              done,
            },
          ],
          missingHint: done
            ? null
            : 'Clique na viewport para criar o bloco com a dimensão escolhida ou use Redimensionar (T).',
          highlightTarget: done
            ? null
            : {
                selector: '[data-testid="voxel-viewport-container"]',
                label: 'Clique na viewport para colocar seu bloco dimensionado',
                placement: 'top',
              },
          skeletonHighlightId: null,
          suggestedCategory: 'modeling',
        };
      },
    },
  ],
};

export const TUT_PAINT_FACE: TutorialDefinition = {
  id: 'tut_paint_face',
  title: 'Pintar uma face',
  subtitle:
    'Aprenda a escolher uma cor na nova biblioteca de famílias e pintar individualmente a face de um bloco.',
  category: 'Pintura e Materiais',
  moduleId: 'mod_3_pintura_materiais',
  estimatedMinutes: 3,
  beginnerFriendly: true,
  steps: [
    {
      id: 'pf_step_open_paint',
      number: 1,
      title: 'Ativar a ferramenta Pintar no modo Face',
      shortTitle: 'Ativar Pintar (Face)',
      explanation:
        'No modo Face, cada um dos 6 lados do bloco pode receber uma cor e um material PBR próprios sem afetar os outros lados.',
      instruction:
        'Abra a categoria Pintura e Materiais (ou pressione P) e deixe o modo "Face" selecionado.',
      tip: 'Se a cena ainda estiver vazia, crie um bloco antes com B.',
      illustrationId: 'paint_materials',
      uiTargetHint: 'Pintura e Materiais → Pintar (P) → modo Face',
      evaluate: (snap) => {
        const isPaint = snap.activeTool === 'paint';
        const isFace = !snap.paintMode || snap.paintMode === 'face';
        return {
          completed: isPaint && isFace,
          subChecks: [
            { id: 'tool_paint', label: 'Ferramenta Pintar (P) ativa', done: isPaint },
            { id: 'mode_face', label: 'Modo de pintura "Face" selecionado', done: isFace },
          ],
          missingHint: !isPaint
            ? 'Clique na ferramenta Pintar (P).'
            : !isFace
              ? 'Selecione o modo "Face" no painel de Pintura.'
              : null,
          highlightTarget: !isPaint
            ? {
                selector: '[data-testid="tool-btn-paint"]',
                label: 'Ative a ferramenta Pintar (P)',
                placement: 'right',
              }
            : !isFace
              ? {
                  selector: '[data-testid="paint-mode-face"]',
                  label: 'Selecione o modo Face',
                  placement: 'right',
                }
              : null,
          skeletonHighlightId: null,
          suggestedCategory: 'paint',
        };
      },
    },
    {
      id: 'pf_step_pick_and_paint',
      number: 2,
      title: 'Escolher uma cor e pintar uma face do bloco',
      shortTitle: 'Pintar face',
      explanation:
        'Escolha qualquer cor nas 13 famílias da paleta, no seletor personalizado ou nas suas paletas e clique sobre a face desejada na viewport 3D.',
      instruction:
        'Clique em uma cor na paleta e depois clique em uma face de qualquer bloco na viewport 3D.',
      tip: 'Use o Conta-gotas (I) sempre que quiser capturar uma cor já usada no modelo.',
      illustrationId: 'paint_materials',
      uiTargetHint: 'Cores & Paletas → escolha uma cor → clique na face do bloco',
      evaluate: (snap) => {
        const painted =
          Boolean(snap.milestones.paintedFace) ||
          Boolean(snap.milestones.paintedOrMaterial) ||
          hasAnyFaceOverride(snap);
        return {
          completed: painted,
          subChecks: [
            {
              id: 'face_painted',
              label: 'Pintura aplicada diretamente em uma face do modelo',
              done: painted,
            },
          ],
          missingHint: painted
            ? null
            : snap.blockMap.size === 0
              ? 'Crie um bloco (B) e depois clique em uma face dele com Pintar (P).'
              : 'Clique em qualquer face de um bloco na viewport 3D para aplicar a cor.',
          highlightTarget: painted
            ? null
            : {
                selector: '[data-testid="voxel-viewport-container"]',
                label: 'Clique em uma face do bloco para pintá-la',
                placement: 'top',
              },
          skeletonHighlightId: null,
          suggestedCategory: 'paint',
        };
      },
    },
  ],
};

export const TUT_PAINT_CELLS: TutorialDefinition = {
  id: 'tut_paint_cells',
  title: 'Pintar células individuais',
  subtitle:
    'Crie pixel art 3D pintando quadradinhos individuais na superfície de um bloco sem alterar sua geometria.',
  category: 'Pintura e Materiais',
  moduleId: 'mod_3_pintura_materiais',
  estimatedMinutes: 4,
  beginnerFriendly: true,
  steps: [
    {
      id: 'pc_step_cell_mode',
      number: 1,
      title: 'Ativar o modo de pintura por Célula',
      shortTitle: 'Modo Célula',
      explanation:
        'O modo Célula projeta uma grade configurável (2×2, 4×4, 6×6, 8×8, 16×16 ou personalizada) sobre cada face, permitindo pintar detalhes sem criar novos blocos.',
      instruction:
        'Ative a ferramenta Pintar (P) e clique no botão "Célula" em Pintura de Superfície.',
      tip: 'Você pode ocultar a grade a qualquer momento clicando no botão de olho ao lado da resolução.',
      illustrationId: 'paint_materials',
      uiTargetHint: 'Pintura e Materiais → Pintar (P) → modo Célula',
      evaluate: (snap) => {
        const isPaint = snap.activeTool === 'paint';
        const isCell = snap.paintMode === 'cell';
        return {
          completed: isPaint && isCell,
          subChecks: [
            { id: 'paint_active', label: 'Ferramenta Pintar (P) ativa', done: isPaint },
            { id: 'cell_mode', label: 'Modo "Célula" selecionado', done: isCell },
          ],
          missingHint: !isPaint
            ? 'Ative a ferramenta Pintar (P).'
            : !isCell
              ? 'Clique em "Célula" no seletor de modo de pintura.'
              : null,
          highlightTarget: !isPaint
            ? {
                selector: '[data-testid="tool-btn-paint"]',
                label: 'Ative Pintar (P)',
                placement: 'right',
              }
            : !isCell
              ? {
                  selector: '[data-testid="paint-mode-cell"]',
                  label: 'Selecione o modo Célula',
                  placement: 'right',
                }
              : null,
          skeletonHighlightId: null,
          suggestedCategory: 'paint',
        };
      },
    },
    {
      id: 'pc_step_paint_cells',
      number: 2,
      title: 'Pintar células na superfície de um bloco',
      shortTitle: 'Pintar células',
      explanation:
        'Com o modo Célula ativo, passe o mouse sobre a face de um bloco para ver o quadradinho destacado. Clique ou arraste para pintar várias células de uma vez.',
      instruction:
        'Clique ou arraste o cursor sobre a face de um bloco na viewport 3D para pintar células individuais.',
      tip: 'Você pode alternar para o Balde mantendo "Preservar pintadas" para preencher só o fundo sem apagar seus detalhes.',
      illustrationId: 'paint_materials',
      uiTargetHint: 'Viewport 3D → clique ou arraste sobre as células da face',
      evaluate: (snap) => {
        const done = Boolean(snap.milestones.paintedCell) || hasAnyCellPaint(snap);
        return {
          completed: done,
          subChecks: [
            {
              id: 'painted_cell',
              label: 'Pelo menos uma célula individual pintada na superfície',
              done: done,
            },
          ],
          missingHint: done
            ? null
            : snap.blockMap.size === 0
              ? 'Adicione um bloco primeiro (B), depois volte para Pintar (P) → Célula.'
              : 'Clique ou arraste sobre a face de um bloco para pintar as células.',
          highlightTarget: done
            ? null
            : {
                selector: '[data-testid="voxel-viewport-container"]',
                label: 'Clique ou arraste na face para pintar células',
                placement: 'top',
              },
          skeletonHighlightId: null,
          suggestedCategory: 'paint',
        };
      },
    },
  ],
};

export const TUT_BASIC_CHARACTER: TutorialDefinition = {
  id: 'tut_basic_character',
  title: 'Criar um personagem básico',
  subtitle:
    'Inicie um projeto Humanoide, selecione uma parte do corpo e modele seus primeiros blocos anatômicos.',
  category: 'Entity Studio · Humanoid',
  moduleId: 'mod_4_personagens',
  estimatedMinutes: 5,
  beginnerFriendly: true,
  steps: [
    {
      id: 'bc_step_create_entity',
      number: 1,
      title: 'Criar um projeto Entity Studio (Humanoid)',
      shortTitle: 'Criar Humanoide',
      explanation:
        'Projetos de personagem usam o Entity Studio, que já prepara o esqueleto completo em pose T com 18+ partes articuladas.',
      instruction:
        'Clique em "Novo" no topo, escolha "Entity Studio" → "Humanoid" e clique em "Criar Humanoide".',
      tip: 'Você também pode adicionar um Corpo-Base pronto depois, na aba Partes.',
      illustrationId: 'create_humanoid',
      uiTargetHint: 'Barra superior → Novo → Entity Studio → Humanoid',
      evaluate: (snap) => {
        const isHum =
          snap.studioMode === 'entity' &&
          snap.entityType === 'humanoid' &&
          snap.components.length >= 10;
        return {
          completed: isHum,
          subChecks: [
            { id: 'hum_created', label: 'Projeto Humanoid aberto na viewport', done: isHum },
          ],
          missingHint: isHum
            ? null
            : 'Clique em "Novo" no topo e crie um projeto Entity Studio → Humanoid.',
          highlightTarget: isHum
            ? null
            : snap.newProjectModalVisible
              ? {
                  selector: '[data-testid="confirm-new-project-btn"]',
                  label: 'Confirme Entity Studio → Humanoid',
                  placement: 'top',
                }
              : {
                  selector: '[data-testid="btn-new-project"]',
                  label: 'Clique em Novo para iniciar o personagem',
                  placement: 'bottom',
                },
          skeletonHighlightId: null,
          suggestedCategory: 'anatomy',
        };
      },
    },
    {
      id: 'bc_step_select_part',
      number: 2,
      title: 'Selecionar uma parte anatômica',
      shortTitle: 'Selecionar parte',
      explanation:
        'Cada parte do corpo (Cabeça, Tronco, Braços, Pernas) guarda seus próprios blocos. Selecione a parte desejada antes de esculpir.',
      instruction:
        'Clique em qualquer parte do esqueleto (ex.: Cabeça ou Tronco) na viewport ou na aba Partes à direita.',
      tip: 'O nome da parte ativa aparece sempre na barra da viewport e no rodapé.',
      illustrationId: 'select_part',
      uiTargetHint: 'Viewport 3D ou Inspetor Direito → Partes',
      evaluate: (snap) => {
        const hasPart = Boolean(snap.selectedComponentId);
        return {
          completed: hasPart,
          subChecks: [
            { id: 'part_selected', label: 'Parte anatômica selecionada', done: hasPart },
          ],
          missingHint: hasPart
            ? null
            : 'Selecione uma parte do personagem na viewport ou na aba Partes.',
          highlightTarget: null,
          skeletonHighlightId: hasPart ? null : 'hum_head',
          suggestedCategory: 'anatomy',
          suggestedInspectorTab: 'entity',
        };
      },
    },
    {
      id: 'bc_step_model_blocks',
      number: 3,
      title: 'Modelar blocos ligados à parte',
      shortTitle: 'Modelar parte',
      explanation:
        'Com a parte ativa, ative Construir (B) e adicione blocos. Eles ficarão vinculados automaticamente ao osso dessa parte.',
      instruction:
        'Adicione pelo menos 2 blocos em qualquer parte do personagem (ou insira um Corpo-Base na aba Partes).',
      tip: 'Ligue a Simetria X (M) ao modelar Cabeça ou Tronco para ganhar velocidade.',
      illustrationId: 'multi_part',
      uiTargetHint: 'Modelagem → Construir (B) → clique na parte selecionada',
      evaluate: (snap) => {
        const total = snap.blockMap.size;
        const populated = countPopulatedParts(snap.blockMap, snap.components);
        const done = total >= 2 && populated >= 1;
        return {
          completed: done,
          subChecks: [
            {
              id: 'char_blocks',
              label: `Pelo menos 2 blocos modelados no personagem (${Math.min(total, 2)}/2)`,
              done: total >= 2,
            },
            {
              id: 'char_bound',
              label: 'Blocos vinculados a uma parte do esqueleto',
              done: populated >= 1,
            },
          ],
          missingHint: done
            ? null
            : 'Use Construir (B) na parte selecionada para adicionar pelo menos 2 blocos.',
          highlightTarget:
            snap.activeTool !== 'build' && !done
              ? {
                  selector: '[data-testid="tool-btn-build"]',
                  label: 'Ative Construir (B) para modelar a parte',
                  placement: 'right',
                }
              : null,
          skeletonHighlightId: null,
          suggestedCategory: 'modeling',
        };
      },
    },
  ],
};

export const TUT_USE_SKELETON: TutorialDefinition = {
  id: 'tut_use_skeleton',
  title: 'Utilizar o esqueleto e testar articulações',
  subtitle:
    'Aprenda a inspecionar a hierarquia do esqueleto, dobrar articulações no modo Testar Articulações e restaurar a pose neutra.',
  category: 'Entity Studio · Humanoid',
  moduleId: 'mod_4_personagens',
  estimatedMinutes: 4,
  beginnerFriendly: true,
  steps: [
    {
      id: 'sk_step_enter_rig_test',
      number: 1,
      title: 'Entrar no modo Testar Articulações',
      shortTitle: 'Modo Articulações',
      explanation:
        'O modo "Testar Articulações" permite dobrar braços, pernas, tronco e cabeça em tempo real sem alterar a modelagem original.',
      instruction:
        'Com um projeto Humanoid aberto, clique em "Testar Articulações" na barra da viewport ou na categoria Anatomia.',
      tip: 'Se ainda não tiver um Humanoid aberto, clique em "Novo" → Entity Studio → Humanoid.',
      illustrationId: 'test_joints',
      uiTargetHint: 'Categoria Anatomia ou barra da Viewport → Testar Articulações',
      evaluate: (snap) => {
        const isEntity = snap.studioMode === 'entity' && snap.components.length > 0;
        const inRig = snap.workspaceMode === 'rig_test';
        return {
          completed: isEntity && inRig,
          subChecks: [
            { id: 'has_rig', label: 'Projeto com esqueleto aberto', done: isEntity },
            { id: 'in_rig_test', label: 'Modo "Testar Articulações" ativo', done: inRig },
          ],
          missingHint: !isEntity
            ? 'Crie primeiro um projeto Humanoid em "Novo" → Entity Studio.'
            : !inRig
              ? 'Clique em "Testar Articulações" na barra da viewport ou na aba Anatomia.'
              : null,
          highlightTarget: !isEntity
            ? {
                selector: '[data-testid="btn-new-project"]',
                label: 'Crie um projeto Humanoid primeiro',
                placement: 'bottom',
              }
            : !inRig
              ? {
                  selector: '[data-testid="workspace-mode-rig_test"]',
                  label: 'Ative Testar Articulações',
                  placement: 'bottom',
                }
              : null,
          skeletonHighlightId: null,
          suggestedCategory: 'anatomy',
          suggestedInspectorTab: 'entity',
        };
      },
    },
    {
      id: 'sk_step_move_and_reset',
      number: 2,
      title: 'Girar uma articulação e restaurar a pose',
      shortTitle: 'Mover e restaurar',
      explanation:
        'Ao girar uma articulação pai (como o braço superior), todos os segmentos filhos (antebraço e mão) acompanham o movimento de forma hierárquica.',
      instruction:
        'Mova qualquer slider ou anel de articulação no painel Partes/viewport e depois clique em "Resetar Pose".',
      tip: 'Restaurar a pose devolve o esqueleto para a pose neutra antes de continuar modelando.',
      illustrationId: 'joint_concept',
      uiTargetHint: 'Inspetor → Partes → ajuste rotação da articulação → Resetar Pose',
      evaluate: (snap) => {
        const anyAngle = Object.values(snap.poseRotations).some(
          (r) => Math.abs(r.x) >= 5 || Math.abs(r.y) >= 5 || Math.abs(r.z) >= 5,
        );
        const moved = Boolean(snap.milestones.movedJoint) || anyAngle;
        const reset = Boolean(snap.milestones.resetPose) && !anyAngle;
        return {
          completed: moved && reset,
          subChecks: [
            { id: 'joint_moved', label: 'Articulação rotacionada em teste', done: moved },
            { id: 'pose_reset', label: 'Pose neutra restaurada (Resetar Pose)', done: reset },
          ],
          missingHint: !moved
            ? 'Rotacione qualquer articulação no inspetor Partes ou no gizmo 3D.'
            : !reset
              ? 'Clique em "Resetar Pose" para voltar à pose T neutra.'
              : null,
          highlightTarget: null,
          skeletonHighlightId: !moved ? 'hum_right_upper_arm' : null,
          suggestedCategory: 'anatomy',
          suggestedInspectorTab: 'entity',
        };
      },
    },
  ],
};

export const TUT_EXPORT_MODEL: TutorialDefinition = {
  id: 'tut_export_model',
  title: 'Exportar um modelo (.MFS e .GLB)',
  subtitle:
    'Salve seu projeto editável com segurança no formato .mfs e prepare a exportação 3D em .glb para jogos e Web.',
  category: 'Acabamento & Exportação',
  moduleId: 'mod_6_importacao_exportacao',
  estimatedMinutes: 3,
  beginnerFriendly: true,
  steps: [
    {
      id: 'exp_step_save_local',
      number: 1,
      title: 'Salvar o projeto localmente',
      shortTitle: 'Salvar projeto',
      explanation:
        'Salvar localmente grava o estado atual no navegador (atalho Ctrl+S) para reabrir rapidamente em "Abrir".',
      instruction:
        'Clique em "Salvar" na barra superior (ou pressione Ctrl+S).',
      tip: 'Sempre salve antes de fazer grandes alterações ou exportar.',
      illustrationId: 'save_mfs',
      uiTargetHint: 'Barra superior → Salvar (Ctrl+S)',
      evaluate: (snap) => {
        const saved = Boolean(snap.milestones.savedLocal);
        return {
          completed: saved,
          subChecks: [
            { id: 'saved_local', label: 'Projeto salvo localmente', done: saved },
          ],
          missingHint: saved ? null : 'Clique em "Salvar" na barra superior (ou Ctrl+S).',
          highlightTarget: saved
            ? null
            : {
                selector: '[data-testid="btn-save-project"]',
                label: 'Clique em Salvar',
                placement: 'bottom',
              },
          skeletonHighlightId: null,
          suggestedCategory: 'files',
        };
      },
    },
    {
      id: 'exp_step_export_mfs_or_glb',
      number: 2,
      title: 'Exportar .MFS ou abrir Exportação 3D (.GLB)',
      shortTitle: 'Exportar arquivo',
      explanation:
        'O formato .mfs guarda o projeto editável completo (blocos, pintura por células, materiais e esqueleto). Já o .glb gera o modelo 3D pronto para Unity, Unreal, Godot ou Web.',
      instruction:
        'Clique em ".mfs" para baixar o arquivo editável ou abra "Exportar" para configurar e gerar o arquivo .glb.',
      tip: 'A pintura por células e os materiais PBR são preservados automaticamente na exportação GLB.',
      illustrationId: 'save_mfs',
      uiTargetHint: 'Barra superior → .mfs ou Exportar',
      evaluate: (snap) => {
        const exported =
          Boolean(snap.milestones.exportedMfs) ||
          Boolean(snap.milestones.exportedGlb) ||
          Boolean(snap.milestones.openedExportModal) ||
          snap.exportModalVisible;
        return {
          completed: exported,
          subChecks: [
            {
              id: 'exported_file',
              label: 'Arquivo .mfs exportado ou painel de exportação .glb aberto',
              done: exported,
            },
          ],
          missingHint: exported
            ? null
            : 'Clique em ".mfs" ou em "Exportar" na barra superior.',
          highlightTarget: exported
            ? null
            : {
                selector: '[data-testid="btn-open-export"]',
                label: 'Clique em Exportar (3D / GLB)',
                placement: 'bottom',
              },
          skeletonHighlightId: null,
          suggestedCategory: 'files',
        };
      },
    },
  ],
};

export const ALL_INTERACTIVE_TUTORIALS: TutorialDefinition[] = [
  TUT_FIRST_BLOCK,
  TUT_MODIFY_DIMENSIONS,
  TUT_PAINT_FACE,
  TUT_PAINT_CELLS,
  TUT_BASIC_CHARACTER,
  TUT_USE_SKELETON,
  TUT_EXPORT_MODEL,
  {
    ...HUMANOID_TUTORIAL,
    moduleId: 'mod_4_personagens',
  },
];

export function getInteractiveTutorialById(
  id: string | null | undefined,
): TutorialDefinition | null {
  if (!id) return null;
  return ALL_INTERACTIVE_TUTORIALS.find((t) => t.id === id) ?? null;
}
