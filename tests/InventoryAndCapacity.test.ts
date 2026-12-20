import type Phaser from 'phaser';
import { describe, expect, it } from 'vitest';
import { INVENTORY_CONFIG, TEXTURE_KEYS } from '../src/core/Constants';
import type { UpgradeId } from '../src/core/Types';
import { DEFAULT_CHARACTER } from '../src/data/characters.data';
import {
  FALLBACK_MAX_UPGRADES_LIST,
  PERMANENT_UPGRADES_CATALOG,
  PERMANENT_UPGRADES_LIST,
  UPGRADES_CATALOG,
  UPGRADES_LIST,
} from '../src/data/upgrades.data';
import { Player } from '../src/entities/Player';
import type { RewardPouch } from '../src/entities/RewardPouch';
import type { RewardPouchPool } from '../src/pools/RewardPouchPool';
import type { XpGemPool } from '../src/pools/XpGemPool';
import { ProgressionSystem } from '../src/systems/ProgressionSystem';
import { UpgradeSystem } from '../src/systems/UpgradeSystem';
import { type KeyValueStorage, StorageService } from '../src/utils/StorageService';

function createMemoryStorage(): {
  store: Record<string, string>;
  adapter: KeyValueStorage;
} {
  const store: Record<string, string> = {};
  return {
    store,
    adapter: {
      getItem: (k: string): string | null => store[k] ?? null,
      setItem: (k: string, v: string): void => {
        store[k] = v;
      },
    },
  };
}

function createFakePhaserScene(): Phaser.Scene {
  const noopImage = {
    setOrigin: () => noopImage,
    setVisible: () => noopImage,
    setPosition: () => noopImage,
    setDisplaySize: () => noopImage,
    setDepth: () => noopImage,
    setActive: () => noopImage,
  };
  const noopSprite = {
    depth: 1000,
    setOrigin: () => noopSprite,
    setVisible: () => noopSprite,
    setPosition: () => noopSprite,
    setAlpha: () => noopSprite,
    setTint: () => noopSprite,
    clearTint: () => noopSprite,
    setFlipX: () => noopSprite,
    setTexture: () => noopSprite,
  };
  const noopGraphics = {
    setDepth: () => noopGraphics,
    clear: () => noopGraphics,
    fillStyle: () => noopGraphics,
    fillRect: () => noopGraphics,
  };
  return {
    add: {
      image: () => noopImage,
      sprite: () => noopSprite,
      graphics: () => noopGraphics,
    },
  } as unknown as Phaser.Scene;
}

