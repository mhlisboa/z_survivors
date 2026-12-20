# Z SURVIVORS — RELATÓRIO DE CORREÇÕES E ESTABILIZAÇÃO DA FASE 1-1 (`PHASE_1_1_FIX_REPORT.md`)

**Data da Execução:** 07/11/2026  
**Escopo:** Fase 2.1 — Correção dos problemas críticos, altos e médios identificados na auditoria funcional e de balanceamento da Fase 1-1 (`stage_1_1`).

---

## 1. Problemas Corrigidos

### Prioridade 1 — Problemas Críticos (`CRÍTICO`)

1. **`[CRÍTICO-01]` Economia de DNA inacessível em partidas normais (0 DNA até o Nível ~48)**
   - **Causa original:** O único meio de obter DNA durante uma partida era o card de fallback `fallback_dna_15`, exibido apenas quando o jogador maximizava todos os 47 ranks dos 8 upgrades temporários da partida.
   - **Solução implementada:**
     - Adicionada a função pura `calculateRoleKillDnaReward(role)` em `src/utils/CombatMath.ts`, concedendo DNA direto via `player.addDna(...)` ao abater inimigos especiais:
       - **Elite (`enemy_elite_warlord`):** `+4 DNA` base por abate.
       - **Mini-Boss (`enemy_miniboss_champion`):** `+20 DNA` base ao derrotar aos 5 minutos.
       - **Boss Final (`enemy_final_boss_overlord`):** `+60 DNA` base ao derrotar aos 10 minutos.
     - Adicionada a função pura `calculateMatchCompletionDnaReward(elapsedSec, killCount)` em `src/utils/CombatMath.ts`, concedendo ao término da partida (vitória ou derrota) `+1 DNA` a cada `30s` sobrevividos e `+1 DNA` a cada `60` inimigos abatidos.
     - Todos os ganhos passam por `player.addDna(baseAmount)`, respeitando integralmente o multiplicador permanente de **Dificuldade** (`difficultyMultiplier`).
     - Atualizado `GameOverPayload` (`src/core/EventBus.ts`) e `GameOverModal` (`src/ui/GameOverModal.ts`) para exibir `DNA Obtido: +X` no resumo de fim de partida.

2. **`[CRÍTICO-02]` Spawn contínuo de Elites (`enemy_elite_warlord`) nos minutos finais (07:30–10:00)**
   - **Causa original:** As ondas contínuas de `450s` e `540s` em `MVP_WAVE_SCHEDULE` (`src/data/waves.data.ts`) possuíam peso `4` e `6` para `enemy_elite_warlord`, gerando ~60 Elites contínuos que derrubavam Saquinhos de Recompensa (`RewardPouch`) a cada poucos segundos e interrompiam o combate com modais sucessivos.
   - **Solução implementada:** Definido `enemy_elite_warlord: 0` nas faixas contínuas de `450s` (`36 / 32 / 32 / 0`) e `540s` (`34 / 33 / 33 / 0`) em `src/data/waves.data.ts`, mantendo os Elites exclusivamente nas `SPECIAL_MINUTE_WAVES` (minutos 1 a 9, totalizando 19 Elites determinísticos por partida).

---

### Prioridade 2 — Problemas de Alta Prioridade (`ALTO`)

3. **`[ALTO-01]` Dano base inicial do Cajado Rúnico (`14`) insuficiente contra Diabretes (`20 HP`) nos primeiros 45 segundos**
   - **Causa original:** Com `baseDamage: 14`, o jogador precisava de 2 disparos (`0.84s` por Diabrete, `1.19 kills/s`) enquanto a onda inicial gerava `4.62 inimigos/s`.
   - **Solução implementada:**
     - Ajustado `DEFAULT_WEAPON.baseDamage` de `14` para `20` em `src/data/weapons.data.ts`, permitindo abater `enemy_swarm_imp` (`20 HP`) com 1 disparo (`2.38 kills/s` já no Nível 1).
     - Ajustado `batchSize` da onda inicial (`0s–45s`) de `3` para `2` em `src/data/waves.data.ts`, suavizando a rampa nos primeiros 45 segundos (`3.08 inimigos/s`).

