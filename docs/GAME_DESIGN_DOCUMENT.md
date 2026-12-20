# Game Design Document (GDD) — Browser Survivors

## 1. Conceito Geral

**Browser Survivors** é um jogo de ação *top-down* de sobrevivência contra hordas (*Survivors-like* / *Bullet Heaven*) executado diretamente no navegador. O jogador controla um único herói em uma arena aberta, concentrando-se exclusivamente no posicionamento, esquiva e coleta de recursos, enquanto seus ataques e habilidades são disparados de forma automática.

À medida que o tempo avança, ondas progressivamente maiores e mais perigosas de inimigos cercam o jogador. Derrotar inimigos gera gemas de experiência que permitem subir de nível e escolher entre melhorias aleatórias (novas armas, evoluções ou bônus de atributos), criando *builds* sinérgicas e escaláveis a cada partida.

### Referências Principais
- **Vampire Survivors**: Ritmo de escalonamento de poder, clareza de loop de coleta de XP, *feedback* dopaminérgico de evolução e densidade de hordas.
- **Pokébonk**: Identidade carismática de criaturas/personagens, leitura limpa de silhuetas em pixel art, efeitos elementais expressivos e combate dinâmico com forte apelo visual.
- **Enter the Gungeon / Chrono Trigger / Sea of Stars**: Referências de perspectiva **Top-Down 3/4** em Pixel Art, onde objetos possuem volume frontal e lateral sem utilizar projeção isométrica diagonal.

---

## 2. Pilares de Gameplay

1. **Controle Simples, Posicionamento Profundo**: O jogador controla apenas o vetor de movimento (360° contínuos ou 8 direções no teclado/gamepad). A sobrevivência depende de leitura de espaço, *kiting* (conduzir a horda) e abertura de brechas.
2. **Legibilidade no Caos**: Mesmo com 300+ inimigos e dezenas de projéteis na tela, o jogador sempre deve distinguir claramente:
   - Sua própria posição e *hurtbox* (caixa de dano nos pés).
   - Projéteis/ameaças letais.
   - Gemas de XP e itens coletáveis no chão.
3. **Escalonamento Exponencial Satisfatório**: A jornada de cada partida começa com ataques cadenciados contra poucos inimigos e evolui para uma tempestade de ataques em área controlando multidões.
4. **Expansibilidade Orientada a Dados**: Cada personagem, arma, passiva e inimigo funciona como uma peça modular combinável.

---

## 3. Direção Visual e Perspectiva (Top-Down 3/4 — 2.5D)

### 3.1. O que é a Perspectiva Top-Down 3/4 neste projeto?
Diferente da visão ortogonal pura de topo (90°, onde só se vê a cabeça dos personagens) e diferente da projeção isométrica tradicional (onde os eixos seguem diagonais matemáticas de 26.565° / proporção 2:1), adotamos a **Perspectiva RPG 3/4 Ortogonal**:

- **Câmera em Ângulo Fixo (~45° a 60° simulados na arte)**: O plano do chão é uma grade ortogonal regular (eixos X e Y alinhados com a tela), mas os sprites são desenhados mostrando tanto o **topo** quanto a **face frontal**.
- **Proporção Espacial no Chão**: Para dar sensação natural de inclinação 3/4, círculos no chão (como sombras, áreas de efeito e *hitboxes* de pés) são representados visualmente como **elipses horizontais** (proporção aproximada de `1 : 0.75` entre largura e altura visual).
- **Movimentação Natural**: O movimento ocorre livremente em 360 graus (ou 8 direções digitais normalizadas) diretamente nos eixos X/Y da tela, sem distorção diagonal de controles.

### 3.2. Regras Visuais de Profundidade 2.5D
Para criar a ilusão convincente de um mundo 2.5D usando renderização 2D pura:

1. **Âncora na Base (Foot Pivot)**: Todos os sprites de entidades terrestres (jogador, inimigos, árvores, pilares, baús) possuem seu ponto de origem (`origin`) em `(0.5, 1.0)` — centro horizontal, base inferior (nos pés).
2. **Ordenação Dinâmica por Eixo Y (Y-Sorting)**: Qualquer entidade com `pos.y` maior (mais abaixo na tela) é desenhada na frente de entidades com `pos.y` menor (mais acima na tela). Isso permite que o jogador passe **atrás** da copa de uma árvore ou de um inimigo gigante quando está ao norte dele, e **na frente** quando está ao sul.
3. **Separação entre Altura Visual e Caixa de Colisão (Footprint)**:
   - Um inimigo ou pilar pode ter 48 pixels de altura visual, mas sua caixa física de colisão (*footprint*) ocupa apenas a base onde ele toca o chão (ex.: `16x12 px` nos pés).
   - Isso permite sobreposição visual parcial de corpos (sensação 2.5D real) sem travar a movimentação.
4. **Sombras Projetadas (Drop Shadows)**:
   - Toda entidade viva e projétil aéreo projeta uma sombra elíptica semitransparente no plano do chão, renderizada em uma camada exclusiva imediatamente acima do piso e abaixo de todos os sprites principais.
   - Projéteis ou inimigos que "saltam/voam" deslocam seu sprite no eixo Y visual (`zOffset`), mas sua sombra permanece ancorada na coordenada real `(x, y)` do chão, reforçando imediatamente a leitura de altura.
