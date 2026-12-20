# Arquitetura Técnica — Browser Survivors

## 1. Avaliação e Recomendação da Stack Tecnológica

Para atender aos requisitos de um *Survivors-like* 2.5D em navegador (centenas de inimigos simultâneos, múltiplos projéteis, pixel art nítida, ordenação de profundidade Y-Sort e alta manutenibilidade por agentes de IA), avaliamos três abordagens principais para o ecossistema Web.

### 1.1. Comparativo de Alternativas

| Critério | **Opção A: Phaser 3 + TypeScript + Vite (Híbrido Data-Driven)** | **Opção B: PixiJS v8 + ECS Puro (bitECS) + Vite** | **Opção C: Canvas 2D Nativo / Engine Própria + TS** |
| :--- | :--- | :--- | :--- |
| **Desempenho (Centenas de Inimigos)** | **Excelente** (até 1.000+ sprites ativos a 60 FPS quando combinado com *Object Pooling* e *Spatial Hash Grid* próprio, evitando Arcade Physics pesado em $O(N^2)$). | **Máximo** (suporta 5.000+ sprites com arrays tipados em memória contígua), porém exige construir câmera, tilemaps e animações do zero. | **Baixo a Médio** (API Canvas 2D na CPU sofre gargalo severo de *draw calls* acima de algumas centenas de elementos com sombras e efeitos). |
| **Projéteis e Partículas** | **Excelente** via WebGL Batching nativo do Phaser 3 e emissores de partículas baseados em GPU/pools. | **Excelente**, mas requer implementação manual de gerenciadores de partículas e *pools*. | **Insuficiente** sem escrever um renderizador WebGL customizado. |
| **Pixel Art & Câmera 3/4** | **Nativo**: configuração `pixelArt: true`, `roundPixels: true`, controle de câmera com *lerp*, *zoom*, *deadzone*, *tilemaps* e `setDepth()` imediato. | **Bom**, mas exige bibliotecas extras ou código manual para câmera, *tilemaps* e controle de viewport. | **Trabalhoso**, sujeito a artefatos de *sub-pixel bleeding* e *tearing*. |
| **Manutenibilidade & Escopo MVP** | **Alta**: API madura, ciclo de vida de cenas consolidado, gerenciamento de *assets*, áudio e input prontos para uso. | **Média/Baixa**: `bitECS` usa arrays de índices numéricos (`SoA`) que dificultam leitura, depuração e manutenção para lógica de UI, armas variadas e estados. | **Baixa**: reinventar a roda consome tempo de engenharia com infraestrutura básica em vez de gameplay. |
| **Desenvolvimento com Agentes de IA (Gemini / Claude)** | **Ideal**: Phaser 3 + TypeScript possui a maior base de conhecimento estruturado nos modelos, resultando em código preciso, previsível e sem alucinações de API. | **Moderado**: PixiJS mudou significativamente a API entre v7 e v8; ECS de baixo nível gera código verboso e propenso a erros de sincronização de índice. | **Moderado**: embora simples no início, cresce de forma desorganizada à medida que surgem necessidades de áudio, cenas e *assets*. |

### 1.2. Recomendação Fundamentada

Recomendamos a **Opção A: TypeScript (Strict) + Phaser 3 (WebGL) + Vite**, utilizando uma **Arquitetura Híbrida Orientada a Dados com Spatial Hash Grid próprio**.

**Por que a abordagem Híbrida dentro do Phaser 3?**
O maior erro em jogos *Survivors-like* feitos em Phaser 3 é usar `Phaser.Physics.Arcade` padrão com verificações de colisão par-a-par entre centenas de inimigos ou instanciar/destruir `GameObjects` a cada frame (causando pausas de *Garbage Collection*).
Nossa arquitetura resolve isso na raiz:
1. Usamos o **Phaser 3** para o que ele faz com excelência: Renderização WebGL em lote (*Sprite Batching*), Animações, Câmera, Tilemaps, Input, Áudio e Cenas.
2. Usamos **Object Pools estritos** + uma **Grade de Hash Espacial (`SpatialHashGrid`) leve em TypeScript puro** para movimentação de horda, separação de inimigos (*boids separation*), busca de alvos próximos e detecção de colisão circular/elíptica no plano do chão.

---

## 2. Direção Técnica para a Perspectiva Top-Down 3/4 (2.5D)

A sensação de profundidade 2.5D será construída sem projeção isométrica complexa, utilizando quatro regras matemáticas e de renderização determinísticas:

