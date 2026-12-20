# Z Survivors — Relatório Consolidado Completo do Projeto

**Data de Atualização:** 09 de Novembro de 2026  
**Versão Atual:** 0.2.0-alpha (Build 54)  
**Ambiente Local:** Ativo e funcional em `http://localhost:3000`  
**Testes Unitários:** 57/57 aprovados (100% de sucesso em 10 suítes)  
**Status do Projeto:** Alfa Jogável / Em Desenvolvimento Ativo  

---

## 1. Visão Geral e Conceito do Jogo

**Z Survivors** é um jogo de ação e sobrevivência roguelite inspirado na clássica fórmula *Survivors*, ambientado em um apocalipse zumbi com estética **HD-2D / 2.5D**. 

O título utiliza uma **arquitetura híbrida de alto desempenho**:
- **Simulação Lógica (Phaser 3)**: Executa a 60 FPS determinísticos toda a mecânica de movimentação, inteligência artificial de hordas, cálculo de dano com mitigação, detecção de colisões espaciais, pools de memória Zero-GC e interfaces de usuário.
- **Renderização e Atmosfera (Three.js)**: Projeta o mundo em perspectiva 3D isométrica com inclinação de 30°, pisos e construções poligonais texturizadas, postes com cones de luz volumétrica suave, água animada com reflexos, sombras em disco em tempo real e modelos 3D voadores dinâmicos (como o Drone de Combate quadricóptero).

```mermaid
flowchart TD
    subgraph Engine ["Arquitetura Híbrida HD-2D"]
        P[Phaser 3 - Simulação & UI] -->|Posições & Orientação| R[Three.js - World3DRenderer]
        P -->|Input do Jogador & Ciclo de Jogo| S[Sistemas de Combate & Armas]
        S -->|Consultas O(N) de Alta Densidade| G[SpatialHashGrid 2D]
        S -->|Zero Alocações em Runtime| Pools[Object Pools Pré-alocados]
        R -->|Luzes Volumétricas, Modelos 3D & Billboards| C[Canvas WebGL com Iluminação & Sombras]
    end
```

---

## 2. Últimas Features Adicionadas (Recapitulação Detalhada)

Nas últimas iterações, o projeto recebeu um conjunto substancial de melhorias gráficas, armas, mapas, áudio e balanceamento:

### 2.1. Novo Mapa da Fase 1-1: Campus Universitário Americano (*College Front Yard*)
O mapa foi completamente recriado com base no layout arquitetônico de um terreno frontal de faculdade clássica:
1. **Fachada Neoclássica da Universidade (Norte)**:
   - Estrutura 3D monumental com parede de tijolos vermelhos no limite norte.
   - 4 colunas brancas greco-romanas com capitéis esculpidos.
   - Frontão triangular neoclássico superior e molduras detalhadas nas janelas superiores.
   - Pórtico de acesso central em tons de madeira e ferro fundido.
2. **Praça Central com Fonte de Pedra Animada**:
   - Fonte octogonal esculpida em granito no centro exato da praça.
   - Água animada em fluxo contínuo descendo para o espelho d'água com ondulações visuais e partículas de brilho em sintonia com a direção artística do jogo.
   - Pavimentação nobre da praça central em blocos e tijolos de pedra.
3. **Cercas de Ferro Ornamentais**:
   - Cercas altas de ferro fundido delimitando a praça central.
   - Conexão contínua em "L" nos quatro cantos com colunas de sustentação e vãos de passagem livres para transição tática do jogador.
4. **Iluminação Noturna Volumétrica com Postes Vitorianos**:
   - Postes de ferro fundido com globos de iluminação posicionados estrategicamente.
   - Projeção de luz volumétrica suave no chão em cone, com atenuação natural translúcida (sem linhas marcadas artificiais).
5. **Caminhos Naturais e Vegetação**:
   - Trilhas de pedra desgastadas e orgânicas se estendendo para fora da praça, entrelaçadas com grama e terra.
   - Pinheiros e árvores coníferas volumétricas e pedregulhos dispersos na arena.
   - Portões de ferro fechados nos limites laterais e ao sul.

