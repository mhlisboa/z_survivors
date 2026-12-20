import type Phaser from 'phaser';
import { describe, expect, it } from 'vitest';
import { RUN_ACTIONS_CONFIG } from '../src/core/Constants';
import type { UpgradeId } from '../src/core/Types';
import { DEFAULT_CHARACTER } from '../src/data/characters.data';
import { UPGRADES_LIST } from '../src/data/upgrades.data';
import { Player } from '../src/entities/Player';
import { UpgradeSystem } from '../src/systems/UpgradeSystem';

function createPlayer(): Player {
  const chain = (target: Record<string, unknown>, methods: string[]): Record<string, unknown> => {
    for (const m of methods) target[m] = () => target;
    return target;
  };
  const image = chain({}, ['setOrigin', 'setVisible', 'setPosition', 'setDisplaySize', 'setDepth']);
  const sprite = chain({ depth: 1000 }, [
    'setOrigin',
    'setVisible',
    'setPosition',
    'setAlpha',
    'setTint',
    'clearTint',
    'setFlipX',
    'setTexture',
  ]);
  const graphics = chain({}, ['setDepth', 'clear', 'fillStyle', 'fillRect']);
  const scene = {
    add: { image: () => image, sprite: () => sprite, graphics: () => graphics },
  } as unknown as Phaser.Scene;
  return new Player(scene, 0, 0, DEFAULT_CHARACTER);
}

/** RNG determinístico (LCG) para testes reprodutíveis. */
function seededRng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const ids = (offers: readonly { config: { id: UpgradeId } }[]): UpgradeId[] =>
  offers.map((o) => o.config.id);