### 2.1. Plano Lógico vs. Representação Visual
Toda a simulação física (movimento, distância, alcance de armas e colisões) ocorre em um plano 2D contínuo $(x, y)$.
Para compensar a inclinação visual da câmera 3/4 (~60°), podemos aplicar um fator de escala vertical opcional (`PERSPECTIVE_Y_RATIO = 0.75` a `0.85`) apenas nas elipses de alcance/colisão no chão ou manter círculos lógicos com *footprints* elípticos nos pés dos sprites.

### 2.2. Ponto de Ancoragem (Foot Origin) e Altura Visual (`zHeight`)
- Todo sprite de personagem, inimigo ou obstáculo é ancorado na base: `sprite.setOrigin(0.5, 1.0)`.
- A posição $(x, y)$ de uma entidade representa **exatamente onde seus pés tocam o chão**.
- Se uma entidade ou projétil estiver no ar a uma altura $z$ (`zOffset > 0`), seu sprite principal é desenhado em $(x, y - z)$, enquanto sua **sombra** permanece desenhada em $(x, y)$.

### 2.3. Ordenação de Profundidade (Depth Sorting / Y-Sorting)
Definimos camadas de profundidade (*Depth Layers*) fixas combinadas com ordenação contínua no eixo Y para a camada de entidades:

| Camada | Faixa de `depth` | Descrição |
| :--- | :--- | :--- |
| **Ground / Floor** | `0` – `99` | Chão da arena, detalhes planos de terreno (grama baixa, pedras no solo). |
| **Shadows & Ground FX** | `100` – `199` | Sombras elípticas projetadas por todas as entidades e indicadores de área no chão. |
| **Pickups (Chão)** | `200` – `299` | Gemas de XP e itens caídos no chão (ou ordenados junto às entidades por Y). |
| **World Entities (Y-Sorted)** | `1000 + y` | Jogador, inimigos, árvores, pilares, muros. A profundidade é atualizada dinamicamente via `sprite.setDepth(1000 + this.y)`. |
| **Airborne Projectiles & VFX** | `1000 + y + zPriority` | Projéteis e efeitos de impacto posicionados ligeiramente à frente da linha Y correspondente. |
| **Overhead / Canopy** | `50000+` | Elementos que ficam sempre acima de tudo (ex.: copas altas ou efeitos climáticos). |
| **UI / HUD** | Cena Separada (`UIScene`) | Renderizada em câmera fixa sobreposta, imune ao zoom ou movimento da câmera do mundo. |

### 2.4. Separação entre *Footprint* (Colisão Física) e *Hurtbox* (Combate)
Cada entidade possui dois volumes independentes:
1. **`footprint` (Raio no Chão)**: Pequena área nos pés (ex.: raio de `6px` a `10px`). Usada para impedir que o jogador atravesse paredes/pilares e para calcular o empurrão suave (*soft separation*) entre inimigos da horda.
2. **`hurtbox` (Área de Dano)**: Retângulo ou elipse que cobre a base/tronco inferior do personagem para impactos de projéteis e contato inimigo, calibrada de forma generosa a favor do jogador.

---

## 3. Arquitetura Modular de Sistemas

O projeto segue os princípios de **Separação de Responsabilidades (SoC)** e **Design Orientado a Dados (Data-Driven)**. A lógica de domínio e regras de negócio não ficam misturadas dentro de callbacks visuais do Phaser.

```mermaid
flowchart TD
    subgraph DataLayer["Camada de Dados (src/data/)"]
        D_Char["Characters Config"]
        D_Enemy["Enemies Config"]
        D_Weap["Weapons & Upgrades Config"]
        D_Wave["Spawn Waves Config"]
    end

    subgraph CoreLayer["Cenas & Orquestração (src/scenes/)"]
        BootScene["Boot / Preload Scene"]
        GameScene["GameScene (World & Loop)"]
        UIScene["UIScene (HUD & LevelUp Modal)"]
    end

    subgraph SystemsLayer["Sistemas de Gameplay (src/systems/)"]
        SpatialSys["SpatialHashGrid (Colisão & Busca)"]
        SpawnSys["Wave & Spawn System"]
        MovementSys["Movement & Boids Separation"]
        CombatSys["Weapon & Combat System"]
        ProgressionSys["XP, Level & Upgrade System"]
        DepthSys["Depth & Shadow Renderer"]
    end

    subgraph EntitiesPools["Entidades & Object Pools (src/entities/ & src/pools/)"]
        Player["Player Entity"]
        EnemyPool["Enemy Pool"]
        ProjPool["Projectile Pool"]
        GemPool["XP Gem Pool"]
        VfxPool["Damage / Hit VFX Pool"]
    end

    DataLayer --> SystemsLayer
    GameScene --> SystemsLayer
    SystemsLayer --> EntitiesPools
    SystemsLayer -.->|"EventBus (Tipado)"| UIScene
```