### 2.2. Nova Arma: Drone de Combate Aéreo Tático (*Combat Drone*)
- **Modelo 3D Exclusivo**: Um quadricóptero com chassi cinza metálico, 4 motores com anéis de duto protetores, hélices duplas rotativas em alta velocidade, discos translúcidos de desfoque de movimento (*motion blur*), cúpula superior com luz de status e torreta dupla ventral.
- **Ciclo de Voo e Presença Aérea**:
  - **Fase de Descida (*Descending*)**: O drone surge dos céus a 195 unidades de altura e aterrissa suavemente em altitude de combate (~38 unidades) em curva de desaceleração *cubic ease-out*.
  - **Fase Ativa (*Active*)**: Sobrevoa o jogador em órbita de patrulha elíptica, com balanço tático contínuo.
  - **Fase de Subida (*Ascending*)**: Retorna ao céu em *cubic ease-in* antes de recarregar.
- **Disparos em Altitude Real e Offset dos Canos**:
  - Os dardos de energia saem exatamente da altitude da torreta (`elevationY - 1.5` ~ 36.5 unidades) e são projetados à frente dos canos duplos (`muzzleOffset = 12.0`), eliminando discrepâncias visuais em relação ao solo.
- **Animação Fluida de Mira com *Banking* Aerodinâmico**:
  - Ao alternar entre alvos, o drone não faz cortes secos: realiza interpolação angular suave pelo menor arco (*shortest arc*) com amortecimento exponencial (`1 - Math.exp(-dt * 6.5)`).
  - Inclinação lateral dinâmica (*banking / roll*) de até 0.24 radianos durante curvas rápidas, retornando suavemente à posição horizontal estável ao concluir a rotação.

### 2.3. Nova Arma: Granada de Fragmentação (*Frag Grenade*)
- **Trajetória Balística Parabólica 3D**:
  - Lançamento em arco parabólico preciso calculando gravidade simulada e tempo de voo até o ponto de impacto.
  - Sombra projetada no solo acompanhando o percurso da granada em tempo real.
- **Detonação em Área com Anel de Choque**:
  - Explosão em área com anel de calor incandescente, empurrando a horda e infligindo 52 de dano base escalável.
- **Áudio de Alta Resolução**:
  - Efeito sonoro autêntico de explosão de granada incorporado via Web Audio API, com decodificação de áudio PCM de alta fidelidade e fallback procedural.

### 2.4. Meta-Progressão: Laboratório de DNA & Loja de Upgrades
- **Interface e Usabilidade Aperfeiçoadas**:
  - Acesso no menu do Hub através do botão **Upgrades**.
  - Botão de voltar padronizado no canto superior esquerdo para retorno rápido ao menu principal, com suporte nativo à tecla **ESC**.
  - Layout compacto de cards (114px) responsivo, garantindo que todos os elementos e botões de compra fiquem completamente visíveis e acessíveis em qualquer resolução.
- **Atributos Aprimoráveis**:
  - Vida Máxima, Dano Global, Velocidade de Movimento, Raio de Coleta de XP, Redução de Recarga e Duração de Habilidades.
  - Custos balanceados em DNA consumível coletado durante as partidas ou na recompensa de Level Up Cap.
  - Persistência automática no navegador através do `StorageService`.

---

## 3. Arsenal Completo e Catálogo de Armas

