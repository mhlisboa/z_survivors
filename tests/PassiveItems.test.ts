import type Phaser from 'phaser';
import { describe, expect, it } from 'vitest';
import { TEXTURE_KEYS } from '../src/core/Constants';
import type { UpgradeId } from '../src/core/Types';
import { DEFAULT_CHARACTER } from '../src/data/characters.data';
import { UPGRADES_CATALOG, UPGRADES_LIST } from '../src/data/upgrades.data';
import { DEFAULT_WEAPON } from '../src/data/weapons.data';
import { Player } from '../src/entities/Player';
import { UpgradeSystem } from '../src/systems/UpgradeSystem';
import { WeaponSystem } from '../src/systems/WeaponSystem';
import { calculateEffectiveCooldown, calculateWeaponProjectileCount } from '../src/utils/CombatMath';

function createFakePhaserScene(): Phaser.Scene {
  const noopImage: Record<string, unknown> = {};
  for (const m of [
    'setOrigin',
    'setVisible',
    'setPosition',
    'setDisplaySize',
    'setDepth',
    'setActive',
    'setRotation',
  ]) {
    noopImage[m] = () => noopImage;
  }
  const noopSprite: Record<string, unknown> = { depth: 1000 };
  for (const m of [
    'setOrigin',
    'setVisible',
    'setPosition',
    'setAlpha',
    'setTint',
    'clearTint',
    'setFlipX',
    'setTexture',
  ]) {
    noopSprite[m] = () => noopSprite;
  }
  const noopGraphics: Record<string, unknown> = {};
  for (const m of ['setDepth', 'clear', 'fillStyle', 'fillRect']) {
    noopGraphics[m] = () => noopGraphics;
  }
  return {
    add: {
      image: () => noopImage,
      sprite: () => noopSprite,
      graphics: () => noopGraphics,
    },
  } as unknown as Phaser.Scene;
}

function newPlayer(): Player {
  return new Player(createFakePhaserScene(), 500, 500, DEFAULT_CHARACTER);
}