### 3.1. Detalhamento dos Módulos

1. **Game Core (`src/core/`)**:
   - Inicialização do Phaser, configuração de escala responsiva e nitidez de pixel art, constantes globais e `EventBus` fortemente tipado para comunicação desacoplada entre o mundo (`GameScene`) e a interface (`UIScene`).
2. **Cenas e Gerenciamento de Estados (`src/scenes/`)**:
   - `BootScene`: Carregamento de *assets*, geração de texturas procedurais de *fallback* (caso um *sprite* ainda seja *placeholder*) e criação de animações globais.
   - `GameScene`: Orquestra o loop principal `update(time, delta)`. Possui uma máquina de estados interna enxuta (`PLAYING`, `PAUSED_LEVEL_UP`, `GAME_OVER`).
   - `UIScene`: Cena paralela dedicada ao HUD (barra de HP, barra de XP, cronômetro, contador de abates) e janelas modais (seleção de melhorias e tela de derrota).
3. **Jogador (`src/entities/Player.ts`)**:
   - Agrega o `StatsComponent` (atributos base + modificadores de melhorias), leitura de input normalizada, estado de invulnerabilidade temporária pós-dano e lista de armas equipadas.
4. **Inimigos e IA de Horda (`src/entities/Enemy.ts` & `src/systems/EnemyMovementSystem.ts`)**:
   - Inimigos são objetos recicláveis (`EnemyPool`) inicializados a partir de um `EnemyConfig` (ID, vida base, velocidade, dano, escala, XP dropado).
   - A IA calcula o vetor em direção ao jogador somado a um vetor de repulsão leve dos vizinhos imediatos consultados na `SpatialHashGrid`.
5. **Sistema de Combate, Armas e Projéteis (`src/systems/CombatSystem.ts`, `WeaponSystem.ts`)**:
   - Armas não são objetos físicos na cena, mas controladores lógicos anexados ao jogador que monitoram seus próprios *timers* de recarga.
   - Quando prontas, consultam a `SpatialHashGrid` para encontrar o alvo válido mais próximo e requisitam um projétil ao `ProjectilePool`.
   - O `CombatSystem` resolve colisões `Projétil -> Inimigo` e `Inimigo -> Jogador`, aplica dano, *knockback* e dispara eventos de morte.
6. **Spawn de Inimigos (`src/systems/SpawnSystem.ts`)**:
   - Lê a tabela de progressão temporal da partida. Calcula posições válidas em um anel logo fora do retângulo visível da câmera, garantindo que o ponto de *spawn* esteja dentro dos limites navegáveis da arena.
7. **Experiência, Progressão e Melhorias (`src/systems/ProgressionSystem.ts`, `UpgradeSystem.ts`)**:
   - Gerencia o `XpGemPool`. Apenas gemas dentro do raio magnético do jogador são atualizadas com movimento ativo a cada frame (gemas distantes permanecem estáticas com custo zero de CPU).
   - Ao atingir o limiar de XP, pausa a simulação da `GameScene`, sorteia até 3 melhorias válidas do catálogo e aplica os modificadores ao jogador após a escolha.
8. **Cenários, Colisões e Câmera (`src/systems/ArenaSystem.ts`, `CameraController.ts`)**:
   - Constrói a arena, limites perimetrais e obstáculos estáticos 3/4 (pilares/árvores) com *footprints* registrados.
   - A câmera segue o jogador respeitando os limites do mapa (`setBounds`).
9. **Áudio e Persistência (`src/systems/AudioSystem.ts`, `StorageService.ts`)**:
   - `AudioSystem`: Controla efeitos sonoros com *throttling* (limitador de frequência para evitar que 20 acertos no mesmo frame toquem 20 áudios idênticos estourando o volume) e leve variação de *pitch*.
   - `StorageService`: Wrapper seguro sobre `localStorage` com validação de esquema e versão para salvar recordes e preferências.

---

## 4. Estrutura de Pastas Proposta

