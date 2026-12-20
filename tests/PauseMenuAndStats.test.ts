import Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => {
  type Listener = (...args: unknown[]) => void;
  class MockEventEmitter {
    private readonly listeners = new Map<string, Listener[]>();

    public on(event: string, fn: Listener, context?: unknown): this {
      const bound = context ? fn.bind(context) : fn;
      const arr = this.listeners.get(event) ?? [];
      arr.push(bound);
      this.listeners.set(event, arr);
      return this;
    }

    public once(event: string, fn: Listener, context?: unknown): this {
      const wrapper: Listener = (...args: unknown[]) => {
        this.off(event, wrapper);
        (context ? fn.bind(context) : fn)(...args);
      };
      return this.on(event, wrapper);
    }

    public off(event: string, fn?: Listener): this {
      if (!fn) {
        this.listeners.delete(event);
        return this;
      }
      const arr = this.listeners.get(event);
      if (arr) {
        this.listeners.set(
          event,
          arr.filter((l) => l !== fn),
        );
      }
      return this;
    }

    public emit(event: string, ...args: unknown[]): boolean {
      const arr = this.listeners.get(event);
      if (!arr || arr.length === 0) {
        return false;
      }
      for (const fn of [...arr]) {
        fn(...args);
      }
      return true;
    }

    public removeAllListeners(): this {
      this.listeners.clear();
      return this;
    }
  }

  class MockScene {}

  const PhaserMock = {
    Scene: MockScene,
    Events: {
      EventEmitter: MockEventEmitter,
    },
    Scenes: {
      Events: {
        SHUTDOWN: 'shutdown',
      },
    },
    Input: {
      Keyboard: {
        KeyCodes: {
          W: 87,
          A: 65,
          S: 83,
          D: 68,
          UP: 38,
          LEFT: 37,
          DOWN: 40,
          RIGHT: 39,
          F: 70,
          G: 71,
          M: 77,
          ESC: 27,
          P: 80,
          TAB: 9,
          R: 82,
          X: 88,
          ONE: 49,
          TWO: 50,
          THREE: 51,
        },
      },
    },
    Display: {
      Color: {
        HexStringToColor: (hex: string) => ({
          color: Number.parseInt(hex.replace('#', ''), 16) || 0,
        }),
      },
    },
  };

  return {
    default: PhaserMock,
    ...PhaserMock,
  };
});

import { EventBus } from '../src/core/EventBus';
import { DEFAULT_CHARACTER } from '../src/data/characters.data';
import { Player } from '../src/entities/Player';
import { UIScene } from '../src/scenes/UIScene';
import { InputSystem } from '../src/systems/InputSystem';
import { UpgradeSystem } from '../src/systems/UpgradeSystem';
import { PauseModal } from '../src/ui/PauseModal';

