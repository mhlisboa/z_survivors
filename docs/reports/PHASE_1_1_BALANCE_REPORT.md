# Z SURVIVORS — RELATÓRIO DE BALANCEAMENTO DA FASE 1-1 (`PHASE_1_1_BALANCE_REPORT.md`)

**Data da Auditoria:** 07/11/2026  
**Nota Metodológica:** Este relatório distingue explicitamente:
- **[MEDIDO]**: Valores extraídos diretamente das constantes/fórmulas do código-fonte e resultados matemáticos exatos das equações do jogo.
- **[SIMULADO]**: Resultados obtidos por simulação determinística das tabelas de ondas (`MVP_WAVE_SCHEDULE` + `SPECIAL_MINUTE_WAVES`) e curvas de DPS/XP.
- **[ESTIMADO]**: Projeções de comportamento humano durante a partida (taxa de acerto efetiva e coleta de gemas em movimento).

---

## 1. Densidade de Inimigos, Velocidade e Quantidade de Spawn (0 a 10 Minutos)

### 1.1 Tabela de Progressão de Spawn Contínuo (`MVP_WAVE_SCHEDULE`) — [MEDIDO / SIMULADO]

| Faixa de Tempo | Intervalo (`s`) | Lote (`batch`) | Taxa de Spawn (`inimigos/s`) | Composição (`Imp / Tank / Wraith / Elite`) | Total Gerado na Faixa | HP Bruto / seg (Base) | XP Bruto / seg |
|---|---:|---:|---:|---|---:|---:|---:|
| **`00:00 – 00:45`** (`0–45s`) | `0.65s` | 3 | **4,62 / s** | `85% / 15% / 0% / 0%` | 208 (+10 iniciais) | **144,2 HP/s** | **7,4 XP/s** |
| **`00:45 – 02:00`** (`45–120s`) | `0.52s` | 4 | **7,69 / s** | `65% / 20% / 15% / 0%` | 577 | **290,0 HP/s** | **16,2 XP/s** |
| **`02:00 – 03:30`** (`120–210s`) | `0.42s` | 5 | **11,90 / s** | `54% / 23% / 23% / 0%` | 1.071 | **492,7 HP/s** | **28,3 XP/s** |
| **`03:30 – 05:30`** (`210–330s`) | `0.34s` | 5 | **14,71 / s** | `46% / 27% / 27% / 0%` | 1.765 | **663,4 HP/s** | **38,5 XP/s** |
| **`05:30 – 07:30`** (`330–450s`) | `0.28s` | 6 | **21,43 / s** | `40% / 30% / 30% / 0%` | 2.571 | **1.026,4 HP/s** | **60,0 XP/s** |
| **`07:30 – 09:00`** (`450–540s`) | `0.25s` | 6 | **24,00 / s** | `35% / 32% / 32% / 1%` | 2.160 | **1.266,2 HP/s** *(sem escala Elite)* | **74,6 XP/s** |
| **`09:00 – 10:00`** (`540–600s`) | `0.22s` | 7 | **31,82 / s** | `32% / 33% / 33% / 2%` | 1.909 | **1.803,8 HP/s** *(sem escala Elite)* | **106,9 XP/s** |
| **`10:00+` (Boss Final)** | `0.77s` | 2 | **2,60 / s** | `50% Imp / 50% Wraith` | Contínuo até vencer | **75,3 HP/s** | **5,2 XP/s** |

- **Total de inimigos em 10 minutos [SIMULADO]:** `10.261` inimigos do fluxo contínuo + `10` iniciais + `181` das 9 waves de minuto + `26` Tanks do anel de 5 min + `1` Mini-Boss + `1` Boss Final = **`10.480` inimigos tentados** (limitados pelo teto simultâneo de `420` inimigos ativos na arena).

### 1.2 Velocidades de Movimento (Jogador vs. Horda) — [MEDIDO]
- **Jogador Base (`Leon`)**: `135 px/s` (chegando a `229 px/s` com 5 ranks de `Passos de Vento`, ou `270 px/s` somando 10 níveis de `Velocidade de Movimento` na Loja de DNA).
- **Zumbi Pútrido (`enemy_swarm_imp`)**: `86 px/s` (`63,7%` da velocidade base do jogador).
- **Zumbi Balofo (`enemy_tank_golem`)**: `48 px/s` (`35,6%` da velocidade base do jogador).
- **Fantasma Rastejante (`enemy_wraith_swift`)**: `108 px/s` (`80,0%` da velocidade base do jogador — exige atenção constante ao contornar hordas).
- **Zumbi Armadurado (`enemy_elite_warlord`)**: `58 px/s` (`43,0%` da velocidade base).
- **Guardião Colosso (`Mini-Boss`)**: `54 px/s`.
- **Senhor do Abismo (`Boss Final`)**: `62 px/s`.

