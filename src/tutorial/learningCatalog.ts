import { ALL_INTERACTIVE_TUTORIALS } from './interactiveTutorials';
import type {
  FreeLearningConcept,
  LearningArticle,
  LearningCatalogItem,
  LearningModuleDefinition,
  LearningSearchResult,
} from './types';

export const LEARNING_MODULES: LearningModuleDefinition[] = [
  {
    id: 'mod_1_primeiros_passos',
    number: 1,
    title: 'Primeiros passos',
    subtitle:
      'Entenda a interface do Studio, navegue pela viewport 3D, crie, salve e selecione seus primeiros objetos.',
    recommendedTutorialId: 'tut_first_block',
  },
  {
    id: 'mod_2_modelagem',
    number: 2,
    title: 'Fundamentos da modelagem',
    subtitle:
      'Domine blocos volumétricos, dimensões L×A×P, transformações 3D, subdivisão, união e pivôs.',
    recommendedTutorialId: 'tut_modify_dimensions',
  },
  {
    id: 'mod_3_pintura_materiais',
    number: 3,
    title: 'Pintura e materiais',
    subtitle:
      'Use a biblioteca de cores, paletas personalizadas, pintura por face, células individuais, conta-gotas e materiais PBR.',
    recommendedTutorialId: 'tut_paint_cells',
  },
  {
    id: 'mod_4_personagens',
    number: 4,
    title: 'Criação de personagens',
    subtitle:
      'Trabalhe com corpo-base, partes anatômicas, esqueleto humanoide, articulações, pivôs e preparo para exportação.',
    recommendedTutorialId: 'humanoid_first_character',
  },
  {
    id: 'mod_5_organizacao',
    number: 5,
    title: 'Organização de projetos',
    subtitle:
      'Organize objetos em grupos, camadas e hierarquias claras com visibilidade, bloqueio e renomeação.',
  },
  {
    id: 'mod_6_importacao_exportacao',
    number: 6,
    title: 'Importação e exportação',
    subtitle:
      'Entenda o formato editável .mfs, reabra projetos, importe modelos e exporte .glb com alta compatibilidade.',
    recommendedTutorialId: 'tut_export_model',
  },
];

