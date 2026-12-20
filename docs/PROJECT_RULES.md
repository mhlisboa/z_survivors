# Regras do Projeto e Governança de IA — Browser Survivors

Este documento define as regras obrigatórias para todos os desenvolvedores e agentes de IA (**Gemini** e **Claude** no Antigravity) que atuam neste repositório.

---

## 1. Princípios Fundamentais de Governança

1. **A Documentação é a Fonte da Verdade**: Qualquer implementação deve estar prevista em `GAME_DESIGN_DOCUMENT.md`, `TECHNICAL_ARCHITECTURE.md` e na fase ativa do `DEVELOPMENT_ROADMAP.md`.
2. **Proibição Estrita de Escopo Não Aprovado (*No Scope Creep*)**:
   - É **proibido** implementar funcionalidades, telas, armas, sistemas ou abstrações futuras que não pertençam à etapa/fase explicitamente autorizada pelo usuário.
   - Se o agente identificar uma melhoria útil fora do escopo atual, deve apenas **sugeri-la no relatório final** da tarefa, nunca implementá-la por conta própria.
3. **Portões de Aprovação (*Approval Gates*)**:
   - Ao concluir uma etapa do roadmap, o agente deve apresentar o relatório de verificação e **aguardar aprovação explícita** antes de avançar para a próxima fase.
4. **"Compilar Não É Funcionar"**:
   - Uma tarefa nunca é considerada concluída apenas porque `tsc` ou `vite build` não retornou erros.
   - Toda entrega deve ser validada por testes unitários (nos sistemas lógicos/matemáticos) e verificação real dos critérios de conclusão da fase.

---

## 2. Metodologia de Trabalho com Gemini e Claude

O projeto utiliza os modelos **Gemini** e **Claude** na plataforma Antigravity para elevar a qualidade arquitetural e de código:

1. **Papéis Complementares**:
   - **Proposta Técnica / Implementação Estrutural**: Um modelo elabora a solução técnica ou implementação detalhada.
   - **Revisão Crítica Adversarial**: O segundo modelo (ou subagente revisor dedicado, ou alternância de modelo pelo coordenador) analisa criticamente a proposta buscando gargalos de performance (alocação de memória no `update`, complexidade $O(N^2)$, vazamento de listeners no `EventBus`), falhas na matemática 2.5D e desvios das regras do projeto.
2. **Transparência Absoluta**:
   - **Nunca invente ou simule** revisões que não tenham sido efetivamente executadas.
   - Quando uma decisão importante apresentar divergências técnicas, registre as alternativas, vantagens e desvantagens em `DECISIONS_LOG.md` antes de consolidar a escolha.
3. **Economia e Pragmatismo**:
   - Não crie complexidade artificial nem burocracia desnecessária para tarefas triviais. O foco é código limpo, rápido e fácil de manter.

---

## 3. Padrões de Código (TypeScript & Phaser 3)

### 3.1. Tipagem e Qualidade Estática
- **`strict: true` obrigatório** no `tsconfig.json`.
- **Proibido o uso de `any`**: Utilize tipos explícitos, *generics* ou `unknown` com *type guards*.
- **Interfaces de Dados Imutáveis**: Configurações de personagens, inimigos, armas e melhorias em `src/data/` devem usar interfaces `readonly` para impedir mutação acidental dos dados base durante a partida.

### 3.2. Regras de Ouro de Desempenho (Tempo Real / 60 FPS)
- **Zero `new` ou `.destroy()` no Loop de Combate**:
  - Inimigos, projéteis, gemas de XP e textos flutuantes devem obrigatoriamente vir de seus respectivos `ObjectPool`s.
  - Em `update(time, delta)`, evite criar objetos temporários desnecessários (`new Phaser.Math.Vector2()`, `.map()`, `.filter()` em listas grandes a cada frame). Prefira laços `for` clássicos e variáveis reutilizáveis em caminhos quentes (*hot paths*).
- **Uso Obrigatório de `delta` Time**:
  - Todo movimento e temporizador deve ser multiplicado por `delta` (em segundos: `dt = delta / 1000`), garantindo que o jogo rode na mesma velocidade física em monitores de 60Hz, 120Hz ou 144Hz.
- **Limpeza de Eventos (*Memory Leak Prevention*)**:
  - Todo listener registrado no `EventBus` ou na cena (`scene.events.on(...)`) deve ser removido no evento `SHUTDOWN` da cena (`scene.events.once(Phaser.Scenes.Events.SHUTDOWN, ...)`).

### 3.3. Regras da Perspectiva 3/4 (2.5D)
- Todo sprite terrestre deve ter `origin` definido em `(0.5, 1.0)` (base central nos pés).
- A coordenada lógica `(entity.x, entity.y)` representa **sempre** o ponto de contato dos pés com o chão.
- O `depth` de qualquer entidade da camada do mundo deve ser calculado como `DEPTH_LAYER.WORLD_BASE + entity.y`.

---

## 4. Regras de Arquitetura e Alteração de Arquivos

1. **Tamanho e Coesão de Arquivos**:
   - Mantenha arquivos enxutos e focados em uma única responsabilidade (idealmente abaixo de 250–300 linhas).
   - `GameScene.ts` atua apenas como **orquestrador**: inicializa os sistemas e chama seus métodos `update(dt)`. A lógica pesada reside dentro de `src/systems/`.
2. **Desacoplamento UI ↔ Mundo**:
   - Sistemas de gameplay (`CombatSystem`, `ProgressionSystem`) **nunca** importam ou manipulam elementos da `UIScene` diretamente. Toda comunicação ocorre via eventos tipados no `EventBus`.
3. **Atualização da Documentação**:
   - Se uma decisão técnica precisar ser alterada durante o desenvolvimento (com aprovação do usuário), `TECHNICAL_ARCHITECTURE.md` e `DECISIONS_LOG.md` devem ser atualizados no mesmo ciclo de trabalho.

---

## 5. Procedimentos de Testes e Verificação

Antes de declarar qualquer tarefa de código concluída nas Fases 1 a 5, o agente deve executar e comprovar:

1. **Verificação de Tipos**: `npm run typecheck` (`tsc --noEmit`) sem erros.
2. **Testes Unitários Automatizados**: `npm run test` (`vitest run`) validando a lógica pura (grade espacial, pools, matemática de dano, progressão de XP, sorteio de melhorias).
3. **Build de Produção**: `npm run build` garantindo que o empacotamento Vite funciona sem avisos de importação quebrada.
4. **Checklist Funcional da Fase**: Verificação item a item dos critérios definidos em `DEVELOPMENT_ROADMAP.md`.
