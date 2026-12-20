# Z SURVIVORS — RELATÓRIO DA FASE 1: LOJA DE UPGRADES DE DNA (ATUALIZADO)

## 1. Arquivos Modificados e Criados

- [`index.html`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/index.html): Importação das fontes retrô-geométricas de alta legibilidade (`Chakra Petch` e `Silkscreen`) e remoção de `image-rendering: pixelated` sobre o canvas 2D de UI do Phaser para evitar serrilhado em monitores `1366×768`.
- [`src/core/Constants.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/core/Constants.ts): Atualização de `GAME_RESOLUTION` para `1280×720` (HD 16:9), definição de `UI_FONT_FAMILY` e `RETRO_DISPLAY_FONT_FAMILY`, e `ORBITAL_BLADES_POOL_CAPACITY: 16`.
- [`src/core/GameConfig.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/core/GameConfig.ts): Configuração de `antialias: true` e `pixelArt: false` no canvas 2D de UI (enquanto o `World3DRenderer` preserva `THREE.NearestFilter` nos sprites 2D do mundo 3D).
- [`src/core/Types.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/core/Types.ts): Adição dos 13 atributos em `PermanentUpgradeId` (incluindo `experience`), `PermanentUpgradeLevels`, `PermanentUpgradeConfig`, `experienceMultiplier` em `PlayerBuildStats` e `permanentUpgrades` em `SavedPlayerRecords`.
- [`src/data/upgrades.data.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/data/upgrades.data.ts): Catálogo `PERMANENT_UPGRADES_LIST` / `PERMANENT_UPGRADES_CATALOG` com os **13 atributos permanentes**, níveis expandidos (`maxLevel: 10` nos atributos gerais e `maxLevel: 4` em Projéteis) e curvas de custo altamente escaláveis.
- [`src/utils/StorageService.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/utils/StorageService.ts): Compra atômica `purchasePermanentUpgrade(id)`, validação de saldo/nível máximo, trava contra reentrância (`locked`) e sanitização retrocompatível.
- [`src/entities/Player.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/entities/Player.ts): Aplicação idempotente dos 13 atributos permanentes (`applyPermanentUpgrades`), `experienceMultiplier`, regeneração contínua de HP, `heal(amount)`, `addDna(baseAmount)` escalado por `difficultyMultiplier` e barra de vida redimensionada para `1280×720`.
- [`src/systems/ProgressionSystem.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/systems/ProgressionSystem.ts): Escalonamento do ganho geral de XP por `player.experienceMultiplier * player.difficultyMultiplier` com acumulador fracionário (`xpFractionAccumulator`) para precisão exata mesmo em gemas de baixo valor.
- [`src/scenes/HubScene.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/scenes/HubScene.ts): Interface em `1280×720` com grade de 4 colunas centralizada por linha para os 13 cards (`292×126 px`), barra de progresso de nível em cada card, `wordWrap` contido sem vazamento de texto e botões interativos (`COMPRAR`, `SEM DNA`, `MÁXIMO`).
- [`src/scenes/UIScene.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/scenes/UIScene.ts), [`src/ui/LevelUpModal.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/ui/LevelUpModal.ts), [`src/ui/PauseModal.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/ui/PauseModal.ts), [`src/ui/GameOverModal.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/ui/GameOverModal.ts) e [`src/pools/DamageNumberPool.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/src/pools/DamageNumberPool.ts): Redimensionamento completo para `1280×720` com tipografia retrô nítida e exibição dos 13 atributos no menu de Pausa.
- [`tests/DnaUpgradeShop.test.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/tests/DnaUpgradeShop.test.ts) e [`tests/PauseMenuAndStats.test.ts`](file:///c:/Users/Administrator/Documents/antigravity/lively-hertz/tests/PauseMenuAndStats.test.ts): Testes atualizados para os 13 atributos e para a nova curva de preços.

---

## 2. Os 13 Atributos Permanentes e Curvas de Custo Escaláveis

| # | ID | Nome | Bônus / Nível | Nível Máx. | Custos por Nível (DNA) | Custo Total |
|---|---|---|---:|---:|---|---:|
| 1 | `damage` | Dano | `+5%` Dano | 10 | `30, 75, 150, 280, 480, 800, 1250, 1900, 2850, 4200` | 12.015 |
| 2 | `max_hp` | Vida | `+10` HP Máx. | 10 | `25, 60, 120, 220, 380, 620, 980, 1500, 2250, 3300` | 9.455 |
| 3 | `regen` | Regen | `+0.4` HP/s | 10 | `30, 75, 150, 280, 480, 800, 1250, 1900, 2850, 4200` | 12.015 |
| 4 | `attack_speed` | Velocidade de Ataque | `+5%` Vel. Ataque | 10 | `30, 75, 150, 280, 480, 800, 1250, 1900, 2850, 4200` | 12.015 |
| 5 | `move_speed` | Velocidade de Movimento | `+3%` Vel. Mov. | 10 | `25, 60, 120, 220, 380, 620, 980, 1500, 2250, 3300` | 9.455 |
| 6 | `projectiles` | Projéteis | `+1` Projétil (Todas as armas de projéteis) | 4 | `150, 450, 1200, 3000` | 4.800 |
| 7 | `magnet` | Alcance de Coleta | `+12%` Alcance | 10 | `25, 60, 120, 220, 380, 620, 980, 1500, 2250, 3300` | 9.455 |
| 8 | `luck` | Sorte | `+8%` Sorte | 10 | `30, 75, 150, 280, 480, 800, 1250, 1900, 2850, 4200` | 12.015 |
| 9 | `lifesteal` | Roubo de Vida | `+1%` Roubo de Vida | 10 | `45, 110, 220, 400, 700, 1150, 1800, 2750, 4100, 6000` | 17.275 |
| 10 | `duration` | Duração | `+8%` Duração | 10 | `25, 60, 120, 220, 380, 620, 980, 1500, 2250, 3300` | 9.455 |
| 11 | `area` | Área | `+6%` Área | 10 | `30, 75, 150, 280, 480, 800, 1250, 1900, 2850, 4200` | 12.015 |
| 12 | `difficulty` | Dificuldade | `+10%` Dif/XP/DNA | 10 | `30, 75, 150, 280, 480, 800, 1250, 1900, 2850, 4200` | 12.015 |
| 13 | `experience` | Experiência | `+8%` XP Ganho Geral | 10 | `25, 60, 120, 220, 380, 620, 980, 1500, 2250, 3300` | 9.455 |

---

## 3. Resultados de Testes e Build

- **`npm run typecheck`**: `0` erros (`strict: true`, zero `any`).
- **`npm run test`**: **9 arquivos de teste aprovados / 46 testes passando (0 falhas)**.
- **`npm run build`**: Bundle de produção gerado com sucesso em `dist/`.