describe('Ações de escolha de Level Up: Reroll, Skip e Banish', () => {
  describe('Reroll', () => {
    it('gera 3 novas opções diferentes das atuais e consome 1 carga', () => {
      const sys = new UpgradeSystem();
      const rng = seededRng(7);
      const current = sys.rollUpgradeChoices(3, rng);
      expect(sys.getRerollsLeft()).toBe(RUN_ACTIONS_CONFIG.REROLLS_PER_RUN);

      const next = sys.rerollChoices(current, 3, rng);
      expect(next).not.toBeNull();
      expect(next).toHaveLength(3);
      expect(sys.getRerollsLeft()).toBe(RUN_ACTIONS_CONFIG.REROLLS_PER_RUN - 1);

      const currentIds = new Set(ids(current));
      for (const id of ids(next!)) {
        expect(currentIds.has(id)).toBe(false);
      }
      expect(new Set(ids(next!)).size).toBe(3);
    });

    it('respeita o limite de cargas por run e não consome carga ao falhar', () => {
      const sys = new UpgradeSystem();
      const rng = seededRng(11);
      let offers = sys.rollUpgradeChoices(3, rng);
      for (let i = 0; i < RUN_ACTIONS_CONFIG.REROLLS_PER_RUN; i++) {
        const next = sys.rerollChoices(offers, 3, rng);
        expect(next).not.toBeNull();
        offers = next!;
      }
      expect(sys.getRerollsLeft()).toBe(0);
      expect(sys.canReroll(offers)).toBe(false);
      expect(sys.rerollChoices(offers, 3, rng)).toBeNull();
      expect(sys.getRerollsLeft()).toBe(0);
    });

    it('não permite reroll de ofertas de fallback e não gasta carga', () => {
      const sys = new UpgradeSystem();
      const fallback = sys.rollUpgradeChoices(3, Math.random); // pool cheio => regular
      expect(fallback.every((o) => o.config.kind !== 'fallback')).toBe(true);

      // Maximiza tudo => só sobra fallback
      const player = createPlayer();
      const full = new UpgradeSystem(5, 5);
      for (const cfg of UPGRADES_LIST) {
        if (cfg.wip) continue;
        for (let i = 0; i < cfg.maxRank; i++) full.applyUpgrade(cfg.id, player);
      }
      const offers = full.rollUpgradeChoices(3);
      expect(offers.every((o) => o.config.kind === 'fallback')).toBe(true);
      expect(full.canReroll(offers)).toBe(false);
      expect(full.canBanish(offers)).toBe(false);
      expect(full.rerollChoices(offers)).toBeNull();
      expect(full.getRerollsLeft()).toBe(RUN_ACTIONS_CONFIG.REROLLS_PER_RUN);
    });
  });

  describe('Banish', () => {
    it('substitui o item banido, na mesma posição, por uma nova opção não repetida', () => {
      const sys = new UpgradeSystem();
      const rng = seededRng(3);
      const current = sys.rollUpgradeChoices(3, rng);
      const target = current[1]!.config.id;

      const next = sys.banishChoice(current, target, rng);
      expect(next).not.toBeNull();
      expect(next).toHaveLength(3);
      expect(next![0]!.config.id).toBe(current[0]!.config.id);
      expect(next![2]!.config.id).toBe(current[2]!.config.id);
      expect(next![1]!.config.id).not.toBe(target);
      expect(new Set(ids(next!)).size).toBe(3);
      expect(sys.isBanished(target)).toBe(true);
      expect(sys.getBanishesLeft()).toBe(RUN_ACTIONS_CONFIG.BANISHES_PER_RUN - 1);
    });

    it('o item banido nunca mais é sorteado nem pode ser adquirido na run', () => {
      const sys = new UpgradeSystem();
      const rng = seededRng(5);
      const current = sys.rollUpgradeChoices(3, rng);
      const target = current[0]!.config.id;
      sys.banishChoice(current, target, rng);

      for (let i = 0; i < 300; i++) {
        expect(ids(sys.rollUpgradeChoices(3, Math.random))).not.toContain(target);
      }
      expect(sys.canAcquireUpgrade(target)).toBe(false);
      expect(sys.canCollectDroppedItem(target)).toBe(false); // saquinhos específicos também são recusados
      expect(sys.applyUpgrade(target, createPlayer())).toBe(false);
      expect(sys.getRank(target)).toBe(0);
    });

    it('respeita o limite de cargas de banish e não permite banir ids fora da oferta', () => {
      const sys = new UpgradeSystem();
      const rng = seededRng(9);
      let offers = sys.rollUpgradeChoices(3, rng);

      expect(sys.banishChoice(offers, 'upgrade_luck', rng)).toBeNull(); // fora da oferta
      expect(sys.getBanishesLeft()).toBe(RUN_ACTIONS_CONFIG.BANISHES_PER_RUN);

      for (let i = 0; i < RUN_ACTIONS_CONFIG.BANISHES_PER_RUN; i++) {
        const next = sys.banishChoice(offers, offers[0]!.config.id, rng);
        expect(next).not.toBeNull();
        offers = next!;
      }
      expect(sys.getBanishesLeft()).toBe(0);
      expect(sys.getBanishedIds()).toHaveLength(RUN_ACTIONS_CONFIG.BANISHES_PER_RUN);
      expect(sys.banishChoice(offers, offers[0]!.config.id, rng)).toBeNull();
      expect(sys.getBanishedIds()).toHaveLength(RUN_ACTIONS_CONFIG.BANISHES_PER_RUN);
    });

    it('banir um item já equipado impede sua evolução, mas mantém o rank atual e o slot ocupado', () => {
      const player = createPlayer();
      const sys = new UpgradeSystem();
      sys.applyUpgrade('upgrade_damage', player);
      const offers = [
        { config: UPGRADES_LIST.find((u) => u.id === 'upgrade_damage')!, currentRank: 1, nextRank: 2 },
        ...sys.rollUpgradeChoices(3).filter((o) => o.config.id !== 'upgrade_damage').slice(0, 2),
      ];
      sys.banishChoice(offers, 'upgrade_damage');
      expect(sys.getRank('upgrade_damage')).toBe(1);
      expect(sys.getOccupiedPassiveSlots()).toBe(1);
      expect(sys.canAcquireUpgrade('upgrade_damage')).toBe(false);
    });
  });

  describe('Escopo da run', () => {
    it('um novo UpgradeSystem (nova run/reinício) restaura cargas e limpa banidos', () => {
      const sys = new UpgradeSystem();
      const rng = seededRng(21);
      const offers = sys.rollUpgradeChoices(3, rng);
      sys.banishChoice(offers, offers[0]!.config.id, rng);
      sys.rerollChoices(offers, 3, rng);
      expect(sys.getBanishedIds()).toHaveLength(1);

      const fresh = new UpgradeSystem();
      expect(fresh.getBanishedIds()).toHaveLength(0);
      expect(fresh.getRerollsLeft()).toBe(RUN_ACTIONS_CONFIG.REROLLS_PER_RUN);
      expect(fresh.getBanishesLeft()).toBe(RUN_ACTIONS_CONFIG.BANISHES_PER_RUN);
    });

    it('Skip consome 1 carga por uso, respeita o limite e mantém ranks, slots e banidos intactos', () => {
      const sys = new UpgradeSystem();
      const offers = sys.rollUpgradeChoices(3);
      expect(sys.getSkipsLeft()).toBe(RUN_ACTIONS_CONFIG.BASE_SKIPS_PER_RUN);
      expect(sys.canSkip(offers)).toBe(true);

      for (let i = 0; i < RUN_ACTIONS_CONFIG.BASE_SKIPS_PER_RUN; i++) {
        expect(sys.consumeSkip()).toBe(true);
      }

      expect(sys.getSkipsLeft()).toBe(0);
      expect(sys.canSkip(offers)).toBe(false);
      expect(sys.consumeSkip()).toBe(false);
      expect(sys.getOccupiedPassiveSlots()).toBe(0);
      expect(sys.getRerollsLeft()).toBe(RUN_ACTIONS_CONFIG.BASE_REROLLS_PER_RUN);
      expect(sys.getBanishesLeft()).toBe(RUN_ACTIONS_CONFIG.BASE_BANISHES_PER_RUN);
      expect(sys.getBanishedIds()).toHaveLength(0);
    });

    it('evolui Reroll, Skip e Banish via DNA no Player e repassa as cargas para o UpgradeSystem sem criar passivo in-game', () => {
      // Garante que NÃO existem itens passivos in-game para reroll, skip ou banish
      const inGameIds = UPGRADES_LIST.map((u) => u.id as string);
      expect(inGameIds.some((id) => id.includes('reroll') || id.includes('skip') || id.includes('banish'))).toBe(
        false,
      );

      const player = createPlayer();
      expect(player.maxRerolls).toBe(RUN_ACTIONS_CONFIG.BASE_REROLLS_PER_RUN);
      expect(player.maxSkips).toBe(RUN_ACTIONS_CONFIG.BASE_SKIPS_PER_RUN);
      expect(player.maxBanishes).toBe(RUN_ACTIONS_CONFIG.BASE_BANISHES_PER_RUN);

      player.applyPermanentUpgrades({ reroll: 2, skip: 3, banish: 4 });
      expect(player.maxRerolls).toBe(3);
      expect(player.maxSkips).toBe(4);
      expect(player.maxBanishes).toBe(5);

      const sys = new UpgradeSystem(
        player.maxWeaponSlots,
        player.maxPassiveSlots,
        player.maxRerolls,
        player.maxSkips,
        player.maxBanishes,
      );
      expect(sys.getRerollsLeft()).toBe(3);
      expect(sys.getSkipsLeft()).toBe(4);
      expect(sys.getBanishesLeft()).toBe(5);
    });
  });
});