4. **`[ALTO-02]` Escalonamento excessivo de Vida e Dano de Contato (Hit-Kill) em Elites, Mini-Boss e Boss Final**
   - **Causa original:** `calculateEliteScalingMultipliers` escalava `+20% HP/nível + 30%/min` e `+8% dano/nível + 12%/min`, fazendo o Boss Final atingir `~17.340 HP` e `113` de dano de contato no Nível 22 (morte instantânea em jogadores com `100 HP` base).
   - **Solução implementada:**
     - Recalibrada `calculateEliteScalingMultipliers` em `src/data/enemies.data.ts` para `hpMultiplier = 1 + (safeLevel - 1) * 0.10 + safeMinutes * 0.22` e `damageMultiplier = Math.min(2.2, 1 + (safeLevel - 1) * 0.03 + safeMinutes * 0.06)`.
     - Em `src/systems/SpawnSystem.ts`, aplicados fatores de calibração para o Mini-Boss (`0.65x` HP escalado, teto `1.75x` de dano base antes de `difficultyMultiplier`, resultando em `~1.300–1.550 HP` e `~35–42` de dano no Nível 12) e para o Boss Final (`0.55x` HP escalado, teto `1.55x` de dano base antes de `difficultyMultiplier`, resultando em `~8.400–9.900 HP` e `~58` de dano no Nível 22, eliminando o hit-kill injusto em 100 HP).

5. **`[ALTO-03]` Mini-Boss nascendo fora do anel de 26 Golems Tanque aos 5 minutos (bloqueio de mira)**
   - **Causa original:** O anel de 26 Tanks nascia a `215px` do jogador enquanto o Mini-Boss nascia fora da câmera (`~330px`), fazendo os Tanks bloquearem todos os projéteis do Cajado Rúnico direcionados ao Mini-Boss.
   - **Solução implementada:**
     - Em `SpawnSystem.triggerMiniBossEncounter` (`src/systems/SpawnSystem.ts`), o Mini-Boss agora nasce **dentro** do perímetro do anel de Tanks (a `~135px` do jogador, respeitando `clampFootprintToArena`), permitindo combate direto imediato dentro da arena fechada.
     - Adicionada a flag `forceBypassCap: true` em `EnemySpawnOptions` (`src/core/Types.ts`, `src/pools/EnemyPool.ts`) para os 26 Tanks do anel de 5 minutos, garantindo que o círculo nunca fique incompleto mesmo que a horda comum esteja no limite de `420` inimigos.

---

### Prioridade 3 — Problemas Médios Corrigidos (`MÉDIO`)

6. **`[MÉDIO-01]` Multiplicador de Dificuldade (`difficultyMultiplier`) ignorado em Eventos de Minuto, Elites, Mini-Boss e Boss Final**
   - **Solução implementada:** Propagado `safeDiff = Math.max(0.5, difficultyMultiplier)` em `SpawnSystem.spawnSpecialMinuteWave`, `SpawnSystem.spawnScaledElite`, `SpawnSystem.triggerMiniBossEncounter` e `SpawnSystem.triggerFinalBossEncounter` (`src/systems/SpawnSystem.ts`).

7. **`[MÉDIO-02]` Purga dos 10 minutos (`killAllNonFinalBossEnemies`) descartava recompensas de Elites/Mini-Boss vivos**
   - **Solução implementada:** `EnemyPool.killAllNonFinalBossEnemies` (`src/pools/EnemyPool.ts`) agora aceita um callback `onPurgedEnemy?: (enemy: Enemy) => void`. Em `GameScene.ts`, quando o evento de 10 minutos limpa a arena, qualquer `elite` ou `miniboss` ainda vivo aciona `handleEnemyKilled`, concedendo sua Gema de XP, Saquinho de Recompensa e DNA antes de ser liberado no pool.

8. **`[MÉDIO-03]` Valores hardcoded em `WeaponSystem` e `CombatSystem` divergindo de `weapons.data.ts`**
   - **Solução implementada:** `WeaponSystem.ts` e `CombatSystem.ts` agora importam e consomem diretamente `ORBITAL_BLADES_WEAPON` e `ASTRAL_NOVA_WEAPON` de `src/data/weapons.data.ts` (`baseDamage`, `baseCooldownSec`, `projectileRadius`, `projectileLifetimeSec`, `targetRange`, `knockbackForce`).