---

## 2. Relação entre Vida dos Inimigos e Dano do Jogador

### 2.1 Escalada de DPS do Jogador (Sem Upgrades Permanentes) — [MEDIDO]

| Estágio da Partida | Build de Referência (Sem Loja DNA) | Dano Cajado / Cooldown | Projéteis Cajado | DPS Cajado (Alvo Único / Leque Total) | Lâminas Ativas (`DPS` por alvo próximo) | Pulso Astral (`DPS` em área) | **DPS Combinado Estimado (Horda)** |
|---|---|---|---|---:|---:|---:|---:|
| **Início (`00:00`, Nv 1)** | Arma base | `14` / `0.42s` | 1 | `33,3` / `33,3` | `0` (`0`) | `0` (`0`) | **33,3 DPS** |
| **Early (`02:30`, Nv 8)** | 2 Dano, 2 Cadência, 1 Multishot, 1 Lâmina, 1 Pulso | `21` / `0.29s` | 2 | `72,0` / `144,0` | `2` (`~47`) | `12,9` / alvo | **~240 DPS** |
| **Mid (`05:00`, Nv 15)** | 4 Dano, 3 Cadência, 2 Multishot, 2 Lâminas, 3 Pulso | `28` / `0.25s` | 3 | `110,7` / `332,0` | `4` (`~126`) | `40,5` / alvo | **~680 DPS** |
| **Late (`08:30`, Nv 28)** | 7 Dano, 6 Cadência, 4 Multishot, 4 Lâminas, 5 Pulso | `39` / `0.18s` | 5 | `215,4` / `1.077,1` | `8` (`~200`) | `141,6` / alvo | **~1.950 DPS** |
| **Full (`10:00`, Nv 39+)** | Todos os 47 ranks maximizados | `42` / `0.15s` | 6 | `276,0` / `1.656,0` | `10` (`~214`) | `183,0` / alvo | **~2.750 DPS** |

### 2.2 Pontos de Desequilíbrio Identificados
1. **Minuto `00:00 – 01:15` (Lento e Punitivo)**:
   - O `Cajado Rúnico` causa `14` de dano, precisando de **2 tiros (`0.84s`)** para abater um único `Zumbi Pútrido` (`20 HP`) e **7 tiros (`2.94s`)** para abater um `Zumbi Balofo` (`95 HP`).
   - Como `15%` da primeira onda já são `Zumbis Balofos` (`95 HP`), sempre que um `Zumbi Balofo` se aproxima mais do jogador do que os `Zumbis Pútridos`, a mira automática (`findNearest`) trava nele por quase 3 segundos, impedindo que o jogador ganhe gemas rápidas de 1 XP.
2. **Minuto `07:30 – 10:00` (Parede de Elites)**:
   - A entrada de vida base de inimigos comuns sobe para `1.266 – 1.803 HP/s`, e o spawn contínuo adiciona **~60 Elites** escalados (cada um com `2.400 a 3.200 HP`), somando mais de **`+1.500 HP/s` extras**.

---

## 3. Frequência dos Zumbis Blindados (Elites)

- **Minutos `00:00` a `07:30` (`0s–450s`) [MEDIDO]**:
  - Os Elites aparecem **exclusivamente** nas `SPECIAL_MINUTE_WAVES`:
    - Minuto 1: `0`
    - Minuto 2: `1 Elite` (`512 HP`, `38 Dano`)
    - Minuto 3: `0`
    - Minuto 4: `1 Elite` (`~832 HP`, `52 Dano`)
    - Minuto 5: `0` (Momento do Mini-Boss)
    - Minuto 6: `1 Elite` (`~1.400 HP`, `72 Dano`)
    - Minuto 7: `1 Elite` (`~1.760 HP`, `85 Dano`)
  - **Avaliação (`00:00–07:30`)**: Ritmo excelente (**4 Elites em 7,5 minutos**). Cada aparição é um evento claro e recompensador (dropa Saquinho de Recompensa).
