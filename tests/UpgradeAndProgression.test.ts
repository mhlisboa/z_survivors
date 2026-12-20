import { describe, expect, it } from 'vitest';
import { UPGRADES_CATALOG } from '../src/data/upgrades.data';
import {
  ASTRAL_NOVA_WEAPON,
  COMBAT_DRONE_WEAPON,
  DEFAULT_WEAPON,
  FRAG_GRENADE_WEAPON,
  ORBITAL_BLADES_WEAPON,
} from '../src/data/weapons.data';
import { calculateXpRequiredForLevel } from '../src/systems/ProgressionSystem';
import { UpgradeSystem } from '../src/systems/UpgradeSystem';
import { WeaponSystem } from '../src/systems/WeaponSystem';

describe('Progression & UpgradeSystem - Fase 4 (XP, Níveis e Melhorias)', () => {
  describe('calculateXpRequiredForLevel', () => {
    it('inicia com requisito acessível no Nível 1 e cresce monotonicamente nos níveis seguintes', () => {
      const lv1 = calculateXpRequiredForLevel(1);
      const lv2 = calculateXpRequiredForLevel(2);
      const lv5 = calculateXpRequiredForLevel(5);
      const lv10 = calculateXpRequiredForLevel(10);

      expect(lv1).toBe(8);
      expect(lv2).toBeGreaterThan(lv1);
      expect(lv5).toBeGreaterThan(lv2);
      expect(lv10).toBeGreaterThan(lv5);
    });
  });

  describe('UpgradeSystem', () => {
    it('sorteia 3 opções distintas de melhorias quando há catálogo elegível', () => {
      const sys = new UpgradeSystem();
      const offers = sys.rollUpgradeChoices(3);

      expect(offers.length).toBe(3);
      const ids = new Set(offers.map((o) => o.config.id));
      expect(ids.size).toBe(3);

      for (const offer of offers) {
        expect(offer.currentRank).toBe(0);
        expect(offer.nextRank).toBe(1);
      }
    });

    it('incrementa o rank e aplica os modificadores ao jogador até atingir maxRank', () => {
      const sys = new UpgradeSystem();
      let appliedCount = 0;

      const fakePlayer = {
        applyUpgradeModifiers: (): void => {
          appliedCount++;
        },
      } as unknown as Parameters<UpgradeSystem['applyUpgrade']>[1];

      const multishotMax = UPGRADES_CATALOG.upgrade_multishot.maxRank;
      for (let i = 0; i < multishotMax; i++) {
        expect(sys.applyUpgrade('upgrade_multishot', fakePlayer)).toBe(true);
      }

      expect(sys.getRank('upgrade_multishot')).toBe(multishotMax);
      expect(appliedCount).toBe(multishotMax);

      // Tentar aplicar acima do maxRank retorna false
      expect(sys.applyUpgrade('upgrade_multishot', fakePlayer)).toBe(false);

      // E a melhoria no maxRank não aparece mais nos sorteios seguintes
      const offers = sys.rollUpgradeChoices(10);
      expect(offers.some((o) => o.config.id === 'upgrade_multishot')).toBe(false);
    });

    it('quando todas as melhorias regulares atingem maxRank, oferece exatamente as duas opções de fallback (HP ou DNA)', () => {
      const sys = new UpgradeSystem();
      const fakePlayer = {
        applyUpgradeModifiers: (): void => {},
      } as unknown as Parameters<UpgradeSystem['applyUpgrade']>[1];

      // Maximiza todas as melhorias normais da lista
      const regularList = UPGRADES_CATALOG;
      for (const key of Object.keys(regularList) as (keyof typeof UPGRADES_CATALOG)[]) {
        if (key.startsWith('upgrade_')) {
          const cfg = regularList[key];
          for (let i = 0; i < cfg.maxRank; i++) {
            sys.applyUpgrade(cfg.id, fakePlayer);
          }
        }
      }

      const fallbackOffers = sys.rollUpgradeChoices(3);
      expect(fallbackOffers.length).toBe(2);
      expect(fallbackOffers.map((o) => o.config.id)).toEqual(['fallback_heal_25', 'fallback_dna_15']);
      expect(fallbackOffers[0]!.config.name).toContain('Kit de Emergência');
      expect(fallbackOffers[1]!.config.name).toContain('Recursos Genéticos');
    });

    it('configura a Granada Frag como arma de alto dano em área e cooldown elevado em relação às outras armas', () => {
      expect(FRAG_GRENADE_WEAPON.baseCooldownSec).toBeGreaterThan(DEFAULT_WEAPON.baseCooldownSec);
      expect(FRAG_GRENADE_WEAPON.baseCooldownSec).toBeGreaterThan(
        ORBITAL_BLADES_WEAPON.baseCooldownSec,
      );
      expect(FRAG_GRENADE_WEAPON.baseCooldownSec).toBeGreaterThan(
        ASTRAL_NOVA_WEAPON.baseCooldownSec,
      );
      expect(FRAG_GRENADE_WEAPON.baseDamage).toBeGreaterThan(DEFAULT_WEAPON.baseDamage);
      expect(FRAG_GRENADE_WEAPON.baseDamage).toBeGreaterThan(ASTRAL_NOVA_WEAPON.baseDamage);

      const sys = new UpgradeSystem();
      let grenadeRankAdded = 0;
      const fakePlayer = {
        applyUpgradeModifiers: (mods: { fragGrenadeRankAdd?: number }): void => {
          grenadeRankAdded += mods.fragGrenadeRankAdd ?? 0;
        },
      } as unknown as Parameters<UpgradeSystem['applyUpgrade']>[1];

      expect(sys.applyUpgrade('upgrade_frag_grenade', fakePlayer)).toBe(true);
      expect(grenadeRankAdded).toBe(1);
      const equipped = sys.getEquippedItems();
      expect(
        equipped.some((item) => item.id === 'upgrade_frag_grenade' && item.kind === 'weapon'),
      ).toBe(true);
    });

    it('configura o Drone de Combate como arma de alta cadência e baixo dano, integrado ao catálogo e inventário', () => {
      // Requisito: Não deve dar muito dano, mas sim fazer muitos disparos
      expect(COMBAT_DRONE_WEAPON.baseDamage).toBeLessThanOrEqual(6);
      expect(COMBAT_DRONE_WEAPON.baseDamage).toBeLessThan(DEFAULT_WEAPON.baseDamage);
      expect(COMBAT_DRONE_WEAPON.baseCooldownSec).toBeLessThanOrEqual(0.2);
      expect(COMBAT_DRONE_WEAPON.projectileSpeed).toBeGreaterThanOrEqual(400);

      const sys = new UpgradeSystem();
      let droneRankAdded = 0;
      const fakePlayer = {
        applyUpgradeModifiers: (mods: { combatDroneRankAdd?: number }): void => {
          droneRankAdded += mods.combatDroneRankAdd ?? 0;
        },
      } as unknown as Parameters<UpgradeSystem['applyUpgrade']>[1];

      expect(sys.applyUpgrade('upgrade_combat_drone', fakePlayer)).toBe(true);
      expect(droneRankAdded).toBe(1);

      const equipped = sys.getEquippedItems();
      expect(
        equipped.some((item) => item.id === 'upgrade_combat_drone' && item.kind === 'weapon'),
      ).toBe(true);
    });

    it('opera o Nunchaku baseado em duração, cooldown (Vel. Ataque), animação de corrente e velocidade de giro (Vel. Projétil)', () => {
      const createMockImage = () => {
        const img = {
          setOrigin: () => img,
          setDisplaySize: () => img,
          setDepth: () => img,
          setActive: () => img,
          setVisible: () => img,
          setPosition: () => img,
          setRotation: () => img,
        };
        return img;
      };
      const mockScene = {
        add: {
          image: () => createMockImage(),
          graphics: () => ({
            setDepth: () => {},
            clear: () => {},
          }),
        },
      } as unknown as Parameters<typeof WeaponSystem.prototype.update>[0] & Record<string, unknown>;

      const mockPool = {
        spawn: () => {},
      };
      const mockGrid = {
        findNearest: () => null,
        queryRadius: () => {},
      };
      const mockAudio = {
        play: () => {},
      };

      const weaponSystem = new WeaponSystem(
        mockScene as never,
        DEFAULT_WEAPON,
        mockPool as never,
        mockGrid as never,
        mockAudio as never,
      );

      const mockPlayer = {
        x: 500,
        y: 500,
        orbitalBladesCount: 1,
        bonusProjectiles: 0,
        attackSpeedMultiplier: 1.0,
        projectileSpeedMultiplier: 1.0,
        durationMultiplier: 1.0,
        areaMultiplier: 1.0,
        damageMultiplier: 1.0,
        astralNovaRank: 0,
        fragGrenadeRank: 0,
        combatDroneRank: 0,
      };

      // 1. Transição inicial RECHARGING -> EXTENDING (corrente saindo para bater)
      weaponSystem.update(0.06, mockPlayer as never);
      let state = weaponSystem.getNunchakuVisualState();
      expect(state.phase).toBe('EXTENDING');
      expect(state.extensionRatio).toBeGreaterThan(0.1);
      expect(state.extensionRatio).toBeLessThan(1.0);
      expect(weaponSystem.getActiveOrbitalBlades()[0]?.active).toBe(true);

      // Avança durante a extensão e verifica que a corrente estica gradualmente
      const initialRatio = state.extensionRatio;
      weaponSystem.update(0.18, mockPlayer as never);
      state = weaponSystem.getNunchakuVisualState();
      expect(state.phase).toBe('EXTENDING');
      expect(state.extensionRatio).toBeGreaterThan(initialRatio);

      // 2. Conclui extensão -> entra em ACTIVE com duração escalada por durationMultiplier
      weaponSystem.update(0.2, mockPlayer as never);
      state = weaponSystem.getNunchakuVisualState();
      expect(state.phase).toBe('ACTIVE');
      expect(state.extensionRatio).toBe(1.0);
      const activeTimerNormalDuration = state.stateTimer;
      expect(activeTimerNormalDuration).toBeCloseTo(4.6, 1);

      // Velocidade de Ataque (attackSpeedMultiplier) não altera o giro; quem escala o giro é projectileSpeedMultiplier
      const baseSpeed = state.angularSpeedRad;
      mockPlayer.attackSpeedMultiplier = 2.0;
      weaponSystem.update(0.1, mockPlayer as never);
      expect(weaponSystem.getNunchakuVisualState().angularSpeedRad).toBeCloseTo(baseSpeed, 4);

      mockPlayer.projectileSpeedMultiplier = 1.75;
      weaponSystem.update(0.1, mockPlayer as never);
      const boostedSpeed = weaponSystem.getNunchakuVisualState().angularSpeedRad;
      expect(boostedSpeed).toBeCloseTo(baseSpeed * 1.75, 4);

      // 3. Esgota o tempo ACTIVE -> entra em RETRACTING (corrente retornando)
      weaponSystem.update(activeTimerNormalDuration, mockPlayer as never);
      state = weaponSystem.getNunchakuVisualState();
      expect(state.phase).toBe('RETRACTING');
      weaponSystem.update(0.18, mockPlayer as never);
      state = weaponSystem.getNunchakuVisualState();
      expect(state.extensionRatio).toBeLessThan(1.0);
      expect(weaponSystem.getActiveOrbitalBlades()[0]?.active).toBe(true);

      // 4. Conclui retração -> entra em RECHARGING com cooldown reduzido pela Velocidade de Ataque (2.0s / 2.0 = 1.0s)
      weaponSystem.update(0.2, mockPlayer as never);
      state = weaponSystem.getNunchakuVisualState();
      expect(state.phase).toBe('RECHARGING');
      expect(state.extensionRatio).toBe(0);
      expect(state.stateTimer).toBeCloseTo(1.0, 2);
      expect(weaponSystem.getActiveOrbitalBlades()[0]?.active).toBe(false);

      // 5. Verifica que durationMultiplier maior resulta em maior tempo ativo no próximo ciclo
      mockPlayer.durationMultiplier = 2.0;
      weaponSystem.update(state.stateTimer + 0.01, mockPlayer as never); // -> EXTENDING
      weaponSystem.update(0.4, mockPlayer as never); // -> ACTIVE
      expect(weaponSystem.getNunchakuVisualState().phase).toBe('ACTIVE');
      expect(weaponSystem.getNunchakuVisualState().stateTimer).toBeCloseTo(4.6 * 2.0, 1);
    });
  });
});
