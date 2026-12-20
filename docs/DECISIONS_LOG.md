# Registro de Decisões Técnicas (ADR Log) — Browser Survivors

Este documento registra as decisões arquiteturais e de design técnico do projeto (**Architecture Decision Records**), detalhando o contexto, as alternativas avaliadas, a decisão tomada e os impactos esperados.

---

## ADR-001: Escolha da Engine e Stack Principal (Phaser 3 + TypeScript + Vite)

- **Data**: 2026-10-30
- **Status**: Aprovado (Etapa 0 concluída em 2026-10-30)
- **Contexto**:
  O jogo exige renderização 2D de alta performance no navegador para centenas de entidades simultâneas em pixel art, câmera top-down 3/4 com ordenação de profundidade (*Y-Sorting*), controle de input, áudio e interface de evolução, além de alta produtividade com agentes de IA.
- **Alternativas Consideradas**:
  1. **Phaser 3 + TypeScript + Vite**: Engine 2D completa com renderizador WebGL maduro, gerenciamento de cenas, câmera, animações e *tilemaps* integrados.
  2. **PixiJS v8 + bitECS + Vite**: Renderizador puro focado em velocidade bruta com arquitetura ECS baseada em arrays tipados (`SoA`).
  3. **HTML5 Canvas 2D Nativo + TypeScript**: Implementação do zero sem dependências de motor gráfico.
- **Divergências e Análise Crítica (Visão de Performance vs. Visão de Engenharia)**:
  - *Argumento pró-PixiJS + bitECS*: Maior teto teórico para milhares de sprites (5.000+), pois evita objetos JavaScript por entidade.
  - *Argumento pró-Phaser 3*: No escopo de um *Survivors-like* com 300 a 800 inimigos simultâneos, o gargalo no Phaser 3 nunca é o renderizador WebGL, mas sim o uso ingênuo de `Arcade.Physics` ($O(N^2)$) e a instanciação/destruição contínua de objetos (*Garbage Collection*). Com *Object Pooling* e *Spatial Hash Grid* customizado em TypeScript, o Phaser 3 entrega 60 FPS constantes enquanto economiza semanas de implementação de câmera, *tilemaps*, cenas, animações e UI. Além disso, modelos de IA possuem domínio muito mais consistente da API estável do Phaser 3.
- **Decisão**:
  Adotar **Phaser 3 + TypeScript (Strict) + Vite**.
- **Consequências**:
  - Rápida implementação do MVP com infraestrutura robusta de cenas, câmera e pixel art.
  - Necessidade de não utilizar colisão par-a-par pesada da física padrão para a horda (resolvido no ADR-002).

---

## ADR-002: Arquitetura Híbrida de Simulação com Spatial Hash Grid e Object Pooling

- **Data**: 2026-10-30
- **Status**: Aprovado (Etapa 0 concluída em 2026-10-30)
- **Contexto**:
  Centenas de inimigos perseguindo o jogador precisam evitar sobreposição total entre si (*separation*) e colidir com dezenas de projéteis a cada frame sem degradar o *frame time* (< 16.6ms para 60 FPS).
- **Alternativas Consideradas**:
  1. **Phaser Arcade Physics (`scene.physics.add.collider(enemies, enemies)`)**: Abordagem padrão do Phaser.
  2. **ECS Puro (bitECS / Miniplex)**: Substituir todas as entidades por componentes desconectados do Phaser.
  3. **Entidades Enxutas + Object Pools + `SpatialHashGrid` em TypeScript**: Manter classes leves de entidade (`Enemy`, `Projectile`, `XpGem`) gerenciadas por pools pré-alocados e indexadas a cada frame em uma grade espacial 2D (`SpatialHashGrid`).
- **Decisão**:
  Adotar a **Alternativa 3 (Object Pools + `SpatialHashGrid` próprio)**.
- **Justificativa**:
  - Testar colisão e separação usando `SpatialHashGrid` reduz a busca de vizinhos para $O(1)$ por célula (consultando apenas a célula atual e as 8 adjacentes).
  - *Object Pools* garantem **zero alocação de memória e zero Garbage Collection** durante o combate intenso.
  - Mantém o código altamente legível, testável unitariamente com Vitest (sem depender de contexto WebGL para testar colisões) e sem a complexidade excessiva de um ECS puro.

---

## ADR-003: Perspectiva Top-Down 3/4 Ortogonal com Y-Sorting Dinâmico (Sem Grade Isométrica)

- **Data**: 2026-10-30
- **Status**: Aprovado (Etapa 0 concluída em 2026-10-30)
- **Contexto**:
  O jogo requer sensação visual de profundidade 2.5D (câmera levemente inclinada vendo topo e frente dos personagens, sombras no chão e objetos com diferentes alturas), mantendo movimentação livre e natural em todas as direções.
- **Alternativas Consideradas**:
  1. **Projeção Isométrica Matemática (2:1 / Losangos)**: Transformação de coordenadas cartesianas para isométricas.
  2. **Perspectiva Top-Down 3/4 Ortogonal (Estilo RPG 2D Clássico/Moderno) com Y-Sorting e Footprints Elípticos**: Grade ortogonal alinhada aos eixos da tela, sprites desenhados em ângulo 3/4 ancorados nos pés `(0.5, 1.0)`, sombras elípticas em camada dedicada e `depth = BASE + y`.
  3. **Câmera 3D com Billboards (Three.js)**: Mundo 3D real com sprites 2D em pé.
- **Decisão**:
  Adotar a **Alternativa 2 (Top-Down 3/4 Ortogonal com Y-Sorting, Footprints na Base e Sombras Projetadas)**.