| Arma / Habilidade | Mecânica Principal | Dano Base | Cadência Base | Alcance / Raio | Comportamento Especial |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **Pistola Tática** | Projéteis lineares rápidos | 20 | 0.78s | 310 px | Mira no inimigo mais próximo no raio de visão com penetração e ricochete escaláveis. |
| **Nunchakus Orbitais** | Lâminas presas por correntes | 10 | 0.22s | 54 px | Correntes e bastões em rotação contínua ao redor do jogador; repelência e corte em área curta. |
| **Pulso Eletromagnético** | Onda de choque radial no solo | 18 | 3.80s | 96 px | Empurra hordas densas com alto knockback (165) e dano em 360 graus. |
| **Granada de Fragmentação** | Projétil balístico parabólico | 52 | 5.20s | 90 px (área) | Arremessada em parábola 3D contra grupos densos; detonação com som de explosão de alta fidelidade. |
| **Drone de Combate** | Suporte aéreo autônomo 3D | 5 | 0.16s | 280 px | Quadricóptero que desce dos céus, metralha o inimigo mais próximo com tiros rápidos e rotação fluida. |

---

## 4. Bestiário e Progressão da Fase 1-1

A fase 1-1 possui uma curva de sobrevivência de 10 minutos orquestrada por ondas progressivas e eventos-chave:

```
[00:00] Início da Sobrevivência ─────► Hordas leves de Zumbis Básicos (Swarm)
[02:00] Infiltração ────────────────► Surgimento de Espectros velozes e Zumbis Gordos (Tanks)
[04:00] Pressão Intermediária ──────► Zumbis Blindados (Elites) derrubam Saquinhos de Recompensa
[05:00] MINIBOSS (5 MINUTOS) ───────► Mutante Campeão Gigante com aura de perigo e alto HP
[07:00] Cerco Total ────────────────► Ondas massivas de swarm com múltiplos elites
[10:00] CLÍMAX - BOSS FINAL ────────► Soberano Necrótico (Overlord) de tamanho triplicado
```

### Tipos de Inimigos e Mecânicas:
1. **Zumbi Básico (*Swarm*)**: Oponente padrão que avança em bando. Vida baixa e suscetível a knockback.
2. **Zumbi Gordo (*Tank*)**: Silhueta corpulenta, alta vida, resistência a empurrões e flash de dano vermelho no impacto.
3. **Espectro (*Wraith*)**: Fantasma ágil e translúcido que ignora obstáculos do cenário e surpreende pelas laterais.
4. **Zumbi Blindado (*Elite*)**: Equipado com capacete e couraça de aço. Ao ser derrotado, derruba um **Saquinho de Recompensa** (*Reward Pouch*).
   > *Regra Especial*: Saquinhos de recompensa **não são atraídos pelo ímã**; o jogador precisa ir fisicamente até o item para recolhê-lo.
5. **Miniboss (5 min)**: Mutante campeão com 2.05x de escala visual e grande reserva de pontos de vida.
6. **Boss Final (10 min)**: Chefe supremo com 2.45x de escala visual; sua derrota sinaliza a vitória da fase.

---

## 5. Hub Central e Sistema de Menus

