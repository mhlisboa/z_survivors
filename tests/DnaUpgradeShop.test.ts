import type Phaser from 'phaser';
import { describe, expect, it } from 'vitest';
import type { ArenaConfig } from '../src/core/Types';
import { DEFAULT_CHARACTER } from '../src/data/characters.data';
import {
  formatPermanentUpgradeEffectSummary,
  getPermanentUpgradeNextCost,
  PERMANENT_UPGRADES_CATALOG,
  PERMANENT_UPGRADES_LIST,
} from '../src/data/upgrades.data';
import { Player } from '../src/entities/Player';
import { UpgradeSystem } from '../src/systems/UpgradeSystem';
import { calculateWeaponProjectileCount } from '../src/utils/CombatMath';
import { StorageService } from '../src/utils/StorageService';

function createMemoryStorage(initialJson: string | null = null) {
  let raw = initialJson;
  return {
    getRaw: () => raw,
    adapter: {
      getItem: () => raw,
      setItem: (_key: string, val: string) => {
        raw = val;
      },
    },
  };
}

function createMockSceneForPlayer(): Phaser.Scene {
  const noopImage = {
    setOrigin: () => noopImage,
    setVisible: () => noopImage,
    setPosition: () => noopImage,
  };
  const noopSprite = {
    depth: 0,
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

describe('Fase 1 - Loja de Upgrades Permanentes de DNA (18 Upgrades e Custos Escaláveis)', () => {
  it('define os 18 upgrades permanentes (13 atributos + 2 expansões de inventário + reroll/skip/banish) com custos escaláveis', () => {
    expect(PERMANENT_UPGRADES_LIST).toHaveLength(18);
    const ids = PERMANENT_UPGRADES_LIST.map((u) => u.id);
    expect(ids).toEqual([
      'damage',
      'max_hp',
      'regen',
      'attack_speed',
      'move_speed',
      'projectiles',
      'magnet',
      'luck',
      'lifesteal',
      'duration',
      'area',
      'difficulty',
      'experience',
      'weapon_slots',
      'passive_slots',
      'reroll',
      'skip',
      'banish',
    ]);

    for (const cfg of PERMANENT_UPGRADES_LIST) {
      expect(cfg.costs).toHaveLength(cfg.maxLevel);
      const expectedMax =
        cfg.id === 'projectiles' || cfg.id === 'reroll' || cfg.id === 'skip' || cfg.id === 'banish'
          ? 4
          : cfg.id === 'weapon_slots' || cfg.id === 'passive_slots'
            ? 2
            : 10;
      expect(cfg.maxLevel).toBe(expectedMax);
      expect(getPermanentUpgradeNextCost(cfg.id, 0)).toBe(cfg.costs[0]);
      expect(getPermanentUpgradeNextCost(cfg.id, cfg.maxLevel)).toBeNull();
      expect(formatPermanentUpgradeEffectSummary(cfg.id, 0)).toContain('Atual:');
      expect(formatPermanentUpgradeEffectSummary(cfg.id, cfg.maxLevel)).toContain('Atual:');

      const totalCost = cfg.costs.reduce((acc, c) => acc + c, 0);
      if (cfg.id === 'weapon_slots' || cfg.id === 'passive_slots') {
        expect(totalCost).toBeGreaterThanOrEqual(400);
      } else if (cfg.id === 'reroll' || cfg.id === 'skip' || cfg.id === 'banish') {
        expect(totalCost).toBeGreaterThanOrEqual(900);
      } else {
        expect(totalCost).toBeGreaterThan(4000);
      }
    }
  });

  it('realiza compra bem-sucedida e desconta o DNA progressivamente de forma exata (250 DNA não maximiza Sorte)', () => {
    const mem = createMemoryStorage();
    const storage = new StorageService(mem.adapter);

    // Concede 250 DNA via partida registrada
    storage.recordMatchResult(60, 50, 5, 250);
    expect(storage.loadRecords().totalDna).toBe(250);

    // Compra nível 1 de Sorte (custo 30)
    const res1 = storage.purchasePermanentUpgrade('luck');
    expect(res1.success).toBe(true);
    expect(res1.newLevel).toBe(1);
    expect(res1.costPaid).toBe(30);
    expect(res1.records.totalDna).toBe(220);

    // Compra nível 2 de Sorte (custo 75)
    const res2 = storage.purchasePermanentUpgrade('luck');
    expect(res2.success).toBe(true);
    expect(res2.newLevel).toBe(2);
    expect(res2.costPaid).toBe(75);
    expect(res2.records.totalDna).toBe(145);

    // Compra nível 3 de Sorte (custo 150) -> bloqueado pois saldo restante é 145!
    const res3 = storage.purchasePermanentUpgrade('luck');
    expect(res3.success).toBe(false);
    expect(res3.reason).toBe('insufficient_dna');
    expect(storage.getPermanentUpgradeLevel('luck')).toBe(2);
    expect(storage.loadRecords().totalDna).toBe(145);
  });

  it('bloqueia compras quando o saldo de DNA é insuficiente', () => {
    const mem = createMemoryStorage();
    const storage = new StorageService(mem.adapter);

    storage.recordMatchResult(30, 10, 2, 10);
    // Dano nível 1 custa 30, saldo é 10
    const res = storage.purchasePermanentUpgrade('damage');
    expect(res.success).toBe(false);
    expect(res.reason).toBe('insufficient_dna');
    expect(res.costPaid).toBe(0);
    expect(res.newLevel).toBe(0);
    expect(storage.loadRecords().totalDna).toBe(10);
  });

  it('respeita o nível máximo de cada atributo e impede compras excedentes', () => {
    const mem = createMemoryStorage();
    const storage = new StorageService(mem.adapter);

    // Projéteis tem maxLevel = 4 e custos [150, 450, 1200, 3000] (total 4800)
    storage.recordMatchResult(120, 100, 10, 5000);

    for (let lvl = 1; lvl <= 4; lvl++) {
      const p = storage.purchasePermanentUpgrade('projectiles');
      expect(p.success).toBe(true);
      expect(p.newLevel).toBe(lvl);
    }
    expect(storage.loadRecords().totalDna).toBe(200);

    // Tentativa de comprar nível 5 (além do máximo 4)
    const p5 = storage.purchasePermanentUpgrade('projectiles');
    expect(p5.success).toBe(false);
    expect(p5.reason).toBe('max_level');
    expect(p5.newLevel).toBe(4);
    expect(p5.records.totalDna).toBe(200);
  });

  it('persiste as compras após recarregar o jogo e preserva níveis ao salvar partidas ou mute', () => {
    const mem = createMemoryStorage();
    const storageSession1 = new StorageService(mem.adapter);

    storageSession1.recordMatchResult(100, 80, 8, 200);
    storageSession1.purchasePermanentUpgrade('max_hp'); // -25 DNA (Nv 1)
    storageSession1.purchasePermanentUpgrade('move_speed'); // -25 DNA (Nv 1)
    storageSession1.purchasePermanentUpgrade('experience'); // -25 DNA (Nv 1)

    // Simula recarregamento completo do navegador criando nova instância de StorageService
    const storageSession2 = new StorageService(mem.adapter);
    const loaded = storageSession2.loadRecords();
    expect(loaded.totalDna).toBe(125);
    expect(storageSession2.getPermanentUpgradeLevel('max_hp', loaded)).toBe(1);
    expect(storageSession2.getPermanentUpgradeLevel('move_speed', loaded)).toBe(1);
    expect(storageSession2.getPermanentUpgradeLevel('experience', loaded)).toBe(1);
    expect(storageSession2.getPermanentUpgradeLevel('damage', loaded)).toBe(0);

    // Registrar nova partida ou alterar mute não deve apagar os upgrades permanentes
    storageSession2.setAudioMuted(true);
    storageSession2.recordMatchResult(90, 40, 5, 25, 'stage_1_1');

    const afterRun = storageSession2.loadRecords();
    expect(afterRun.totalDna).toBe(150);
    expect(afterRun.audioMuted).toBe(true);
    expect(afterRun.clearedStages).toContain('stage_1_1');
    expect(storageSession2.getPermanentUpgradeLevel('max_hp', afterRun)).toBe(1);
    expect(storageSession2.getPermanentUpgradeLevel('move_speed', afterRun)).toBe(1);
    expect(storageSession2.getPermanentUpgradeLevel('experience', afterRun)).toBe(1);
  });

  it('protege contra compras duplicadas por reentrância ou cliques rápidos', () => {
    let rawData: string | null = null;
    let reentrantResultReason: string | undefined;

    const storage = new StorageService({
      getItem: () => rawData,
      setItem: (_key, val) => {
        rawData = val;
        // Simula tentativa reentrante de compra durante o salvamento síncrono
        if (reentrantResultReason === undefined && rawData.includes('"damage":1')) {
          const nested = storage.purchasePermanentUpgrade('damage');
          reentrantResultReason = nested.reason;
        }
      },
    });

    storage.recordMatchResult(60, 20, 4, 100);
    const primary = storage.purchasePermanentUpgrade('damage');
    expect(primary.success).toBe(true);
    expect(primary.newLevel).toBe(1);
    expect(reentrantResultReason).toBe('locked');
    expect(storage.getPermanentUpgradeLevel('damage')).toBe(1);
    expect(storage.loadRecords().totalDna).toBe(70);
  });

  it('mantém compatibilidade retroativa com saves antigos sem permanentUpgrades ou com valores inválidos', () => {
    const legacySave = JSON.stringify({
      bestTimeSec: 180,
      bestKills: 250,
      bestLevel: 11,
      totalRuns: 4,
      audioMuted: false,
      totalDna: 45,
      clearedStages: ['stage_1_1'],
      // permanentUpgrades ausente no save antigo
    });

    const mem = createMemoryStorage(legacySave);
    const storage = new StorageService(mem.adapter);
    const records = storage.loadRecords();

    expect(records.bestTimeSec).toBe(180);
    expect(records.totalDna).toBe(45);
    expect(records.permanentUpgrades).toBeDefined();
    expect(storage.getPermanentUpgradeLevel('damage', records)).toBe(0);
    expect(storage.getPermanentUpgradeLevel('experience', records)).toBe(0);

    // Testa também valores corrompidos ou fora do limite máximo
    const corruptedSave = JSON.stringify({
      bestTimeSec: 100,
      bestKills: 50,
      bestLevel: 5,
      totalRuns: 2,
      totalDna: 50,
      permanentUpgrades: {
        damage: 99, // acima do maxLevel 10 -> deve ser limitado a 10
        max_hp: -3, // negativo -> deve ser 0
        projectiles: 10, // acima do maxLevel 4 -> deve ser limitado a 4
        luck: 'invalido', // tipo inválido -> deve ser 0
      },
    });

    const memCorrupted = createMemoryStorage(corruptedSave);
    const storageCorrupted = new StorageService(memCorrupted.adapter);
    const sanitized = storageCorrupted.loadRecords();
    expect(storageCorrupted.getPermanentUpgradeLevel('damage', sanitized)).toBe(
      PERMANENT_UPGRADES_CATALOG.damage.maxLevel,
    );
    expect(storageCorrupted.getPermanentUpgradeLevel('max_hp', sanitized)).toBe(0);
    expect(storageCorrupted.getPermanentUpgradeLevel('projectiles', sanitized)).toBe(
      PERMANENT_UPGRADES_CATALOG.projectiles.maxLevel,
    );
    expect(storageCorrupted.getPermanentUpgradeLevel('luck', sanitized)).toBe(0);
  });

  it('aplica os 13 atributos permanentes ao Player na nova partida, acumula com upgrades temporários e evita duplicação', () => {
    const mockScene = createMockSceneForPlayer();
    const player = new Player(mockScene, 800, 800, DEFAULT_CHARACTER);

    player.applyPermanentUpgrades({
      damage: 2, // +10% dano (2 * 5%)
      max_hp: 3, // +30 vida máxima e inicial (3 * 10)
      regen: 2, // +0.8 HP/s (2 * 0.4)
      attack_speed: 2, // +10% vel ataque (2 * 5%)
      move_speed: 2, // +6% vel movimento (2 * 3%)
      projectiles: 1, // +1 projétil em todas as armas de projéteis
      magnet: 2, // +24% alcance de coleta (2 * 12%)
      luck: 3, // +24% sorte (3 * 8%)
      lifesteal: 2, // 2% chance de roubo de vida (2 * 1%)
      duration: 2, // +16% duração (2 * 8%)
      area: 2, // +12% área (2 * 6%)
      difficulty: 3, // +30% dificuldade (+30% XP e +30% DNA)
      experience: 5, // +40% experiência ganha (5 * 8%)
    });

    expect(player.damageMultiplier).toBeCloseTo(1.1, 4);
    expect(player.maxHp).toBe(130);
    expect(player.hp).toBe(130);
    expect(player.regenPerSec).toBeCloseTo(0.8, 4);
    expect(player.attackSpeedMultiplier).toBeCloseTo(1.1, 4);
    expect(player.moveSpeed).toBe(Math.round(DEFAULT_CHARACTER.baseStats.moveSpeed * 1.06));
    expect(player.bonusProjectiles).toBe(1);
    expect(player.magnetRadius).toBe(Math.round(DEFAULT_CHARACTER.baseStats.magnetRadius * 1.24));
    expect(player.luckMultiplier).toBeCloseTo(1.24, 4);
    expect(player.lifestealPercent).toBe(2);
    expect(player.durationMultiplier).toBeCloseTo(1.16, 4);
    expect(player.areaMultiplier).toBeCloseTo(1.12, 4);
    expect(player.difficultyMultiplier).toBeCloseTo(1.3, 4);
    expect(player.experienceMultiplier).toBeCloseTo(1.4, 4);

    // Chamar applyPermanentUpgrades novamente não deve duplicar os bônus (idempotente)
    player.applyPermanentUpgrades({
      damage: 2,
      max_hp: 3,
      regen: 2,
      attack_speed: 2,
      move_speed: 2,
      projectiles: 1,
      magnet: 2,
      luck: 3,
      lifesteal: 2,
      duration: 2,
      area: 2,
      difficulty: 3,
      experience: 5,
    });
    expect(player.damageMultiplier).toBeCloseTo(1.1, 4);
    expect(player.maxHp).toBe(130);
    expect(player.bonusProjectiles).toBe(1);
    expect(player.experienceMultiplier).toBeCloseTo(1.4, 4);

    // Acumulação com upgrades temporários de partida (UpgradeSystem)
    const upgradeSystem = new UpgradeSystem();
    upgradeSystem.applyUpgrade('upgrade_damage', player); // +0.25 mult
    upgradeSystem.applyUpgrade('upgrade_vitality', player); // +25 HP máx
    upgradeSystem.applyUpgrade('upgrade_multishot', player); // +1 projétil temporário
    upgradeSystem.applyUpgrade('upgrade_orbital_blades', player); // desbloqueia 1 lâmina orbital base

    expect(player.damageMultiplier).toBeCloseTo(1.35, 4);
    expect(player.maxHp).toBe(155);
    expect(player.hp).toBe(155);
    expect(player.bonusProjectiles).toBe(2); // 1 permanente + 1 temporário

    // Quantidade de projéteis afeta TODAS as armas que possuem projéteis (arma principal e lâminas orbitais)
    expect(calculateWeaponProjectileCount(1, player.bonusProjectiles)).toBe(3); // 1 base + 2 bônus = 3
    expect(
      calculateWeaponProjectileCount(player.orbitalBladesCount, player.bonusProjectiles),
    ).toBe(3); // 1 lâmina base + 2 bônus = 3

    // Se lâminas orbitais ainda não foram desbloqueadas (0 base), permanece 0
    expect(calculateWeaponProjectileCount(0, player.bonusProjectiles)).toBe(0);

    // Dificuldade aumenta a porcentagem de DNA ganho na partida (+30% para nível 3)
    const gainedDna = player.addDna(10);
    expect(gainedDna).toBe(13);
    expect(player.dnaCollected).toBe(13);

    // Regeneração contínua de HP durante update(dt)
    const dummyArena: ArenaConfig = {
      id: 'arena_test',
      name: 'Arena Test',
      width: 2000,
      height: 2000,
      wallThickness: 32,
      obstacles: [],
    };
    player.tryApplyContactDamage(5);
    expect(player.hp).toBe(150);
    player.update(2.5, { x: 0, y: 0 }, dummyArena, []); // 2.5 segundos * 0.8 HP/s = +2 HP
    expect(player.hp).toBe(152);
  });
});