describe('Sistema de Inventário e Capacidade de Itens', () => {
  it('inicia cada run com 3 espaços de armas (1º ocupado pela Pistola Tática) e 3 espaços de passivos', () => {
    const sys = new UpgradeSystem();
    const state = sys.getInventoryCapacityState();

    expect(state.maxWeaponSlots).toBe(3);
    expect(state.maxPassiveSlots).toBe(3);
    expect(state.occupiedWeaponSlots).toBe(1);
    expect(state.occupiedPassiveSlots).toBe(0);
    expect(state.weapons).toHaveLength(1);
    expect(state.weapons[0]!.id).toBe('weapon_arcane_wand');
    expect(state.weapons[0]!.name).toBe('Pistola');
    expect(state.weapons[0]!.iconTextureKey).toBe(TEXTURE_KEYS.ICON_WEAPON_PISTOL);
    expect(state.passives).toHaveLength(0);
  });

  it('mantém capacidades independentes entre Armas e Passivos e bloqueia novas aquisições ao lotar a categoria', () => {
    const scene = createFakePhaserScene();
    const player = new Player(scene, 500, 500, DEFAULT_CHARACTER);
    const sys = new UpgradeSystem(player.maxWeaponSlots, player.maxPassiveSlots);

    // Ocupa os 2 slots livres restantes de armas (totalizando 3/3 armas com a Pistola inicial)
    expect(sys.applyUpgrade('upgrade_orbital_blades', player)).toBe(true);
    expect(sys.applyUpgrade('upgrade_astral_nova', player)).toBe(true);
    expect(sys.getOccupiedWeaponSlots()).toBe(3);
    expect(sys.hasFreeWeaponSlot()).toBe(false);

    // Tentar adquirir uma 4ª arma diferente deve ser recusado (capacidade 3/3)
    expect(sys.canAcquireUpgrade('upgrade_frag_grenade')).toBe(false);
    expect(sys.canAcquireUpgrade('upgrade_combat_drone')).toBe(false);
    expect(sys.applyUpgrade('upgrade_frag_grenade', player)).toBe(false);
    expect(sys.getRank('upgrade_frag_grenade')).toBe(0);

    // Porém, os espaços de passivos continuam livres (0/3) e independentes!
    expect(sys.hasFreePassiveSlot()).toBe(true);
    expect(sys.applyUpgrade('upgrade_damage', player)).toBe(true);
    expect(sys.applyUpgrade('upgrade_attack_speed', player)).toBe(true);
    expect(sys.applyUpgrade('upgrade_move_speed', player)).toBe(true);
    expect(sys.getOccupiedPassiveSlots()).toBe(3);
    expect(sys.hasFreePassiveSlot()).toBe(false);

    // Tentar adquirir um 4º passivo diferente deve ser recusado (capacidade 3/3)
    expect(sys.canAcquireUpgrade('upgrade_vitality')).toBe(false);
    expect(sys.applyUpgrade('upgrade_vitality', player)).toBe(false);
    expect(sys.getRank('upgrade_vitality')).toBe(0);

    // E os sorteios do Level Up jamais oferecem armas ou passivos inéditos quando a categoria está cheia
    const offers = sys.rollUpgradeChoices(10);
    for (const offer of offers) {
      expect(offer.currentRank).toBeGreaterThan(0);
    }
  });

  it('permite evoluir normalmente armas e passivos já adquiridos sem consumir novos espaços', () => {
    const scene = createFakePhaserScene();
    const player = new Player(scene, 500, 500, DEFAULT_CHARACTER);
    const sys = new UpgradeSystem(3, 3);

    // Preenche 3/3 armas e 3/3 passivos
    sys.applyUpgrade('upgrade_orbital_blades', player);
    sys.applyUpgrade('upgrade_frag_grenade', player);
    sys.applyUpgrade('upgrade_damage', player);
    sys.applyUpgrade('upgrade_multishot', player);
    sys.applyUpgrade('upgrade_magnet', player);

    expect(sys.getOccupiedWeaponSlots()).toBe(3);
    expect(sys.getOccupiedPassiveSlots()).toBe(3);

    // Evolui a Granada Frag (já adquirida) até o nível máximo (5) mesmo com 3/3 slots ocupados
    for (let rank = 2; rank <= UPGRADES_CATALOG.upgrade_frag_grenade.maxRank; rank++) {
      expect(sys.canAcquireUpgrade('upgrade_frag_grenade')).toBe(true);
      expect(sys.applyUpgrade('upgrade_frag_grenade', player)).toBe(true);
      expect(sys.getRank('upgrade_frag_grenade')).toBe(rank);
      expect(sys.getOccupiedWeaponSlots()).toBe(3);
    }

    // Evolui Poder Arcano (já adquirido) sem consumir novo slot
    expect(sys.canAcquireUpgrade('upgrade_damage')).toBe(true);
    expect(sys.applyUpgrade('upgrade_damage', player)).toBe(true);
    expect(sys.getRank('upgrade_damage')).toBe(2);
    expect(sys.getOccupiedPassiveSlots()).toBe(3);
  });

  it('expande a capacidade de armas e passivos de 3 -> 4 -> 5 via upgrades permanentes de DNA e impede passar de 5', () => {
    const mem = createMemoryStorage();
    const storage = new StorageService(mem.adapter);

    // Concede DNA suficiente
    storage.recordMatchResult(300, 200, 10, 2000);

    // Compra Nível 1 e Nível 2 de weapon_slots (150 + 400 DNA)
    const w1 = storage.purchasePermanentUpgrade('weapon_slots');
    expect(w1.success).toBe(true);
    expect(w1.newLevel).toBe(1);
    expect(w1.costPaid).toBe(PERMANENT_UPGRADES_CATALOG.weapon_slots.costs[0]);

    const w2 = storage.purchasePermanentUpgrade('weapon_slots');
    expect(w2.success).toBe(true);
    expect(w2.newLevel).toBe(2);
    expect(w2.costPaid).toBe(PERMANENT_UPGRADES_CATALOG.weapon_slots.costs[1]);

    // 3ª tentativa deve falhar por max_level (não permite passar de 5 espaços)
    const w3 = storage.purchasePermanentUpgrade('weapon_slots');
    expect(w3.success).toBe(false);
    expect(w3.reason).toBe('max_level');

    // Compra Nível 1 de passive_slots (120 DNA -> 4 espaços)
    const p1 = storage.purchasePermanentUpgrade('passive_slots');
    expect(p1.success).toBe(true);
    expect(p1.newLevel).toBe(1);

    // Verifica que o Player e o UpgradeSystem refletem 5 espaços de armas e 4 de passivos
    const scene = createFakePhaserScene();
    const player = new Player(scene, 500, 500, DEFAULT_CHARACTER);
    player.applyPermanentUpgrades(storage.loadRecords().permanentUpgrades);

    expect(player.maxWeaponSlots).toBe(5);
    expect(player.maxPassiveSlots).toBe(4);

    const sys = new UpgradeSystem(player.maxWeaponSlots, player.maxPassiveSlots);
    expect(sys.getMaxWeaponSlots()).toBe(5);
    expect(sys.getMaxPassiveSlots()).toBe(4);

    // Com 5 slots de armas, o jogador consegue equipar todas as 4 armas extras além da Pistola
    expect(sys.applyUpgrade('upgrade_orbital_blades', player)).toBe(true);
    expect(sys.applyUpgrade('upgrade_astral_nova', player)).toBe(true);
    expect(sys.applyUpgrade('upgrade_frag_grenade', player)).toBe(true);
    expect(sys.applyUpgrade('upgrade_combat_drone', player)).toBe(true);
    expect(sys.getOccupiedWeaponSlots()).toBe(5);

    // Mesmo que valores adulterados acima de 5 sejam passados, o sistema trava em 5
    sys.setSlotCapacities(99, 99);
    expect(sys.getMaxWeaponSlots()).toBe(INVENTORY_CONFIG.MAX_WEAPON_SLOTS);
    expect(sys.getMaxPassiveSlots()).toBe(INVENTORY_CONFIG.MAX_PASSIVE_SLOTS);
  });

  it('mantém compatibilidade com saves anteriores que não possuíam weapon_slots nem passive_slots', () => {
    const mem = createMemoryStorage();
    mem.store['browser_survivors_records_v1'] = JSON.stringify({
      version: 1,
      bestTimeSec: 180,
      bestKills: 95,
      bestLevel: 7,
      totalRuns: 3,
      audioMuted: false,
      totalDna: 500,
      clearedStages: [],
      permanentUpgrades: {
        damage: 2,
        max_hp: 1,
      },
    });

    const storage = new StorageService(mem.adapter);
    const loaded = storage.loadRecords();
    expect(storage.getPermanentUpgradeLevel('weapon_slots', loaded)).toBe(0);
    expect(storage.getPermanentUpgradeLevel('passive_slots', loaded)).toBe(0);

    const scene = createFakePhaserScene();
    const player = new Player(scene, 500, 500, DEFAULT_CHARACTER);
    player.applyPermanentUpgrades(loaded.permanentUpgrades);

    expect(player.maxWeaponSlots).toBe(3);
    expect(player.maxPassiveSlots).toBe(3);
  });

  it('recusa coleta de item no cenário quando a categoria está cheia, mantendo-o disponível no cenário sem desaparecer', () => {
    const scene = createFakePhaserScene();
    const player = new Player(scene, 100, 100, DEFAULT_CHARACTER);
    const sys = new UpgradeSystem(3, 3);

    // Ocupa os 3 slots de armas (Pistola + Nunchakus + Pulso)
    sys.applyUpgrade('upgrade_orbital_blades', player);
    sys.applyUpgrade('upgrade_astral_nova', player);
    expect(sys.getOccupiedWeaponSlots()).toBe(3);

    const activePouches: Array<{
      x: number;
      y: number;
      active: boolean;
      magnetized: boolean;
      upgradeId?: UpgradeId;
    }> = [
      // Item 1: Granada Frag (arma inédita -> deve ser RECUSADA e continuar no cenário!)
      { x: 100, y: 100, active: true, magnetized: false, upgradeId: 'upgrade_frag_grenade' },
      // Item 2: Nunchakus (arma já equipada -> deve ser COLETADA e evoluir!)
      { x: 100, y: 100, active: true, magnetized: false, upgradeId: 'upgrade_orbital_blades' },
      // Item 3: Poder Arcano (passivo inédito com 0/3 passivos -> deve ser COLETADO!)
      { x: 100, y: 100, active: true, magnetized: false, upgradeId: 'upgrade_damage' },
    ];

    const fakeGemPool = {
      getActiveGems: () => [],
      release: () => {},
      spawnOrMerge: () => {},
    } as unknown as XpGemPool;

    const fakePouchPool = {
      getActivePouches: () => activePouches as unknown as readonly RewardPouch[],
      release: (p: RewardPouch) => {
        p.active = false;
      },
    } as unknown as RewardPouchPool;

    const progression = new ProgressionSystem(fakeGemPool, fakePouchPool);
    let refusedCount = 0;
    let collectedCount = 0;

    progression.update(
      0.016,
      player,
      undefined,
      () => {
        collectedCount++;
      },
      (pouch) => sys.canCollectDroppedItem(pouch.upgradeId),
      () => {
        refusedCount++;
      },
    );

    // O Item 1 (Granada inédita com armas 3/3) foi recusado e NÃO desapareceu do cenário!
    expect(activePouches[0]!.active).toBe(true);
    expect(refusedCount).toBe(1);

    // Os Itens 2 (melhoria de arma já equipada) e 3 (passivo com espaço livre) foram coletados!
    expect(activePouches[1]!.active).toBe(false);
    expect(activePouches[2]!.active).toBe(false);
    expect(collectedCount).toBe(2);

    while (progression.hasPendingSpecificUpgrade()) {
      const id = progression.consumePendingSpecificUpgrade();
      if (id) {
        expect(sys.applyUpgrade(id, player)).toBe(true);
      }
    }

    expect(sys.getRank('upgrade_orbital_blades')).toBe(2);
    expect(sys.getRank('upgrade_damage')).toBe(1);
    expect(sys.getRank('upgrade_frag_grenade')).toBe(0);
  });

  it('define ícones gráficos próprios (iconTextureKey) para todas as armas, passivos e upgrades de DNA', () => {
    for (const upg of UPGRADES_LIST) {
      expect(upg.iconTextureKey).toMatch(/^tex_icon_/);
    }
    for (const fb of FALLBACK_MAX_UPGRADES_LIST) {
      expect(fb.iconTextureKey).toMatch(/^tex_icon_/);
    }
    for (const perm of PERMANENT_UPGRADES_LIST) {
      expect(perm.iconTextureKey).toMatch(/^tex_icon_/);
    }
  });
});
