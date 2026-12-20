# Z SURVIVORS — AUDITORIA FUNCIONAL E TÉCNICA DA FASE 1-1 (`PHASE_1_1_AUDIT.md`)

**Data da Auditoria:** 07/11/2026  
**Escopo:** Inspeção estática de código, validação da suíte automatizada (`Vitest`), validação de build (`TypeScript + Vite`), simulação determinística do ciclo de 10 minutos (`00:00` a `10:00`) e benchmark de performance física/espacial (`100` a `1000` entidades).  
**Restrição Respeitada:** Nenhum parâmetro de balanceamento, arma, inimigo ou lógica de gameplay foi alterado nesta etapa (exclusivamente auditoria).

---

## 1. Resumo Executivo da Inspeção

O ciclo estrutural de 10 minutos da **Fase 1-1 (Catacumbas / Pátio das Ruínas Antigas)** está implementado de ponta a ponta:
- O Hub Central ([`HubScene.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/scenes/HubScene.ts)) gerencia a navegação entre Menu Principal, Mapa de Fases (`1-1` desbloqueada e `1-2` bloqueada até vencer o Boss da `1-1`), Loja de DNA (13 atributos permanentes com persistência em [`StorageService.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/utils/StorageService.ts)) e Coleção.
- A partida ([`GameScene.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/scenes/GameScene.ts)) executa movimentação 8 direções com colisão elíptica 3/4, spawn contínuo em 7 faixas temporais, 9 waves especiais de minuto (`01:00` a `09:00`), evento de Mini-Boss aos `05:00` (`300s`) com anel de 26 Tanks, evento de Chefe Final aos `10:00` (`600s`) com expurgo da horda ativa e condição de vitória ao abater o `Senhor do Abismo`.

Entretanto, a auditoria identificou **2 problemas Críticos**, **3 problemas Altos**, **3 problemas Médios** e **2 problemas Baixos** que afetam diretamente a economia de DNA, a progressão de dificuldade entre `07:30–10:00` e o encontro com os chefes.

---

## 2. Problemas Encontrados (Classificados por Severidade)

### [CRÍTICO-01] Economia de DNA Inacessível em Partidas Normais (Gargalo de 47 Ranks)
- **Severidade:** Crítica
- **Arquivos Relacionados:**
  - [`src/systems/UpgradeSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/UpgradeSystem.ts#L24-L45)
  - [`src/data/upgrades.data.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/data/upgrades.data.ts#L103-L126)
  - [`src/scenes/GameScene.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/scenes/GameScene.ts#L248-L298)
- **Evidência (Medida no Código):**
  - A única fonte de DNA durante a partida é a opção de fallback `fallback_dna_15` (`+15 DNA`), que só é sorteada por `UpgradeSystem.rollUpgradeChoices()` quando `eligible.length === 0` (ou seja, quando **todas as 8 melhorias regulares atingem `maxRank`**).
  - A soma dos `maxRank` das 8 melhorias regulares é `5 + 5 + 8 + 8 + 5 + 5 + 6 + 5 = 47 ranks`.
  - Nenhum inimigo comum, Elite, Mini-Boss (`05:00`), Chefe Final (`10:00`) ou bônus de fim de partida concede DNA diretamente em `GameScene.ts`.
- **Impacto:**
  - Um jogador iniciante ou intermediário que sobreviva entre 2 e 9 minutos e morra antes de acumular **48 escolhas de upgrade** (ex.: Nível 39 sem saquinhos, ou Nível 29 coletando 10 saquinhos de recompensa) termina a partida com **`0 DNA`**.
  - Isso trava o loop de meta-progressão da Loja de DNA nas primeiras dezenas de partidas.
- **Solução Recomendada:**
  1. Conceder DNA garantido ao derrotar Elites (ex.: `2 DNA`), Mini-Boss de 5 min (`15 DNA`) e Boss Final de 10 min (`50 DNA`).
  2. Adicionar recompensa base de fim de partida proporcional ao tempo sobrevivido e abates (ex.: `1 DNA` a cada `30s` sobrevividos + `1 DNA` a cada `75 abates`), escalada por `player.difficultyMultiplier`.

---

### [CRÍTICO-02] Explosão de Spawn de Elites Contínuos entre `07:30` e `10:00` (~60 Elites + Flood de Modais)
- **Severidade:** Crítica
- **Arquivos Relacionados:**
  - [`src/data/waves.data.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/data/waves.data.ts#L65-L86)
  - [`src/systems/SpawnSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/SpawnSystem.ts#L124-L143)
  - [`src/pools/RewardPouchPool.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/pools/RewardPouchPool.ts#L10-L38)
- **Evidência (Medida por Simulação Determinística):**
  - Na onda `450s–540s` (`07:30–09:00`), o spawn ocorre a cada `0.25s` com `batchSize: 6` (`24 inimigos/s`). O peso `enemy_elite_warlord: 1` (`1%`) gera em média **`21,6 Elites`** em 90 segundos (1 Elite a cada `4,16s`).
  - Na onda `540s–600s` (`09:00–10:00`), o spawn ocorre a cada `0.22s` com `batchSize: 7` (`31,82 inimigos/s`). O peso `enemy_elite_warlord: 2` (`2%`) gera em média **`38,2 Elites`** em 60 segundos (1 Elite a cada `1,57s`).
  - Somados aos 6 Elites das waves especiais dos minutos 7, 8 e 9, surgem **~66 Zumbis Armadurados (Elites)** nos últimos 2,5 minutos.
  - Como cada Elite possui `dropsRewardPouch: true` (`SpawnSystem.ts:183`), matar esses Elites estoura a capacidade de `REWARD_POUCH_POOL_CAPACITY: 24` e dispara dezenas de modais consecutivos de `SAQUINHO DE RECOMPENSA!`, interrompendo o fluxo de jogo a cada poucos segundos.
- **Impacto:**
  - Descaracteriza o papel de "Elite raro" descrito no próprio comentário de `waves.data.ts`, causa saturação visual/física de inimigos gigantes (`2.700+ HP` cada) e trivializa a obtenção dos 47 ranks caso o jogador já tenha dano em área.
- **Solução Recomendada:**
  - Remover `enemy_elite_warlord` do spawn contínuo de `0.22s–0.25s` (ou reduzir seu peso efetivo para `0.1%` / limitar por cooldown mínimo de `25s` entre Elites extras) e manter os Elites concentrados nas `SPECIAL_MINUTE_WAVES`.

---

### [ALTO-01] Déficit Severo de DPS Inicial (`00:00–01:15`) e Falta de Perfuração (`Pierce`) no Cajado Rúnico
- **Severidade:** Alta
- **Arquivos Relacionados:**
  - [`src/data/weapons.data.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/data/weapons.data.ts#L7-L21)
  - [`src/data/enemies.data.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/data/enemies.data.ts#L12-L41)
  - [`src/systems/CombatSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/CombatSystem.ts#L167-L180)
- **Evidência (Medida):**
  - No Nível 1 (sem upgrades permanentes), o `Cajado Rúnico` causa `14` de dano a cada `0.42s` (`33,3 DPS`) e o projétil é destruído no primeiro impacto (`CombatSystem.ts:169`).
  - O inimigo mais fraco (`Zumbi Pútrido`, `20 HP`) exige **2 disparos (`0.84s`)** para morrer; o `Zumbi Balofo` (`95 HP`, `15%` da onda inicial) exige **7 disparos (`2.94s`)**.
  - Já nos primeiros 45 segundos, a taxa de entrada de vida inimiga na arena é de **`144,2 HP/s`** (`4,62 inimigos/s`), além do lote inicial de 10 inimigos (`GameScene.ts:187`). Ou seja, a horda entra com **4,3× mais HP por segundo** do que o dano máximo do jogador no Nível 1.
- **Impacto:**
  - O jogador passa o primeiro minuto apenas fugindo enquanto os Tanks (`95 HP`) absorvem os projéteis únicos e bloqueiam o abate dos `Zumbis Pútridos` (`1 XP`), atrasando os primeiros level-ups.
- **Solução Recomendada:**
  - Ajustar o dano base do `Cajado Rúnico` para `20` (permitindo *one-shot* no `Zumbi Pútrido` de `20 HP` no Nível 1) ou reduzir o HP base do `Zumbi Pútrido` para `14`, e/ou reduzir `batchSize` da onda `0s–45s` de `3` para `2`.

---

### [ALTO-02] Escalonamento Duplo (Nível + Tempo) Torna o Chefe Final (`10:00`) Excessivamente Esponjoso e Letal Sem Upgrades Permanentes
- **Severidade:** Alta
- **Arquivos Relacionados:**
  - [`src/data/enemies.data.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/data/enemies.data.ts#L87-L124)
  - [`src/systems/SpawnSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/SpawnSystem.ts#L241-L262)
- **Evidência (Medida):**
  - `calculateEliteScalingMultipliers(playerLevel, elapsedSec)` aplica `hpMultiplier = 1 + (level - 1) * 0.2 + minutes * 0.3` e `damageMultiplier = 1 + (level - 1) * 0.08 + minutes * 0.12`.
  - Aos 10 minutos (`600s`), com o jogador no Nível 30:
    - `hpMultiplier = 1 + 29 * 0.2 + 10 * 0.3 = 9.8` -> multiplicado por `0.8` no Boss Final = **`7.84×`**.
    - Vida do `Senhor do Abismo`: `8.500 * 7.84 = 66.640 HP` (ou **`80.240 HP`** se o jogador estiver no Nível 38!).
    - Dano de contato do `Senhor do Abismo`: `48 * (1 + 29*0.08 + 10*0.12) * 0.9 = 48 * 4.52 * 0.9 = 195 de dano por toque`!
  - Um jogador sem upgrades permanentes e sem ter escolhido `Vitalidade Ancestral` possui `100 HP` máximos — morrendo instantaneamente (*Hit Kill / One-Shot*) ao primeiro toque do Boss Final.
- **Impacto:**
  - Penaliza o jogador por subir de nível (quanto maior o nível alcançado, mais HP e dano de *one-shot* o Boss Final tem) e prolonga o duelo final por 1,5 a 3 minutos extras após os 10:00.
- **Solução Recomendada:**
  - Limitar o escalonamento de dano de contato dos chefes (teto máximo de `65–75` de dano por golpe para nunca causar *one-shot* em `100 HP`) e reduzir o coeficiente de nível no HP do Boss Final.

---

### [ALTO-03] Bloqueio de Mira no Evento de 5 Minutos (Mini-Boss Fora do Anel de 26 Tanks)
- **Severidade:** Alta
- **Arquivos Relacionados:**
  - [`src/systems/SpawnSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/SpawnSystem.ts#L192-L233)
  - [`src/systems/WeaponSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/WeaponSystem.ts#L135-L145)
  - [`src/pools/EnemyPool.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/pools/EnemyPool.ts#L38-L43)
- **Evidência (Medida):**
  - Aos `05:00` (`300s`), `triggerMiniBossEncounter` cria 26 `enemy_tank_golem` em anel a `215px` do jogador (somando `~5.200 a 6.000 HP` de barreira física) e spawna o `Guardião Colosso` no perímetro externo da câmera (`~320px+`).
  - Como `WeaponSystem` mira sempre em `spatialGrid.findNearest(player.x, player.y, 310)` e os projéteis não perfuram, os 26 Tanks absorvem 100% dos disparos do `Cajado Rúnico`.
  - Além disso, os 26 Tanks são criados com `role: 'normal'`; se a horda ativa no segundo `300` estiver próxima do limite `ENEMY_POOL_MAX_ACTIVE = 420`, parte do anel não é instanciada (`EnemyPool.ts:40`).
- **Impacto:**
  - O Mini-Boss fica protegido atrás de uma parede de Tanks enquanto a onda regular de `330s` (`21,4 inimigos/s`) continua nascendo sem redução de taxa.
- **Solução Recomendada:**
  - Spawnar o Mini-Boss **dentro** do anel (ex.: a `150px` do jogador) para que o duelo ocorra no interior da arena de Tanks, e garantir vagas no pool para o anel.

---

### [MÉDIO-01] `difficultyMultiplier` (Loja de DNA) Não Afeta Waves de Minuto, Elites, Mini-Boss nem Boss Final
- **Severidade:** Média
- **Arquivo Relacionado:** [`src/systems/SpawnSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/SpawnSystem.ts#L149-L262)
- **Evidência:**
  - Em `SpawnSystem.ts`, `safeDiff` (`difficultyMultiplier`) reduz `effectiveInterval` e multiplica o `hpMultiplier` apenas em `spawnEnemyByArchetype` para inimigos `normal` (linha 292).
  - `spawnSpecialMinuteWave` (linha 158), `spawnScaledElite` (linha 181), `triggerMiniBossEncounter` (linha 229) e `triggerFinalBossEncounter` (linha 258) não multiplicam `hpMultiplier` nem `damageMultiplier` por `difficultyMultiplier`.
- **Impacto:**
  - O atributo permanente `Dificuldade` aumenta a força apenas dos inimigos comuns de spawn contínuo, deixando Elites e Chefes inalterados.
- **Solução Recomendada:**
  - Propagar `difficultyMultiplier` para `spawnSpecialMinuteWave`, `spawnScaledElite`, `triggerMiniBossEncounter` e `triggerFinalBossEncounter`.

---

### [MÉDIO-02] Expurgo de Inimigos aos `10:00` (`killAllNonFinalBossEnemies`) Descarta Mini-Boss/Elites Sem Recompensa
- **Severidade:** Média
- **Arquivo Relacionado:** [`src/pools/EnemyPool.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/pools/EnemyPool.ts#L57-L78)
- **Evidência:**
  - Quando o relógio atinge `600s`, `triggerFinalBossEncounter` chama `enemyPool.killAllNonFinalBossEnemies()`, que apenas executa `this.pool.release(enemy)` em todos os inimigos cujo `role !== 'final_boss'`.
- **Impacto:**
  - Caso o Mini-Boss ou Elites estejam com pouca vida aos `09:59`, eles desaparecem instantaneamente sem dropar Saquinho de Recompensa ou XP.
- **Solução Recomendada:**
  - Preservar `miniboss` vivo ou converter o expurgo de Elites/Mini-Boss em drop automático de suas recompensas.

---

### [MÉDIO-03] Parâmetros de `ORBITAL_BLADES_WEAPON` e `ASTRAL_NOVA_WEAPON` Hardcoded Fora do Catálogo
- **Severidade:** Média
- **Arquivos Relacionados:**
  - [`src/data/weapons.data.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/data/weapons.data.ts#L23-L53)
  - [`src/systems/WeaponSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/WeaponSystem.ts#L217-L290)
  - [`src/systems/CombatSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/CombatSystem.ts#L206-L238)
- **Evidência:**
  - `WeaponSystem.ts` e `CombatSystem.ts` utilizam literais numéricos (`54`, `10`, `0.14`, `85`, `3.3 - rank * 0.28`, `82 + rank * 14`, `12 + rank * 6`) em vez de lerem os campos configurados em `ORBITAL_BLADES_WEAPON` e `ASTRAL_NOVA_WEAPON` em `weapons.data.ts`.
- **Impacto:**
  - Alterar `weapons.data.ts` para balancear Lâminas Orbitais ou Pulso Astral não surte efeito no jogo até que os literais em `WeaponSystem.ts` e `CombatSystem.ts` sejam substituídos.
- **Solução Recomendada:**
  - Referenciar `WEAPONS_CATALOG.weapon_orbital_blades` e `WEAPONS_CATALOG.weapon_astral_nova` diretamente em `WeaponSystem` e `CombatSystem`.

---

### [BAIXO-01] Teto Fixo de `450` Billboards no `World3DRenderer` e `EnemyPool`
- **Severidade:** Baixa
- **Arquivos Relacionados:**
  - [`src/core/Constants.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/core/Constants.ts#L29-L30)
  - [`src/systems/World3DRenderer.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/World3DRenderer.ts#L440-L444)
- **Evidência:**
  - `ENEMY_POOL_INITIAL_CAPACITY = 450` e `ENEMY_POOL_MAX_ACTIVE = 420`. Acima de `450`, nenhum inimigo adicional é alocado ou renderizado.
- **Impacto:**
  - Segura a memória e o framerate, mas impede testes de estresse in-game de `500` ou `1000` inimigos pelo atalho `[G]` sem ajustar a constante.
- **Solução Recomendada:**
  - Documentar o limite de 420/450 como teto de design da Fase 1-1 ou elevar `ENEMY_POOL_INITIAL_CAPACITY` caso deseje hordas > 500 em fases futuras.

---

### [BAIXO-02] Pontos de Spawn Não Verificam Obstáculos Internos no Frame 0
- **Severidade:** Baixa
- **Arquivo Relacionado:** [`src/systems/SpawnSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/SpawnSystem.ts#L25-L54)
- **Evidência:**
  - `computeTankRingPositions` e `computePerimeterSpawnPoint` aplicam `clampFootprintToArena`, mas não testam colisão contra os 20 pilares/árvores de `MVP_ARENA_CONFIG.obstacles`.
- **Impacto:**
  - Mínimo, pois `EnemyMovementSystem.update` empurra qualquer inimigo sobreposto para fora do obstáculo já no primeiro frame seguinte (`dt <= 0.05s`).
- **Solução Recomendada:**
  - Opcionalmente aplicar uma passagem de `resolveFootprintObstacleCollision` ao gerar coordenadas do anel de 5 minutos.

---

## 3. Auditoria de Performance e Escalabilidade (`100`, `250`, `500` e `1000` Inimigos)

### 3.1 Metodologia
1. **Medição Real de CPU (Node.js / V8 `perf_hooks`)**: Executado benchmark determinístico de 120 frames reproduzindo `SpatialHashGrid.clear() + insertAll() + queryRadius()` e a física de perseguição + separação Boids elíptica 3/4 de `EnemyMovementSystem.ts` para **100, 250, 500 e 1000 inimigos**.
2. **Inspeção de Alocação de Memória (Zero-GC)** e **Renderização Three.js (`World3DRenderer.ts`)**.

### 3.2 Resultados Medidos de Simulação Física + `SpatialHashGrid`

| Quantidade de Inimigos | Tempo Médio de CPU por Frame (IA + Boids + SpatialHashGrid) | Candidatos Médios por `queryRadius` | Orçamento de Frame 60 FPS (`16,67 ms`) Consumido pela IA | Suportado pelo Pool Atual (`420/450`)? |
|---:|---:|---:|---:|---|
| **100 inimigos** | **0,106 ms / frame** | 9,1 vizinhos | **0,64%** | Sim (Nativo) |
| **250 inimigos** | **0,066 ms / frame** *(pós-JIT warmup)* | 17,8 vizinhos | **0,40%** | Sim (Nativo) |
| **500 inimigos** | **0,185 ms / frame** | 31,4 vizinhos | **1,11%** | Bloqueado pelo teto `MAX_ACTIVE = 420` |
| **1000 inimigos** | **0,524 ms / frame** | 56,2 vizinhos | **3,14%** | Bloqueado pelo teto `MAX_ACTIVE = 420` |

### 3.3 Análise de Gargalos de Renderização e Memória
- **Padrão Zero-GC nas Estruturas de Simulação (Evidência Confirmada em Código):**
  - [`SpatialHashGrid.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/SpatialHashGrid.ts): Usa `bucketLengths = new Int32Array(totalCells)` e limpa toda a grade com `this.bucketLengths.fill(0)` sem desalocar arrays.
  - [`ObjectPool.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/pools/ObjectPool.ts): Usa *swap-and-pop* O(1) com índice `poolActiveIndex`.
  - [`EnemyMovementSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/EnemyMovementSystem.ts), [`WeaponSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/WeaponSystem.ts) e [`CombatSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/CombatSystem.ts): Reutilizam buffers estáticos (`neighborScratch`, `targetScratch`, `queryScratch`, `toReleaseProjectiles`).
- **Pontos onde ainda há pequenas alocações em Runtime:**
  - `resolveFootprintObstacleCollision`, `clampFootprintToArena` e `normalizeVector` retornam pequenos objetos literais `{ x, y }` por entidade/frame (otimizados por *Escape Analysis* do V8, mas tecnicamente alocações efêmeras no * nursery heap*).
- **Gargalo Principal em Navegador (`World3DRenderer.ts`):**
  - O custo de CPU da física/IA mesmo para `1.000` inimigos é residual (`0,524 ms/frame`).
  - O verdadeiro limitador no navegador é o número de **Draw Calls WebGL** em [`World3DRenderer.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/World3DRenderer.ts#L439-L462): cada inimigo, projétil e gema usa 2 `THREE.Mesh` individuais (`mesh` + `shadow`) em vez de `THREE.InstancedMesh`. Com `420` inimigos + `100` projéteis + `280` gemas ativas, o Three.js submete até **`~1.600` meshes individuais** por frame.
  - **Observação Importante:** Não declaramos 60 FPS cravados em GPU sem medição manual no navegador do usuário, pois o FPS real de renderização WebGL depende da GPU integrada/dedicada da máquina executando os ~1.600 draw calls.

---

## 4. Testes Automatizados e Lacunas de Cobertura

### 4.1 Resultado da Suíte Atual e Build
- **`npm run typecheck`**: **APROVADO** (`0` erros de TypeScript com `strict: true`).
- **`npm run test`**: **APROVADO** (**9 arquivos de teste / 46 testes passando em `658 ms`**).
  - `tests/ObjectPool.test.ts` (4 testes)
  - `tests/SpatialHashGrid.test.ts` (3 testes)
  - `tests/CombatMath.test.ts` (7 testes)
  - `tests/MathUtils.test.ts` (8 testes)
  - `tests/UpgradeAndProgression.test.ts` (4 testes)
  - `tests/PauseMenuAndStats.test.ts` (2 testes)
  - `tests/StorageAndExpansion.test.ts` (4 testes)
  - `tests/BossAndStageEvents.test.ts` (6 testes)
  - `tests/DnaUpgradeShop.test.ts` (8 testes)
- **`npm run build`**: **APROVADO** (Bundle gerado com sucesso pelo Vite em `dist/`).

### 4.2 Lacunas de Cobertura Identificadas nos Testes Automatizados
1. **`CombatSystem.ts` sem teste unitário direto**: Não há teste isolado verificando colisão projétil->inimigo, aplicação de `lifestealPercent`, tick de `0.14s` das Lâminas Orbitais, dano elíptico do Pulso Astral e janelas de invulnerabilidade de contato (`0.45s`).
2. **`WeaponSystem.ts` sem teste unitário direto**: Não há teste verificando o disparo automático no inimigo mais próximo, cálculo de cooldown de Pulso Astral por rank e ativação dos slots de Lâminas Orbitais.
3. **`XpGemPool.ts` (Gem Merging) sem teste unitário direto**: A fusão automática de gemas ao atingir `XPGEM_POOL_MAX_ACTIVE (280)` não possui teste dedicado.
4. **Fluxo completo de Vitória (`finalBossDefeated -> recordMatchResult -> stage_1_1 cleared`)**: Testado parcialmente em partes separadas (`SpawnSystem` e `StorageService`), mas sem um teste de integração simulando a morte do `final_boss` no `CombatSystem` disparando o desbloqueio da fase `1-2`.
