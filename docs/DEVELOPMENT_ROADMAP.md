# Roadmap de Desenvolvimento — Browser Survivors

Este documento estabelece o plano sequencial de desenvolvimento do projeto.
**Regra de Governança**: Nenhuma fase pode ser iniciada sem que a fase anterior tenha todos os seus **Critérios Verificáveis de Conclusão (*Definition of Done*)** validados e aprovados pelo responsável do projeto.

---

## Visão Geral das Fases

```mermaid
flowchart LR
    F0["Fase 0: Fundação & Arquitetura (Atual)"] --> F1["Fase 1: Scaffolding, Arena 3/4 & Player"]
    F1 --> F2["Fase 2: Horda, Spatial Grid & Spawn"]
    F2 --> F3["Fase 3: Combate Automático, Vida & Dano"]
    F3 --> F4["Fase 4: XP, Evolução, Melhorias & Loop Completo (MVP)"]
    F4 --> F5["Fase 5: Polimento Visual 2.5D, Áudio & Expansão Pós-MVP"]
```

---

## Fase 0: Fundação Técnica e Documental (Etapa Atual)

- **Objetivo**: Definir visão, direção visual 3/4, stack tecnológica, arquitetura modular, regras de engenharia com IA e escopo fechado do MVP.
- **Dependências**: Nenhuma.
- **Entregáveis**:
  - `README.md`
  - `GAME_DESIGN_DOCUMENT.md`
  - `TECHNICAL_ARCHITECTURE.md`
  - `DEVELOPMENT_ROADMAP.md`
  - `PROJECT_RULES.md`
  - `DECISIONS_LOG.md`
- **Critérios de Conclusão**:
  - Todos os 6 documentos criados na raiz do projeto.
  - Revisão e aprovação explícita do usuário sobre a stack e decisões arquiteturais.

---

## Fase 1: Scaffolding, Câmera, Arena 3/4 e Movimentação do Jogador

- **Objetivo**: Configurar o projeto (Vite + TypeScript + Phaser 3 + Vitest), renderizar a arena com perspectiva 3/4, objetos estáticos com altura visual, sombras projetadas, ordenação de profundidade (*Y-Sorting*) e movimentação fluida do jogador.
- **Dependências**: Fase 0 aprovada.
- **Escopo Técnico**:
  - Configuração de `package.json`, `tsconfig.json` (strict), `vite.config.ts` e estrutura de pastas base.
  - `BootScene` com gerador de texturas *placeholder* em pixel art 3/4 (garantindo funcionamento imediato mesmo antes de artes finais) e suporte a *spritesheets* externos.
  - Arena delimitada com piso e obstáculos estáticos (pilares/árvores) com *footprint* de colisão na base.
  - Entidade `Player` com movimentação normalizada em 8 direções / 360°, sombra elíptica nos pés e *Y-Sorting* dinâmico.
  - Câmera acompanhando o jogador com limites atrelados à arena.
- **Critérios Verificáveis de Conclusão**:
  1. `npm run build` e `npm run typecheck` executam com zero erros.
  2. O jogador se move em todas as direções sem ganhar velocidade extra nas diagonais.
  3. Ao caminhar ao norte de um pilar/árvore da arena, o sprite do jogador fica **atrás** da parte superior do obstáculo; ao caminhar ao sul, fica **na frente** (*Y-Sorting* comprovado).
  4. A colisão física bloqueia apenas os pés (*footprint*) do jogador contra a base do obstáculo e limites da arena.

---

## Fase 2: Horda de Inimigos, Object Pooling e Spatial Hash Grid

- **Objetivo**: Implementar o sistema de *spawn*, reciclagem de memória (*Object Pool*), grade espacial (`SpatialHashGrid`) e perseguição de centenas de inimigos simultâneos mantendo 60 FPS.
- **Dependências**: Fase 1 concluída.
- **Escopo Técnico**:
  - Implementação e testes unitários de `ObjectPool<T>` e `SpatialHashGrid`.
  - Definição data-driven dos **2 tipos de inimigos do MVP** (*Rápido/Frágil* e *Tanque/Forte*).
  - `SpawnSystem` gerando inimigos no perímetro externo da câmera.
  - `EnemyMovementSystem` com perseguição ao jogador e separação suave (*soft separation*) entre inimigos vizinhos usando a grade espacial, com sombras e *Y-Sorting*.