describe('Expansão de Itens Passivos', () => {
  it('cobre todos os 9 atributos pedidos com passivos de ícone próprio e categoria "passive"', () => {
    const expected: UpgradeId[] = [
      'upgrade_multishot', // Quantidade de projéteis
      'upgrade_vitality', // Vida máxima
      'upgrade_damage', // Dano
      'upgrade_move_speed', // Velocidade de movimento
      'upgrade_magnet', // Raio de coleta
      'upgrade_attack_speed', // Redução de cooldown
      'upgrade_duration', // Duração
      'upgrade_area', // Tamanho dos projéteis
      'upgrade_luck', // Sorte (WIP)
    ];
    for (const id of expected) {
      const cfg = UPGRADES_CATALOG[id];
      expect(cfg.kind).toBe('passive');
      expect(cfg.iconTextureKey).toMatch(/^tex_icon_/);
      expect(cfg.maxRank).toBeGreaterThan(0);
      expect(UPGRADES_LIST).toContain(cfg);
    }
    // IDs únicos
    expect(new Set(UPGRADES_LIST.map((u) => u.id)).size).toBe(UPGRADES_LIST.length);
  });

  it('Quantidade de projéteis: +1 por rank aumenta o total de projéteis', () => {
    const player = newPlayer();
    const sys = new UpgradeSystem();
    sys.applyUpgrade('upgrade_multishot', player);
    sys.applyUpgrade('upgrade_multishot', player);
    expect(player.bonusProjectiles).toBe(2);
    expect(calculateWeaponProjectileCount(1, player.bonusProjectiles)).toBe(3);
    expect(player.getBuildStats().projectilesTotal).toBe(3);
  });

  it('Vida máxima: aumenta maxHp e cura conforme definido', () => {
    const player = newPlayer();
    const sys = new UpgradeSystem();
    const base = player.maxHp;
    player.hp = 10;
    sys.applyUpgrade('upgrade_vitality', player);
    expect(player.maxHp).toBe(base + 25);
    expect(player.hp).toBe(45);
  });

  it('Dano: +25% por rank no multiplicador de dano', () => {
    const player = newPlayer();
    const sys = new UpgradeSystem();
    const base = player.damageMultiplier;
    sys.applyUpgrade('upgrade_damage', player);
    sys.applyUpgrade('upgrade_damage', player);
    expect(player.damageMultiplier).toBeCloseTo(base + 0.5, 4);
  });

  it('Velocidade de movimento: +14% por rank', () => {
    const player = newPlayer();
    const sys = new UpgradeSystem();
    const base = player.moveSpeed;
    sys.applyUpgrade('upgrade_move_speed', player);
    expect(player.moveSpeed).toBe(Math.round(base * 1.14));
  });

  it('Raio de coleta: +35% por rank no magnetRadius', () => {
    const player = newPlayer();
    const sys = new UpgradeSystem();
    const base = player.magnetRadius;
    sys.applyUpgrade('upgrade_magnet', player);
    expect(player.magnetRadius).toBe(Math.round(base * 1.35));
  });

  it('Redução de cooldown (Vel. Ataque): reduz o cooldown efetivo das armas', () => {
    const player = newPlayer();
    const sys = new UpgradeSystem();
    const before = calculateEffectiveCooldown(DEFAULT_WEAPON.baseCooldownSec, player.attackSpeedMultiplier);
    sys.applyUpgrade('upgrade_attack_speed', player);
    const after = calculateEffectiveCooldown(DEFAULT_WEAPON.baseCooldownSec, player.attackSpeedMultiplier);
    expect(after).toBeLessThan(before);
  });

  it('Duração: +10% por rank no durationMultiplier e prolonga o tempo ativo dos Nunchakus', () => {
    const player = newPlayer();
    const sys = new UpgradeSystem();
    expect(player.durationMultiplier).toBe(1);
    sys.applyUpgrade('upgrade_duration', player);
    sys.applyUpgrade('upgrade_duration', player);
    expect(player.durationMultiplier).toBeCloseTo(1.2, 4);

    // Efeito real: tempo da fase ACTIVE dos Nunchakus escala com a duração
    const spatial = { findNearest: () => null, queryRadius: () => {} };
    const weapons = new WeaponSystem(
      createFakePhaserScene(),
      DEFAULT_WEAPON,
      { spawn: () => {} } as never,
      spatial as never,
      { play: () => {} } as never,
    );
    player.orbitalBladesCount = 1;
    weapons.update(0.06, player); // RECHARGING -> EXTENDING
    weapons.update(0.4, player); // EXTENDING -> ACTIVE
    const state = weapons.getNunchakuVisualState();
    expect(state.phase).toBe('ACTIVE');
    expect(state.stateTimer).toBeCloseTo(4.6 * 1.2, 1);
  });

  it('Tamanho dos projéteis (Área): +8% por rank e aumenta o raio real do projétil disparado', () => {
    const player = newPlayer();
    const sys = new UpgradeSystem();

    const spawned: { radius: number }[] = [];
    const spatial = {
      findNearest: () => ({ x: 600, y: 500 }),
      queryRadius: () => {},
    };
    const makeWeapons = (): WeaponSystem =>
      new WeaponSystem(
        createFakePhaserScene(),
        DEFAULT_WEAPON,
        { spawn: (p: { radius: number }) => spawned.push(p) } as never,
        spatial as never,
        { play: () => {} } as never,
      );

    makeWeapons().update(0.001, player);
    const baseRadius = spawned.at(-1)!.radius;
    expect(baseRadius).toBe(DEFAULT_WEAPON.projectileRadius);

    for (let i = 0; i < 5; i++) sys.applyUpgrade('upgrade_area', player);
    expect(player.areaMultiplier).toBeCloseTo(1.4, 4);

    makeWeapons().update(0.001, player);
    expect(spawned.at(-1)!.radius).toBe(Math.round(DEFAULT_WEAPON.projectileRadius * 1.4));
    expect(spawned.at(-1)!.radius).toBeGreaterThan(baseRadius);
  });

  it('Sorte (WIP): ocupa slot, acumula rank, mas NÃO altera luckMultiplier nem entra nos sorteios', () => {
    const cfg = UPGRADES_CATALOG.upgrade_luck;
    expect(cfg.wip).toBe(true);
    expect(cfg.name).toContain('WIP');
    expect(cfg.description).toContain('WIP');

    const player = newPlayer();
    const sys = new UpgradeSystem();
    const baseLuck = player.luckMultiplier;

    expect(sys.applyUpgrade('upgrade_luck', player)).toBe(true);
    expect(sys.getRank('upgrade_luck')).toBe(1);
    expect(player.luckMultiplier).toBe(baseLuck); // sem efeito fictício
    expect(player.getPendingLuckBonusWip()).toBeCloseTo(0.08, 4);
    expect(sys.getInventoryCapacityState().passives.map((p) => p.id)).toContain('upgrade_luck');
    expect(sys.getOccupiedPassiveSlots()).toBe(1);

    // Nunca sorteado em Level Up
    for (let i = 0; i < 200; i++) {
      const offers = new UpgradeSystem().rollUpgradeChoices(3, Math.random, 1.0);
      expect(offers.some((o) => o.config.id === 'upgrade_luck')).toBe(false);
    }
  });

  it('Interação com DNA: bônus permanentes e de run somam sem duplicar e são idempotentes', () => {
    const player = newPlayer();
    const sys = new UpgradeSystem();

    player.applyPermanentUpgrades({ duration: 5, area: 5, magnet: 2 }); // +40%, +30%, +24%
    expect(player.durationMultiplier).toBeCloseTo(1.4, 4);
    expect(player.areaMultiplier).toBeCloseTo(1.3, 4);

    sys.applyUpgrade('upgrade_duration', player); // +10%
    sys.applyUpgrade('upgrade_area', player); // +8%
    expect(player.durationMultiplier).toBeCloseTo(1.5, 4);
    expect(player.areaMultiplier).toBeCloseTo(1.38, 4);

    // Reaplicar DNA (ex.: retomar partida) não duplica nem apaga o bônus da run
    player.applyPermanentUpgrades({ duration: 5, area: 5, magnet: 2 });
    expect(player.durationMultiplier).toBeCloseTo(1.5, 4);
    expect(player.areaMultiplier).toBeCloseTo(1.38, 4);

    // Limites: máximo teórico (DNA 10 + passivo rank 5) permanece controlado
    player.applyPermanentUpgrades({ duration: 10, area: 10 });
    for (let i = 0; i < 10; i++) {
      sys.applyUpgrade('upgrade_duration', player);
      sys.applyUpgrade('upgrade_area', player);
    }
    expect(sys.getRank('upgrade_duration')).toBe(UPGRADES_CATALOG.upgrade_duration.maxRank);
    // Máximo teórico: DNA nv10 + passivo no maxRank (nunca ultrapassa, mesmo tentando exceder o rank)
    expect(player.durationMultiplier).toBeCloseTo(1 + 0.8 + 5 * 0.1, 4);
    expect(player.areaMultiplier).toBeCloseTo(1 + 0.6 + 5 * 0.08, 4);
  });

  it('Inventário: novos passivos respeitam capacidade, usam slot uma única vez e evoluem sem consumir novo slot', () => {
    const player = newPlayer();
    const sys = new UpgradeSystem(player.maxWeaponSlots, player.maxPassiveSlots);

    expect(sys.applyUpgrade('upgrade_duration', player)).toBe(true);
    expect(sys.applyUpgrade('upgrade_area', player)).toBe(true);
    expect(sys.applyUpgrade('upgrade_duration', player)).toBe(true); // evolução, sem novo slot
    expect(sys.getOccupiedPassiveSlots()).toBe(2);
    expect(sys.applyUpgrade('upgrade_luck', player)).toBe(true);
    expect(sys.getOccupiedPassiveSlots()).toBe(3);
    expect(sys.applyUpgrade('upgrade_damage', player)).toBe(false); // lotado
    expect(sys.getRank('upgrade_damage')).toBe(0);

    const passives = sys.getInventoryCapacityState().passives;
    expect(passives.map((p) => p.id)).toEqual(['upgrade_duration', 'upgrade_area', 'upgrade_luck']);
    expect(passives[0]!.iconTextureKey).toBe(TEXTURE_KEYS.ICON_PASSIVE_DURATION);
    expect(passives[1]!.iconTextureKey).toBe(TEXTURE_KEYS.ICON_PASSIVE_AREA);
    expect(passives[2]!.iconTextureKey).toBe(TEXTURE_KEYS.ICON_PASSIVE_LUCK);
  });

  it('resumos do hover do inventário refletem exatamente os modificadores reais do catálogo nos níveis 1 e 3', () => {
    const cases: ReadonlyArray<{ id: UpgradeId; rank1: string; rank3: string }> = [
      {
        id: 'upgrade_damage',
        rank1: 'Bônus Acumulado: +25% Dano',
        rank3: 'Bônus Acumulado: +75% Dano',
      },
      {
        id: 'upgrade_attack_speed',
        rank1: 'Bônus Acumulado: +14% Vel. Ataque',
        rank3: 'Bônus Acumulado: +42% Vel. Ataque',
      },
      {
        id: 'upgrade_multishot',
        rank1: 'Bônus Acumulado: +1 Projétil(eis)',
        rank3: 'Bônus Acumulado: +3 Projétil(eis)',
      },
      {
        id: 'upgrade_move_speed',
        rank1: 'Bônus Acumulado: +14% Vel. Movimento',
        rank3: 'Bônus Acumulado: +42% Vel. Movimento',
      },
      {
        id: 'upgrade_vitality',
        rank1: 'Bônus Acumulado: +25 Vida Máxima (+35 HP curados/nível)',
        rank3: 'Bônus Acumulado: +75 Vida Máxima (+35 HP curados/nível)',
      },
      {
        id: 'upgrade_magnet',
        rank1: 'Bônus Acumulado: +35% Alcance de Coleta',
        rank3: 'Bônus Acumulado: +105% Alcance de Coleta',
      },
      {
        id: 'upgrade_duration',
        rank1: 'Bônus Acumulado: +10% Duração',
        rank3: 'Bônus Acumulado: +30% Duração',
      },
      {
        id: 'upgrade_area',
        rank1: 'Bônus Acumulado: +8% Área',
        rank3: 'Bônus Acumulado: +24% Área',
      },
      {
        id: 'upgrade_luck',
        rank1: 'Bônus Acumulado: +8% Sorte (WIP - sem efeito ativo)',
        rank3: 'Bônus Acumulado: +24% Sorte (WIP - sem efeito ativo)',
      },
    ];

    for (const c of cases) {
      const player = newPlayer();
      const sys = new UpgradeSystem(5, 5);
      expect(sys.applyUpgrade(c.id, player)).toBe(true);
      const itemLv1 = sys.getInventoryCapacityState({ player }).passives.find((p) => p.id === c.id);
      expect(itemLv1?.currentStatSummary).toBe(c.rank1);

      expect(sys.applyUpgrade(c.id, player)).toBe(true);
      expect(sys.applyUpgrade(c.id, player)).toBe(true);
      const itemLv3 = sys.getInventoryCapacityState({ player }).passives.find((p) => p.id === c.id);
      expect(itemLv3?.currentStatSummary).toBe(c.rank3);
    }
  });

  it('Pistola possui alcance máximo fixo (576px): Duração não altera o tiro e Vel. de Projétil preserva o alcance', () => {
    const player = newPlayer();
    const sys = new UpgradeSystem();
    const spawned: Array<{ speed: number; lifetimeSec: number }> = [];
    const spatial = {
      findNearest: () => ({ x: 600, y: 500 }),
      queryRadius: () => {},
    };
    const makeWeapons = (): WeaponSystem =>
      new WeaponSystem(
        createFakePhaserScene(),
        DEFAULT_WEAPON,
        { spawn: (p: { speed: number; lifetimeSec: number }) => spawned.push(p) } as never,
        spatial as never,
        { play: () => {} } as never,
      );

    makeWeapons().update(0.001, player);
    const base = spawned.at(-1)!;
    expect(base.speed).toBe(DEFAULT_WEAPON.projectileSpeed);
    expect(base.speed * base.lifetimeSec).toBeCloseTo(576, 1);

    // Aumentar Duração (+50%) NÃO altera velocidade nem alcance/lifetime do tiro da Pistola
    for (let i = 0; i < 5; i++) sys.applyUpgrade('upgrade_duration', player);
    expect(player.durationMultiplier).toBeCloseTo(1.5, 4);

    makeWeapons().update(0.001, player);
    const afterDur = spawned.at(-1)!;
    expect(afterDur.speed).toBe(base.speed);
    expect(afterDur.lifetimeSec).toBeCloseTo(base.lifetimeSec, 4);
    expect(afterDur.speed * afterDur.lifetimeSec).toBeCloseTo(576, 1);

    // Aumentar Vel. de Projétil (+50%) acelera a bala, mas mantém o alcance máximo fixo de 576px
    player.applyUpgradeModifiers({ projectileSpeedMultiplierAdd: 0.5 });
    expect(player.projectileSpeedMultiplier).toBeCloseTo(1.5, 4);

    makeWeapons().update(0.001, player);
    const afterProjSpd = spawned.at(-1)!;
    expect(afterProjSpd.speed).toBeCloseTo(DEFAULT_WEAPON.projectileSpeed * 1.5, 4);
    expect(afterProjSpd.speed * afterProjSpd.lifetimeSec).toBeCloseTo(576, 1);
  });
});