5. **Orientação Direcional dos Sprites**:
   - No MVP, os sprites suportam orientação horizontal (Espelhamento Leste/Oeste + inclinação visual frontal/traseira opcional conforme os *assets* definidos), projetados para expandir facilmente para 4 ou 8 direções completas na máquina de animação.
6. **Pixel Art Nitidez Absoluta**:
   - Renderização com amostragem `NEAREST` (sem filtro bilinear/borrão).
   - Resolução base lógica (ex.: `640x360` escalada em múltiplos inteiros ou *fit* para 1080p/4K) mantendo pixels coesos.

---

## 4. Sistemas de Gameplay

### 4.1. Movimentação e Câmera
- Movimentação livre em 8 direções via teclado (`WASD` / Setas) ou vetor contínuo via mouse/analógico, com vetor sempre normalizado ($\|\vec{v}\| \le 1$) para evitar velocidade extra na diagonal.
- A câmera acompanha o jogador com leve amortecimento (*smooth lerp* configurável) e *deadzone* mínima para evitar trepidação de sub-pixel na pixel art.
- A arena do MVP possui limites físicos claros (muros/obstáculos perimetrais em 3/4) que impedem a saída do mapa.

### 4.2. Combate e Armas Automáticas
- As armas operam em ciclos de *cooldown* independentes da ação de movimento.
- Modos de mira suportados pela arquitetura:
  - **Inimigo mais próximo** (*Nearest Target*).
  - **Direção do movimento / olhar** (*Facing Direction*).
  - **Zona ao redor do jogador** (*Aura / Orbit*).
  - **Alvo aleatório dentro do alcance**.
- Cada acerto aplica dano calculado a partir dos atributos base da arma multiplicados pelos modificadores do jogador, com suporte a recuo (*knockback*) e *flash* branco de impacto (*hit flash*) para *feedback* tátil.

### 4.3. Inimigos e Comportamento (IA de Horda)
- Inimigos surgem fora do campo de visão imediato da câmera (em um anel perimetral ao redor do *viewport* dentro dos limites da arena).
- Comportamento base: perseguição direta ao ponto de ancoragem (pés) do jogador, combinada com separação leve entre inimigos (*soft collision / boids separation*) para evitar que 100 inimigos colapsem em um único pixel.
- Dano por contato ao tocar a *hurtbox* do jogador, respeitando uma breve janela de invulnerabilidade (*i-frames* ou *tick rate* de dano por contato) para evitar morte instantânea injusta em um único frame.

### 4.4. Experiência, Níveis e Melhorias
- Inimigos derrotados deixam cair **Gemas de XP** no chão.
- O jogador possui um **Raio de Coleta (Magnet)**: ao entrar nesse raio, a gema é puxada em direção ao jogador com aceleração progressiva.
- Ao preencher a barra de XP:
  1. O estado da partida entra em pausa de seleção (*Level Up Overlay*).
  2. São apresentadas até **3 opções de melhorias** sorteadas de forma ponderada a partir de um catálogo (*Pool* de melhorias).
  3. Ao escolher uma opção, o efeito é aplicado imediatamente e a partida prossegue.

---

## 5. Escopo Fechado do MVP (Primeiro Protótipo Jogável)

O MVP tem como objetivo validar o *core loop*, a sensação de perspectiva 2.5D (3/4) e o desempenho com hordas. **Nenhum recurso fora desta lista deve ser implementado antes da conclusão e validação do MVP:**

| Categoria | Especificação do MVP |
| :--- | :--- |
| **Arena** | 1 arena retangular delimitada, com piso detalhado em *tilemap*, bordas colidíveis e pelo menos 2 tipos de objetos de cenário com altura visual (ex.: pilares/árvores) para validar o *Y-Sorting* e a colisão na base. |
| **Personagem Jogável** | 1 herói com atributos base configuráveis (Vida Máxima, Velocidade de Movimento, Poder de Dano, Velocidade de Ataque, Raio de Coleta) e animações *Idle*, *Walk* e *Hurt/Death*. |
| **Inimigos** | **2 tipos distintos**: <br>1. *Inimigo Rápido/Frágil* (baixa vida, velocidade média-alta, enxame).<br>2. *Inimigo Tanque/Forte* (alta vida, velocidade baixa, sprite maior, maior XP). |
| **Arma Inicial** | 1 arma de disparo automático (projétil direcionado ao inimigo mais próximo dentro do alcance), com suporte a escalonamento de dano, cadência, velocidade de projétil e quantidade de projéteis. |
| **Sistema de Vida e Dano** | Barra de vida do jogador, dano por contato dos inimigos (com *cooldown* de dano de contato), *flash* visual de dano e números flutuantes opcionais/efeito de impacto. |
| **Progressão de Nível** | Drop de gemas de XP, atração magnética no raio de coleta, curva de XP por nível e tela modal de escolha entre 3 melhorias. |
| **Catálogo de Melhorias (MVP)** | Conjunto enxuto de melhorias empilháveis: +Dano, +Velocidade de Ataque (redução de *cooldown*), +Projéteis Adicionais, +Velocidade de Movimento, +Vida Máxima/Cura. |
| **Temporizador e Fluxo** | Cronômetro progressivo de partida (`MM:SS`), escalonamento de taxa de *spawn* conforme o tempo, tela de **Game Over** (quando HP $\le 0$) com resumo básico (tempo sobrevivido, nível alcançado, inimigos derrotados) e botão de reiniciar. |