- **Critérios Verificáveis de Conclusão**:
  1. Testes unitários do `SpatialHashGrid` e `ObjectPool` passam 100% (`npm run test`).
  2. Os 2 tipos de inimigos surgem fora da tela e perseguem o jogador continuamente sem se sobreporem em um único ponto.
  3. Teste de estresse com 300+ inimigos ativos mantém 60 FPS estáveis e zero criação/destruição de instâncias após o *pool pre-warm*.

---

## Fase 3: Sistema de Combate, Arma Automática, Vida e Dano

- **Objetivo**: Implementar o disparo automático de projéteis, detecção de impacto via `SpatialHashGrid`, aplicação de dano, *knockback*, morte de inimigos e dano de contato no jogador.
- **Dependências**: Fase 2 concluída.
- **Escopo Técnico**:
  - `WeaponSystem` e `ProjectilePool`.
  - Implementação da arma inicial automática mirando no inimigo mais próximo dentro do alcance.
  - `CombatSystem`: colisão projétil-inimigo, *hit flash* branco no inimigo atingido, *knockback* leve e retorno ao pool ao morrer.
  - Sistema de HP do jogador, dano ao tocar inimigos (com janela de *cooldown* de dano de contato), barra de vida sobre o jogador/HUD e condição de derrota.
- **Critérios Verificáveis de Conclusão**:
  1. Testes unitários de cálculo de dano e redução de *cooldown* passam 100%.
  2. A arma dispara automaticamente no ritmo correto na direção do inimigo mais próximo e os projéteis são reciclados ao atingir o alvo ou expirar o tempo de vida.
  3. Inimigos morrem quando seu HP chega a zero; o jogador perde HP ao sofrer contato e aciona o estado de derrota quando HP $\le 0$.

---

## Fase 4: Experiência, Evolução de Nível, Melhorias e Fechamento do MVP

- **Objetivo**: Fechar o *core loop* completo do MVP com coleta de gemas de XP, subida de nível, escolha de melhorias, cronômetro de partida e tela de *Game Over* com reinício limpo.
- **Dependências**: Fase 3 concluída.
- **Escopo Técnico**:
  - `XpGemPool` e lógica de atração magnética dentro do raio de coleta do jogador.
  - `ProgressionSystem` (curva de XP e gatilho de *Level Up*).
  - `UpgradeSystem` com catálogo data-driven de melhorias e sorteio de 3 opções.
  - `UIScene` completa: Barra de XP, nível atual, temporizador `MM:SS`, contador de abates, modal de *Level Up* (pausando a simulação do mundo) e modal de *Game Over* com botão de *Restart*.
- **Critérios Verificáveis de Conclusão**:
  1. Inimigos derrotados dropam gemas de XP que são puxadas magneticamente e incrementam a barra de progresso.
  2. Ao subir de nível, o jogo pausa, exibe 3 opções de melhorias funcionais e aplica o efeito imediatamente após a escolha.
  3. O temporizador avança corretamente (pausando durante o *Level Up*), a dificuldade escala com o tempo e o botão de reiniciar restaura todos os pools e estados sem vazamento de memória ou duplicação de listeners no `EventBus`.

---

## Fase 5: Polimento Visual 2.5D, Áudio e Expansão Pós-MVP (Futuro)

- **Objetivo**: Elevar a qualidade audiovisual e expandir o conteúdo usando a base data-driven validada no MVP.
- **Dependências**: Fase 4 (MVP) homologada.
- **Escopo Previsto**:
  - Substituição/refinamento de spritesheets em pixel art 3/4, partículas de impacto e números de dano flutuantes (*Damage Numbers Pool*).
  - `AudioSystem` com efeitos sonoros (ataque, impacto, coleta de XP, *level up*, derrota) com controle de concorrência.
  - Novos personagens, novas armas (ex.: ataque orbital/aura, ataque em área com indicador elíptico no chão), novos inimigos e persistência de estatísticas em `StorageService`.
