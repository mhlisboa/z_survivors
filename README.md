# Z Survivors

**Z Survivors** é um jogo de ação e sobrevivência *roguelite* / *bullet heaven* em estilo **HD-2D** (cenário 3D com **Three.js** combinado à renderização 2D e UI em **Phaser 3**), projetado para rodar diretamente no navegador.

> **Status:** `v0.1.0` — protótipo jogável em desenvolvimento ativo.
> **Jogue agora no navegador:** https://mhlisboa.github.io/z_survivors/

---

## Capturas de Tela

![Combate HD-2D em Z Survivors](./docs/screenshots/gameplay.png)

| Hub / Menu Principal | Modal de Level Up |
| :---: | :---: |
| ![Hub de Z Survivors](./docs/screenshots/hub.png) | ![Modal de Level Up](./docs/screenshots/levelup.png) |
| *Menu principal com acesso à Campanha, Modo Infinito, Upgrades e Coleção* | *Escolha de melhorias com opções de Re-rolar, Pular e Banir* |

| Laboratório de DNA (Meta-progressão) |
| :---: |
| ![Laboratório de DNA](./docs/screenshots/dna-lab.png) |
| *18 atributos permanentes desbloqueáveis e evoluíveis com DNA salvo localmente* |

---

## O que já está implementado

- **Modo Campanha**: progressão por ondas cronometradas, inimigos comuns, elites e boss final.
- **Modo Infinito (desbloqueável)**: liberado após concluir a primeira fase, com seletor no topo entre **Campanha** e **Infinito**, medidor visual de multiplicador de dificuldade e escalonamento contínuo de inimigos, XP, elites e bosses.
- **Laboratório de DNA (Meta-progressão)**: melhorias permanentes salvas localmente via `localStorage`.
- **5 armas jogáveis**:
  - Pistola
  - Nunchakus
  - Explosão Viral
  - Granada de Fragmentação
  - Drone de Combate
- **Itens passivos e sistema de Level Up**: atributos separados de **Velocidade de Ataque** (recarga/cadência) e **Velocidade de Projétil** (deslocamento/giro), além de opções de **Re-rolar**, **Pular** e **Banir**.
- **HUD minimalista e inventário**: painel de inventário oculto durante o combate normal, visível enquanto **TAB** é mantido pressionado (com tooltip de estatísticas detalhadas ao passar o mouse sobre os itens) e integrado ao menu de pausa (**ESC**).
- **Motor orientado a desempenho**: *Object Pooling* rigoroso, *Spatial Hash Grid* e arquitetura modular *data-driven*.

> **Observação:** alguns itens de roadmap ainda estão em desenvolvimento — por exemplo, o sistema de Sorte (*Biscoito da Sorte* marcado como WIP e desativado nos sorteios).

---

## Controles

| Ação | Controle |
| :--- | :--- |
| Mover personagem | `WASD` ou Setas direcionais |
| Ver inventário e detalhes dos itens | Segurar `TAB` (+ hover com o mouse) |
| Pausar / abrir status e inventário | `ESC` |
| Navegar em menus e escolher upgrades | Mouse |

---

## Stack Tecnológica

| Camada | Tecnologia | Papel no Projeto |
| :--- | :--- | :--- |
| **Linguagem** | **TypeScript (Strict Mode)** | Tipagem estática rigorosa para contratos de dados, sistemas e entidades. |
| **Engine 2D & UI** | **Phaser 3** | Cenas, sprites, partículas, áudio, input e interface. |
| **Camada 3D (HD-2D)** | **Three.js** | Renderização do cenário/mundo em perspectiva. |
| **Bundler & Dev Server** | **Vite** | Desenvolvimento com HMR e build otimizado com `base: './'`. |
| **Testes** | **Vitest** | Testes unitários de matemática, inventário, progressão, modos e menus. |

---

## Como Executar Localmente

Pré-requisito: **Node.js 20+**.

```bash
# 1. Instalar dependências
npm install

# 2. Iniciar servidor de desenvolvimento
npm run dev

# 3. Verificação de tipos e testes automatizados
npm run typecheck
npm run test

# 4. Gerar build de produção e pré-visualizar
npm run build
npm run preview
```

---

## Deploy no GitHub Pages

O repositório já inclui o workflow [deploy-pages.yml](./.github/workflows/deploy-pages.yml), que executa `typecheck`, `test`, `build` e publica `./dist` automaticamente a cada push em `main` ou `master`.

Para ativar após enviar o repositório ao GitHub:
1. Acesse **Settings → Pages** no repositório.
2. Em **Build and deployment → Source**, selecione **GitHub Actions**.

---

## Documentação

A documentação técnica e os relatórios de desenvolvimento ficam organizados em [`docs/`](./docs):

- [GAME_DESIGN_DOCUMENT.md](./docs/GAME_DESIGN_DOCUMENT.md) — conceito, direção visual e pilares de gameplay.
- [TECHNICAL_ARCHITECTURE.md](./docs/TECHNICAL_ARCHITECTURE.md) — arquitetura de sistemas e estratégias de desempenho.
- [DEVELOPMENT_ROADMAP.md](./docs/DEVELOPMENT_ROADMAP.md) — fases e critérios de evolução do projeto.
- [DECISIONS_LOG.md](./docs/DECISIONS_LOG.md) — registro de decisões arquiteturais (ADRs).
- [PROJECT_RULES.md](./docs/PROJECT_RULES.md) — diretrizes e padrões de código.
- [PROJECT_STATUS.md](./docs/PROJECT_STATUS.md) — status consolidado das entregas.
- [`docs/reports/`](./docs/reports) — relatórios de auditoria, balanceamento, QA e entregas por etapa.
- [`docs/references/`](./docs/references) — imagens de referência visual (fora do bundle de produção).
- [`docs/screenshots/`](./docs/screenshots) — capturas de tela exibidas no README.
