import type { FreeLearningConcept, LearningCatalogItem } from './types';

export const LEARNING_CATALOG: LearningCatalogItem[] = [
  {
    id: 'cat_humanoid_full',
    title: 'Criar meu primeiro personagem Humanoid',
    category: 'Entity Studio · Humanoid',
    summary:
      'Tutorial guiado passo a passo dentro do editor: do projeto novo ao personagem articulado salvo em .mfs.',
    kind: 'interactive',
    tutorialId: 'humanoid_first_character',
    durationLabel: '10 etapas · Guiado',
  },
  {
    id: 'cat_intro_studio',
    title: 'Introdução ao MYTHFORGE VOXEL STUDIO',
    category: 'Primeiros Passos',
    summary:
      'Conheça os painéis da interface, controles de câmera na viewport 3D e a diferença entre Asset Studio e Entity Studio.',
    kind: 'guide',
    freeConceptId: 'concept_studio_overview',
    durationLabel: 'Guia rápido · 2 min',
  },
  {
    id: 'cat_voxel_basics',
    title: 'Primeiros passos com modelagem voxel',
    category: 'Primeiros Passos',
    summary:
      'Aprenda a adicionar, mover, redimensionar e apagar blocos sem perder trabalho com Desfazer e Refazer.',
    kind: 'guide',
    freeConceptId: 'concept_voxel_vs_block',
    durationLabel: 'Guia rápido · 2 min',
  },
  {
    id: 'cat_variable_sizes',
    title: 'Como utilizar voxels de tamanhos diferentes',
    category: 'Primeiros Passos',
    summary:
      'Combine cubos 1×1×1 com blocos retangulares (2×4×8, 1×2×4) usando a escala física 1 u = 0,8 cm.',
    kind: 'guide',
    freeConceptId: 'concept_voxel_vs_block',
    durationLabel: 'Guia rápido · 2 min',
  },
  {
    id: 'cat_create_humanoid',
    title: 'Como criar um projeto Humanoid',
    category: 'Entity Studio · Humanoid',
    summary:
      'Abra Novo → Entity Studio → Humanoid para gerar o esqueleto-guia fino articulado em pose T neutra.',
    kind: 'interactive',
    tutorialId: 'humanoid_first_character',
    durationLabel: 'Etapa 1 do tutorial',
  },
  {
    id: 'cat_select_parts',
    title: 'Como selecionar partes do esqueleto',
    category: 'Entity Studio · Humanoid',
    summary:
      'Clique diretamente nos segmentos 3D ou na aba Partes para focar a modelagem em um membro.',
    kind: 'guide',
    freeConceptId: 'concept_part_selection',
    durationLabel: 'Guia rápido · 1 min',
  },
  {
    id: 'cat_model_parts',
    title: 'Como modelar cada parte do corpo',
    category: 'Entity Studio · Humanoid',
    summary:
      'Construa geometria voxel independente em cada parte sem misturar blocos de membros vizinhos.',
    kind: 'guide',
    freeConceptId: 'concept_symmetry',
    durationLabel: 'Guia rápido · 2 min',
  },
  {
    id: 'cat_hide_show',
    title: 'Como esconder e mostrar partes',
    category: 'Entity Studio · Humanoid',
    summary:
      'Oculte tronco ou membros temporariamente para alcançar áreas internas sem apagar nenhum voxel.',
    kind: 'guide',
    freeConceptId: 'concept_visibility',
    durationLabel: 'Guia rápido · 1 min',
  },
  {
    id: 'cat_paint_materials',
    title: 'Como utilizar ferramentas de pintura',
    category: 'Acabamento & Exportação',
    summary:
      'Aplique cores e materiais PBR (aço forjado, tecido, madeira, couro) e ajuste rugosidade e metalicidade.',
    kind: 'guide',
    freeConceptId: 'concept_paint_materials',
    durationLabel: 'Guia rápido · 2 min',
  },
  {
    id: 'cat_test_joints',
    title: 'Como testar articulações',
    category: 'Entity Studio · Humanoid',
    summary:
      'Use Testar Articulações para dobrar braços, joelhos e girar a cabeça verificando a hierarquia.',
    kind: 'guide',
    freeConceptId: 'concept_joint',
    durationLabel: 'Guia rápido · 2 min',
  },
  {
    id: 'cat_save_export',
    title: 'Como salvar e exportar o personagem',
    category: 'Acabamento & Exportação',
    summary:
      'Salve no formato .mfs preservando voxels, materiais, partes e pivôs, ou exporte GLB/GLTF e imagens.',
    kind: 'guide',
    freeConceptId: 'concept_save_mfs',
    durationLabel: 'Guia rápido · 2 min',
  },
];