---

## 2. Arquivos Modificados

| Arquivo | Resumo das Alterações |
| :--- | :--- |
| `src/data/weapons.data.ts` | Ajuste de `DEFAULT_WEAPON.baseDamage` de `14` para `20` (`[ALTO-01]`). |
| `src/data/waves.data.ts` | Redução do `batchSize` inicial (`0s–45s`) de `3` para `2` (`[ALTO-01]`) e remoção de `enemy_elite_warlord` das ondas contínuas de `450s` e `540s` (`[CRÍTICO-02]`). |
| `src/data/enemies.data.ts` | Recalibração da curva `calculateEliteScalingMultipliers` com teto de `2.2x` para multiplicador de dano (`[ALTO-02]`). |
| `src/utils/CombatMath.ts` | Adição das funções puras `calculateRoleKillDnaReward` e `calculateMatchCompletionDnaReward` (`[CRÍTICO-01]`). |
| `src/core/Types.ts` | Adição da flag opcional `forceBypassCap?: boolean` em `EnemySpawnOptions` (`[ALTO-03]`). |
| `src/core/EventBus.ts` | Adição de `dnaEarned?: number` em `GameOverPayload` (`[CRÍTICO-01]`). |
| `src/ui/GameOverModal.ts` | Exibição de `DNA Obtido: +X` no modal de Fim de Partida / Vitória (`[CRÍTICO-01]`). |
| `src/pools/EnemyPool.ts` | Suporte a `forceBypassCap` com reserva de segurança no pool (`+32`) e callback `onPurgedEnemy` em `killAllNonFinalBossEnemies` (`[ALTO-03]`, `[MÉDIO-02]`). |
| `src/systems/SpawnSystem.ts` | Propagação de `difficultyMultiplier` a todos os eventos especiais, spawn do Mini-Boss dentro do anel (`~135px`) e calibração de HP/Dano do Mini-Boss e Boss Final (`[ALTO-02]`, `[ALTO-03]`, `[MÉDIO-01]`). |
| `src/systems/WeaponSystem.ts` | Uso das constantes de catálogo `ORBITAL_BLADES_WEAPON` e `ASTRAL_NOVA_WEAPON` (`[MÉDIO-03]`). |
| `src/systems/CombatSystem.ts` | Uso das constantes de catálogo `ORBITAL_BLADES_WEAPON` e `ASTRAL_NOVA_WEAPON` (`[MÉDIO-03]`). |
| `src/scenes/GameScene.ts` | Concessão de DNA ao abater Elites/Bosses e ao encerrar a partida, além de preservação de drops na purga de 10 minutos (`[CRÍTICO-01]`, `[MÉDIO-02]`). |
| `tests/CombatMath.test.ts` | Adição de testes unitários para `calculateRoleKillDnaReward` e `calculateMatchCompletionDnaReward`. |
| `tests/BossAndStageEvents.test.ts` | Atualização e adição de testes para o dano inicial do Cajado Rúnico, ausência de Elites em ondas contínuas, spawn interno do Mini-Boss, purga de 10 minutos e teto de dano do Boss Final. |

---

## 3. Ajustes de Balanceamento (Antes vs. Depois)

