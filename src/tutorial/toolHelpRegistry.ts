export interface ToolContextualHelp {
  id: string;
  title: string;
  category: string;
  shortcut?: string;
  whatItDoes: string;
  whenToUse: string;
  howToUse: string;
  practicalExample: string;
  relatedTutorialId?: string;
  relatedArticleId?: string;
}

export const TOOL_HELP_REGISTRY: Record<string, ToolContextualHelp> = {
  build: {
    id: 'build',
    title: 'Construir Bloco',
    category: 'Modelagem',
    shortcut: 'B',
    whatItDoes:
      'Adiciona um novo bloco volumétrico (cubo ou retângulo) na grade ou encaixado diretamente na face de outro bloco.',
    whenToUse:
      'Sempre que quiser dar volume ao modelo — criar paredes, lâminas, escudos, armaduras ou partes do corpo.',
    howToUse:
      'Defina as dimensões Largura × Altura × Profundidade no painel esquerdo e clique sobre o piso ou sobre qualquer face existente.',
    practicalExample:
      'Use 2×6×2 para levantar um pilar ou braço em um único clique, depois troque para 1×1×1 para adicionar detalhes finos.',
    relatedTutorialId: 'tut_first_block',
    relatedArticleId: 'art_mod_create_blocks',
  },
  select: {
    id: 'select',
    title: 'Selecionar e Transformar 3D',
    category: 'Modelagem',
    shortcut: 'S',
    whatItDoes:
      'Seleciona um ou vários blocos (ou partes do esqueleto) e ativa o manipulador 3D para mover, girar ou escalar livremente.',
    whenToUse:
      'Para inspecionar dimensões, reposicionar peças com precisão ou aplicar operações em vários blocos ao mesmo tempo.',
    howToUse:
      'Clique em um bloco para selecioná-lo, segure Shift+Clique para somar vários blocos ou ative a seleção em caixa. Use W, E ou R para alternar o manipulador.',
    practicalExample:
      'Selecione todos os blocos de um escudo com Shift+Clique e use Girar (E) para incliná-lo em 25° no braço do personagem.',
    relatedTutorialId: 'tut_first_block',
    relatedArticleId: 'art_start_select',
  },
  gizmo_translate: {
    id: 'gizmo_translate',
    title: 'Mover 3D (Transformação Livre)',
    category: 'Modelagem',
    shortcut: 'W',
    whatItDoes:
      'Move blocos selecionados livremente pelos eixos X, Y e Z usando as setas do manipulador 3D na viewport.',
    whenToUse:
      'Quando precisar posicionar uma peça com liberdade contínua ou alinhar detalhes fora da grade rígida.',
    howToUse:
      'Com um bloco selecionado, pressione W e arraste uma das setas coloridas (vermelho = X, verde = Y, azul = Z) ou digite valores no Inspetor.',
    practicalExample:
      'Ajuste a altura exata de um capacete sobre a cabeça do personagem sem alterar sua forma.',
    relatedTutorialId: 'tut_first_block',
    relatedArticleId: 'art_mod_transforms',
  },
  gizmo_rotate: {
    id: 'gizmo_rotate',
    title: 'Girar 3D',
    category: 'Modelagem',
    shortcut: 'E',
    whatItDoes:
      'Rotaciona blocos selecionados em qualquer ângulo nos eixos X, Y e Z, em torno do pivô escolhido.',
    whenToUse:
      'Para criar ombros inclinados, telhados em ângulo, lâminas diagonais ou acessórios dinâmicos.',
    howToUse:
      'Selecione um ou mais blocos, pressione E e arraste os anéis de rotação na viewport ou insira o ângulo em graus no Inspetor.',
    practicalExample:
      'Incline duas placas retangulares em +30° e -30° para formar um telhado medieval.',
    relatedTutorialId: 'tut_first_block',
    relatedArticleId: 'art_mod_transforms',
  },
  gizmo_scale: {
    id: 'gizmo_scale',
    title: 'Escalar 3D',
    category: 'Modelagem',
    shortcut: 'R',
    whatItDoes:
      'Redimensiona proporcionalmente ou por eixo (X, Y, Z) o bloco selecionado preservando sua estrutura.',
    whenToUse:
      'Quando quiser alongar, achatar ou ajustar a escala visual de uma peça já modelada.',
    howToUse:
      'Pressione R com um bloco selecionado e arraste as alças na viewport. Ative "Travar proporção" para escalar todos os eixos juntos.',
    practicalExample:
      'Escalone um bloco decorativo no eixo Y para transformá-lo em um cristal alongado.',
    relatedTutorialId: 'tut_modify_dimensions',
    relatedArticleId: 'art_mod_transforms',
  },
  erase: {
    id: 'erase',
    title: 'Apagar Bloco',
    category: 'Modelagem',
    shortcut: 'Q',
    whatItDoes:
      'Remove imediatamente o bloco clicado na viewport 3D (com suporte a Desfazer via Ctrl+Z).',
    whenToUse:
      'Para esculpir recortes, remover excessos ou limpar blocos colocados por engano.',
    howToUse:
      'Ative Apagar (Q) e clique sobre qualquer bloco que deseja remover. Se a Simetria X estiver ativa, o bloco espelhado também será removido.',
    practicalExample:
      'Esculpa janelas ou aberturas em uma muralha removendo blocos específicos do centro.',
    relatedTutorialId: 'tut_first_block',
    relatedArticleId: 'art_mod_create_blocks',
  },
  move: {
    id: 'move',
    title: 'Mover por Face (Passo de Grade)',
    category: 'Modelagem',
    shortcut: 'G',
    whatItDoes:
      'Empurra ou puxa o bloco exatamente 1 unidade na direção da face clicada, mantendo encaixe perfeito na grade.',
    whenToUse:
      'Ideal para deslocamentos rápidos e alinhados de 1 em 1 unidade sem sair da grade voxel.',
    howToUse:
      'Clique em uma face para mover 1 unidade para fora; segure Shift+Clique para mover na direção oposta.',
    practicalExample:
      'Alinhe um bloco de ombreira exatamente 1 unidade para fora do tronco sem perder o encaixe.',
    relatedTutorialId: 'tut_first_block',
    relatedArticleId: 'art_mod_transforms',
  },
  resize: {
    id: 'resize',
    title: 'Redimensionar Face',
    category: 'Modelagem',
    shortcut: 'T',
    whatItDoes:
      'Expande (+1u) ou encolhe (-1u) diretamente a dimensão do bloco pela face em que você clicar.',
    whenToUse:
      'Para esticar ou encurtar uma parede, cabo ou bloco retangular sem precisar apagar e reconstruir.',
    howToUse:
      'Clique na face que deseja esticar para adicionar +1 unidade. Segure Shift+Clique para reduzir -1 unidade.',
    practicalExample:
      'Crie um bloco 2×2×2 e clique 4 vezes na face superior para transformá-lo em uma coluna 2×6×2.',
    relatedTutorialId: 'tut_modify_dimensions',
    relatedArticleId: 'art_mod_dimensions',
  },
  subdivide: {
    id: 'subdivide',
    title: 'Subdividir Bloco',
    category: 'Modelagem',
    shortcut: 'V',
    whatItDoes:
      'Divide um bloco grande em sub-blocos menores mantendo o mesmo volume total, cores e materiais.',
    whenToUse:
      'Quando você bloqueou a forma geral com blocos grandes e agora quer esculpir detalhes em partes específicas.',
    howToUse:
      'Ative Subdividir (V) e clique sobre um bloco maior que 1×1×1, ou clique em "Subdividir" no Inspetor de Seleção.',
    practicalExample:
      'Divida um bloco 4×4×4 em oito blocos 2×2×2 para remover apenas um canto e criar um chanfro.',
    relatedTutorialId: 'tut_modify_dimensions',
    relatedArticleId: 'art_mod_subdivide_merge',
  },
  merge: {
    id: 'merge',
    title: 'Unir Blocos',
    category: 'Modelagem',
    shortcut: 'U',
    whatItDoes:
      'Combina blocos adjacentes compatíveis em um único bloco retangular contínuo, deixando o projeto mais leve.',
    whenToUse:
      'Para otimizar superfícies planas feitas de vários blocos pequenos com a mesma cor e material.',
    howToUse:
      'Ative Unir (U) e clique em um bloco para uni-lo aos vizinhos compatíveis, ou selecione vários blocos e clique em "Unir".',
    practicalExample:
      'Una quatro cubos 2×2×2 alinhados em uma única viga 8×2×2 mais fácil de pintar e editar.',
    relatedTutorialId: 'tut_modify_dimensions',
    relatedArticleId: 'art_mod_subdivide_merge',
  },
  duplicate: {
    id: 'duplicate',
    title: 'Duplicar Bloco',
    category: 'Modelagem',
    shortcut: 'D',
    whatItDoes:
      'Cria uma cópia exata do bloco clicado (ou da seleção atual) preservando dimensões, cores, materiais e pintura de células.',
    whenToUse:
      'Para repetir elementos idênticos como pilares, janelas, adornos ou placas de armadura.',
    howToUse:
      'Ative Duplicar (D) e clique no bloco desejado para gerar a cópia ao lado da face clicada.',
    practicalExample:
      'Modele e pinte uma coluna decorada uma única vez e duplique-a para os quatro cantos de uma torre.',
    relatedTutorialId: 'tut_first_block',
    relatedArticleId: 'art_mod_create_blocks',
  },
  mirror: {
    id: 'mirror',
    title: 'Espelhar no Eixo X',
    category: 'Modelagem',
    shortcut: 'X',
    whatItDoes:
      'Cria uma cópia espelhada do bloco clicado no lado oposto do eixo central X.',
    whenToUse:
      'Quando você modelou apenas um lado de um objeto simétrico e quer gerar o lado oposto de uma só vez.',
    howToUse:
      'Ative Espelhar (X) e clique sobre o bloco (ou use o botão "Espelhar" no Inspetor de Seleção).',
    practicalExample:
      'Modele uma ombreira direita detalhada e use Espelhar para gerar automaticamente a ombreira esquerda.',
    relatedTutorialId: 'tut_first_block',
    relatedArticleId: 'art_mod_create_blocks',
  },
  random_brush: {
    id: 'random_brush',
    title: 'Pincel Aleatório',
    category: 'Modelagem',
    shortcut: 'N',
    whatItDoes:
      'Aplica variações controladas por semente ao redor do cursor 3D: posiciona blocos variados, esculpe remoções orgânicas ou pinta blocos, faces e células em lote.',
    whenToUse:
      'Para criar texturas naturais (pedra, madeira, musgo), desgaste orgânico, terrenos irregulares, armaduras gastas ou detalhes rápidos sem posicionar um bloco por vez.',
    howToUse:
      'Escolha a operação (Colocar, Remover ou Pintar), ajuste Raio, Intensidade, Distribuição e Seed, e clique ou arraste sobre o modelo ou piso na viewport 3D.',
    practicalExample:
      'Selecione Pintar → Célula com variação da cor base em pedra cinza e arraste sobre um muro para gerar tijolos e desgastes naturais instantaneamente.',
    relatedTutorialId: 'tut_paint_cells',
    relatedArticleId: 'art_mod_create_blocks',
  },
  paint: {
    id: 'paint',
    title: 'Pintura de Superfície (Face, Células e Bloco)',
    category: 'Pintura e Materiais',
    shortcut: 'P',
    whatItDoes:
      'Aplica a cor e o material ativos em células individuais (pixel art 3D), em uma face inteira, em todo o bloco ou nas faces selecionadas.',
    whenToUse:
      'Para colorir superfícies, desenhar olhos, brasões, tijolos ou aplicar materiais diferentes em cada lado do mesmo bloco.',
    howToUse:
      'Escolha o modo (Célula, Face, Bloco ou Seleção), escolha Pincel, Balde ou Borracha e clique ou arraste diretamente sobre o modelo 3D.',
    practicalExample:
      'Use o modo Célula em grade 6×6 para desenhar os olhos e a boca na face frontal da cabeça de um personagem.',
    relatedTutorialId: 'tut_paint_cells',
    relatedArticleId: 'art_paint_cells',
  },
  eyedropper: {
    id: 'eyedropper',
    title: 'Conta-gotas',
    category: 'Pintura e Materiais',
    shortcut: 'I',
    whatItDoes:
      'Captura a cor exata, o material PBR e a textura de qualquer célula ou face pintada no modelo 3D (ou de amostras da paleta).',
    whenToUse:
      'Quando quiser reutilizar uma cor já aplicada em outra parte do projeto sem precisar procurá-la manualmente.',
    howToUse:
      'Pressione I (ou clique no ícone de Conta-gotas) e clique diretamente na célula ou face desejada na viewport 3D.',
    practicalExample:
      'Capture o tom dourado já usado no cinto para reutilizá-lo na fivela da bota.',
    relatedTutorialId: 'tut_paint_face',
    relatedArticleId: 'art_paint_eyedropper',
  },
  pbr_material: {
    id: 'pbr_material',
    title: 'Materiais PBR (Acabamento de Superfície)',
    category: 'Pintura e Materiais',
    whatItDoes:
      'Define como a luz reage na superfície do bloco: fosco (argila/tecido), metálico (aço/ouro), translúcido ou luminoso (emissivo).',
    whenToUse:
      'Para diferenciar armaduras metálicas de roupas de tecido, madeira ou cristais mágicos brilhantes.',
    howToUse:
      'Escolha um material pronto na lista ou clique em "+ Novo" e ajuste Rugosidade (0 = liso/brilhante, 1 = fosco), Metalicidade, Opacidade e Brilho.',
    practicalExample:
      'Use "Aço Forjado" (metalicidade alta, rugosidade baixa) na lâmina de uma espada e "Madeira" no cabo.',
    relatedTutorialId: 'tut_paint_face',
    relatedArticleId: 'art_paint_materials',
  },
  cell_paint: {
    id: 'cell_paint',
    title: 'Pintura por Células (Grade na Face)',
    category: 'Pintura e Materiais',
    whatItDoes:
      'Divide visualmente a pintura de uma face em quadradinhos independentes (2×2, 4×4, 6×6, 8×8, 16×16 ou personalizada) sem alterar a geometria do bloco.',
    whenToUse:
      'Para criar pixel art, runas, expressões faciais ou detalhes finos mantendo o bloco como uma única peça leve.',
    howToUse:
      'Na ferramenta Pintar (P), selecione "Célula", defina a resolução desejada e clique ou arraste o cursor sobre os quadradinhos da face.',
    practicalExample:
      'Configure a face frontal de um escudo com grade 8×8 e desenhe um brasão sem adicionar novos blocos.',
    relatedTutorialId: 'tut_paint_cells',
    relatedArticleId: 'art_paint_cells',
  },
  pivot: {
    id: 'pivot',
    title: 'Pivô (Ponto de Rotação)',
    category: 'Modelagem / Anatomia',
    whatItDoes:
      'Define o ponto exato em torno do qual um objeto ou membro do personagem gira ou escala.',
    whenToUse:
      'Para alinhar a base de um modelo no chão (Ativo) ou posicionar corretamente o eixo de dobra de uma articulação (Ombro, Cotovelo, Joelho).',
    howToUse:
      'Ative a visualização do Pivô na viewport e ajuste suas coordenadas no Inspetor (aba Ativo para o modelo geral, ou modo Pivôs no Entity Studio).',
    practicalExample:
      'Alinhe o pivô de uma espada exatamente no centro do cabo para que ela encaixe na mão do personagem.',
    relatedTutorialId: 'tut_use_skeleton',
    relatedArticleId: 'art_mod_pivots',
  },
  skeleton: {
    id: 'skeleton',
    title: 'Esqueleto e Articulações (Entity Studio)',
    category: 'Anatomia e Esqueleto',
    whatItDoes:
      'Fornece uma hierarquia de partes e articulações (Cabeça, Tronco, Braços, Pernas) que se movem em conjunto para personagens e criaturas.',
    whenToUse:
      'Sempre que estiver criando personagens ou criaturas que precisam de poses, articulações e exportação pronta para animação.',
    howToUse:
      'Crie um projeto no modo Entity Studio (Humanoid), selecione cada parte para modelar seus blocos e use "Testar Articulações" para verificar as dobras.',
    practicalExample:
      'Modele o antebraço direito ligado ao cotovelo e teste a dobra do braço antes de exportar em GLB.',
    relatedTutorialId: 'tut_use_skeleton',
    relatedArticleId: 'art_char_skeleton',
  },
  mfs_format: {
    id: 'mfs_format',
    title: 'Formato Editável .MFS',
    category: 'Arquivos e Exportação',
    whatItDoes:
      'Salva 100% do projeto editável: blocos, dimensões, pintura por células, materiais PBR, grupos, camadas, esqueleto e pivôs.',
    whenToUse:
      'Sempre que quiser guardar um backup do projeto ou continuar editando em outro momento ou computador.',
    howToUse:
      'Clique em ".mfs" na barra superior ou em Arquivos → Exportar .mfs. Para reabrir, use Abrir → Importar arquivo .mfs.',
    practicalExample:
      'Salve a versão .mfs do seu herói antes de gerar o arquivo final .glb para o jogo.',
    relatedTutorialId: 'tut_export_model',
    relatedArticleId: 'art_io_mfs',
  },
  glb_export: {
    id: 'glb_export',
    title: 'Exportação 3D (.GLB / .GLTF)',
    category: 'Arquivos e Exportação',
    whatItDoes:
      'Gera um arquivo 3D otimizado com malha, materiais PBR, texturas de pintura por células e hierarquia pronto para motores de jogo e Web.',
    whenToUse:
      'Quando o modelo estiver pronto para usar no Unity, Unreal, Godot, Three.js, Blender ou visualização web.',
    howToUse:
      'Clique em "Exportar" na barra superior, escolha o perfil (Jogo ou Web) e baixe o arquivo .glb.',
    practicalExample:
      'Exporte um personagem humanoide com pintura por células em .glb com texturas embutidas em um único arquivo.',
    relatedTutorialId: 'tut_export_model',
    relatedArticleId: 'art_io_glb',
  },
};

export function getToolHelp(helpId: string): ToolContextualHelp | null {
  return TOOL_HELP_REGISTRY[helpId] ?? null;
}