export const FREE_LEARNING_CONCEPTS: FreeLearningConcept[] = [
  {
    id: 'concept_joint',
    title: 'O que é uma articulação?',
    question: 'O que é uma articulação no Entity Studio?',
    category: 'Esqueleto & Partes',
    answer:
      'Uma articulação é o ponto de dobra que liga duas partes do corpo — como o ombro, o cotovelo, o pescoço ou o joelho. Quando você gira o braço superior, o antebraço e a mão acompanham o movimento automaticamente.',
    practicalTip:
      'Você vê as articulações como esferas azuis no boneco. Na aba "Testar Articulações", basta arrastar os controles para conferir o movimento.',
    whereInEditor: 'Viewport 3D (esferas azuis) e barra superior da viewport → "Testar Articulações".',
    relatedSelector: '[data-testid="workspace-mode-rig_test"]',
    illustrationId: 'joint_concept',
  },
  {
    id: 'concept_pivot',
    title: 'Para que serve o pivô?',
    question: 'Para que serve o pivô de uma parte ou objeto?',
    category: 'Esqueleto & Partes',
    answer:
      'O pivô é o eixo exato em torno do qual uma peça gira. No cotovelo, por exemplo, o pivô fica bem na junta entre o braço e o antebraço, garantindo que o antebraço dobre de forma natural sem sair do lugar.',
    practicalTip:
      'Nos projetos Humanoid os pivôs já vêm posicionados corretamente. Você só precisa ajustá-los no modo Avançado → Pivôs se criar partes novas.',
    whereInEditor: 'Barra da viewport → "Pivô" ou "Avançado → Pivôs".',
    relatedSelector: '[data-testid="toggle-pivot-btn"]',
    illustrationId: 'pivot_concept',
  },
  {
    id: 'concept_part_selection',
    title: 'Como funciona a seleção de partes?',
    question: 'Como funciona a seleção de partes no boneco?',
    category: 'Esqueleto & Partes',
    answer:
      'Cada membro do humanoide (Cabeça, Tronco, Antebraço direito, Coxa esquerda, etc.) é uma parte independente. Quando uma parte está ativa, as ferramentas de construção adicionam blocos apenas nela, protegendo o restante do corpo.',
    practicalTip:
      'Use a ferramenta "Selecionar (S)" e clique direto no segmento 3D desejado, ou segure Alt+Clique enquanto estiver construindo.',
    whereInEditor: 'Viewport 3D → "Selecionar Parte (S)" ou Painel Direito → aba "Partes".',
    relatedSelector: '[data-testid="btn-viewport-select-part"]',
    illustrationId: 'part_selection',
  },
  {
    id: 'concept_visibility',
    title: 'O que acontece quando escondo uma peça?',
    question: 'O que acontece quando escondo uma peça do personagem?',
    category: 'Esqueleto & Partes',
    answer:
      'Esconder uma parte apenas a torna invisível temporariamente na viewport para facilitar a modelagem de regiões internas (como axilas, interior de capa ou lateral do tronco). Nenhum bloco voxel nem articulação é apagado.',
    practicalTip:
      'Clique no ícone de olho ao lado de qualquer parte no painel direito e use "Restaurar visibilidade" quando quiser ver o personagem inteiro novamente.',
    whereInEditor: 'Painel Direito → Partes → ícone de olho em cada parte.',
    relatedSelector: '[data-testid="entity-hierarchy-tree"]',
    illustrationId: 'visibility_concept',
  },
  {
    id: 'concept_voxel_vs_block',
    title: 'Voxel unitário vs. Bloco retangular',
    question: 'Qual a diferença entre voxel 1×1×1 e bloco retangular?',
    category: 'Modelagem Voxel',
    answer:
      'Um voxel unitário tem tamanho 1×1×1 (0,8 cm em cada eixo). Já o bloco retangular combina várias unidades em um único volume (como 2×4×8), permitindo modelar armaduras, músculos e cabos muito mais rápido sem perder o estilo voxel.',
    practicalTip:
      'Você pode alterar Largura (L), Altura (A) e Profundidade (P) na esquerda antes de clicar, ou usar "Subdividir (V)" depois para detalhar um bloco grande.',
    whereInEditor: 'Painel Esquerdo → "Dimensão do Bloco" (L / A / P e presets).',
    relatedSelector: '[data-testid="size-preset-2×2×2"]',
    illustrationId: 'voxel_vs_block',
  },
  {
    id: 'concept_symmetry',
    title: 'Como funciona a simetria?',
    question: 'Como funciona a Simetria no Eixo X?',
    category: 'Modelagem Voxel',
    answer:
      'Com a Simetria X ligada (tecla M), tudo o que você constrói, pinta ou apaga de um lado do eixo central é espelhado automaticamente no lado oposto — ideal para trabalhar no Tronco, Cabeça ou Pelve.',
    practicalTip:
      'Para criar braços assimétricos (ex.: escudo só no braço esquerdo), mantenha a Simetria X desativada e modele cada lado individualmente, ou use "Espelhar Lado" quando quiser copiar.',
    whereInEditor: 'Painel Esquerdo → "Simetria Eixo X (M)".',
    relatedSelector: '[data-testid="btn-symmetry-x"]',
    illustrationId: 'symmetry_concept',
  },
  {
    id: 'concept_paint_materials',
    title: 'Cores e Materiais PBR',
    question: 'Como funcionam as cores e os materiais PBR?',
    category: 'Pintura & Exportação',
    answer:
      'Cada bloco guarda sua própria cor e seu material PBR (como Aço Forjado, Tecido, Couro ou Cristal). O material controla brilho, rugosidade e efeito metálico, dando vida real às superfícies sem mudar o formato.',
    practicalTip:
      'Use a ferramenta "Pintar (P)" para recolorir blocos já criados, ou "Conta-gotas (I)" para copiar cor e material de outro bloco.',
    whereInEditor: 'Painel Esquerdo → "Pintar (P)", "Material PBR" e "Paleta de Cores".',
    relatedSelector: '[data-testid="tool-btn-paint"]',
    illustrationId: 'paint_materials',
  },
  {
    id: 'concept_save_mfs',
    title: 'Salvamento e formato .mfs',
    question: 'O que o arquivo .mfs salva do meu personagem?',
    category: 'Pintura & Exportação',
    answer:
      'O formato nativo .mfs preserva 100% do projeto editável: todos os blocos com suas dimensões L×A×P, cores, materiais PBR, partes independentes, hierarquia de articulações, pivôs e pontos de conexão.',
    practicalTip:
      'Use ".mfs" na barra superior para baixar seu projeto editável ou "Exportar 3D / Web" quando quiser gerar GLB/GLTF para jogos e sites.',
    whereInEditor: 'Barra Superior → "Salvar", ".mfs" e "Exportar 3D / Web".',
    relatedSelector: '[data-testid="btn-export-mfs"]',
    illustrationId: 'save_mfs',
  },
  {
    id: 'concept_studio_overview',
    title: 'Visão geral da interface',
    question: 'Como estão organizados os painéis do Studio?',
    category: 'Modelagem Voxel',
    answer:
      'À esquerda ficam as Ferramentas, Dimensões L×A×P, Simetria, Materiais PBR e Cores. No centro está a Viewport 3D com controles de câmera e modos de entidade. À direita fica o Inspetor com a árvore de Partes, Seleção e Ativo.',
    practicalTip:
      'Na viewport: arraste com o botão esquerdo para girar a câmera, botão direito para mover e roda do mouse para dar zoom.',
    whereInEditor: 'Barra Superior, Painel Esquerdo, Viewport Central e Painel Direito.',
    relatedSelector: '[data-testid="cam-frame-btn"]',
    illustrationId: 'part_selection',
  },
];