| Parâmetro | Valor Anterior | Novo Valor | Justificativa / Evidência da Auditoria |
| :--- | :---: | :---: | :--- |
| `DEFAULT_WEAPON.baseDamage` | `14` | `20` | Permite 1-hit kill no Diabrete (`20 HP`) no Nível 1 (`[ALTO-01]`). |
| `MVP_WAVE_SCHEDULE[0].batchSize` (`0–45s`) | `3` (`4.62/s`) | `2` (`3.08/s`) | Evita saturação antes do primeiro Level Up (`[ALTO-01]`). |
| Peso de `enemy_elite_warlord` em `450s` e `540s` | `4%` e `6%` | `0%` | Elimina spam de ~60 Saquinhos de Recompensa nos minutos finais (`[CRÍTICO-02]`). |
| Escalonamento HP de Elite (`calculateEliteScalingMultipliers`) | `+20%/lv + 30%/min` | `+10%/lv + 22%/min` | Evita inflação exponencial de HP no late-game (`[ALTO-02]`). |
| Escalonamento Dano de Elite (`calculateEliteScalingMultipliers`) | `+8%/lv + 12%/min` (sem teto) | `+3%/lv + 6%/min` (teto `2.2x`) | Impede hit-kill injusto em jogador sem upgrade permanente de Vida (`[ALTO-02]`). |
| Vida / Dano do Mini-Boss (5m, Nível ~12) | `~2.145 HP` / `~50 Dano` | `~1.470 HP` / `~38 Dano` | Encontro tático derrotável em `~15–22s` dentro do anel (`[ALTO-02]`). |
| Posição de Spawn do Mini-Boss (5m) | Fora da tela (`~330px`) | Dentro do anel (`~135px`) | Impede que o anel de 26 Tanks bloqueie a mira do jogador (`[ALTO-03]`). |
| Vida / Dano do Boss Final (10m, Nível ~22) | `~17.340 HP` / `~113 Dano` | `~8.480 HP` / `~58 Dano` | Elimina hit-kill em 100 HP e torna a vitória viável em `~35–55s` (`[ALTO-02]`). |
| Ganho de DNA por Partida Completa (10m Vitória, Dif. Base) | `0 DNA` | `~190–200 DNA` | Permite comprar de 2 a 3 upgrades Nível 1 na Loja de DNA após a 1ª vitória (`[CRÍTICO-01]`). |

---

## 4. Testes Executados e Resultados

1. **Verificação Estática de Tipos (`npm run typecheck`):**
   - `tsc --noEmit` executado com **0 erros** (`strict: true`, zero `any`).
2. **Suíte de Testes Automatizados (`npm run test`):**
   - **9 arquivos de teste aprovados (9/9)**.
   - **49 testes unitários e de integração aprovados (49/49)** em `~711ms`.
3. **Build de Produção (`npm run build`):**
   - `tsc --noEmit && vite build` concluído com sucesso (`53 modules transformed`, assets gerados em `dist/`).

---

## 5. Problemas Ainda Pendentes (Baixa Prioridade — Documentados para Etapas Futuras)

Conforme as diretrizes de priorização da Fase 2.1, os itens de **Baixa Prioridade** identificados na auditoria foram mantidos documentados para etapas futuras:

- **`[BAIXO-01]` Cobertura de testes automatizados para `CombatSystem` e `EnemyMovementSystem`:** A suíte atual cobre `CombatMath`, `SpatialHashGrid`, `ObjectPool`, `ProgressionSystem`, `UpgradeSystem`, `SpawnSystem`, `StorageService` e `DnaUpgradeShop`, mas ainda não possui testes unitários isolados com mocks para o loop de `CombatSystem.update` e `EnemyMovementSystem.update`.
- **`[BAIXO-02]` Code-splitting dos bundles de `three` e `phaser`:** O bundle JS minificado inclui Phaser 3 e Three.js no mesmo chunk principal (`> 500 kB`). Não afeta a estabilidade funcional e pode ser otimizado futuramente via `manualChunks` no `vite.config.ts`.

---

## 6. Funcionalidades que Dependem de Validação Manual no Navegador

O servidor de desenvolvimento permanece ativo em `http://localhost:3000`. Como testes visuais e de sensação de jogo (*game feel*) exigem interação humana no navegador, os seguintes pontos devem ser validados manualmente pelo usuário:

1. **Sensação dos Primeiros 45 Segundos:** Confirmar na prática que o Cajado Rúnico abatendo Diabretes em 1 disparo proporciona um início de partida fluido e responsivo.
2. **Encontro de 5 Minutos (Mini-Boss dentro do Anel):** Verificar visualmente aos `05:00` que o Guardião Colosso surge dentro do anel de 26 Golems Tanque e que a mira automática do jogador consegue atingi-lo sem obstrução.
3. **Encontro de 10 Minutos (Boss Final) e Modal de Vitória/Fim de Partida:** Verificar a exibição de `DNA Obtido: +X` no modal de Fim de Partida e o acúmulo imediato do saldo de DNA ao retornar para a Loja de DNA no Hub.
