import type { EntityComponent } from '../types/voxel';
import type { BlockMap } from '../voxel/voxelStore';
import type {
  TutorialDefinition,
  TutorialStepDefinition,
  TutorialVerificationSnapshot,
} from './types';

export function countBlocksForComponent(
  blockMap: BlockMap,
  components: EntityComponent[],
  componentId: string,
): number {
  const comp = components.find((c) => c.id === componentId);
  if (!comp) return 0;
  let count = 0;
  for (const b of blockMap.values()) {
    if (b.groupId === comp.groupId) count += 1;
  }
  return count;
}

export function countPopulatedParts(
  blockMap: BlockMap,
  components: EntityComponent[],
): number {
  const populatedGroups = new Set<string>();
  const partGroups = new Set(
    components.filter((c) => c.kind === 'part').map((c) => c.groupId),
  );
  for (const b of blockMap.values()) {
    if (b.groupId && partGroups.has(b.groupId)) {
      populatedGroups.add(b.groupId);
    }
  }
  return populatedGroups.size;
}

export const HUMANOID_TUTORIAL_STEPS: TutorialStepDefinition[] = [
  {
    id: 'step_create_humanoid',
    number: 1,
    title: 'Criando seu primeiro Humanoid',
    shortTitle: 'Criar Humanoid',
    explanation:
      'No Entity Studio, o modo Humanoid cria automaticamente um esqueleto-guia fino articulado em pose T neutra. Esse rig funciona como uma referência leve de hastes e articulações para você esculpir livremente cada parte do corpo.',
    instruction:
      'Clique em "Novo" na barra superior, mantenha "Entity Studio" e "Humanoid" selecionados e clique em "Criar Humanoide".',
    tip: 'Se você já estiver com um projeto Humanoid aberto, o esqueleto aparecerá centralizado na viewport 3D.',
    illustrationId: 'create_humanoid',
    uiTargetHint: 'Barra superior → Novo → Entity Studio → Humanoid',
    evaluate: (snap: TutorialVerificationSnapshot) => {
      const isHumanoid =
        snap.studioMode === 'entity' &&
        snap.entityType === 'humanoid' &&
        snap.components.length >= 18;

      const subChecks = [
        {
          id: 'open_new',
          label: 'Abrir janela "Novo" ou possuir projeto Entity Studio',
          done: snap.newProjectModalVisible || isHumanoid,
        },
        {
          id: 'create_humanoid',
          label: 'Projeto Humanoid criado com esqueleto visível na viewport',
          done: isHumanoid,
        },
      ];

      let highlightTarget = null;
      if (!isHumanoid) {
        highlightTarget = snap.newProjectModalVisible
          ? {
              selector: '[data-testid="confirm-new-project-btn"]',
              label: 'Confira Entity Studio + Humanoide e clique para criar',
              placement: 'top' as const,
            }
          : {
              selector: '[data-testid="btn-new-project"]',
              label: 'Comece clicando em "Novo"',
              placement: 'bottom' as const,
            };
      }

      return {
        completed: isHumanoid,
        subChecks,
        missingHint: isHumanoid
          ? null
          : snap.newProjectModalVisible
            ? 'Escolha "Entity Studio" → "Humanoid" e clique em "Criar Humanoide".'
            : 'Clique em "Novo" no topo da tela para criar seu projeto Humanoid.',
        highlightTarget,
        skeletonHighlightId: null,
      };
    },
  },
  {
    id: 'step_explore_skeleton',
    number: 2,
    title: 'Conhecendo o esqueleto',
    shortTitle: 'Conhecer o esqueleto',
    explanation:
      'O esqueleto-guia é dividido em partes independentes: Cabeça, Pescoço, Tronco, Pelve, Ombros, Braços superiores, Antebraços, Mãos, Coxas, Canelas e Pés, ligados por hastes finas e pontos de articulação.',
    instruction:
      'Passe o cursor ou clique em pelo menos 3 partes diferentes do esqueleto na viewport 3D para ver seus nomes.',
    tip: 'Repare na barra superior da viewport e no rodapé: o Studio mostra o nome da parte sob o mouse ou selecionada.',
    illustrationId: 'skeleton_anatomy',
    uiTargetHint: 'Viewport 3D → passe o mouse ou clique nos segmentos do boneco',
    evaluate: (snap: TutorialVerificationSnapshot) => {
      const isHumanoid =
        snap.studioMode === 'entity' && snap.entityType === 'humanoid';
      const exploredCount = snap.exploredPartIds.length;
      const doneExploring = exploredCount >= 3;

      return {
        completed: isHumanoid && doneExploring,
        subChecks: [
          {
            id: 'humanoid_ready',
            label: 'Esqueleto humanoide visível na viewport',
            done: isHumanoid,
          },
          {
            id: 'explore_3_parts',
            label: `Inspecionar 3 partes diferentes no boneco (${Math.min(exploredCount, 3)}/3)`,
            done: doneExploring,
          },
        ],
        missingHint: !isHumanoid
          ? 'Volte à Etapa 1 e crie um projeto Humanoid primeiro.'
          : doneExploring
            ? null
            : `Passe o cursor ou clique em mais ${3 - exploredCount} parte(s) do boneco na viewport 3D.`,
        highlightTarget: doneExploring
          ? null
          : {
              selector: '[data-testid="voxel-viewport-container"]',
              label: 'Mova o mouse ou clique sobre Cabeça, Tronco, Braços ou Pernas',
              placement: 'top',
            },
        skeletonHighlightId: !doneExploring ? 'hum_chest' : null,
        skeletonSecondaryIds: !doneExploring
          ? ['hum_head', 'hum_left_forearm', 'hum_right_upper_leg']
          : undefined,
      };
    },
  },
  {
    id: 'step_select_right_forearm',
    number: 3,
    title: 'Selecionando uma parte',
    shortTitle: 'Selecionar parte',
    explanation:
      'Antes de esculpir, você escolhe qual parte do corpo deseja editar. Assim os blocos novos ficam ligados exatamente àquele membro, acompanhando suas futuras animações.',
    instruction:
      'Agora clique diretamente no Antebraço direito na viewport 3D (destacado em azul-ciano) ou selecione-o no painel lateral "Partes".',
    tip: 'Você pode usar o botão "Selecionar Parte (S)" na viewport ou segurar Alt+Clique em qualquer ferramenta.',
    illustrationId: 'select_part',
    uiTargetHint: 'Viewport 3D → Antebraço direito (ou Partes → Braço direito → Antebraço)',
    evaluate: (snap: TutorialVerificationSnapshot) => {
      const targetComp = snap.components.find((c) => c.id === 'hum_right_forearm');
      const selectedMatch =
        snap.selectedComponentId === 'hum_right_forearm' &&
        Boolean(targetComp && snap.activeGroupId === targetComp.groupId);

      let highlightTarget = null;
      if (!selectedMatch) {
        if (snap.activeTool !== 'select') {
          highlightTarget = {
            selector: '[data-testid="btn-viewport-select-part"]',
            label: 'Ative "Selecionar Parte (S)" ou escolha no painel direito',
            placement: 'bottom' as const,
          };
        } else {
          highlightTarget = {
            selector: '[data-testid="part-item-hum_right_forearm"]',
            label: 'Clique no Antebraço direito aqui ou direto no boneco 3D',
            placement: 'left' as const,
          };
        }
      }

      return {
        completed: selectedMatch,
        subChecks: [
          {
            id: 'select_forearm',
            label: 'Antebraço direito selecionado como parte ativa',
            done: selectedMatch,
          },
        ],
        missingHint: selectedMatch
          ? null
          : 'Clique diretamente no Antebraço direito do boneco 3D (lado esquerdo da tela de frente) ou em Braço direito → Antebraço no painel Partes.',
        highlightTarget,
        skeletonHighlightId: selectedMatch ? null : 'hum_right_forearm',
        suggestedInspectorTab: 'entity',
      };
    },
  },
  {
    id: 'step_build_voxels',
    number: 4,
    title: 'Construindo geometria voxel',
    shortTitle: 'Construir voxels',
    explanation:
      'Com a parte selecionada, use a ferramenta Construir (B). Você pode escolher blocos cúbicos (1×1×1) ou retangulares (2×2×2, 1×2×4) na esquerda, apagar com (E), mover com (G), redimensionar com (R) e desfazer com Ctrl+Z.',
    instruction:
      'Ative "Construir (B)", escolha um tamanho de bloco na esquerda e clique sobre o Antebraço direito para adicionar pelo menos 2 blocos.',
    tip: 'Os blocos que você cria ficam separados do esqueleto-guia: você pode modelar qualquer proporção ao redor das hastes e até ocultar o guia para ver só os voxels.',
    illustrationId: 'build_voxels',
    uiTargetHint: 'Construir (B) + Dimensão do Bloco → Clique sobre o Antebraço direito',
    evaluate: (snap: TutorialVerificationSnapshot) => {
      const forearmCount = countBlocksForComponent(
        snap.blockMap,
        snap.components,
        'hum_right_forearm',
      );
      const isBuildReady = snap.activeTool === 'build' || forearmCount >= 2;
      const rightForearmActive = snap.selectedComponentId === 'hum_right_forearm';
      const hasTwoBlocks = forearmCount >= 2;

      let highlightTarget = null;
      if (!hasTwoBlocks) {
        if (!rightForearmActive) {
          highlightTarget = {
            selector: '[data-testid="part-item-hum_right_forearm"]',
            label: 'Selecione o Antebraço direito primeiro',
            placement: 'left' as const,
          };
        } else if (snap.activeTool !== 'build') {
          highlightTarget = {
            selector: '[data-testid="btn-viewport-build-part"]',
            label: 'Clique em "Construir (B)" para começar a adicionar blocos',
            placement: 'bottom' as const,
          };
        } else if (forearmCount === 0) {
          highlightTarget = {
            selector: '[data-testid="size-preset-2×2×2"]',
            label: 'Opcional: escolha 2×2×2 e clique no Antebraço direito',
            placement: 'right' as const,
          };
        } else {
          highlightTarget = {
            selector: '[data-testid="voxel-viewport-container"]',
            label: 'Adicione mais 1 bloco sobre o Antebraço direito',
            placement: 'top' as const,
          };
        }
      }

      return {
        completed: hasTwoBlocks,
        subChecks: [
          {
            id: 'build_tool_active',
            label: 'Ferramenta "Construir (B)" ativada',
            done: isBuildReady,
          },
          {
            id: 'forearm_two_blocks',
            label: `Adicionar 2 blocos no Antebraço direito (${Math.min(forearmCount, 2)}/2)`,
            done: hasTwoBlocks,
          },
        ],
        missingHint: hasTwoBlocks
          ? null
          : !rightForearmActive
            ? 'Mantenha o Antebraço direito selecionado como parte ativa.'
            : snap.activeTool !== 'build'
              ? 'Ative a ferramenta "Construir (B)" na viewport ou no painel esquerdo.'
              : `Adicione mais ${2 - forearmCount} bloco(s) clicando sobre o Antebraço direito.`,
        highlightTarget,
        skeletonHighlightId: hasTwoBlocks ? null : 'hum_right_forearm',
      };
    },
  },
  {
    id: 'step_hide_show_parts',
    number: 5,
    title: 'Ocultando e mostrando partes',
    shortTitle: 'Ocultar e mostrar',
    explanation:
      'Ao modelar áreas apertadas, você pode esconder partes vizinhas sem apagar nenhuma geometria. Tudo continua salvo e volta com um clique.',
    instruction:
      '1) Clique no ícone de olho de "Tronco" para escondê-lo. 2) Adicione 1 bloco no Antebraço direito com o Tronco oculto. 3) Clique no olho de "Tronco" novamente para mostrá-lo.',
    tip: 'Você também pode ocultar um braço ou perna inteira clicando no olho ao lado do grupo no painel Partes.',
    illustrationId: 'hide_show_parts',
    uiTargetHint: 'Painel Direito → Partes → ícone de olho em Tronco',
    evaluate: (snap: TutorialVerificationSnapshot) => {
      const chest = snap.components.find((c) => c.id === 'hum_chest');
      const chestVisible = chest ? chest.visible : true;
      const hidChest = Boolean(snap.milestones.hidChest || !chestVisible);
      const sculptedWhileHidden = Boolean(snap.milestones.sculptedWhileHidden);
      const restoredChest = Boolean(
        hidChest && chestVisible && snap.milestones.restoredChest,
      );

      let highlightTarget = null;
      if (!hidChest) {
        highlightTarget = {
          selector: '[data-testid="part-vis-hum_chest"]',
          label: '1. Clique no olho de "Tronco" para ocultá-lo',
          placement: 'left' as const,
        };
      } else if (!sculptedWhileHidden) {
        highlightTarget = {
          selector:
            snap.activeTool === 'build'
              ? '[data-testid="voxel-viewport-container"]'
              : '[data-testid="btn-viewport-build-part"]',
          label: '2. Adicione 1 bloco no Antebraço direito com o Tronco oculto',
          placement: snap.activeTool === 'build' ? ('top' as const) : ('bottom' as const),
        };
      } else if (!restoredChest) {
        highlightTarget = {
          selector: '[data-testid="part-vis-hum_chest"]',
          label: '3. Clique no olho de "Tronco" novamente para mostrá-lo',
          placement: 'left' as const,
        };
      }

      const completed = hidChest && sculptedWhileHidden && restoredChest;
      let missingHint: string | null = null;
      if (!hidChest) {
        missingHint = 'Clique no ícone de olho ao lado de "Tronco" no painel Partes.';
      } else if (!sculptedWhileHidden) {
        missingHint =
          'Com o Tronco oculto, adicione 1 bloco no Antebraço direito (ou outra parte visível).';
      } else if (!restoredChest) {
        missingHint =
          'Agora clique novamente no ícone de olho de "Tronco" (ou em "Restaurar visibilidade") para trazê-lo de volta.';
      }

      return {
        completed,
        subChecks: [
          {
            id: 'hide_chest',
            label: 'Ocultar o Tronco pelo ícone de olho',
            done: hidChest,
          },
          {
            id: 'sculpt_while_hidden',
            label: 'Continuar modelando o braço enquanto o Tronco está oculto',
            done: sculptedWhileHidden,
          },
          {
            id: 'restore_chest',
            label: 'Mostrar o Tronco novamente sem perder geometria',
            done: restoredChest,
          },
        ],
        missingHint,
        highlightTarget,
        skeletonHighlightId:
          hidChest && !sculptedWhileHidden ? 'hum_right_forearm' : null,
        suggestedInspectorTab: 'entity',
      };
    },
  },
  {
    id: 'step_model_other_parts',
    number: 6,
    title: 'Modelando outras partes',
    shortTitle: 'Outras partes',
    explanation:
      'Todas as 18 partes do corpo — Cabeça, Tronco, Braços, Mãos, Pernas e Pés — têm geometria independente. Você alterna de uma peça para outra em um clique.',
    instruction:
      'Selecione outra parte do esqueleto (por exemplo Cabeça ou Tronco) usando "Selecionar Parte (S)" e adicione pelo menos 1 bloco nela com "Construir (B)".',
    tip: 'Experimente ativar "Simetria Eixo X (M)" ao modelar Cabeça ou Tronco para construir os dois lados ao mesmo tempo.',
    illustrationId: 'multi_part',
    uiTargetHint: 'Selecione Cabeça ou Tronco → Construir (B) → adicione 1 bloco',
    evaluate: (snap: TutorialVerificationSnapshot) => {
      const populatedCount = countPopulatedParts(snap.blockMap, snap.components);
      const selectedOther =
        Boolean(snap.selectedComponentId && snap.selectedComponentId !== 'hum_right_forearm') ||
        Boolean(snap.milestones.selectedOtherPart);
      const hasMultipleParts = populatedCount >= 2;

      let highlightTarget = null;
      if (!hasMultipleParts) {
        if (!selectedOther || snap.selectedComponentId === 'hum_right_forearm') {
          highlightTarget = {
            selector: '[data-testid="part-item-hum_head"]',
            label: 'Clique na Cabeça (no boneco 3D ou aqui na lista)',
            placement: 'left' as const,
          };
        } else if (snap.activeTool !== 'build') {
          highlightTarget = {
            selector: '[data-testid="btn-viewport-build-part"]',
            label: 'Ative "Construir (B)" para modelar a nova parte',
            placement: 'bottom' as const,
          };
        } else {
          highlightTarget = {
            selector: '[data-testid="voxel-viewport-container"]',
            label: 'Clique na parte selecionada para adicionar blocos',
            placement: 'top' as const,
          };
        }
      }

      return {
        completed: hasMultipleParts,
        subChecks: [
          {
            id: 'select_other',
            label: 'Selecionar outra parte do corpo além do Antebraço direito',
            done: selectedOther || hasMultipleParts,
          },
          {
            id: 'build_two_parts',
            label: `Ter blocos construídos em pelo menos 2 partes (${Math.min(populatedCount, 2)}/2)`,
            done: hasMultipleParts,
          },
        ],
        missingHint: hasMultipleParts
          ? null
          : 'Selecione outra parte (como Cabeça ou Tronco) e adicione pelo menos 1 bloco voxel nela.',
        highlightTarget,
        skeletonHighlightId: hasMultipleParts ? null : 'hum_head',
        skeletonSecondaryIds: hasMultipleParts ? undefined : ['hum_chest'],
      };
    },
  },
  {
    id: 'step_materials_colors',
    number: 7,
    title: 'Materiais e cores',
    shortTitle: 'Materiais e cores',
    explanation:
      'Você pode mudar a cor e o material PBR (como Aço Forjado, Couro ou Cristal) de qualquer bloco já construído, mantendo cada peça independente.',
    instruction:
      'Escolha um material PBR ou nova cor na barra esquerda, ative "Pintar (P)" e clique em um bloco do personagem para aplicar.',
    tip: 'Também é possível clicar em um bloco com "Selecionar (S)" e usar os botões "Pintar Seleção" ou "Aplicar Material" no painel direito.',
    illustrationId: 'paint_materials',
    uiTargetHint: 'Painel Esquerdo → Pintar (P) + Material PBR + Paleta de Cores',
    evaluate: (snap: TutorialVerificationSnapshot) => {
      const painted = Boolean(snap.milestones.paintedOrMaterial);
      const paintToolReady = snap.activeTool === 'paint' || painted;

      let highlightTarget = null;
      if (!painted) {
        if (snap.activeTool !== 'paint') {
          highlightTarget = {
            selector: '[data-testid="tool-btn-paint"]',
            label: 'Ative a ferramenta "Pintar (P)" e escolha cor/material abaixo',
            placement: 'right' as const,
          };
        } else {
          highlightTarget = {
            selector: '[data-testid="active-material-select"]',
            label: 'Escolha um Material PBR ou cor e clique em um bloco 3D',
            placement: 'right' as const,
          };
        }
      }

      return {
        completed: painted,
        subChecks: [
          {
            id: 'paint_tool',
            label: 'Selecionar ferramenta Pintar (P) ou bloco alvo',
            done: paintToolReady,
          },
          {
            id: 'apply_paint',
            label: 'Aplicar cor ou material PBR a pelo menos 1 bloco',
            done: painted,
          },
        ],
        missingHint: painted
          ? null
          : snap.activeTool === 'paint'
            ? 'Clique diretamente sobre qualquer bloco voxel que você construiu para pintá-lo.'
            : 'Ative "Pintar (P)" na barra esquerda, escolha cor/material e clique em um bloco.',
        highlightTarget,
        skeletonHighlightId: null,
      };
    },
  },
  {
    id: 'step_assemble_character',
    number: 8,
    title: 'Montando o personagem',
    shortTitle: 'Visual completo',
    explanation:
      'Enquanto modela, é útil alternar entre editar uma parte isolada (ícone de foco) e observar o personagem completo para conferir proporções.',
    instruction:
      'Garanta que todas as partes estejam visíveis (sem peças ocultas ou isoladas) e clique em "Enquadrar" na viewport para conferir o personagem inteiro.',
    tip: 'Os botões Iso, Frente, Lado e Topo permitem conferir o alinhamento de braços, tronco e pernas por todos os ângulos.',
    illustrationId: 'assemble_view',
    uiTargetHint: 'Viewport → Enquadrar (F) / Painel Partes → Restaurar visibilidade',
    evaluate: (snap: TutorialVerificationSnapshot) => {
      const allVisible =
        snap.components.every((c) => c.visible) && snap.isolatedComponentId === null;
      const framed = Boolean(snap.milestones.framedOrCamera);

      let highlightTarget = null;
      if (!allVisible) {
        highlightTarget = {
          selector: '[data-testid="btn-restore-visibility"]',
          label: 'Mostre todas as partes ocultas ou saia do isolamento',
          placement: 'left' as const,
        };
      } else if (!framed) {
        highlightTarget = {
          selector: '[data-testid="cam-frame-btn"]',
          label: 'Clique em "Enquadrar" para ver o personagem inteiro',
          placement: 'bottom' as const,
        };
      }

      return {
        completed: allVisible && framed,
        subChecks: [
          {
            id: 'all_visible',
            label: 'Todas as partes visíveis e sem isolamento ativo',
            done: allVisible,
          },
          {
            id: 'frame_full',
            label: 'Visualizar corpo inteiro com "Enquadrar" ou preset de câmera',
            done: framed,
          },
        ],
        missingHint: !allVisible
          ? 'Restaure a visibilidade de todas as partes no painel Partes.'
          : framed
            ? null
            : 'Clique em "Enquadrar" (ou em Iso / Frente) no canto superior esquerdo da viewport.',
        highlightTarget,
        skeletonHighlightId: null,
      };
    },
  },
  {
    id: 'step_test_joints',
    number: 9,
    title: 'Testando articulações',
    shortTitle: 'Testar articulações',
    explanation:
      'O modo "Testar Articulações" permite dobrar cotovelos, levantar braços, girar a cabeça e dobrar joelhos para conferir se todas as peças se movem corretamente juntas.',
    instruction:
      '1) Clique em "Testar Articulações". 2) Mova qualquer controle deslizante (Inclinar, Girar ou Lateral) na direita. 3) Clique em "Restaurar Pose".',
    tip: 'Você também pode clicar em qualquer junta na viewport e girar pelo gizmo ou pelos sliders do painel direito.',
    illustrationId: 'test_joints',
    uiTargetHint: 'Barra da Viewport → Testar Articulações → Sliders → Restaurar Pose',
    evaluate: (snap: TutorialVerificationSnapshot) => {
      const enteredRig =
        snap.workspaceMode === 'rig_test' || Boolean(snap.milestones.enteredRigTest);
      const hasMovedPoseNow = Object.values(snap.poseRotations).some(
        (r) => Math.abs(r.x) >= 5 || Math.abs(r.y) >= 5 || Math.abs(r.z) >= 5,
      );
      const movedJoint = Boolean(snap.milestones.movedJoint || hasMovedPoseNow);
      const isPoseZeroNow = Object.values(snap.poseRotations).every(
        (r) => Math.abs(r.x) < 1 && Math.abs(r.y) < 1 && Math.abs(r.z) < 1,
      );
      const restoredPose = Boolean(
        movedJoint && (snap.milestones.restoredPose || isPoseZeroNow),
      );

      let highlightTarget = null;
      if (!enteredRig) {
        highlightTarget = {
          selector: '[data-testid="workspace-mode-rig_test"]',
          label: '1. Clique em "Testar Articulações"',
          placement: 'bottom' as const,
        };
      } else if (!movedJoint) {
        highlightTarget = {
          selector: '[data-testid="pose-slider-z"]',
          label: '2. Arraste um controle para movimentar a articulação',
          placement: 'left' as const,
        };
      } else if (!restoredPose) {
        highlightTarget = {
          selector: '[data-testid="btn-reset-pose"]',
          label: '3. Clique em "Restaurar Pose" para voltar à pose inicial',
          placement: 'bottom' as const,
        };
      }

      const completed = enteredRig && movedJoint && restoredPose;
      let missingHint: string | null = null;
      if (!enteredRig) {
        missingHint = 'Clique no botão "Testar Articulações" no topo da viewport 3D.';
      } else if (!movedJoint) {
        missingHint =
          'Selecione uma parte móvel (como Braço superior direito ou Cabeça) e mova um dos sliders no painel direito.';
      } else if (!restoredPose) {
        missingHint = 'Agora clique em "Restaurar Pose" para devolver o boneco à pose neutra.';
      }

      return {
        completed,
        subChecks: [
          {
            id: 'enter_rig_test',
            label: 'Ativar modo "Testar Articulações"',
            done: enteredRig,
          },
          {
            id: 'move_joint',
            label: 'Movimentar uma articulação do personagem',
            done: movedJoint,
          },
          {
            id: 'restore_pose',
            label: 'Restaurar a pose inicial',
            done: restoredPose,
          },
        ],
        missingHint,
        highlightTarget,
        skeletonHighlightId:
          enteredRig && !movedJoint
            ? snap.selectedComponentId ?? 'hum_right_upper_arm'
            : null,
        suggestedInspectorTab: 'entity',
      };
    },
  },
  {
    id: 'step_save_mfs',
    number: 10,
    title: 'Salvando seu personagem',
    shortTitle: 'Salvar em .mfs',
    explanation:
      'O formato .mfs guarda todo o seu trabalho: geometria voxel, dimensões L×A×P, materiais PBR, cores, partes independentes, hierarquia, articulações e pivôs para você continuar editando quando quiser.',
    instruction:
      'Clique no botão ".mfs" na barra superior (ou abra "Exportar 3D / Web" → ".mfs") para salvar o arquivo do seu personagem.',
    tip: 'Você também pode clicar em "Salvar" (Ctrl+S) para manter uma cópia rápida salva no navegador.',
    illustrationId: 'save_mfs',
    uiTargetHint: 'Barra Superior → .mfs (ou Exportar 3D / Web)',
    evaluate: (snap: TutorialVerificationSnapshot) => {
      const exported = Boolean(snap.milestones.exportedMfs);
      return {
        completed: exported,
        subChecks: [
          {
            id: 'export_mfs',
            label: 'Personagem exportado/salvo no formato .mfs',
            done: exported,
          },
        ],
        missingHint: exported
          ? null
          : 'Clique em ".mfs" na barra superior para baixar seu arquivo de personagem editável.',
        highlightTarget: exported
          ? null
          : {
              selector: '[data-testid="btn-export-mfs"]',
              label: 'Clique em ".mfs" para concluir seu primeiro personagem!',
              placement: 'bottom',
            },
        skeletonHighlightId: null,
      };
    },
  },
];

export const HUMANOID_TUTORIAL: TutorialDefinition = {
  id: 'humanoid_first_character',
  title: 'Criar meu primeiro personagem Humanoid',
  subtitle:
    'Aprenda na prática a criar um humanoide articulado, modelar partes independentes, pintar materiais, testar movimentos e salvar em .mfs.',
  category: 'Entity Studio · Humanoid',
  estimatedMinutes: 8,
  beginnerFriendly: true,
  steps: HUMANOID_TUTORIAL_STEPS,
};

export function getTutorialDefinition(tutorialId: string): TutorialDefinition | null {
  if (tutorialId === HUMANOID_TUTORIAL.id) return HUMANOID_TUTORIAL;
  return null;
}