- **Minutos `07:30` a `10:00` (`450s–600s`) [MEDIDO / SIMULADO]**:
  - Além dos `5 Elites` das waves especiais dos minutos 8 (`2 Elites`) e 9 (`3 Elites`), a tabela `MVP_WAVE_SCHEDULE` ativa peso `1%` (`450s–540s`) e `2%` (`540s–600s`) em um spawn que roda 4 a 4,5 vezes por segundo com lotes de 6 a 7 inimigos.
  - Resultado: **~59,8 Elites extras gerados pelo spawn contínuo** em apenas 150 segundos!
  - **Avaliação (`07:30–10:00`)**: **Desbalanceado (Crítico)**. A frequência salta de `0,53 Elites/min` para **`26 Elites/min`**.

---

## 4. Dificuldade dos Encontros com Mini-Boss (`05:00`) e Chefe Final (`10:00`)

### 4.1 Mini-Boss aos `05:00` (`Guardião Colosso`) — [MEDIDO]
- **Atributos Base:** `2.600 HP`, `35 Dano de Contato`, `54 px/s`, `94%` resistência a knockback.
- **Escalonamento Efetivo aos `05:00` (Jogador Nível 15):**
  - `hpMultiplier = (1 + 14 * 0.2 + 5 * 0.3) * 0.75 = 5.3 * 0.75 = 3.975×` -> **`10.335 HP`**.
  - `damageMultiplier = (1 + 14 * 0.08 + 5 * 0.12) * 0.85 = 2.72 * 0.85 = 2.312×` -> **`81 Dano de Contato`**.
- **Mecânica do Anel de Tanks:**
  - Invoca `26` `Zumbis Balofos` em elipse (`215 × 161 px`) ao redor do jogador, cada um com `95 * 2.4 = 228 HP` (**`5.928 HP` somados no anel**).
- **Diagnóstico:**
  - Como o `Guardião Colosso` nasce no perímetro externo da tela (`~330px`) e os 26 Tanks nascem mais perto do jogador (`215px`), o `Cajado Rúnico` foca nos Tanks e não consegue atingir o Mini-Boss até que o jogador abra uma brecha ou saia do anel.
  - Além disso, `81` de dano de contato tira mais de 80% da vida base (`100 HP`) em um único toque.

### 4.2 Chefe Final aos `10:00` (`Senhor do Abismo`) — [MEDIDO]
- **Atributos Base:** `8.500 HP`, `48 Dano de Contato`, `62 px/s`, `98%` resistência a knockback.
- **Escalonamento Efetivo aos `10:00` (Jogador Nível 30 a 38):**
  - Nível 30: `hpMultiplier = (1 + 29 * 0.2 + 10 * 0.3) * 0.8 = 7.84×` -> **`66.640 HP`** | Dano de contato: `48 * 4.52 * 0.9 =` **`195 Dano`**.
  - Nível 38: `hpMultiplier = (1 + 37 * 0.2 + 10 * 0.3) * 0.8 = 9.12×` -> **`77.520 HP`** | Dano de contato: `48 * 5.16 * 0.9 =` **`223 Dano`**.
- **Diagnóstico:**
  - O expurgo da horda aos `10:00` e a redução do spawn contínuo (`BOSS_FIGHT_SPAWN_INTERVAL_MULT = 3.5`) funcionam muito bem para transformar o confronto em um duelo limpo.
  - Porém, o dano de contato (`195–223`) causa **morte instantânea (*One-Shot*)** em qualquer jogador que não tenha investido pesadamente em `Vitalidade Ancestral` (`+25 HP` por rank) ou `Vida` permanente na Loja de DNA, e a vida de `66.640–77.520 HP` exige de **90 a 210 segundos** de tiros contínuos.

---

## 5. Quantidade de XP, Frequência de Level-Ups e Utilidade das Armas/Melhorias

### 5.1 Curva de XP e Níveis — [MEDIDO / SIMULADO]
- Fórmula: $\text{XP}(L) = \text{round}(8 + (L - 1) \cdot 7 + (L - 1)^{1.35} \cdot 3)$.
- **XP Total Gerado na Fase (100% de abates) [SIMULADO]:** `~30.274 XP` (suficiente para o **Nível 46** se 100% dos inimigos fossem mortos e coletados).
- **Taxa Realista de Abate e Coleta (Sem Upgrades Permanentes) [ESTIMADO]:**
  - Devido ao limite de DPS inicial e gemas que ficam fora de alcance antes do `Gem Merging` (`280` gemas ativas), um jogador sem upgrades permanentes coleta entre `7.500 e 11.000 XP` até os 10 minutos, alcançando entre o **Nível 32 e o Nível 38**.