export const LEARNING_ARTICLES: LearningArticle[] = [
  // ===================== MÓDULO 1 — PRIMEIROS PASSOS =====================
  {
    id: 'art_start_interface',
    moduleId: 'mod_1_primeiros_passos',
    title: 'Conhecendo a interface',
    question: 'Como a interface do MYTHFORGE VOXEL STUDIO está organizada?',
    summary:
      'Conheça as 5 categorias de trabalho à esquerda, a viewport 3D central, o inspetor contextual à direita e a barra superior.',
    content:
      'A interface foi projetada para manter a viewport 3D sempre no centro. À esquerda existe uma barra de 5 categorias (Modelar, Pintar, Anatomia, Cena e Arquivos) que abre apenas as ferramentas da tarefa atual. À direita fica o Inspetor contextual (Seleção, Partes, Grupos e Ativo). Você pode recolher e redimensionar qualquer painel para ganhar ainda mais área livre.',
    steps: [
      'Use a barra superior para ações rápidas do projeto (Novo, Salvar, Desfazer/Refazer, Exportar e Aprender).',
      'Alterne entre as 5 categorias na barra lateral esquerda conforme a etapa do seu trabalho.',
      'Clique no menu Layout (topo) para alternar entre Modo Iniciante (com dicas) e Modo Avançado (compacto), ou para restaurar o layout padrão.',
    ],
    practicalTip:
      'Arraste a borda interna dos painéis esquerdo ou direito para redimensioná-los — suas preferências ficam salvas automaticamente.',
    whereInEditor: 'Barra Superior, Barra de Categorias (esquerda) e Inspetor (direita).',
    keywords: ['interface', 'painel', 'layout', 'gui', 'iniciante', 'avançado', 'comecar', 'onde fica'],
    durationLabel: '2 min',
    illustrationId: 'part_selection',
    relatedTutorialId: 'tut_first_block',
  },
  {
    id: 'art_start_viewport',
    moduleId: 'mod_1_primeiros_passos',
    title: 'Como navegar pela viewport 3D',
    question: 'Como girar, mover e dar zoom na câmera 3D?',
    summary:
      'Domine órbita, panorâmica, zoom, enquadramento automático (F) e vistas rápidas (Frente, Lado, Topo).',
    content:
      'A viewport 3D é o espaço onde você constrói e visualiza seu modelo em tempo real. Você pode inspecionar qualquer lado do objeto usando o mouse ou os botões de câmera na barra superior da viewport.',
    steps: [
      'Girar câmera (Órbita): arraste com o botão direito do mouse (ou Alt + botão esquerdo).',
      'Mover lateralmente (Pan): segure Shift + botão direito (ou botão do meio) e arraste.',
      'Zoom: gire a roda do mouse para aproximar ou afastar.',
      'Enquadrar modelo: pressione a tecla F ou clique no botão de enquadramento na viewport.',
    ],
    practicalTip:
      'Alternar entre Perspectiva e Ortográfica ajuda muito ao alinhar proporções de frente ou de lado.',
    whereInEditor: 'Viewport 3D central e controles de câmera no topo da viewport.',
    keywords: ['camera', 'viewport', 'zoom', 'girar', 'orbita', 'enquadrar', 'f', 'navegar'],
    durationLabel: '2 min',
    illustrationId: 'assemble_view',
    relatedTutorialId: 'tut_first_block',
  },
  {
    id: 'art_start_first_project',
    moduleId: 'mod_1_primeiros_passos',
    title: 'Como criar o primeiro projeto',
    question: 'Como criar um novo projeto (Asset Studio vs. Entity Studio)?',
    summary:
      'Entenda quando escolher um objeto livre (Asset) ou um personagem articulado (Entity Studio).',
    content:
      'O Studio oferece dois modos de projeto: o Asset Studio, ideal para itens, armas, móveis, cenários e props; e o Entity Studio, projetado para personagens e criaturas com esqueleto articulado e partes independentes.',
    steps: [
      'Clique em "Novo" na barra superior ou em Arquivos → Novo Projeto.',
      'Escolha Asset Studio (para objetos e cenários) ou Entity Studio (para personagens como Humanoide).',
      'Defina o nome do projeto e confirme para iniciar imediatamente na viewport.',
    ],
    practicalTip:
      'Você também pode abrir um exemplo pronto na Tela Inicial (Arquivos → Tela Inicial) para estudar como modelos reais são montados.',
    whereInEditor: 'Barra Superior → Novo ou Categoria Arquivos → Novo Projeto.',
    keywords: ['novo', 'criar projeto', 'asset', 'entity', 'comecar', 'iniciar'],
    durationLabel: '2 min',
    illustrationId: 'create_humanoid',
    relatedTutorialId: 'tut_first_block',
  },
  {
    id: 'art_start_save_open',
    moduleId: 'mod_1_primeiros_passos',
    title: 'Como salvar e abrir projetos',
    question: 'Como salvar meu trabalho e reabrir projetos depois?',
    summary:
      'Salve rapidamente no navegador com Ctrl+S, crie cópias (Salvar como) ou baixe arquivos .mfs.',
    content:
      'O MYTHFORGE VOXEL STUDIO permite salvar projetos localmente no navegador para acesso imediato na janela "Abrir", além de baixar arquivos .mfs completos para backup e compartilhamento.',
    steps: [
      'Clique em "Salvar" (ou pressione Ctrl+S) para gravar o projeto na lista local.',
      'Use Arquivos → Salvar como (Duplicar) quando quiser testar variações sem sobrescrever a versão anterior.',
      'Clique em "Abrir" para visualizar seus projetos salvos ou importar um arquivo .mfs do computador.',
    ],
    practicalTip:
      'Quando o texto "(modificado)" aparecer ao lado do nome do projeto, significa que existem alterações ainda não salvas.',
    whereInEditor: 'Barra Superior → Salvar / Arquivo e Categoria Arquivos.',
    keywords: ['salvar', 'abrir', 'como salvar', 'ctrl+s', 'backup', 'duplicar', 'salvar como'],
    durationLabel: '2 min',
    illustrationId: 'save_mfs',
    relatedTutorialId: 'tut_export_model',
  },
  {
    id: 'art_start_select',
    moduleId: 'mod_1_primeiros_passos',
    title: 'Como selecionar objetos',
    question: 'Como selecionar um ou vários blocos na cena?',
    summary:
      'Selecione blocos únicos, múltiplas peças com Shift+Clique ou use a seleção em caixa na viewport.',
    content:
      'A ferramenta Selecionar (S) permite escolher qualquer bloco para inspecionar suas dimensões, posição, rotação, escala e aplicar ações em lote como pintar, duplicar, agrupar ou apagar.',
    steps: [
      'Ative Selecionar (S) e clique sobre um bloco na viewport.',
      'Segure Shift+Clique em outros blocos para adicioná-los ou removê-los da seleção.',
      'Use o botão "Caixa" na barra da viewport para arrastar um retângulo e selecionar vários blocos juntos.',
    ],
    practicalTip:
      'Ao selecionar um bloco, o Inspetor à direita mostra automaticamente a aba "Seleção" com todas as propriedades da peça.',
    whereInEditor: 'Categoria Modelagem → Selecionar (S) e Inspetor → Seleção.',
    keywords: ['selecionar', 'selecao', 'shift', 'caixa', 'marquee', 'objeto', 'bloco'],
    durationLabel: '2 min',
    illustrationId: 'part_selection',
    relatedTutorialId: 'tut_first_block',
  },

  // ===================== MÓDULO 2 — FUNDAMENTOS DA MODELAGEM =====================
  {
    id: 'art_mod_create_blocks',
    moduleId: 'mod_2_modelagem',
    title: 'Criando blocos',
    question: 'Como adicionar, duplicar, espelhar e apagar blocos?',
    summary:
      'Construa volumes empilhando blocos na grade ou sobre faces, com suporte a Simetria X e Desfazer.',
    content:
      'Na categoria Modelagem, a ferramenta Construir (B) posiciona novos blocos exatamente onde o cursor encosta — seja no piso ou encaixado em qualquer uma das 6 faces de outro bloco.',
    steps: [
      'Ative Construir (B) e clique no piso ou na face de um bloco existente.',
      'Ative Simetria Eixo X (M) para espelhar automaticamente cada criação, pintura ou remoção.',
      'Use Apagar (Q) para remover blocos, Duplicar (D) para repetir peças e Espelhar (X) para copiar para o outro lado.',
    ],
    practicalTip:
      'Errou um clique? Pressione Ctrl+Z para desfazer ou Ctrl+Shift+Z para refazer — o histórico guarda até 100 ações.',
    whereInEditor: 'Categoria Modelagem → Criar e Selecionar / Editar Blocos.',
    keywords: ['criar bloco', 'construir', 'apagar', 'duplicar', 'espelhar', 'simetria', 'modelar'],
    durationLabel: '2 min',
    illustrationId: 'build_voxels',
    relatedTutorialId: 'tut_first_block',
  },
  {
    id: 'art_mod_dimensions',
    moduleId: 'mod_2_modelagem',
    title: 'Entendendo dimensões',
    question: 'Como mudar o tamanho e entender a escala física dos blocos?',
    summary:
      'Configure Largura (L), Altura (A) e Profundidade (P) com correspondência física real (1 u = 0,8 cm).',
    content:
      'Cada unidade do Studio equivale a 0,8 cm reais. Em vez de empilhar dezenas de cubos minúsculos, você pode definir dimensões independentes em X, Y e Z antes de construir ou editar depois pelo Inspetor e pela ferramenta Redimensionar (T).',
    steps: [
      'Antes de construir: escolha um preset (1×1×1, 2×2×2, 1×2×4, 2×4×8, 4×4×4) ou digite L, A e P no painel esquerdo.',
      'Depois de construir: selecione o bloco e ajuste L, A e P no Inspetor → Seleção.',
      'Ou ative Redimensionar Face (T) e clique na face para expandir +1u (Shift+Clique reduz -1u).',
    ],
    practicalTip:
      'Blocos maiores deixam a cena muito mais organizada e leve, sem perder a possibilidade de pintar detalhes por células.',
    whereInEditor: 'Modelagem → Dimensão do Bloco (L×A×P) e Redimensionar Face (T).',
    keywords: ['tamanho', 'dimensoes', 'como mudar o tamanho', 'largura', 'altura', 'profundidade', 'redimensionar', 'escala'],
    durationLabel: '3 min',
    illustrationId: 'voxel_vs_block',
    relatedTutorialId: 'tut_modify_dimensions',
  },
  {
    id: 'art_mod_cubes_rectangles',
    moduleId: 'mod_2_modelagem',
    title: 'Criando cubos e blocos retangulares',
    question: 'Qual a diferença entre cubos 1×1×1 e blocos retangulares?',
    summary:
      'Combine volumes grandes para estrutura principal com blocos menores para detalhes e recortes.',
    content:
      'Um cubo 1×1×1 funciona como um voxel unitário tradicional, enquanto um bloco retangular (como 2×6×2 ou 4×1×6) representa uma única peça geométrica contínua. Ambos podem ser combinados livremente sem frestas.',
    steps: [
      'Comece bloqueando a silhueta principal usando blocos retangulares (paredes, lâminas, troncos).',
      'Troque o modo de encaixe (Cursor ou Centro) conforme quiser alinhar a nova peça pelo ponto do clique ou centralizada.',
      'Adicione blocos menores apenas onde precisar de relevo físico 3D.',
    ],
    practicalTip:
      'Para detalhes planos (olhos, janelas pintadas, runas), prefira a Pintura por Células em vez de quebrar o bloco em dezenas de cubinhos.',
    whereInEditor: 'Modelagem → Dimensão do Bloco e Encaixe (Cursor / Centro).',
    keywords: ['cubo', 'retangular', 'voxel', 'bloco', 'encaixe', 'proporcao'],
    durationLabel: '2 min',
    illustrationId: 'voxel_vs_block',
    relatedTutorialId: 'tut_modify_dimensions',
  },
  {
    id: 'art_mod_transforms',
    moduleId: 'mod_2_modelagem',
    title: 'Movendo, girando e escalando',
    question: 'Como mover, girar em ângulos livres e escalar blocos em 3D?',
    summary:
      'Use o manipulador 3D (W, E, R) para transformações contínuas ou Mover por Face (G) para passos na grade.',
    content:
      'O Studio oferece transformações livres em 3D com precisão decimal: Mover 3D (W), Girar 3D (E) em qualquer ângulo nos eixos X, Y e Z, e Escalar 3D (R) proporcional ou por eixo. Para deslocamentos rígidos de 1 em 1 unidade na grade, use Mover por Face (G).',
    steps: [
      'Selecione um ou vários blocos com Selecionar (S).',
      'Pressione W (Mover 3D), E (Girar 3D) ou R (Escalar 3D) e arraste o manipulador na viewport.',
      'Alternar entre espaço Global e Local (tecla L) muda se o manipulador acompanha a rotação do objeto.',
      'Para ajustes exatos, digite valores numéricos em Posição, Rotação e Escala no Inspetor → Seleção.',
    ],
    practicalTip:
      'Você pode girar vários blocos juntos em torno do centro da seleção, do Cursor 3D ou de um pivô personalizado.',
    whereInEditor: 'Modelagem → Transformar 3D (W/E/R), barra da viewport e Inspetor → Seleção.',
    keywords: ['mover', 'girar', 'rotacionar', 'escalar', 'transformar', 'gizmo', 'w', 'e', 'r', 'local', 'global'],
    durationLabel: '3 min',
    illustrationId: 'pivot_concept',
    relatedTutorialId: 'tut_first_block',
  },
  {
    id: 'art_mod_subdivide_merge',
    moduleId: 'mod_2_modelagem',
    title: 'Subdividindo e unindo blocos',
    question: 'Quando devo subdividir ou unir blocos?',
    summary:
      'Divida blocos grandes para esculpir detalhes com Subdividir (V) e combine vizinhos com Unir (U).',
    content:
      'Subdividir (V) quebra um bloco grande em sub-blocos menores mantendo exatamente o mesmo volume, cor e material. Já Unir (U) faz o caminho inverso, fundindo blocos adjacentes compatíveis em um volume único.',
    steps: [
      'Para detalhar uma peça grande: ative Subdividir (V) e clique sobre o bloco (ou use o botão no Inspetor).',
      'Remova ou redimensione apenas os sub-blocos desejados para criar recortes.',
      'Para otimizar peças adjacentes iguais: selecione-as e clique em Unir (U).',
    ],
    practicalTip:
      'Subdividir preserva a pintura de superfície nas peças resultantes, facilitando ajustes sem perder o visual.',
    whereInEditor: 'Modelagem → Editar Blocos (Subdividir V / Unir U) e Inspetor → Seleção.',
    keywords: ['subdividir', 'unir', 'dividir', 'juntar', 'mesclar', 'otimizar', 'v', 'u'],
    durationLabel: '2 min',
    illustrationId: 'voxel_vs_block',
    relatedTutorialId: 'tut_modify_dimensions',
  },
  {
    id: 'art_mod_pivots',
    moduleId: 'mod_2_modelagem',
    title: 'Trabalhando com pivôs',
    question: 'Para que serve o pivô e como posicioná-lo corretamente?',
    summary:
      'Defina o ponto de origem do ativo (para jogos) ou o eixo exato de rotação de objetos e articulações.',
    content:
      'O pivô é o ponto de referência em torno do qual um objeto ou parte do corpo gira e é posicionado no mundo 3D. Em armas, o pivô normalmente fica no cabo; em móveis e personagens, na base apoiada no chão.',
    steps: [
      'Ative a visualização do pivô pelo botão "Pivô" na barra da viewport.',
      'No Inspetor → Ativo, use "Alinhar à base" ou digite coordenadas X, Y e Z para o pivô geral do modelo.',
      'Ao transformar blocos selecionados (W/E/R), escolha o modo de pivô: Centro da Seleção, Cursor 3D ou Pivô Personalizado.',
    ],
    practicalTip:
      'No Entity Studio, cada articulação tem seu próprio pivô editável no modo Anatomia → Pivôs.',
    whereInEditor: 'Viewport → Pivô, Inspetor → Ativo e Entity Studio → Pivôs.',
    keywords: ['pivo', 'pivô', 'origem', 'eixo', 'rotacao', 'base', 'cursor 3d'],
    durationLabel: '3 min',
    illustrationId: 'pivot_concept',
    relatedTutorialId: 'tut_use_skeleton',
  },

  // ===================== MÓDULO 3 — PINTURA E MATERIAIS =====================
  {
    id: 'art_paint_select_colors',
    moduleId: 'mod_3_pintura_materiais',
    title: 'Como selecionar cores',
    question: 'Como escolher cores nas 13 famílias da paleta?',
    summary:
      'Explore 13 famílias completas do claro ao escuro com prévia permanente da cor ativa.',
    content:
      'Na categoria Pintura e Materiais, o painel Cores & Paletas exibe sempre a cor ativa no topo. Na aba "Paleta", você encontra 13 famílias (Vermelhos, Laranjas, Amarelos, Verdes, Cianos, Azuis, Roxos, Rosas, Marrons, Tons de pele, Cinzas, Pretos e Brancos) com múltiplas tonalidades.',
    steps: [
      'Abra a categoria Pintura e Materiais na barra esquerda.',
      'Na aba "Paleta", escolha uma família na lista ou na barra de atalhos coloridos.',
      'Clique em qualquer tonalidade para torná-la a cor ativa — ela também entra automaticamente em Cores Recentes.',
    ],
    practicalTip:
      'Use o ícone de estrela ao lado da cor ativa para salvar imediatamente seus tons favoritos.',
    whereInEditor: 'Pintura e Materiais → Cores & Paletas → aba Paleta.',
    keywords: ['cor', 'cores', 'selecionar cor', 'familias', 'tonalidade', 'como pintar', 'como pintar um bloco'],
    durationLabel: '2 min',
    illustrationId: 'paint_materials',
    relatedTutorialId: 'tut_paint_face',
  },
  {
    id: 'art_paint_palettes',
    moduleId: 'mod_3_pintura_materiais',
    title: 'Como utilizar paletas',
    question: 'Como criar, editar, duplicar e reutilizar paletas personalizadas?',
    summary:
      'Aproveite 8 paletas temáticas prontas e crie suas próprias paletas salvas entre sessões.',
    content:
      'Na aba "Minhas" do painel de cores você encontra 8 paletas iniciais (Fantasia Medieval, Florestas, Deserto, Gelo, Magia, Metal e Armaduras, Tons de Pele e Criaturas Fantásticas) e pode criar paletas próprias para reutilizar em todos os projetos.',
    steps: [
      'Abra a aba "Minhas" em Cores & Paletas e selecione uma paleta na lista.',
      'Clique em "Nova" para criar uma paleta personalizada e dê um nome a ela.',
      'Use "+ Adicionar" para incluir a cor ativa, clique em uma amostra para editá-la ou removê-la, ou use Duplicar / Excluir.',
    ],
    practicalTip:
      'Na aba "Favoritos", você também pode organizar cores favoritas em conjuntos separados (ex.: Armadura, Pele, Cenário).',
    whereInEditor: 'Pintura e Materiais → Cores & Paletas → abas Favoritos e Minhas.',
    keywords: ['paleta', 'paletas', 'favoritos', 'recentes', 'criar paleta', 'medieval', 'pele'],
    durationLabel: '2 min',
    illustrationId: 'paint_materials',
    relatedTutorialId: 'tut_paint_face',
  },
  {
    id: 'art_paint_custom_colors',
    moduleId: 'mod_3_pintura_materiais',
    title: 'Como criar cores personalizadas',
    question: 'Como usar o seletor visual e códigos HEX, RGB e HSL?',
    summary:
      'Escolha qualquer cor no campo visual 2D, ajuste matiz/saturação/luminosidade ou digite HEX, RGB e HSL.',
    content:
      'A aba "Seletor" oferece controle total sobre qualquer cor: arraste no campo 2D de saturação e brilho, refine os controles de Matiz, Saturação e Luminosidade ou digite códigos manuais em HEX, RGB ou HSL com conversão automática.',
    steps: [
      'Em Cores & Paletas, abra a aba "Seletor".',
      'Arraste no quadrado de saturação/brilho e ajuste os sliders de Matiz, Saturação e Luminosidade.',
      'Para precisão técnica, alterne entre HEX, RGB e HSL e digite o código diretamente.',
    ],
    practicalTip:
      'Clique em "+ Salvar na paleta" abaixo do seletor para guardar a cor recém-criada na sua paleta ativa.',
    whereInEditor: 'Pintura e Materiais → Cores & Paletas → aba Seletor.',
    keywords: ['cor personalizada', 'hex', 'rgb', 'hsl', 'seletor', 'matiz', 'saturacao', 'luminosidade'],
    durationLabel: '2 min',
    illustrationId: 'paint_materials',
    relatedTutorialId: 'tut_paint_face',
  },
  {
    id: 'art_paint_face',
    moduleId: 'mod_3_pintura_materiais',
    title: 'Como pintar uma face',
    question: 'Como pintar apenas um lado de um bloco?',
    summary:
      'Use Pintar (P) no modo Face para aplicar cor, material PBR e textura em cada lado separadamente.',
    content:
      'No Studio, cada uma das 6 faces de um bloco (+X, -X, +Y, -Y, +Z, -Z) é independente. Você pode pintar a frente de um bloco sem alterar as laterais nem a parte traseira.',
    steps: [
      'Ative Pintar (P) e selecione o modo "Face".',
      'Escolha a cor e o material desejados e clique diretamente na face do bloco na viewport 3D.',
      'Use "Copiar" e "Colar" para transferir rapidamente cor, material e textura de uma face para outra.',
    ],
    practicalTip:
      'Segure Shift+Clique em várias faces (ou use o submodo Seleção) para pintar dezenas de faces ao mesmo tempo.',
    whereInEditor: 'Pintura e Materiais → Pintar (P) → modo Face.',
    keywords: ['pintar face', 'como pintar um bloco', 'pintar', 'face', 'lado', 'copiar face'],
    durationLabel: '2 min',
    illustrationId: 'paint_materials',
    relatedTutorialId: 'tut_paint_face',
  },
  {
    id: 'art_paint_cells',
    moduleId: 'mod_3_pintura_materiais',
    title: 'Como pintar células individuais',
    question: 'Como fazer pixel art 3D pintando células individuais na superfície?',
    summary:
      'Ative o modo Célula, escolha a resolução (1×1 até 16×16 ou personalizada) e pinte quadradinhos diretamente no bloco.',
    content:
      'A pintura por células transforma qualquer face em uma grade editável de pixel art mantendo o bloco como uma única peça geométrica. Cada face do mesmo bloco pode ter sua própria resolução (por exemplo, 8×8 na frente e 1×1 atrás).',
    steps: [
      'Ative Pintar (P) e clique no modo "Célula".',
      'Escolha a resolução da grade (2×2, 4×4, 6×6, 8×8, 16×16 ou personalizada) e aplique à face ou ao bloco.',
      'Clique em um quadradinho para pintar uma célula ou clique e arraste sobre a superfície para pintar várias células.',
      'Use a Borracha para apagar células e o botão de olho para ocultar a grade e inspecionar o resultado final.',
    ],
    practicalTip:
      'A pintura por células funciona inclusive em blocos retangulares, subdivididos e rotacionados em qualquer ângulo.',
    whereInEditor: 'Pintura e Materiais → Pintar (P) → modo Célula.',
    keywords: ['celula', 'célula', 'pixel art', 'grade', 'resolucao', '6x6', '8x8', '16x16', 'pintura por celulas'],
    durationLabel: '3 min',
    illustrationId: 'paint_materials',
    relatedTutorialId: 'tut_paint_cells',
  },
  {
    id: 'art_paint_full_fill',
    moduleId: 'mod_3_pintura_materiais',
    title: 'Como preencher uma face inteira ou todo o bloco',
    question: 'Como aplicar preenchimento integral sem perder detalhes pintados?',
    summary:
      'Use o Balde para preencher uma face inteira ou todas as 6 faces, escolhendo Substituir ou Preservar células pintadas.',
    content:
      'Você pode alternar livremente entre pintura individual de células e preenchimento integral. O controle de preenchimento permite escolher entre substituir tudo ou preencher apenas o fundo preservando as células já pintadas.',
    steps: [
      'Selecione o submodo "Balde" em Pintura de Superfície.',
      'Escolha "Substituir tudo" (pinta a face inteira uniformemente) ou "Preservar pintadas" (pinta só o fundo sem apagar seus detalhes).',
      'No modo Face, clique na face desejada; no modo Bloco, clique no bloco para preencher todas as 6 faces de uma vez.',
    ],
    practicalTip:
      'Com um bloco selecionado, você também pode usar o botão "Preencher 6 faces" diretamente no painel de Pintura.',
    whereInEditor: 'Pintura e Materiais → submodo Balde / modo Bloco.',
    keywords: ['preencher', 'balde', 'face inteira', 'todas as faces', 'preservar', 'substituir', 'borracha'],
    durationLabel: '2 min',
    illustrationId: 'paint_materials',
    relatedTutorialId: 'tut_paint_face',
  },
  {
    id: 'art_paint_eyedropper',
    moduleId: 'mod_3_pintura_materiais',
    title: 'Como utilizar o conta-gotas',
    question: 'Como capturar uma cor já aplicada no modelo ou nas paletas?',
    summary:
      'Ative o Conta-gotas (I) e clique sobre qualquer célula, face ou amostra para reutilizar sua cor e material.',
    content:
      'O Conta-gotas (tecla I) lê exatamente a cor e o material PBR da célula ou face sob o cursor na viewport 3D — e também captura cores ao clicar em amostras de paleta enquanto ativo.',
    steps: [
      'Pressione I ou clique no botão Conta-gotas no cabeçalho do painel de cores.',
      'Clique sobre qualquer célula pintada ou face no modelo 3D.',
      'A cor capturada vira imediatamente a cor ativa e entra em Cores Recentes, pronta para pintar com P.',
    ],
    practicalTip:
      'Em faces com pintura por células, o conta-gotas captura a cor exata da célula sob o cursor, não apenas a cor base do bloco.',
    whereInEditor: 'Pintura e Materiais → Conta-gotas (I) ou cabeçalho de Cores.',
    keywords: ['conta-gotas', 'conta gotas', 'capturar cor', 'pipeta', 'eyedropper', 'copiar cor', 'i'],
    durationLabel: '1 min',
    illustrationId: 'paint_materials',
    relatedTutorialId: 'tut_paint_face',
  },
  {
    id: 'art_paint_materials',
    moduleId: 'mod_3_pintura_materiais',
    title: 'Como organizar materiais',
    question: 'Como criar e ajustar materiais PBR (metal, madeira, tecido, brilho)?',
    summary:
      'Personalize Rugosidade, Metalicidade, Opacidade e Brilho Emissivo ou crie novos materiais PBR.',
    content:
      'Materiais PBR controlam o comportamento físico da luz na superfície. O Studio já inclui materiais prontos (Argila Fosca, Aço Forjado, Ouro Polido, Madeira, Pedra, Cristal Arcano e Brasa) e permite criar novos materiais reutilizáveis.',
    steps: [
      'Na seção Material PBR (categoria Pintura), escolha um material na lista ou clique em "+ Novo".',
      'Ajuste Rugosidade (0 = espelhado, 1 = totalmente fosco) e Metalicidade (0 = não metal, 1 = metal).',
      'Ajuste Opacidade para peças translúcidas e Emissivo para cristais, runas e olhos brilhantes.',
    ],
    practicalTip:
      'Cada célula ou face pode combinar qualquer cor da paleta com qualquer material PBR.',
    whereInEditor: 'Pintura e Materiais → Material PBR.',
    keywords: ['material', 'materiais', 'pbr', 'rugosidade', 'metalicidade', 'emissivo', 'brilho', 'textura'],
    durationLabel: '2 min',
    illustrationId: 'paint_materials',
    relatedTutorialId: 'tut_paint_face',
  },

  // ===================== MÓDULO 4 — CRIAÇÃO DE PERSONAGENS =====================
  {
    id: 'art_char_base_body',
    moduleId: 'mod_4_personagens',
    title: 'Utilizando o corpo-base',
    question: 'Como adicionar ou substituir um corpo-base pronto no personagem?',
    summary:
      'Acelere a criação inserindo um corpo-base proporcionado já vinculado às partes do esqueleto.',
    content:
      'Em projetos Entity Studio, você pode começar do zero sobre o esqueleto fino ou inserir um Corpo-Base pronto (como Humanoide Padrão ou Estilizado) que gera os blocos iniciais já ligados a cada membro.',
    steps: [
      'Crie um projeto Entity Studio (Humanoid) e abra a categoria Anatomia ou a aba Partes no Inspetor.',
      'Na seção Corpo-Base, escolha o preset desejado e clique para adicionar ou substituir.',
      'Edite, esculpa e pinte livremente os blocos gerados como qualquer bloco normal.',
    ],
    practicalTip:
      'Você pode remover apenas a geometria do corpo-base a qualquer momento sem perder o esqueleto.',
    whereInEditor: 'Anatomia e Esqueleto / Inspetor Direito → aba Partes → Corpo-Base.',
    keywords: ['corpo-base', 'corpo base', 'base body', 'personagem', 'como criar um personagem', 'humanoide'],
    durationLabel: '2 min',
    illustrationId: 'create_humanoid',
    relatedTutorialId: 'tut_basic_character',
  },
  {
    id: 'art_char_anatomy',
    moduleId: 'mod_4_personagens',
    title: 'Criando anatomia',
    question: 'Como modelar anatomia e subgrupos (armaduras, roupas, acessórios)?',
    summary:
      'Modele diretamente sobre cada membro e crie subgrupos anatômicos vinculados às articulações.',
    content:
      'Ao modelar um personagem, selecione a parte alvo (ex.: Tronco, Cabeça, Antebraço direito) para que todo bloco novo fique vinculado àquela articulação. Para capas, ombreiras ou acessórios, você pode criar subgrupos anatômicos vinculados ao mesmo osso.',
    steps: [
      'Selecione a parte desejada na viewport 3D ou na lista de Partes.',
      'Use Construir (B) para esculpir o volume e altere L×A×P para acompanhar as proporções do membro.',
      'Oculte partes vizinhas temporariamente (ícone de olho) para alcançar áreas internas como axilas ou pescoço.',
    ],
    practicalTip:
      'O diagnóstico de vínculos alerta automaticamente se existir algum bloco solto sem ligação a uma articulação.',
    whereInEditor: 'Categoria Anatomia e Inspetor Direito → aba Partes.',
    keywords: ['anatomia', 'personagem', 'armadura', 'subgrupo', 'vinculo', 'esculpir', 'como criar um personagem'],
    durationLabel: '3 min',
    illustrationId: 'multi_part',
    relatedTutorialId: 'humanoid_first_character',
  },
  {
    id: 'art_char_body_parts',
    moduleId: 'mod_4_personagens',
    title: 'Trabalhando com partes do corpo',
    question: 'Como selecionar, isolar, ocultar, duplicar e espelhar partes do corpo?',
    summary:
      'Gerencie cada membro de forma independente para modelar com clareza e rapidez.',
    content:
      'Cada membro do humanoide funciona como um componente independente. Você pode isolar apenas um braço para focar nos detalhes, espelhar a geometria pronta para o lado oposto ou adicionar partes filhas extras (como asas, cauda ou chifres).',
    steps: [
      'Clique no ícone de olho para esconder/mostrar uma parte sem apagar seus blocos.',
      'Use "Isolar" para trabalhar exclusivamente na parte ativa e clique novamente para ver o corpo inteiro.',
      'Use "Espelhar lado" para copiar a geometria de um braço ou perna para o membro simétrico.',
    ],
    practicalTip:
      'Segure Alt+Clique em qualquer membro na viewport para trocar rapidamente de parte sem sair da ferramenta atual.',
    whereInEditor: 'Inspetor Direito → Partes e barra superior da Viewport.',
    keywords: ['partes', 'isolar', 'esconder', 'ocultar', 'membro', 'braco', 'perna', 'cabeca', 'tronco'],
    durationLabel: '2 min',
    illustrationId: 'visibility_concept',
    relatedTutorialId: 'humanoid_first_character',
  },
  {
    id: 'art_char_skeleton',
    moduleId: 'mod_4_personagens',
    title: 'Entendendo o esqueleto',
    question: 'Como funciona a hierarquia pai → filho do esqueleto?',
    summary:
      'Compreenda ossos, ligações entre membros e como o movimento se propaga pela hierarquia.',
    content:
      'O esqueleto conecta as partes em árvore: Pelve → Tronco → Ombros → Braços → Antebraços → Mãos, além de Pescoço → Cabeça e Coxas → Canelas → Pés. Quando uma parte pai gira, todas as partes filhas acompanham naturalmente.',
    steps: [
      'Na categoria Anatomia, ative a exibição de Esqueleto e Articulações para ver as hastes e juntas azuis.',
      'Clique em "Adicionar parte filha" no inspetor Partes para anexar elementos extras (ex.: capa no Tronco ou rabo na Pelve).',
      'Use o modo "Testar Articulações" para validar o movimento completo antes de finalizar.',
    ],
    practicalTip:
      'Você pode desligar visualmente as hastes do esqueleto a qualquer momento para apreciar o visual limpo do personagem.',
    whereInEditor: 'Categoria Anatomia e Inspetor Direito → Partes.',
    keywords: ['esqueleto', 'ossos', 'hierarquia', 'rig', 'entity studio', 'humanoide'],
    durationLabel: '3 min',
    illustrationId: 'skeleton_anatomy',
    relatedTutorialId: 'tut_use_skeleton',
  },
  {
    id: 'art_char_joints_pivots',
    moduleId: 'mod_4_personagens',
    title: 'Configurando articulações e pivôs',
    question: 'Como ajustar pivôs, eixos permitidos e limites de rotação das articulações?',
    summary:
      'Configure exatamente onde cada junta dobra e teste limites seguros de movimento.',
    content:
      'No modo Pivôs (Anatomia), você pode reposicionar o ponto exato de rotação de qualquer articulação, usar "Centralizar pivô" e definir limites angulares mínimos e máximos nos eixos X, Y e Z.',
    steps: [
      'Mude o modo do Entity Studio para "Pivôs".',
      'Selecione a parte desejada e arraste o gizmo do pivô na viewport ou digite X, Y, Z no Inspetor.',
      'Volte para "Testar Articulações" para dobrar a junta e conferir se os blocos giram sem desalinhar.',
    ],
    practicalTip:
      'Sempre clique em "Resetar Pose" após testar as articulações para voltar à pose T neutra.',
    whereInEditor: 'Anatomia → Modos Pivôs / Testar Articulações e Inspetor → Partes.',
    keywords: ['articulacao', 'articulacoes', 'pivo', 'junta', 'limite', 'pose', 'dobrar'],
    durationLabel: '3 min',
    illustrationId: 'joint_concept',
    relatedTutorialId: 'tut_use_skeleton',
  },
  {
    id: 'art_char_prepare_export',
    moduleId: 'mod_4_personagens',
    title: 'Preparando um personagem para exportação',
    question: 'O que conferir antes de exportar um personagem para jogos ou Web?',
    summary:
      'Checklist rápido: vínculos de blocos, pose neutra, pontos de conexão e escolha entre .mfs e .glb.',
    content:
      'Antes de exportar seu personagem, verifique se todos os blocos estão vinculados às suas partes, se a pose está resetada em pose neutra e se os pontos de conexão (como mão direita para armas) estão posicionados.',
    steps: [
      'Verifique no Inspetor → Partes se não há blocos soltos sem vínculo.',
      'Clique em "Restaurar visibilidade" e "Resetar Pose" para garantir todas as peças visíveis na pose padrão.',
      'Salve uma cópia editável em .mfs e depois clique em "Exportar" para gerar o .glb com hierarquia preservada.',
    ],
    practicalTip:
      'Pontos de conexão (Anchors) também são exportados na hierarquia do GLB para encaixar espadas, escudos e chapéus no motor de jogo.',
    whereInEditor: 'Inspetor → Partes e Barra Superior → Exportar.',
    keywords: ['exportar personagem', 'preparar', 'anchor', 'ponto de conexao', 'glb', 'jogos'],
    durationLabel: '2 min',
    illustrationId: 'save_mfs',
    relatedTutorialId: 'tut_export_model',
  },

  // ===================== MÓDULO 5 — ORGANIZAÇÃO DE PROJETOS =====================
  {
    id: 'art_org_objects',
    moduleId: 'mod_5_organizacao',
    title: 'Organizando objetos na cena',
    question: 'Como manter projetos com muitos blocos fáceis de editar?',
    summary:
      'Use camadas, grupos e a aba Cena para visualizar estatísticas e controlar a estrutura do projeto.',
    content:
      'À medida que o modelo cresce, separar elementos por função (ex.: Base, Telhado, Detalhes, Iluminação) evita seleções acidentais e agiliza alterações de cor e material.',
    steps: [
      'Abra a categoria Cena na barra esquerda para ver o resumo da cena, camadas e atalhos rápidos.',
      'Use a aba "Grupos" no Inspetor para organizar os blocos em conjuntos lógicos.',
      'Configure o tipo de ativo e metadados na aba "Ativo" para manter o projeto documentado.',
    ],
    practicalTip:
      'Você pode aplicar um material PBR inteiro a um grupo de uma só vez pelo Inspetor → Grupos.',
    whereInEditor: 'Categoria Cena e Inspetor Direito → Grupos / Ativo.',
    keywords: ['organizar', 'cena', 'objetos', 'camadas', 'estrutura', 'projeto'],
    durationLabel: '2 min',
    illustrationId: 'visibility_concept',
  },
  {
    id: 'art_org_groups',
    moduleId: 'mod_5_organizacao',
    title: 'Utilizando grupos',
    question: 'Como criar grupos, atribuir blocos e mover ou duplicar grupos inteiros?',
    summary:
      'Agrupe blocos relacionados para selecionar, mover, duplicar, ocultar ou bloquear em conjunto.',
    content:
      'Grupos reúnem múltiplos blocos sob um mesmo nome. A partir de um grupo, você pode selecionar todos os seus blocos em um clique, deslocar o conjunto nos eixos X/Y/Z ou duplicar toda a subestrutura.',
    steps: [
      'No Inspetor → Grupos (ou na categoria Cena), digite um nome e clique em criar grupo.',
      'Selecione os blocos desejados na viewport e clique em "Atribuir seleção ao grupo".',
      'Use os controles do grupo para selecionar, mover, duplicar, ocultar ou bloquear todos os blocos dele.',
    ],
    practicalTip:
      'Defina um grupo como "ativo" antes de construir para que todos os blocos novos já nasçam dentro dele.',
    whereInEditor: 'Categoria Cena e Inspetor Direito → aba Grupos.',
    keywords: ['grupos', 'grupo', 'agrupar', 'atribuir', 'selecionar grupo'],
    durationLabel: '2 min',
    illustrationId: 'multi_part',
  },
  {
    id: 'art_org_hierarchy',
    moduleId: 'mod_5_organizacao',
    title: 'Gerenciando a hierarquia',
    question: 'Como reordenar grupos e gerenciar a hierarquia de partes?',
    summary:
      'Reorganize a ordem dos grupos e a relação pai/filho entre partes no Entity Studio.',
    content:
      'Tanto em projetos de objetos (Grupos e Camadas) quanto em personagens (árvore de Partes), você controla a ordem de exibição e a estrutura hierárquica diretamente no Inspetor.',
    steps: [
      'Em Grupos: use as setas para cima e para baixo para organizar a ordem da lista.',
      'Em Partes (Entity Studio): crie partes filhas, reordene irmãos ou altere o pai de uma parte no painel de detalhes.',
      'Use o ícone de cadeado para proteger grupos ou camadas prontas contra edições acidentais.',
    ],
    practicalTip:
      'Bloquear uma camada ou grupo impede que você apague ou pinte esses blocos sem querer enquanto detalha outra área.',
    whereInEditor: 'Inspetor Direito → abas Partes e Grupos.',
    keywords: ['hierarquia', 'reordenar', 'bloqueio', 'bloquear', 'cadeado', 'visibilidade'],
    durationLabel: '2 min',
    illustrationId: 'skeleton_anatomy',
  },
  {
    id: 'art_org_renaming',
    moduleId: 'mod_5_organizacao',
    title: 'Renomeando elementos',
    question: 'Como renomear o projeto, grupos, partes e materiais?',
    summary:
      'Dê nomes descritivos em português para facilitar a manutenção e a exportação organizada.',
    content:
      'Nomes claros ajudam você a encontrar peças rapidamente e também são preservados nos nós da exportação GLB/GLTF.',
    steps: [
      'Projeto: clique diretamente no campo de nome na barra superior.',
      'Grupos: clique no botão de editar ao lado do grupo na aba Grupos.',
      'Partes e Pontos de Conexão: selecione a parte na aba Partes e altere o nome no painel de propriedades.',
    ],
    practicalTip:
      'Evite nomes genéricos como "Grupo 1" ou "Parte 2" — prefira nomes claros como "Cabo_Espada" ou "Ombreira_Direita".',
    whereInEditor: 'Barra Superior (nome do projeto) e Inspetor → Partes / Grupos.',
    keywords: ['renomear', 'nome', 'editar nome', 'projeto', 'grupo', 'parte'],
    durationLabel: '1 min',
    illustrationId: 'part_selection',
  },
  {
    id: 'art_org_clean_projects',
    moduleId: 'mod_5_organizacao',
    title: 'Mantendo projetos organizados',
    question: 'Boas práticas para manter projetos limpos e rápidos?',
    summary:
      'Una blocos redundantes, use pintura por células em superfícies planas e organize por camadas.',
    content:
      'Projetos bem estruturados são mais fáceis de evoluir e geram malhas mais leves para jogos. Combine blocos retangulares, pintura por células e grupos nomeados desde o início.',
    steps: [
      'Bloqueie primeiro as formas grandes e só subdivida onde realmente precisar de relevo.',
      'Prefira pintura por células (4×4, 6×6, 8×8) para desenhos planos em vez de criar centenas de blocos 1×1×1.',
      'Salve versões intermediárias com Arquivos → Salvar como (Duplicar) antes de grandes mudanças.',
    ],
    practicalTip:
      'Use o contador de blocos e volume no rodapé para acompanhar a complexidade do seu modelo.',
    whereInEditor: 'Rodapé, Categoria Cena e Categoria Modelagem.',
    keywords: ['boas praticas', 'organizado', 'desempenho', 'performance', 'leve', 'limpo'],
    durationLabel: '2 min',
    illustrationId: 'assemble_view',
  },

  // ===================== MÓDULO 6 — IMPORTAÇÃO E EXPORTAÇÃO =====================
  {
    id: 'art_io_mfs',
    moduleId: 'mod_6_importacao_exportacao',
    title: 'Entendendo o formato MFS',
    question: 'O que é o formato .mfs e o que ele preserva?',
    summary:
      'Formato nativo editável do MYTHFORGE VOXEL STUDIO com preservação integral de blocos, células, materiais e rig.',
    content:
      'O arquivo .mfs (MythForge Studio) é o formato principal de projeto editável. Ele guarda dimensões exatas dos blocos, transformações decimais, pintura por face e por células (resoluções e cores), materiais PBR, grupos, camadas, corpo-base, esqueleto, pivôs e pontos de conexão.',
    steps: [
      'Clique em ".mfs" na barra superior ou em Arquivos → Exportar .mfs para baixar o arquivo.',
      'Guarde o .mfs sempre que quiser continuar editando o projeto no futuro.',
    ],
    practicalTip:
      'Projetos .mfs antigos são migrados automaticamente ao abrir, sem perder blocos nem pinturas anteriores.',
    whereInEditor: 'Barra Superior → .mfs e Categoria Arquivos.',
    keywords: ['mfs', 'formato mfs', 'como salvar', 'editavel', 'projeto'],
    durationLabel: '2 min',
    illustrationId: 'save_mfs',
    relatedTutorialId: 'tut_export_model',
  },
  {
    id: 'art_io_open_projects',
    moduleId: 'mod_6_importacao_exportacao',
    title: 'Abrindo projetos existentes',
    question: 'Como abrir projetos salvos localmente ou duplicar projetos antigos?',
    summary:
      'Acesse todos os projetos salvos no navegador na janela Abrir, com opção de abrir, duplicar ou excluir.',
    content:
      'Todos os projetos salvos com "Salvar" (Ctrl+S) ficam listados na janela Abrir com data da última edição e contagem de blocos.',
    steps: [
      'Clique em "Abrir" na categoria Arquivos (ou no menu Arquivo da barra superior).',
      'Clique no projeto desejado para carregá-lo imediatamente na viewport.',
      'Você também pode duplicar um projeto salvo diretamente pela lista antes de editá-lo.',
    ],
    practicalTip:
      'Para transferir um projeto entre navegadores ou computadores, exporte-o em .mfs e importe no destino.',
    whereInEditor: 'Menu Arquivo → Abrir ou Categoria Arquivos → Abrir Projeto.',
    keywords: ['abrir', 'projetos salvos', 'reabrir', 'lista', 'carregar'],
    durationLabel: '1 min',
    illustrationId: 'save_mfs',
    relatedTutorialId: 'tut_export_model',
  },
  {
    id: 'art_io_import',
    moduleId: 'mod_6_importacao_exportacao',
    title: 'Importando modelos (.MFS)',
    question: 'Como importar um arquivo .mfs do computador para o Studio?',
    summary:
      'Carregue arquivos .mfs externos preservando geometria, pintura por células, materiais e esqueleto.',
    content:
      'Você pode abrir qualquer arquivo .mfs vindo de outro computador ou backup diretamente pela opção de importação.',
    steps: [
      'Clique em Arquivos → Importar .mfs (ou abra a janela Abrir e selecione "Importar arquivo .mfs").',
      'Escolha o arquivo .mfs no seu computador.',
      'O Studio valida a estrutura, restaura materiais, células e esqueleto e enquadra o modelo automaticamente.',
    ],
    practicalTip:
      'Arquivos .mfs de versões anteriores continuam totalmente compatíveis e são atualizados em memória com segurança.',
    whereInEditor: 'Categoria Arquivos → Importar .mfs ou janela Abrir.',
    keywords: ['importar', 'abrir arquivo', 'carregar mfs', 'computador', 'upload'],
    durationLabel: '2 min',
    illustrationId: 'save_mfs',
    relatedTutorialId: 'tut_export_model',
  },
  {
    id: 'art_io_glb',
    moduleId: 'mod_6_importacao_exportacao',
    title: 'Exportando GLB (3D / Jogos / Web)',
    question: 'Como exportar meu modelo para GLB, GLTF ou imagem PNG/WebP?',
    summary:
      'Gere arquivos .glb otimizados com texturas de células embutidas, materiais PBR e hierarquia.',
    content:
      'A janela de Exportação permite gerar modelos 3D padrão de mercado (.glb binário único ou .gltf) e imagens renderizadas (.png / .webp) do seu ativo.',
    steps: [
      'Clique em "Exportar" na barra superior ou em Arquivos → Exportar 3D / GLB.',
      'Escolha o perfil (Jogo ou Web) e o formato (.glb recomendado por embutir texturas em um único arquivo).',
      'Clique para gerar e baixar o arquivo pronto para Blender, Unity, Unreal, Godot ou Web.',
    ],
    practicalTip:
      'Faces com pintura por células são convertidas automaticamente em texturas PNG nítidas dentro do .glb, sem multiplicar triângulos.',
    whereInEditor: 'Barra Superior → Exportar e Categoria Arquivos → Exportar 3D / GLB.',
    keywords: ['exportar', 'como exportar', 'glb', 'gltf', 'png', 'webp', 'unity', 'unreal', 'blender', 'godot'],
    durationLabel: '2 min',
    illustrationId: 'save_mfs',
    relatedTutorialId: 'tut_export_model',
  },
  {
    id: 'art_io_compatibility',
    moduleId: 'mod_6_importacao_exportacao',
    title: 'Entendendo limitações e compatibilidade',
    question: 'Qual a diferença entre .mfs e .glb e o que observar na compatibilidade?',
    summary:
      'Saiba quando usar .mfs (edição futura) e .glb (uso em engines) e como preservar cores e escalas.',
    content:
      'O arquivo .glb é ideal para consumir o modelo finalizado em motores de jogo e sites, mas não mantém a edição de grade voxel original. Por isso, sempre guarde o .mfs como arquivo-fonte editável.',
    steps: [
      'Use .mfs para continuar editando blocos, dimensões L×A×P e células individuais no Studio.',
      'Use .glb para publicar ou importar no Unity, Godot, Unreal, Blender e Three.js.',
      'Em modelos com pintura por células, prefira .glb para manter todas as texturas embutidas sem arquivos externos soltos.',
    ],
    practicalTip:
      'A escala física (1 u = 0,8 cm) e o pivô configurado na aba Ativo são respeitados na exportação.',
    whereInEditor: 'Janela Exportar → configurações de perfil e escala.',
    keywords: ['compatibilidade', 'limitacoes', 'diferenca', 'mfs vs glb', 'texturas', 'escala'],
    durationLabel: '2 min',
    illustrationId: 'save_mfs',
    relatedTutorialId: 'tut_export_model',
  },
];