O Hub principal ([`HubScene.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/scenes/HubScene.ts)) integra toda a experiência do jogador fora das partidas:
- **Logo Temático Z Survivors**: Tipografia apocalíptica com degradê escuro e sangue estilizado.
- **Menu Jogar**: Seletor de fases no mapa de mundos. Fase 1-1 disponível imediatamente; Fase 1-2 preparada para desbloqueio pós-vitória.
- **Menu Upgrades (Laboratório de DNA)**: Loja de atributos permanentes com visualização de saldo de DNA em tempo real no canto superior direito.
- **Menu Coleção**: Catálogo de monstros derrotados, armas desbloqueadas e estatísticas de jogo.

---

## 6. Arquitetura Técnica, Desempenho e Qualidade de Código

### 6.1. Filosofia Zero-GC (*Garbage Collection Free*)
Para assegurar 60 FPS contínuos mesmo com centenas de zumbis simultâneos na tela, o jogo adota:
- **Object Pools Pré-alocados**: Gerenciamento de vida útil de entidades sem chamadas contínuas a `new` ou deleções na memória (`EnemyPool`, `ProjectilePool`, `XpGemPool`, `RewardPouchPool`, `DamageNumberPool`).
- **SpatialHashGrid 2D**: Particionamento espacial da arena em células de tamanho otimizado, reduzindo o custo de detecção de proximidade de $O(N^2)$ para $O(N)$.
- **Reutilização de Vetores e Quatérnios**: Métricas matemáticas e ângulos calculados usando variáveis de rascunho (*scratch variables*) pré-alocadas.

### 6.2. Tipagem Rígida e Testes Automatizados
- **TypeScript Strict**: `strict: true` ativado com **zero uso de `any`**.
- **Suíte de Testes Vitest (57 testes aprovados)**:
  - `tests/CombatMath.test.ts` (11 testes): Fórmulas de dano, mitigação, knockback e alcance.
  - `tests/DnaUpgradeShop.test.ts` (8 testes): Custos progressivos, limites de nível, transações com saldo de DNA e persistência.
  - `tests/MathUtils.test.ts` (8 testes): Normalização de vetores, limites de arena e colisões elípticas deslizantes.
  - `tests/BossAndStageEvents.test.ts` (7 testes): Temporizadores de 5 e 10 minutos, escalonamento e gatilhos de chefes.
  - `tests/UpgradeAndProgression.test.ts` (6 testes): Seleção aleatória de melhorias, aplicação de modificadores e Level Up Cap.
  - `tests/ArenaLayout.test.ts` (4 testes): Geometria da arena, limites de caminhabilidade e posicionamento de obstáculos.
  - `tests/ObjectPool.test.ts` (4 testes): Ciclo de aquisição, liberação e capacidade máxima dos pools.
  - `tests/StorageAndExpansion.test.ts` (4 testes): Serialização de dados, migração de esquema e leitura segura de `localStorage`.
  - `tests/SpatialHashGrid.test.ts` (3 testes): Inserção, busca por vizinhança e limpeza de grades espaciais.
  - `tests/PauseMenuAndStats.test.ts` (2 testes): Congelamento do ciclo de jogo e integridade de métricas da partida.

---

## 7. Estrutura de Diretórios do Código-Fonte

```
lively-hertz/
├── index.html                       # Página principal com container do jogo
├── package.json                     # Dependências (Phaser 3, Three.js, Vitest, Vite)
├── tsconfig.json                    # Configuração TypeScript estrita
├── vite.config.ts                   # Configuração de build e servidor local Vite
├── public/
│   └── assets/
│       └── audio/                   # Arquivos WAV e amostras de áudio de alta qualidade
├── src/
│   ├── main.ts                      # Ponto de entrada e inicialização das cenas Phaser
│   ├── core/
│   │   ├── Constants.ts             # Cores, chaves de textura, camadas e profundidade
│   │   ├── EventBus.ts              # Barramento de eventos pub/sub entre sistemas
│   │   ├── GameConfig.ts            # Dimensões de tela, configurações e física
│   │   └── Types.ts                 # Interfaces, tipos de dados e contratos estritos
│   ├── data/
│   │   ├── arena.data.ts            # Layouts da Fase 1-1, colunas, obstáculos e limites
│   │   ├── audio_samples.data.ts    # Amostras de áudio incorporadas em base64
│   │   ├── characters.data.ts       # Atributos base e perfis de personagens
│   │   ├── enemies.data.ts          # Estatísticas e arquétipos de inimigos
│   │   ├── player_sprites_base64.ts # Sprites de animação de caminhada tática (4 fases)
│   │   ├── upgrades.data.ts         # Catálogo de melhorias ativas e passivas
│   │   ├── waves.data.ts            # Configuração de ondas e linha do tempo de spawn
│   │   └── weapons.data.ts          # Catálogo data-driven de armas (Pistola, Nunchakus, Nova, Granada, Drone)
│   ├── entities/
│   │   ├── Enemy.ts                 # Entidade de inimigo com máquina de estados
│   │   ├── Player.ts                # Entidade do jogador com barra de vida no solo
│   │   ├── Projectile.ts            # Balas, dardos de energia e bombas
│   │   ├── PropObstacle.ts          # Troncos, postes, fontes e cercas físicas
│   │   ├── RewardPouch.ts           # Saquinho de recompensa derrubado por elites
│   │   └── XpGem.ts                 # Cristais de experiência atraídos por ímã
│   ├── pools/
│   │   ├── DamageNumberPool.ts      # Números de dano flutuantes pré-alocados
│   │   ├── EnemyPool.ts             # Pool de inimigos Zero-GC
│   │   ├── ObjectPool.ts            # Classe base genérica para pooling de memória
│   │   ├── ProjectilePool.ts        # Pool de projéteis e disparos
│   │   ├── RewardPouchPool.ts       # Pool de saquinhos de recompensa
│   │   └── XpGemPool.ts             # Pool de orbes de experiência
│   ├── scenes/
│   │   ├── BootScene.ts             # Carregamento e geração procedural de texturas
│   │   ├── GameScene.ts             # Loop principal de gameplay e orquestração de sistemas
│   │   ├── HubScene.ts              # Hub central, seletor de fases e loja de DNA
│   │   └── UIScene.ts               # Interface em tempo real (HUD, tempo, nível, HP)
│   ├── systems/
│   │   ├── ArenaSystem.ts           # Gestão de limites da arena e obstáculos
│   │   ├── AudioSystem.ts           # Web Audio API + sintetizador sonoro procedural
│   │   ├── CombatSystem.ts          # Resolução de colisões e dano jogador/inimigos
│   │   ├── DepthSortSystem.ts       # Y-Sorting para profundidade visual 2D
│   │   ├── EnemyMovementSystem.ts   # Comportamento de perseguição da horda
│   │   ├── InputSystem.ts           # Mapeamento de teclado (WASD, setas, ESC)
│   │   ├── ProceduralArtGenerator.ts# Geração de texturas procedurais HD-2D em runtime
│   │   ├── ProgressionSystem.ts     # XP, níveis, fórmula de experiência e Level Up
│   │   ├── SpatialHashGrid.ts       # Grid espacial para consultas rápidas de colisão
│   │   ├── SpawnSystem.ts           # Gerenciador de ondas e aparecimento de monstros
│   │   ├── UpgradeSystem.ts         # Aplicação de melhorias e distribuição de bônus
│   │   ├── WeaponSystem.ts          # Automação das 5 armas e lógica de mira do drone
│   │   └── World3DRenderer.ts       # Motor Three.js, luzes volumétricas, fonte e modelos 3D
│   ├── ui/
│   │   ├── GameOverModal.ts         # Tela de derrota com resumo de sobrevivência
│   │   ├── LevelUpModal.ts          # Seleção de 3 cartas de upgrade no level up
│   │   └── PauseModal.ts            # Menu de pausa com estatísticas detalhadas
│   └── utils/
│       ├── CombatMath.ts            # Fórmulas de mitigação, velocidade de ataque e dano
│       ├── MathUtils.ts             # Funções matemáticas, interpolações e colisões elípticas
│       └── StorageService.ts        # Persistência de conta, DNA e upgrades no localStorage
└── tests/                           # 10 suítes de testes unitários automatizados (57 testes)
```

---

## 8. Próximos Passos Sugeridos no Roadmap

1. **Desenvolvimento da Fase 1-2**:
   - Criação do novo bioma (Ex: Laboratório Subterrâneo ou Pátio Industrial Infestado), desbloqueado ao vencer o Boss Final da Fase 1-1.
2. **Novas Variações de Armas e Evoluções (Evoluções de Armas / Synergies)**:
   - Sistema de fusão entre arma em nível máximo + item passivo correspondente (ex: Pistola Tática + Carregador Expandido = Metralhadora Dupla Pesada).
3. **Novos Personagens com Habilidades Únicas**:
   - Criação de novos agentes jogáveis com atributos iniciais diferenciados (Ex: Especialista em Demolições, Cientista com Drones Avançados, Tanker com Escudo de Energia).
4. **Trilha Sonora Dinâmica**:
   - Adição de música de fundo com transição de intensidade sonora durante o surgimento do Miniboss e Boss Final.