- **Frequência de Level-Ups:**
  - `00:00 – 02:00`: ~1 level-up a cada `18–22s` (Nível 1 -> 7).
  - `02:00 – 06:00`: ~1 level-up a cada `14–16s` (Nível 7 -> 22).
  - `06:00 – 10:00`: ~1 level-up a cada `12–15s` + chuva de Saquinhos de Recompensa a partir de `07:30`.

### 5.2 Utilidade Relativa das Armas e Melhorias
1. **`Lâminas Orbitais 3/4` (`upgrade_orbital_blades`) — [Tier S / Indispensável]**:
   - Ataca a cada `0.14s` todos os inimigos sobrepostos no raio de `54px`, escala com `bonusProjectiles` (Multishot + Projéteis DNA) e aplica knockback radial contínuo (`85`). É a principal ferramenta de sobrevivência quando cercado.
2. **`Orbe Adicional / Multishot` (`upgrade_multishot`) — [Tier S]**:
   - Multiplica diretamente a saída de dano tanto do `Cajado Rúnico` quanto a quantidade de `Lâminas Orbitais`.
3. **`Poder Arcano` (`upgrade_damage`) & `Cadência Rúnica` (`upgrade_attack_speed`) — [Tier A]**:
   - Multiplicadores fortes (`+25%` dano e `+22%` vel. ataque por rank, até 8 ranks cada), essenciais contra Tanks e Chefes.
4. **`Pulso Astral` (`upgrade_astral_nova`) — [Tier B+]**:
   - Excelente controle de grupo (`knockback: 165` em área elíptica), mas seu cooldown base (`3.0s` / `3.3 - rank*0.28`) e dano base (`18` a `42`) fazem dele um suporte defensivo em vez de fonte primária de DPS.
5. **`Vitalidade Ancestral` (`upgrade_vitality`) — [Tier B (Obrigatório para o Boss Final)]**:
   - Como o Boss Final causa `~195` de dano por toque, sem pelo menos 4–5 ranks de Vitalidade (`+100 a +125 HP`) o jogador morre em 1 golpe aos 10 minutos.
6. **`Passos de Vento` (`upgrade_move_speed`) & `Ímã Astral` (`upgrade_magnet`) — [Tier B]**:
   - Bons utilitários; 1 a 2 ranks já são suficientes para manter distância segura dos `Fantasmas Rastejantes` (`108 px/s`).

---

## 6. Economia de DNA por Partida e Viabilidade Sem Upgrades Permanentes

### 6.1 Quantidade de DNA Obtida por Partida — [MEDIDO]
- **Partida encerrada por derrota entre `00:00` e `07:30`:** **`0 DNA`** (pois o jogador ainda não maximizou todos os 47 ranks de melhorias da partida para desbloquear `fallback_dna_15`).
- **Partida completa de 10 minutos:** Somente se o jogador coletar dezenas de Saquinhos de Recompensa entre `07:30` e `10:00` e ultrapassar 47 escolhas totais de melhoria é que `fallback_dna_15` (`+15 DNA`) passa a aparecer.
- **Conclusão sobre DNA:** A economia de entrada está bloqueada para novos jogadores (ver `[CRÍTICO-01]` em `PHASE_1_1_AUDIT.md`).

### 6.2 Viabilidade de Sobrevivência Sem Upgrades Permanentes
- **É possível vencer a Fase 1-1 sem upgrades permanentes?**
  - **Sim, porém apenas com uma rota específica de build:** O jogador precisa priorizar `Orbe Adicional` + `Lâminas Orbitais` + `Poder Arcano` nos primeiros 4 minutos para romper o anel de Tanks aos `05:00`, e obrigatoriamente acumular `Vitalidade Ancestral` (`200+ HP`) antes dos `10:00` para não tomar *One-Shot* do `Senhor do Abismo`.
  - Caso o jogador não pegue `Lâminas Orbitais` ou `Pulso Astral` até os `05:00`, o anel de 26 Tanks + horda de `21,4 inimigos/s` quase certamente o encurrala, pois o `Cajado Rúnico` não possui perfuração.