- **Justificativa**:
  - A grade isométrica tradicional distorce a movimentação em 8 direções, complica o *tiling* de arenas retangulares e adiciona transformações matriciais desnecessárias para um jogo de arena aberta.
  - A perspectiva 3/4 ortogonal entrega toda a riqueza visual de profundidade 2.5D desejada (passar atrás e na frente de objetos altos, sombras nos pés, projéteis com altura visual `zOffset`, áreas de efeito elípticas no chão) mantendo a matemática de movimentação e colisão rápida, intuitiva e precisa.

---

## ADR-004: Comunicação Mundo ↔ UI via EventBus Tipado e Cenas Paralelas

- **Data**: 2026-10-30
- **Status**: Aprovado (Etapa 0 concluída em 2026-10-30)
- **Contexto**:
  A interface do usuário (HUD, barra de XP, cronômetro, modal de *Level Up* e tela de *Game Over*) precisa permanecer fixa na tela enquanto a câmera do mundo se move, aplica zoom ou treme (*screen shake*).
- **Alternativas Consideradas**:
  1. **Elementos de UI dentro da `GameScene` com `setScrollFactor(0)`**: Mistura objetos de UI e de mundo na mesma câmera.
  2. **`UIScene` Paralela + `EventBus` Tipado**: Duas cenas Phaser rodando simultaneamente (`GameScene` para o mundo e `UIScene` para a interface), comunicando-se exclusivamente por eventos fortemente tipados.
  3. **UI Externa em DOM/HTML/React sobre o Canvas**: Camada HTML fora do Phaser.
- **Decisão**:
  Adotar a **Alternativa 2 (`UIScene` Paralela + `EventBus` Tipado)** (com flexibilidade para elementos modais limpos dentro da `UIScene`).
- **Justificativa**:
  - Isola completamente a UI de efeitos de câmera (`zoom`, `shake`, `fade`) aplicados na `GameScene`.
  - Mantém toda a estética unificada na mesma resolução pixel art e evita problemas de foco ou sincronização de redimensionamento entre DOM e Canvas.
  - Desacopla a lógica de combate da camada de apresentação.

---

## ADR-005: Modelagem Orientada a Dados (Data-Driven) Sem Abstrações Prematuras

- **Data**: 2026-10-30
- **Status**: Aprovado (Etapa 0 concluída em 2026-10-30)
- **Contexto**:
  O jogo precisa permitir expansão futura de personagens, inimigos, armas e melhorias, mas sem cair na armadilha de criar um motor de *scripting* complexo ou hierarquias profundas de herança antes mesmo de ter o MVP rodando.
- **Alternativas Consideradas**:
  1. **Herança Profunda de Classes** (`class FastEnemy extends BaseEnemy`, `class TankEnemy extends BaseEnemy`, etc.).
  2. **Sistema Genérico de Grafo de Efeitos / DSL Customizada**: Complexidade alta para o MVP.
  3. **Catálogos Tipados de Dados (`src/data/*.data.ts`) + Composição de Comportamentos**: Uma única classe `Enemy` e uma única estrutura de `WeaponController` parametrizadas por objetos de configuração tipados (`EnemyConfig`, `WeaponConfig`, `UpgradeConfig`).
- **Decisão**:
  Adotar a **Alternativa 3 (Catálogos Tipados de Dados + Composição)**.
- **Justificativa**:
  - Adicionar um novo inimigo ou ajustar balanceamento resume-se a adicionar/editar um bloco em `enemies.data.ts` ou `upgrades.data.ts`.
  - Mantém o código enxuto, fácil de testar e livre de abstrações especulativas.

---

## Registro de Mudanças Futuras

### ADR-006: Renderização HD-2D (Cenário 3D em Three.js + Sprites 2D Billboard estilo Octopath Traveler / Pokébonk)

- **Data**: 2026-10-30
- **Status**: Aprovado (Solicitado pelo usuário após avaliação visual do protótipo 2D)
- **Contexto**:
  A simulação 2D ortogonal pura não entregava a percepção espacial 3D desejada pelo usuário. O objetivo visual real segue o molde **HD-2D / 2.5D Híbrido** (*Octopath Traveler*, *Pokébonk*), onde **o cenário, chão, paredes, pilares, árvores, iluminação e câmera estão em um espaço 3D real com perspectiva**, enquanto **personagens, inimigos, projéteis e itens são sprites 2D em Pixel Art (Billboards)** posicionados em pé dentro do mundo 3D.
- **Decisão**:
  Integrar **Three.js (`THREE.WebGLRenderer` + `THREE.PerspectiveCamera`)** através do módulo `World3DRenderer` para renderizar todo o mundo 3D (malhas 3D de terreno, muralhas volumétricas, pilares 3D com iluminação, árvores 3D, neblina atmosférica e sombras) e renderizar todas as entidades (Jogador, Inimigos, Projéteis, Lâminas Orbitais e Gemas de XP) como **Billboards 2D em Pixel Art (`NearestFilter`, `alphaTest: 0.5`)** de pé sobre o plano `XZ` do mundo 3D. A camada Phaser (`GameScene` + `UIScene` com `transparent: true`) permanece orquestrando o loop de jogo, input, áudio e HUD sobreposto.
- **Consequências**:
  - Percepção imediata e autêntica de profundidade 3D, paralaxe real de paredes/pilares/árvores e oclusão via *Z-Buffer* de hardware da GPU.
  - Preserva 100% da lógica de simulação, `SpatialHashGrid`, `ObjectPool` (Zero-GC), combate, progressão e testes unitários já construídos.