function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP_WORDS = new Set([
  'a',
  'o',
  'os',
  'as',
  'de',
  'do',
  'da',
  'dos',
  'das',
  'um',
  'uma',
  'uns',
  'umas',
  'em',
  'no',
  'na',
  'para',
  'por',
  'com',
  'e',
  'ou',
  'que',
  'como',
  'qual',
  'fazer',
  'meu',
  'minha',
]);

export function searchLearningContent(rawQuery: string): LearningSearchResult {
  const normalizedQuery = normalizeSearchText(rawQuery);
  if (!normalizedQuery) {
    return {
      articles: LEARNING_ARTICLES,
      tutorials: ALL_INTERACTIVE_TUTORIALS,
    };
  }

  const allTokens = normalizedQuery.split(' ').filter((t) => t.length >= 2);
  const meaningfulTokens = allTokens.filter((t) => !STOP_WORDS.has(t));
  const tokens = meaningfulTokens.length > 0 ? meaningfulTokens : allTokens;

  const scoredArticles = LEARNING_ARTICLES.map((article) => {
    const titleNorm = normalizeSearchText(article.title);
    const questionNorm = normalizeSearchText(article.question);
    const keywordsNorm = normalizeSearchText(article.keywords.join(' '));
    const bodyNorm = normalizeSearchText(
      `${article.summary} ${article.content} ${article.practicalTip} ${article.whereInEditor}`,
    );

    let score = 0;
    if (titleNorm.includes(normalizedQuery) || questionNorm.includes(normalizedQuery)) {
      score += 12;
    }
    if (keywordsNorm.includes(normalizedQuery)) {
      score += 10;
    }

    let matchedTokens = 0;
    for (const token of tokens) {
      let tokenHit = false;
      if (titleNorm.includes(token)) {
        score += 5;
        tokenHit = true;
      }
      if (questionNorm.includes(token)) {
        score += 4;
        tokenHit = true;
      }
      if (keywordsNorm.includes(token)) {
        score += 4;
        tokenHit = true;
      }
      if (bodyNorm.includes(token)) {
        score += 2;
        tokenHit = true;
      }
      if (tokenHit) matchedTokens += 1;
    }

    if (matchedTokens === tokens.length && tokens.length > 1) {
      score += 6;
    }

    return { article, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.article);

  const scoredTutorials = ALL_INTERACTIVE_TUTORIALS.map((tut) => {
    const titleNorm = normalizeSearchText(tut.title);
    const subNorm = normalizeSearchText(
      `${tut.subtitle} ${tut.category} ${tut.steps.map((s) => `${s.title} ${s.instruction}`).join(' ')}`,
    );

    let score = 0;
    if (titleNorm.includes(normalizedQuery)) score += 12;
    for (const token of tokens) {
      if (titleNorm.includes(token)) score += 5;
      if (subNorm.includes(token)) score += 2;
    }
    return { tut, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.tut);

  return {
    articles: scoredArticles,
    tutorials: scoredTutorials,
  };
}

export function getLearningArticleById(id: string | null | undefined): LearningArticle | null {
  if (!id) return null;
  return LEARNING_ARTICLES.find((a) => a.id === id) ?? null;
}

// Preserved legacy exports for full backward compatibility with existing tests and references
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
    kind: 'interactive',
    tutorialId: 'tut_first_block',
    durationLabel: '3 etapas · Guiado',
  },
  {
    id: 'cat_variable_sizes',
    title: 'Como utilizar voxels de tamanhos diferentes',
    category: 'Primeiros Passos',
    summary:
      'Combine cubos 1×1×1 com blocos retangulares (2×4×8, 1×2×4) usando a escala física 1 u = 0,8 cm.',
    kind: 'interactive',
    tutorialId: 'tut_modify_dimensions',
    durationLabel: '2 etapas · Guiado',
  },
  {
    id: 'cat_create_humanoid',
    title: 'Como criar um projeto Humanoid',
    category: 'Entity Studio · Humanoid',
    summary:
      'Abra Novo → Entity Studio → Humanoid para gerar o esqueleto-guia fino articulado em pose T neutra.',
    kind: 'interactive',
    tutorialId: 'tut_basic_character',
    durationLabel: '3 etapas · Guiado',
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
    title: 'Como utilizar ferramentas de pintura e células',
    category: 'Acabamento & Exportação',
    summary:
      'Aplique cores das 13 famílias, paletas personalizadas, pintura por células e materiais PBR.',
    kind: 'interactive',
    tutorialId: 'tut_paint_cells',
    durationLabel: '2 etapas · Guiado',
  },
  {
    id: 'cat_test_joints',
    title: 'Como testar articulações',
    category: 'Entity Studio · Humanoid',
    summary:
      'Use Testar Articulações para dobrar braços, joelhos e girar a cabeça verificando a hierarquia.',
    kind: 'interactive',
    tutorialId: 'tut_use_skeleton',
    durationLabel: '2 etapas · Guiado',
  },
  {
    id: 'cat_save_export',
    title: 'Como salvar e exportar o personagem',
    category: 'Acabamento & Exportação',
    summary:
      'Salve no formato .mfs preservando voxels, células, materiais, partes e pivôs, ou exporte GLB/GLTF.',
    kind: 'interactive',
    tutorialId: 'tut_export_model',
    durationLabel: '2 etapas · Guiado',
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
      'Nos projetos Humanoid os pivôs já vêm posicionados corretamente. Você só precisa ajustá-los no modo Pivôs se criar partes novas.',
    whereInEditor: 'Barra da viewport → "Pivô" ou Categoria Anatomia → Pivôs.',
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
    whereInEditor: 'Categoria Modelagem → "Dimensão do Bloco" (L / A / P e presets).',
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
    whereInEditor: 'Categoria Modelagem → "Simetria Eixo X (M)".',
    relatedSelector: '[data-testid="btn-symmetry-x"]',
    illustrationId: 'symmetry_concept',
  },
  {
    id: 'concept_paint_materials',
    title: 'Cores, Células e Materiais PBR',
    question: 'Como funcionam cores, pintura por células e materiais PBR?',
    category: 'Pintura & Exportação',
    answer:
      'Cada bloco, face ou célula individual pode ter sua própria cor (das 13 famílias, seletor personalizado ou paletas) e material PBR (Aço Forjado, Madeira, Pedra, Cristal, etc.), controlando brilho, rugosidade e efeito metálico.',
    practicalTip:
      'Use "Pintar (P)" no modo Célula para desenhar pixel art 3D ou no modo Face para preencher um lado inteiro, e "Conta-gotas (I)" para capturar cores.',
    whereInEditor: 'Categoria Pintura e Materiais → Pintar (P), Cores & Paletas e Material PBR.',
    relatedSelector: '[data-testid="tool-btn-paint"]',
    illustrationId: 'paint_materials',
  },
  {
    id: 'concept_save_mfs',
    title: 'Salvamento e formato .mfs',
    question: 'O que o arquivo .mfs salva do meu projeto?',
    category: 'Pintura & Exportação',
    answer:
      'O formato nativo .mfs preserva 100% do projeto editável: todos os blocos com dimensões L×A×P, pintura por face e células, materiais PBR, grupos, camadas, partes independentes, hierarquia de articulações e pivôs.',
    practicalTip:
      'Use ".mfs" na barra superior para baixar seu projeto editável ou "Exportar" quando quiser gerar GLB/GLTF e imagens.',
    whereInEditor: 'Barra Superior → "Salvar", ".mfs" e "Exportar" ou Categoria Arquivos.',
    relatedSelector: '[data-testid="btn-export-mfs"]',
    illustrationId: 'save_mfs',
  },
  {
    id: 'concept_studio_overview',
    title: 'Visão geral da interface',
    question: 'Como estão organizados os painéis do Studio?',
    category: 'Modelagem Voxel',
    answer:
      'À esquerda fica a barra de 5 categorias (Modelar, Pintar, Anatomia, Cena e Arquivos) com painel contextual redimensionável. No centro está a Viewport 3D ampla. À direita fica o Inspetor contextual (Seleção, Partes, Grupos e Ativo), também recolhível e redimensionável.',
    practicalTip:
      'Na viewport: arraste com o botão direito para girar a câmera, Shift + botão direito para mover e roda do mouse para dar zoom.',
    whereInEditor: 'Barra Superior, Categorias (esquerda), Viewport Central e Inspetor (direita).',
    relatedSelector: '[data-testid="cam-frame-btn"]',
    illustrationId: 'part_selection',
  },
];