```text
browser-survivors/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── public/
│   └── assets/
│       ├── sprites/          # Spritesheets de personagens, inimigos, projéteis, props 3/4
│       ├── tilemaps/         # Tilesets e mapas da arena
│       ├── ui/               # Ícones de armas, molduras 9-slice, fontes bitmap
│       └── audio/            # SFX e música
├── src/
│   ├── main.ts               # Ponto de entrada da aplicação
│   ├── core/
│   │   ├── GameConfig.ts     # Configuração do Phaser 3 (WebGL, escala, pixelArt)
│   │   ├── Constants.ts      # Constantes de camadas de depth, tamanhos de grade, etc.
│   │   ├── EventBus.ts       # Barramento de eventos estaticamente tipado
│   │   └── Types.ts          # Interfaces e contratos globais de dados
│   ├── data/                 # Definições Data-Driven (JSON / objetos TS imutáveis)
│   │   ├── characters.data.ts
│   │   ├── enemies.data.ts
│   │   ├── weapons.data.ts
│   │   ├── upgrades.data.ts
│   │   └── waves.data.ts
│   ├── scenes/
│   │   ├── BootScene.ts
│   │   ├── GameScene.ts
│   │   └── UIScene.ts
│   ├── entities/             # Entidades enxutas compatíveis com Object Pooling
│   │   ├── Player.ts
│   │   ├── Enemy.ts
│   │   ├── Projectile.ts
│   │   ├── XpGem.ts
│   │   └── PropObstacle.ts
│   ├── pools/                # Gerenciadores de reciclagem de memória (Zero-GC em runtime)
│   │   ├── ObjectPool.ts
│   │   ├── EnemyPool.ts
│   │   ├── ProjectilePool.ts
│   │   └── XpGemPool.ts
│   ├── systems/              # Lógica de domínio desacoplada
│   │   ├── SpatialHashGrid.ts
│   │   ├── InputSystem.ts
│   │   ├── SpawnSystem.ts
│   │   ├── EnemyMovementSystem.ts
│   │   ├── WeaponSystem.ts
│   │   ├── CombatSystem.ts
│   │   ├── ProgressionSystem.ts
│   │   ├── UpgradeSystem.ts
│   │   ├── DepthSortSystem.ts
│   │   └── AudioSystem.ts
│   ├── ui/                   # Componentes visuais da UIScene
│   │   ├── HudView.ts
│   │   ├── LevelUpModal.ts
│   │   └── GameOverModal.ts
│   └── utils/                # Funções puras (matemática, sorteio ponderado, storage)
│       ├── MathUtils.ts
│       ├── RandomUtils.ts
│       └── StorageService.ts
└── tests/                    # Testes unitários (Vitest)
    ├── SpatialHashGrid.test.ts
    ├── ObjectPool.test.ts
    ├── CombatMath.test.ts
    └── UpgradeSystem.test.ts
```

---

## 5. Estratégias de Desempenho Críticas

1. **Zero Alocação em Loop Crítico (Object Pooling Obrigatório)**:
   - É terminantemente proibido usar `new Enemy()`, `new Projectile()`, `new XpGem()` ou `.destroy()` durante o loop de combate após o pré-aquecimento (*pre-warming*) dos pools. Entidades desativadas têm `setActive(false)` e `setVisible(false)` e retornam à fila livre do pool.
2. **Spatial Hash Grid ($O(1)$ de Vizinhança)**:
   - O mapa é dividido logicamente em células quadradas (ex.: `64x64 px`).
   - A cada frame, inimigos ativos atualizam sua célula na grade.
   - Projéteis e algoritmos de separação de horda verificam apenas as entidades presentes na própria célula e nas 8 células vizinhas imediatas, reduzindo drasticamente o custo computacional.
3. **Sombras Unificadas e Atlas Único**:
   - Sombras não são *shaders* pesados por entidade, mas sim um `Phaser.GameObjects.Image` leve (elipse escura compartilhando a mesma textura do atlas) sincronizado com a posição `(x, y)` da entidade pai.
4. **Fusão Automática de Gemas de XP (Gem Merging / Capping)**:
   - Se o número de gemas no chão ultrapassar um limite de segurança (ex.: 300 gemas ativas), novas gemas fundem seu valor de XP na gema ativa mais próxima em vez de alocar novos sprites.
5. **Throttling de Ordenação e UI**:
   - A UI (`UIScene`) nunca faz *polling* a 60Hz nos dados do jogador; ela reage exclusivamente a eventos emitidos no `EventBus` quando valores mudam (`PLAYER_HP_CHANGED`, `XP_CHANGED`, `TIMER_SECOND_TICK`).