function attachMockUISceneContext(uiScene: UIScene): {
  keyMap: Map<number, Phaser.Events.EventEmitter>;
} {
  const keyMap = new Map<number, Phaser.Events.EventEmitter>();
  const sceneEvents = new Phaser.Events.EventEmitter();
  const scaleEvents = new Phaser.Events.EventEmitter();

  const createGraphics = () => {
    const g = {
      visible: true,
      clear: () => g,
      fillStyle: () => g,
      fillRect: () => g,
      fillRoundedRect: () => g,
      lineStyle: () => g,
      strokeRect: () => g,
      strokeRoundedRect: () => g,
      lineBetween: () => g,
      setVisible: (v: boolean) => {
        g.visible = v;
        return g;
      },
      setDepth: () => g,
      destroy: () => {},
    };
    return g;
  };

  const createText = (_x: number, _y: number, initialText: string) => {
    const t = {
      text: initialText,
      visible: true,
      color: '#ffffff',
      setOrigin: () => t,
      setText: (val: string) => {
        t.text = val;
        return t;
      },
      setColor: (c: string) => {
        t.color = c;
        return t;
      },
      setPosition: () => t,
      setX: () => t,
      setVisible: (v: boolean) => {
        t.visible = v;
        return t;
      },
      setInteractive: () => t,
      on: () => t,
      destroy: () => {},
    };
    return t;
  };

  const createImage = (_x: number, _y: number, initialKey: string) => {
    const img = {
      textureKey: initialKey,
      visible: true,
      setPosition: () => img,
      setDisplaySize: () => img,
      setOrigin: () => img,
      setVisible: (v: boolean) => {
        img.visible = v;
        return img;
      },
      setTexture: (k: string) => {
        img.textureKey = k;
        return img;
      },
      destroy: () => {},
    };
    return img;
  };

  const createRectangle = () => {
    const rect = new Phaser.Events.EventEmitter() as Phaser.Events.EventEmitter & {
      visible: boolean;
      setInteractive: () => typeof rect;
      disableInteractive: () => typeof rect;
      setVisible: (v: boolean) => typeof rect;
      destroy: () => void;
    };
    rect.visible = true;
    rect.setInteractive = () => rect;
    rect.disableInteractive = () => rect;
    rect.setVisible = (v: boolean) => {
      rect.visible = v;
      return rect;
    };
    rect.destroy = () => {};
    return rect;
  };

  const createContainer = (_x: number, _y: number, children: unknown[] = []) => {
    const list: unknown[] = [...children];
    const c = {
      visible: true,
      list,
      setVisible: (v: boolean) => {
        c.visible = v;
        return c;
      },
      setPosition: () => c,
      setY: () => c,
      add: (item: unknown) => {
        if (Array.isArray(item)) {
          list.push(...item);
        } else {
          list.push(item);
        }
        return c;
      },
      removeAll: () => {
        list.length = 0;
        return c;
      },
      destroy: () => {},
    };
    return c;
  };

  Object.assign(uiScene, {
    scale: {
      width: 1280,
      height: 720,
      on: scaleEvents.on.bind(scaleEvents),
      off: scaleEvents.off.bind(scaleEvents),
    },
    events: sceneEvents,
    textures: {
      exists: () => true,
    },
    input: {
      keyboard: {
        on: () => {},
        off: () => {},
        addKeys: () => ({
          W: { isDown: false },
          A: { isDown: false },
          S: { isDown: false },
          D: { isDown: false },
          UP: { isDown: false },
          LEFT: { isDown: false },
          DOWN: { isDown: false },
          RIGHT: { isDown: false },
        }),
        addKey: (code: number) => {
          let emitter = keyMap.get(code);
          if (!emitter) {
            emitter = new Phaser.Events.EventEmitter();
            keyMap.set(code, emitter);
          }
          return emitter;
        },
      },
    },
    add: {
      graphics: createGraphics,
      text: createText,
      image: createImage,
      sprite: createImage,
      rectangle: createRectangle,
      container: createContainer,
    },
  });

  return { keyMap };
}

