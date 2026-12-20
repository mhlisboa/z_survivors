# Z SURVIVORS — CHECKLIST DE QA E TESTES FUNCIONAIS DA FASE 1-1 (`PHASE_1_1_QA_CHECKLIST.md`)

**Data da Auditoria:** 07/11/2026  
**Transparência de Testes:** Conforme as diretrizes do projeto, nenhum teste manual de navegador é declarado como executado/aprovado automaticamente. Cada item abaixo discrimina a **Verificação Automatizada / Código** realizada e o **Roteiro de Validação Manual no Navegador (`http://localhost:3000`)**.

---

## 1. Matriz de Verificação Funcional (Seção 2)

| # | Funcionalidade / Requisito | Status em Código & Testes Automatizados | Evidência Técnica (Arquivo / Teste) | Status Manual (Navegador) |
|---|---|---|---|---|
| 1 | **Início e encerramento de partidas** | ✅ Implementado e Verificado | [`HubScene.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/scenes/HubScene.ts#L609-L616) (`startStageMatch`), [`GameScene.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/scenes/GameScene.ts#L63-L203) (`create` & `SHUTDOWN` cleanup), [`GameOverModal.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/ui/GameOverModal.ts) | ⏳ Pendente validação manual |
| 2 | **Movimentação 8 direções e colisões** | ✅ Implementado e Testado (`MathUtils.test.ts`) | [`InputSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/InputSystem.ts), [`Player.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/entities/Player.ts#L256-L289), [`MathUtils.test.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/tests/MathUtils.test.ts) (8 testes de footprint elíptico e muros) | ⏳ Pendente validação manual |
| 3 | **Funcionamento das armas e melhorias** | ⚠️ Implementado (com ressalva `[MÉDIO-03]`) | [`WeaponSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/WeaponSystem.ts), [`CombatSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/CombatSystem.ts), [`UpgradeAndProgression.test.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/tests/UpgradeAndProgression.test.ts) | ⏳ Pendente validação manual |
| 4 | **Spawn e comportamento dos inimigos** | ⚠️ Implementado (com ressalva `[CRÍTICO-02]` em 07:30–10:00) | [`SpawnSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/SpawnSystem.ts), [`EnemyMovementSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/EnemyMovementSystem.ts), [`BossAndStageEvents.test.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/tests/BossAndStageEvents.test.ts) | ⏳ Pendente validação manual |
| 5 | **Coleta de XP, Saquinhos e DNA** | ⚠️ XP/Saquinhos OK; DNA bloqueado até 47 ranks (`[CRÍTICO-01]`) | [`ProgressionSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/ProgressionSystem.ts), [`BossAndStageEvents.test.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/tests/BossAndStageEvents.test.ts#L29-L108) | ⏳ Pendente validação manual |
| 6 | **Subida de nível e escolhas de melhorias** | ✅ Implementado e Testado | [`UpgradeSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/UpgradeSystem.ts), [`LevelUpModal.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/ui/LevelUpModal.ts), [`UpgradeAndProgression.test.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/tests/UpgradeAndProgression.test.ts) | ⏳ Pendente validação manual |
| 7 | **Aparecimento do Mini-Boss aos 5 minutos (`05:00`)** | ⚠️ Implementado e Testado (com ressalva `[ALTO-03]` de mira bloqueada pelo anel) | [`SpawnSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/SpawnSystem.ts#L192-L233), [`BossAndStageEvents.test.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/tests/BossAndStageEvents.test.ts#L118-L188) | ⏳ Pendente validação manual |
| 8 | **Aparecimento do Chefe Final aos 10 minutos (`10:00`)** | ⚠️ Implementado e Testado (com ressalva `[ALTO-02]` de One-Shot/HP elevado) | [`SpawnSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/SpawnSystem.ts#L241-L262), [`BossAndStageEvents.test.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/tests/BossAndStageEvents.test.ts#L138-L188) | ⏳ Pendente validação manual |
| 9 | **Condições de Vitória e Derrota** | ✅ Implementado | [`GameScene.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/scenes/GameScene.ts#L287-L313) (`finalBossDefeated` vs `player.isDead()`, desbloqueio de `stage_1_1`) | ⏳ Pendente validação manual |
| 10 | **Pausa, Reinício e Retorno ao Hub** | ✅ Implementado e Testado (`PauseMenuAndStats.test.ts`) | [`GameScene.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/scenes/GameScene.ts#L167-L183), [`PauseModal.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/ui/PauseModal.ts), [`PauseMenuAndStats.test.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/tests/PauseMenuAndStats.test.ts) | ⏳ Pendente validação manual |
| 11 | **Salvamento e carregamento da progressão permanente (Loja de DNA)** | ✅ Implementado e Testado (`DnaUpgradeShop.test.ts`) | [`StorageService.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/utils/StorageService.ts), [`DnaUpgradeShop.test.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/tests/DnaUpgradeShop.test.ts) (8 testes cobrindo os 13 atributos) | ⏳ Pendente validação manual |

---

## 2. Roteiro Passo a Passo para Validação Manual no Navegador (`http://localhost:3000`)

Como a execução visual de uma partida interativa de 10 minutos com WebGL (Phaser 3 + Three.js) requer interação humana no navegador, utilize a checklist abaixo para validar os pontos visuais:

### A. Hub Central e Loja de DNA (`1280×720`)
- [ ] Abrir `http://localhost:3000` em monitor `1366×768` e verificar nitidez dos textos (fontes `Silkscreen` e `Chakra Petch`) sem serrilhado.
- [ ] Clicar em **UPGRADES (DNA)** e verificar se os **13 cards** (incluindo `Experiência`) estão alinhados em 4 colunas, com textos dentro dos blocos e barra de progresso visível.
- [ ] Clicar em **JOGAR** e confirmar que a fase `1-1 (Catacumbas)` está habilitada e a `1-2 (Pântano Maldito)` exibe status bloqueado (`🔒 BLOQUEADA`).

### B. Gameplay Inicial, Colisões e Level-Up (`00:00 – 04:59`)
- [ ] Iniciar a Fase `1-1` e movimentar o personagem em 8 direções (`WASD` / Setas), testando colisão contra os pilares rúnicos, árvores (passando por trás da copa ao norte e pela frente do tronco ao sul) e muros perimetrais.
- [ ] Pressionar `[F]` para alternar a visualização das elipses de footprint 3D e verificar alinhamento nos pés do herói e dos inimigos.
- [ ] Coletar gemas de XP, subir de nível e testar seleção de melhorias tanto por clique quanto pelas teclas `[1]`, `[2]` e `[3]`.
- [ ] Ao minuto `02:00`, derrotar o `Zumbi Armadurado (Elite)` da wave especial e encostar diretamente no **Saquinho de Recompensa** (confirmando que ele não é puxado pelo ímã de XP e concede 1 melhoria bônus sem subir o nível do jogador).

### C. Eventos de 5 Minutos (`05:00`) e 10 Minutos (`10:00`)
- [ ] Aos `05:00`, verificar o surgimento do anel de 26 `Zumbis Balofos` ao redor do jogador, do Mini-Boss `Guardião Colosso` e da barra de HP roxa/dourada no topo da tela.
- [ ] Entre `07:30` e `10:00`, observar a densidade da horda e o comportamento de fusão de gemas de XP (`Gem Merging`).
- [ ] Aos `10:00`, confirmar que os inimigos comuns são eliminados, o cronômetro exibe `(CHEFE FINAL)` e o `Senhor do Abismo` surge.
- [ ] Ao derrotar o `Senhor do Abismo`, confirmar tela de `VITÓRIA! CHEFE DERROTADO`, retorno ao Hub e desbloqueio visual do nó da Fase `1-2`.

### D. Pausa, Áudio e Estresse (`[ESC]`, `[M]`, `[G]`)
- [ ] Pressionar `[ESC]` ou `[P]` durante a partida e verificar os **13 atributos** na aba esquerda (`ESTATÍSTICAS DA BUILD`) e as armas/passivos equipados em `INVENTÁRIO & HABILIDADES`.
- [ ] Pressionar `[M]` para testar o Mute de áudio e recarregar a página para confirmar persistência.
- [ ] Pressionar `[G]` (1× para +100 inimigos, 2× para +200 inimigos, 4× para atingir o teto de 420 inimigos) observando o contador de FPS no painel superior esquerdo.