describe('Player Build Stats & Inventory (Pause Menu)', () => {
  it('gera snapshot das 12 estatísticas de build configuradas', () => {
    // Mock simplificado do Scene do Phaser para o Player
    const mockScene = {
      add: {
        image: () => ({
          setOrigin: () => ({}),
          setVisible: () => ({}),
        }),
        sprite: () => ({
          setOrigin: () => ({}),
          setVisible: () => ({}),
        }),
        graphics: () => ({
          setDepth: () => ({}),
          clear: () => ({}),
          fillStyle: () => ({}),
          fillRect: () => ({}),
        }),
      },
    } as unknown as import('phaser').Scene;

    const player = new Player(mockScene, 800, 600, DEFAULT_CHARACTER);
    const stats = player.getBuildStats();

    expect(stats.damageMultiplier).toBe(1.0);
    expect(stats.currentHp).toBe(100);
    expect(stats.maxHp).toBe(100);
    expect(stats.regenPerSec).toBe(0);
    expect(stats.attackSpeedMultiplier).toBe(1.0);
    expect(stats.projectileSpeedMultiplier).toBe(1.0);
    expect(stats.moveSpeed).toBe(135);
    expect(stats.projectilesTotal).toBe(1);
    expect(stats.magnetRadius).toBe(72);
    expect(stats.luckMultiplier).toBe(1.0);
    expect(stats.lifestealPercent).toBe(0);
    expect(stats.durationMultiplier).toBe(1.0);
    expect(stats.areaMultiplier).toBe(1.0);
    expect(stats.difficultyMultiplier).toBe(1.0);
    expect(stats.experienceMultiplier).toBe(1.0);
  });

  it('retorna a lista de itens equipados com arma inicial e melhorias adquiridas', () => {
    const upgradeSys = new UpgradeSystem();
    const mockPlayer = {
      applyUpgradeModifiers: () => {},
    } as unknown as Player;

    // Inicialmente apenas a arma inicial equipada
    let inventory = upgradeSys.getEquippedItems();
    expect(inventory.length).toBe(1);
    expect(inventory[0]!.name).toBe('Pistola');
    expect(inventory[0]!.kind).toBe('weapon');

    // Adquire melhorias
    upgradeSys.applyUpgrade('upgrade_damage', mockPlayer);
    upgradeSys.applyUpgrade('upgrade_orbital_blades', mockPlayer);

    inventory = upgradeSys.getEquippedItems();
    expect(inventory.length).toBe(3);

    const blade = inventory.find((i) => i.id === 'upgrade_orbital_blades');
    expect(blade).toBeDefined();
    expect(blade?.name).toBe('Nunchakus');
    expect(blade?.kind).toBe('weapon');
    expect(blade?.rank).toBe(1);

    const dmg = inventory.find((i) => i.id === 'upgrade_damage');
    expect(dmg).toBeDefined();
    expect(dmg?.kind).toBe('passive');
    expect(dmg?.rank).toBe(1);
  });

  it('mantém o inventário oculto durante o gameplay normal, exibe enquanto TAB estiver pressionado (com detalhes por hover) ou via ESC (Pause) e fecha sem duplicar elementos', () => {
    EventBus.removeAllListeners();
    const uiScene = new UIScene();
    const { keyMap } = attachMockUISceneContext(uiScene);
    uiScene.create();

    const player = new Player(uiScene as unknown as Phaser.Scene, 800, 600, DEFAULT_CHARACTER);
    player.applyPermanentUpgrades({ weapon_slots: 1, passive_slots: 1 });
    const upgradeSys = new UpgradeSystem(player.maxWeaponSlots, player.maxPassiveSlots);

    // Simula controle de estado de gameplay + segurar TAB + ESC idêntico ao GameScene
    let matchState: 'PLAYING' | 'PAUSED_MENU' = 'PLAYING';

    const input = new InputSystem(uiScene as unknown as Phaser.Scene, {
      onInventoryHoldChange: (isHeld: boolean) => {
        if (!isHeld || matchState !== 'PLAYING') {
          EventBus.emit('inventory:toggle-hud', false);
          return;
        }
        EventBus.emit('inventory:toggle-hud', true);
      },
      onTogglePause: () => {
        if (matchState === 'PAUSED_MENU') {
          matchState = 'PLAYING';
          EventBus.emit('inventory:toggle-hud', false);
          EventBus.emit('pause:hide', undefined);
        } else {
          matchState = 'PAUSED_MENU';
          EventBus.emit('inventory:toggle-hud', false);
          EventBus.emit('pause:show', {
            stats: player.getBuildStats(),
            inventory: upgradeSys.getEquippedItems(),
            capacity: upgradeSys.getInventoryCapacityState(),
          });
        }
      },
    });
    expect(input.getMovementVector()).toEqual({ x: 0, y: 0 });

    // 1. Durante o gameplay normal, nenhum painel do inventário permanece visível na HUD
    expect(uiScene.isHudInventoryVisible()).toBe(false);
    expect(uiScene.isPauseModalVisible()).toBe(false);

    // Emite telemetria normal de gameplay com novos itens adquiridos: inventário na HUD deve continuar oculto
    upgradeSys.applyUpgrade('upgrade_orbital_blades', player);
    upgradeSys.applyUpgrade('upgrade_damage', player);
    upgradeSys.applyUpgrade('upgrade_duration', player);

    const damageMap = new Map<string, number>([
      ['weapon_arcane_wand', 1200],
      ['upgrade_orbital_blades', 750],
    ]);

    EventBus.emit(
      'player:telemetry',
      player.getTelemetry({
        level: 3,
        currentXp: 4,
        requiredXp: 16,
        activeEnemies: 12,
        pooledEnemies: 450,
        activeProjectiles: 2,
        activeGems: 5,
        killCount: 25,
        elapsedSec: 30,
        bestTimeSec: 120,
        bestKills: 80,
        fps: 60,
        matchState: 'PLAYING',
        audioMuted: false,
        inventory: upgradeSys.getInventoryCapacityState({
          player,
          elapsedSec: 30,
          weaponDamageMap: damageMap,
        }),
      }),
    );

    expect(uiScene.isHudInventoryVisible()).toBe(false);
    const initialSnap = uiScene.getHudInventoryDebugState();
    expect(initialSnap.visible).toBe(false);
    expect(initialSnap.panelWidth).toBeGreaterThanOrEqual(600);
    expect(initialSnap.panelHeight).toBeGreaterThanOrEqual(400);
    expect(initialSnap.weaponHeader).toBe('ARMAS 2/4');
    expect(initialSnap.passiveHeader).toBe('PASSIVOS 2/4');
    // Não devem aparecer os quadrados de todos os slots disponíveis, apenas os que o jogador já tem (2 armas e 2 passivos)
    expect(initialSnap.visibleWeaponSlots).toBe(2);
    expect(initialSnap.visiblePassiveSlots).toBe(2);
    // Sem texto fixo desnecessário na parte inferior quando nenhum item está em hover
    expect(initialSnap.hoveredTitle).toBe('');
    expect(initialSnap.hoveredStats).toBe('');
    expect(initialSnap.hoveredScales).toBe('');

    // 2. Enquanto TAB estiver pressionado (down), o inventário permanece visível na tela
    const tabKey = keyMap.get(Phaser.Input.Keyboard.KeyCodes.TAB)!;
    tabKey.emit('down');
    expect(uiScene.isHudInventoryVisible()).toBe(true);
    expect(uiScene.isPauseModalVisible()).toBe(false);

    // 2.1. Ao dar hover com o mouse em uma arma ou item passivo, exibe Dano Total, DPS/min e o que escala
    uiScene.hoverHudInventorySlot('weapon', 1);
    const hoverWeaponSnap = uiScene.getHudInventoryDebugState();
    expect(hoverWeaponSnap.hoveredTitle).toBe('[ARMA] Nunchakus');
    expect(hoverWeaponSnap.hoveredRank).toBe('Nível 1 / 5');
    expect(hoverWeaponSnap.hoveredDescription.length).toBeGreaterThan(10);
    expect(hoverWeaponSnap.hoveredStats).toContain('Dano Total: 750');
    expect(hoverWeaponSnap.hoveredStats).toContain('DPS: 25/s (1500/min)');
    expect(hoverWeaponSnap.hoveredScales).toContain('Escala com: Dano, Vel. Ataque');
    expect(hoverWeaponSnap.hoveredScales).toContain('Duração');

    uiScene.hoverHudInventorySlot('passive', 0);
    const hoverPassiveSnap = uiScene.getHudInventoryDebugState();
    expect(hoverPassiveSnap.hoveredTitle).toBe('[PASSIVO] Soro Mutagênico');
    expect(hoverPassiveSnap.hoveredRank).toBe('Nível 1 / 8');
    expect(hoverPassiveSnap.hoveredDescription).toContain('+25%');
    expect(hoverPassiveSnap.hoveredStats).toContain('Bônus Acumulado: +25% Dano');
    expect(hoverPassiveSnap.hoveredScales).toContain('Escala com: Dano de todas as armas');

    // Verifica também que o hover da Pistola lista Vel. Projétil e NÃO inclui Duração
    uiScene.hoverHudInventorySlot('weapon', 0);
    const hoverPistolSnap = uiScene.getHudInventoryDebugState();
    expect(hoverPistolSnap.hoveredTitle).toBe('[ARMA] Pistola');
    expect(hoverPistolSnap.hoveredScales).toContain('Vel. Projétil');
    expect(hoverPistolSnap.hoveredScales).not.toContain('Duração');

    // Retirar o mouse (pointerout) limpa o card de hover (sem texto residual embaixo)
    uiScene.clearHudInventoryHover();
    expect(uiScene.getHudInventoryDebugState().hoveredTitle).toBe('');
    expect(uiScene.getHudInventoryDebugState().hoveredStats).toBe('');
    expect(uiScene.getHudInventoryDebugState().hoveredScales).toBe('');

    // Ao soltar TAB (up), o inventário desaparece imediatamente (não funciona como toggle travado)
    tabKey.emit('up');
    expect(uiScene.isHudInventoryVisible()).toBe(false);

    // 3. Segura TAB novamente e pressiona ESC: fecha o painel do TAB e abre o inventário no PauseModal
    tabKey.emit('down');
    expect(uiScene.isHudInventoryVisible()).toBe(true);

    const escKey = keyMap.get(Phaser.Input.Keyboard.KeyCodes.ESC)!;
    escKey.emit('down');
    expect(matchState).toBe('PAUSED_MENU');
    expect(uiScene.isHudInventoryVisible()).toBe(false);
    expect(uiScene.isPauseModalVisible()).toBe(true);

    // Enquanto estiver em PAUSED_MENU, segurar TAB não abre o painel sobreposto da HUD
    tabKey.emit('down');
    expect(uiScene.isHudInventoryVisible()).toBe(false);
    expect(uiScene.isPauseModalVisible()).toBe(true);
    tabKey.emit('up');

    // 4. Ao fechar a pausa pelo ESC, retorna ao gameplay com inventário oculto
    escKey.emit('down');
    expect(matchState).toBe('PLAYING');
    expect(uiScene.isPauseModalVisible()).toBe(false);
    expect(uiScene.isHudInventoryVisible()).toBe(false);

    // 5. Segurar/soltar TAB e abrir/fechar ESC repetidamente preserva itens/slots e não duplica elementos visuais
    const baseContainerChildren = initialSnap.containerChildCount;
    for (let i = 0; i < 6; i++) {
      tabKey.emit('down');
      expect(uiScene.isHudInventoryVisible()).toBe(true);
      tabKey.emit('up');
      expect(uiScene.isHudInventoryVisible()).toBe(false);

      escKey.emit('down');
      expect(uiScene.isPauseModalVisible()).toBe(true);
      expect(uiScene.isHudInventoryVisible()).toBe(false);
      escKey.emit('down');
      expect(uiScene.isPauseModalVisible()).toBe(false);
      expect(uiScene.isHudInventoryVisible()).toBe(false);
    }

    const afterLoopsSnap = uiScene.getHudInventoryDebugState();
    expect(afterLoopsSnap.containerChildCount).toBe(baseContainerChildren);
    expect(afterLoopsSnap.weaponSlotCount).toBe(5);
    expect(afterLoopsSnap.passiveSlotCount).toBe(5);
    expect(afterLoopsSnap.weaponHeader).toBe('ARMAS 2/4');
    expect(afterLoopsSnap.passiveHeader).toBe('PASSIVOS 2/4');
    expect(afterLoopsSnap.visibleWeaponSlots).toBe(2);
    expect(afterLoopsSnap.visiblePassiveSlots).toBe(2);

    // Verifica também que o PauseModal limpa e reconstrói a lista sem acumular elementos duplicados
    const pauseModal = new PauseModal(uiScene as unknown as Phaser.Scene, () => {});
    pauseModal.show({
      stats: player.getBuildStats(),
      inventory: upgradeSys.getEquippedItems(),
      capacity: upgradeSys.getInventoryCapacityState(),
    });
    const firstPauseChildCount = pauseModal.getInventoryChildCount();
    expect(firstPauseChildCount).toBeGreaterThan(0);

    for (let i = 0; i < 5; i++) {
      pauseModal.hide();
      pauseModal.show({
        stats: player.getBuildStats(),
        inventory: upgradeSys.getEquippedItems(),
        capacity: upgradeSys.getInventoryCapacityState(),
      });
    }
    expect(pauseModal.getInventoryChildCount()).toBe(firstPauseChildCount);

    // 6. Verifica a barra medidora de dificuldade do Modo Infinito na UIScene
    expect(uiScene.isInfiniteMeterVisible()).toBe(false);
    EventBus.emit('infinite:difficulty', {
      active: true,
      multiplier: 2.45,
      tier: 2,
      progress: 0.45,
    });
    expect(uiScene.isInfiniteMeterVisible()).toBe(true);
    expect(uiScene.getInfiniteMeterLabel()).toBe('DIFICULDADE ×2.45');

    EventBus.emit('infinite:difficulty', {
      active: false,
      multiplier: 1,
      tier: 1,
      progress: 0,
    });
    expect(uiScene.isInfiniteMeterVisible()).toBe(false);
  });
});
