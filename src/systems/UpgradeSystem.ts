import { INVENTORY_CONFIG, RUN_ACTIONS_CONFIG, TEXTURE_KEYS } from '../core/Constants';
import type {
  EquippedInventoryItem,
  InventoryCapacityState,
  UpgradeChoiceOffer,
  UpgradeConfig,
  UpgradeId,
} from '../core/Types';
import {
  FALLBACK_MAX_UPGRADES_LIST,
  UPGRADES_CATALOG,
  UPGRADES_LIST,
} from '../data/upgrades.data';
import {
  ASTRAL_NOVA_WEAPON,
  COMBAT_DRONE_WEAPON,
  DEFAULT_WEAPON,
  FRAG_GRENADE_WEAPON,
  ORBITAL_BLADES_WEAPON,
} from '../data/weapons.data';
import type { Player } from '../entities/Player';
import {
  calculateEffectiveCooldown,
  calculateEffectiveDamage,
  calculateWeaponProjectileCount,
} from '../utils/CombatMath';

export interface InventoryTelemetryContext {
  readonly player?: Player;
  readonly elapsedSec?: number;
  readonly weaponDamageMap?: ReadonlyMap<string, number>;
}

/**
 * Sistema de Melhorias, Evolução de Atributos e Capacidade de Inventário:
 * - O jogador inicia cada partida com 3 espaços de armas (1º já ocupado pela Pistola Tática)
 *   e 3 espaços de itens passivos, expansíveis até 5 espaços cada via Loja de DNA.
 * - Controla o nível (rank) atual e a ordem de aquisição de cada item na partida.
 * - Impede a aquisição de novas armas/passivos quando todos os slots da respectiva categoria estão ocupados.
 * - Permite evoluir normalmente armas e passivos já equipados sem consumir novos espaços.
 */
export class UpgradeSystem {
  private readonly ranks = new Map<UpgradeId, number>();
  private readonly acquiredOrder: UpgradeId[] = [];
  private readonly acquiredAtSec = new Map<UpgradeId, number>();
  private readonly banished = new Set<UpgradeId>();
  private rerollsLeft: number;
  private skipsLeft: number;
  private banishesLeft: number;
  private maxWeaponSlots: number;
  private maxPassiveSlots: number;

  public constructor(
    maxWeaponSlots: number = INVENTORY_CONFIG.BASE_WEAPON_SLOTS,
    maxPassiveSlots: number = INVENTORY_CONFIG.BASE_PASSIVE_SLOTS,
    initialRerolls: number = RUN_ACTIONS_CONFIG.BASE_REROLLS_PER_RUN,
    initialSkips: number = RUN_ACTIONS_CONFIG.BASE_SKIPS_PER_RUN,
    initialBanishes: number = RUN_ACTIONS_CONFIG.BASE_BANISHES_PER_RUN,
  ) {
    this.maxWeaponSlots = this.clampWeaponSlots(maxWeaponSlots);
    this.maxPassiveSlots = this.clampPassiveSlots(maxPassiveSlots);
    this.rerollsLeft = this.clampActionCharges(initialRerolls, RUN_ACTIONS_CONFIG.MAX_REROLLS_PER_RUN);
    this.skipsLeft = this.clampActionCharges(initialSkips, RUN_ACTIONS_CONFIG.MAX_SKIPS_PER_RUN);
    this.banishesLeft = this.clampActionCharges(initialBanishes, RUN_ACTIONS_CONFIG.MAX_BANISHES_PER_RUN);
  }

  private clampActionCharges(charges: number, maxCharges: number): number {
    if (!Number.isFinite(charges)) return 1;
    return Math.min(maxCharges, Math.max(0, Math.floor(charges)));
  }

  private clampWeaponSlots(slots: number): number {
    if (!Number.isFinite(slots)) return INVENTORY_CONFIG.BASE_WEAPON_SLOTS;
    return Math.min(
      INVENTORY_CONFIG.MAX_WEAPON_SLOTS,
      Math.max(INVENTORY_CONFIG.BASE_WEAPON_SLOTS, Math.floor(slots)),
    );
  }

  private clampPassiveSlots(slots: number): number {
    if (!Number.isFinite(slots)) return INVENTORY_CONFIG.BASE_PASSIVE_SLOTS;
    return Math.min(
      INVENTORY_CONFIG.MAX_PASSIVE_SLOTS,
      Math.max(INVENTORY_CONFIG.BASE_PASSIVE_SLOTS, Math.floor(slots)),
    );
  }

  public setSlotCapacities(maxWeaponSlots: number, maxPassiveSlots: number): void {
    this.maxWeaponSlots = this.clampWeaponSlots(maxWeaponSlots);
    this.maxPassiveSlots = this.clampPassiveSlots(maxPassiveSlots);
  }

  public getMaxWeaponSlots(): number {
    return this.maxWeaponSlots;
  }

  public getMaxPassiveSlots(): number {
    return this.maxPassiveSlots;
  }

  public getRank(id: UpgradeId): number {
    return this.ranks.get(id) ?? 0;
  }

  /**
   * Retorna quantos espaços de armas estão ocupados.
   * O 1º espaço é sempre ocupado pela Pistola Tática inicial do personagem.
   */
  public getOccupiedWeaponSlots(): number {
    let count = 1; // Pistola Tática inicial
    for (let i = 0; i < UPGRADES_LIST.length; i++) {
      const cfg = UPGRADES_LIST[i]!;
      if (cfg.kind === 'weapon' && this.getRank(cfg.id) > 0) {
        count++;
      }
    }
    return count;
  }

  /**
   * Retorna quantos espaços de itens passivos estão ocupados.
   */
  public getOccupiedPassiveSlots(): number {
    let count = 0;
    for (let i = 0; i < UPGRADES_LIST.length; i++) {
      const cfg = UPGRADES_LIST[i]!;
      if (cfg.kind === 'passive' && this.getRank(cfg.id) > 0) {
        count++;
      }
    }
    return count;
  }

  public hasFreeWeaponSlot(): boolean {
    return this.getOccupiedWeaponSlots() < this.maxWeaponSlots;
  }

  public hasFreePassiveSlot(): boolean {
    return this.getOccupiedPassiveSlots() < this.maxPassiveSlots;
  }

  /**
   * Verifica se uma melhoria ou item pode ser adquirido/coletado pelo jogador:
   * - Se já atingiu `maxRank`, retorna `false`.
   * - Se já está equipado (`rank > 0`), pode evoluir sem consumir novo slot (`true`).
   * - Se é um item inédito (`rank === 0`), exige espaço livre na respectiva categoria (`weapon` ou `passive`).
   */
  public canAcquireUpgrade(id: UpgradeId): boolean {
    const config = UPGRADES_CATALOG[id];
    if (!config) {
      return false;
    }

    if (config.kind === 'fallback') {
      return true;
    }

    // Itens banidos nesta run não podem mais ser adquiridos nem evoluídos
    if (this.banished.has(id)) {
      return false;
    }
    const currentRank = this.getRank(id);
    if (currentRank >= config.maxRank) {
      return false;
    }

    // Melhorias de armas/passivos já adquiridos não consomem novos espaços
    if (currentRank > 0) {
      return true;
    }

    if (config.kind === 'weapon') {
      return this.hasFreeWeaponSlot();
    }

    if (config.kind === 'passive') {
      return this.hasFreePassiveSlot();
    }

    return true;
  }

  /**
   * Verifica se existe ao menos um upgrade regular (arma ou passivo) que o jogador ainda possa adquirir ou evoluir.
   */
  public hasAnyAcquirableRegularUpgrade(): boolean {
    for (let i = 0; i < UPGRADES_LIST.length; i++) {
      const cfg = UPGRADES_LIST[i];
      if (cfg && !cfg.wip && this.canAcquireUpgrade(cfg.id)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Verifica se um item/saquinho no cenário pode ser coletado pelo jogador de acordo com os slots disponíveis.
   */
  public canCollectDroppedItem(upgradeId?: UpgradeId): boolean {
    if (upgradeId) {
      return this.canAcquireUpgrade(upgradeId);
    }
    return this.hasAnyAcquirableRegularUpgrade();
  }

  /**
   * Sorteia até `maxChoices` melhorias distintas que sejam elegíveis (abaixo do `maxRank` e respeitando os slots).
   * Se não houver melhorias elegíveis restantes, retorna as opções de fallback (HP ou DNA).
   */
  public rollUpgradeChoices(
    maxChoices = 3,
    rng: () => number = Math.random,
    luckMultiplier = 1.0,
  ): UpgradeChoiceOffer[] {
    const offers = this.rollEligibleOffers(maxChoices, rng, luckMultiplier);
    if (offers.length === 0) {
      return this.buildFallbackOffers();
    }
    return offers;
  }

  private buildFallbackOffers(): UpgradeChoiceOffer[] {
    return FALLBACK_MAX_UPGRADES_LIST.map((cfg) => ({
      config: cfg,
      currentRank: this.getRank(cfg.id),
      nextRank: this.getRank(cfg.id) + 1,
    }));
  }

  /**
   * Sorteia ofertas elegíveis (sem fallback). Ignora itens banidos, WIP e os ids em `excludeIds`.
   * Retorna lista vazia quando não há nenhum candidato.
   */
  private rollEligibleOffers(
    maxChoices: number,
    rng: () => number,
    luckMultiplier: number,
    excludeIds?: ReadonlySet<UpgradeId>,
  ): UpgradeChoiceOffer[] {
    const eligible: UpgradeConfig[] = [];
    for (let i = 0; i < UPGRADES_LIST.length; i++) {
      const cfg = UPGRADES_LIST[i];
      if (!cfg || cfg.wip) continue;
      if (excludeIds?.has(cfg.id)) continue;
      if (this.canAcquireUpgrade(cfg.id)) {
        eligible.push(cfg);
      }
    }

    if (eligible.length === 0) {
      return [];
    }

    const luckBonus = Math.max(0, luckMultiplier - 1);
    const getEffectiveWeight = (cfg: UpgradeConfig): number => {
      if (luckBonus <= 0 || cfg.weight >= 95) {
        return cfg.weight;
      }
      return cfg.weight + (100 - cfg.weight) * luckBonus;
    };

    const offers: UpgradeChoiceOffer[] = [];
    const targetCount = Math.min(maxChoices, eligible.length);

    for (let pick = 0; pick < targetCount; pick++) {
      let totalWeight = 0;
      for (let i = 0; i < eligible.length; i++) {
        totalWeight += getEffectiveWeight(eligible[i]!);
      }

      if (totalWeight <= 0) {
        break;
      }

      let roll = rng() * totalWeight;
      let chosenIndex = 0;

      for (let i = 0; i < eligible.length; i++) {
        roll -= getEffectiveWeight(eligible[i]!);
        if (roll <= 0) {
          chosenIndex = i;
          break;
        }
      }

      const chosen = eligible.splice(chosenIndex, 1)[0];
      if (chosen) {
        const currentRank = this.getRank(chosen.id);
        offers.push({
          config: chosen,
          currentRank,
          nextRank: currentRank + 1,
        });
      }
    }

    return offers;
  }

  public getRerollsLeft(): number {
    return this.rerollsLeft;
  }

  public getSkipsLeft(): number {
    return this.skipsLeft;
  }

  public getBanishesLeft(): number {
    return this.banishesLeft;
  }

  public canSkip(current: readonly UpgradeChoiceOffer[]): boolean {
    return this.skipsLeft > 0 && current.length > 0;
  }

  /**
   * Consome 1 carga de Skip ao pular a escolha atual.
   * Retorna `false` se não houver cargas disponíveis.
   */
  public consumeSkip(): boolean {
    if (this.skipsLeft <= 0) {
      return false;
    }
    this.skipsLeft--;
    return true;
  }

  public isBanished(id: UpgradeId): boolean {
    return this.banished.has(id);
  }

  public getBanishedIds(): readonly UpgradeId[] {
    return Array.from(this.banished);
  }

  private static isFallbackOnly(offers: readonly UpgradeChoiceOffer[]): boolean {
    return offers.length === 0 || offers.every((o) => o.config.kind === 'fallback');
  }

  /** Reroll só é possível se houver cargas e ofertas regulares (não fallback) na tela. */
  public canReroll(current: readonly UpgradeChoiceOffer[]): boolean {
    return this.rerollsLeft > 0 && !UpgradeSystem.isFallbackOnly(current);
  }

  /** Banish só é possível se houver cargas e o item alvo for uma oferta regular (não fallback). */
  public canBanish(current: readonly UpgradeChoiceOffer[]): boolean {
    return this.banishesLeft > 0 && !UpgradeSystem.isFallbackOnly(current);
  }

  /**
   * Re-rola as ofertas atuais preferindo itens diferentes dos exibidos. Consome 1 carga de reroll.
   * Retorna `null` (sem consumir carga) quando não é possível ou quando não há alternativas.
   */
  public rerollChoices(
    current: readonly UpgradeChoiceOffer[],
    maxChoices = 3,
    rng: () => number = Math.random,
    luckMultiplier = 1.0,
  ): UpgradeChoiceOffer[] | null {
    if (!this.canReroll(current)) {
      return null;
    }

    const currentIds = new Set<UpgradeId>(current.map((o) => o.config.id));
    const fresh = this.rollEligibleOffers(maxChoices, rng, luckMultiplier, currentIds);
    if (fresh.length === 0) {
      return null;
    }

    if (fresh.length < maxChoices) {
      const freshIds = new Set<UpgradeId>(fresh.map((o) => o.config.id));
      const topUp = this.rollEligibleOffers(
        maxChoices - fresh.length,
        rng,
        luckMultiplier,
        freshIds,
      );
      for (let i = 0; i < topUp.length; i++) {
        fresh.push(topUp[i]!);
      }
    }

    this.rerollsLeft--;
    return fresh;
  }

  /**
   * Bane um item da oferta atual pelo resto da run e o substitui, na mesma posição, por uma nova opção
   * (que não esteja já na tela). Se não houver substituto, a posição é removida; se a tela ficar vazia,
   * são oferecidas as opções de fallback. Consome 1 carga de banish.
   * Retorna `null` (sem consumir carga) se a ação não for possível.
   */
  public banishChoice(
    current: readonly UpgradeChoiceOffer[],
    id: UpgradeId,
    rng: () => number = Math.random,
    luckMultiplier = 1.0,
  ): UpgradeChoiceOffer[] | null {
    if (!this.canBanish(current)) {
      return null;
    }
    const index = current.findIndex((o) => o.config.id === id);
    if (index < 0 || current[index]!.config.kind === 'fallback') {
      return null;
    }

    this.banished.add(id);
    this.banishesLeft--;

    const excludeIds = new Set<UpgradeId>(current.map((o) => o.config.id));
    const replacement = this.rollEligibleOffers(1, rng, luckMultiplier, excludeIds)[0];

    const next = current.slice();
    if (replacement) {
      next[index] = replacement;
    } else {
      next.splice(index, 1);
    }

    return next.length > 0 ? next : this.buildFallbackOffers();
  }

  /**
   * Incrementa o rank da melhoria escolhida e aplica imediatamente seus efeitos ao jogador,
   * respeitando o limite máximo de nível e a capacidade de slots da categoria.
   */
  public applyUpgrade(id: UpgradeId, player: Player, elapsedSec = 0): boolean {
    if (
      typeof player.maxWeaponSlots === 'number' &&
      typeof player.maxPassiveSlots === 'number'
    ) {
      this.setSlotCapacities(player.maxWeaponSlots, player.maxPassiveSlots);
    }

    const config = UPGRADES_CATALOG[id];
    if (!config) {
      return false;
    }

    if (!this.canAcquireUpgrade(id)) {
      return false;
    }

    const currentRank = this.getRank(id);
    if (currentRank === 0 && config.kind !== 'fallback') {
      if (!this.acquiredOrder.includes(id)) {
        this.acquiredOrder.push(id);
      }
      this.acquiredAtSec.set(id, Math.max(0, elapsedSec));
    }

    this.ranks.set(id, currentRank + 1);
    player.applyUpgradeModifiers(config.modifiers);
    return true;
  }

  /**
   * Retorna a lista unificada de itens e habilidades atualmente equipados pelo jogador.
   */
  public getEquippedItems(context?: InventoryTelemetryContext): EquippedInventoryItem[] {
    const state = this.getInventoryCapacityState(context);
    return [...state.weapons, ...state.passives];
  }

  /**
   * Retorna o estado completo de ocupação, capacidade e estatísticas de Armas e Passivos para o HUD e Menu de Pausa.
   */
  public getInventoryCapacityState(
    context?: InventoryTelemetryContext,
  ): InventoryCapacityState {
    const dmgMult = context?.player?.damageMultiplier ?? 1.0;
    const atkSpdMult = context?.player?.attackSpeedMultiplier ?? 1.0;
    const projSpdMult = context?.player?.projectileSpeedMultiplier ?? 1.0;
    const bonusProj = context?.player?.bonusProjectiles ?? 0;
    const durMult = context?.player?.durationMultiplier ?? 1.0;
    const areaMult = context?.player?.areaMultiplier ?? 1.0;
    const elapsedSec = Math.max(0, context?.elapsedSec ?? 0);

    const pistolDmg = calculateEffectiveDamage(DEFAULT_WEAPON.baseDamage, dmgMult);
    const pistolCd = calculateEffectiveCooldown(DEFAULT_WEAPON.baseCooldownSec, atkSpdMult);
    const pistolCount = calculateWeaponProjectileCount(
      DEFAULT_WEAPON.baseProjectileCount,
      bonusProj,
    );
    const pistolTheoreticalDps = Math.round(((pistolDmg * pistolCount) / pistolCd) * 10) / 10;
    const pistolTotalDmg = Math.round(
      context?.weaponDamageMap?.get('weapon_arcane_wand') ?? 0,
    );
    const pistolDps =
      pistolTotalDmg > 0 && elapsedSec > 0
        ? Math.round((pistolTotalDmg / Math.max(1, elapsedSec)) * 10) / 10
        : pistolTheoreticalDps;

    const weapons: EquippedInventoryItem[] = [
      {
        id: 'weapon_arcane_wand',
        name: 'Pistola',
        description: DEFAULT_WEAPON.description,
        rank: 1,
        maxRank: 1,
        accentColorHex: '#ffd166',
        iconTextureKey: TEXTURE_KEYS.ICON_WEAPON_PISTOL,
        kind: 'weapon',
        totalDamage: pistolTotalDmg,
        dps: pistolDps,
        dpm: Math.round(pistolDps * 60),
        currentStatSummary: `Dano/Tiro: ${pistolDmg} • Projéteis: ${pistolCount} • Recarga: ${pistolCd.toFixed(2)}s`,
        scalesWith: 'Dano, Vel. Ataque, Vel. Projétil, Projéteis, Área (Tam. Projétil)',
      },
    ];
    const passives: EquippedInventoryItem[] = [];

    for (let i = 0; i < this.acquiredOrder.length; i++) {
      const id = this.acquiredOrder[i]!;
      const upgrade = UPGRADES_CATALOG[id];
      const rank = this.getRank(id);
      if (upgrade && rank > 0 && upgrade.kind !== 'fallback') {
        const enriched = this.buildItemStats(
          upgrade,
          rank,
          dmgMult,
          atkSpdMult,
          projSpdMult,
          bonusProj,
          durMult,
          areaMult,
          elapsedSec,
          context?.weaponDamageMap,
        );
        const item: EquippedInventoryItem = {
          id: upgrade.id,
          name: upgrade.name,
          description: upgrade.description,
          rank,
          maxRank: upgrade.maxRank,
          accentColorHex: upgrade.accentColorHex,
          iconTextureKey: upgrade.iconTextureKey,
          kind: upgrade.kind,
          ...enriched,
        };
        if (upgrade.kind === 'weapon') {
          weapons.push(item);
        } else {
          passives.push(item);
        }
      }
    }

    return {
      maxWeaponSlots: this.maxWeaponSlots,
      maxPassiveSlots: this.maxPassiveSlots,
      occupiedWeaponSlots: weapons.length,
      occupiedPassiveSlots: passives.length,
      weapons,
      passives,
    };
  }

  private buildItemStats(
    upgrade: UpgradeConfig,
    rank: number,
    dmgMult: number,
    atkSpdMult: number,
    projSpdMult: number,
    bonusProj: number,
    durMult: number,
    areaMult: number,
    elapsedSec: number,
    weaponDamageMap?: ReadonlyMap<string, number>,
  ): Pick<
    EquippedInventoryItem,
    'totalDamage' | 'dps' | 'dpm' | 'currentStatSummary' | 'scalesWith'
  > {
    if (upgrade.kind === 'weapon') {
      const totalDamage = Math.round(weaponDamageMap?.get(upgrade.id) ?? 0);
      const acquiredAt = this.acquiredAtSec.get(upgrade.id) ?? 0;
      const activeSec = Math.max(1, elapsedSec - acquiredAt);

      let theoreticalDps = 10;
      let currentStatSummary = '';
      let scalesWith = 'Dano, Vel. Ataque';

      if (upgrade.id === 'upgrade_orbital_blades') {
        const hitDmg = calculateEffectiveDamage(ORBITAL_BLADES_WEAPON.baseDamage, dmgMult);
        const hitCd = calculateEffectiveCooldown(
          ORBITAL_BLADES_WEAPON.baseCooldownSec,
          projSpdMult,
        );
        const count = calculateWeaponProjectileCount(rank, bonusProj);
        const activeDur = (4.6 + (rank - 1) * 0.45) * Math.max(0.4, durMult);
        theoreticalDps = Math.round(((hitDmg * count) / Math.max(0.15, hitCd)) * 0.55 * 10) / 10;
        currentStatSummary = `Dano/Golpe: ${hitDmg} • Correntes: ${count} • Ativo: ${activeDur.toFixed(1)}s`;
        scalesWith = 'Dano, Vel. Ataque (Recarga), Vel. Projétil (Giro), Duração, Área, Projéteis';
      } else if (upgrade.id === 'upgrade_astral_nova') {
        const baseNovaDmg = ASTRAL_NOVA_WEAPON.baseDamage + (rank - 1) * 6;
        const pulseDmg = calculateEffectiveDamage(baseNovaDmg, dmgMult);
        const baseNovaCd = Math.max(1.5, ASTRAL_NOVA_WEAPON.baseCooldownSec - (rank - 1) * 0.28);
        const pulseCd = calculateEffectiveCooldown(baseNovaCd, atkSpdMult);
        const radius = Math.round(
          (ASTRAL_NOVA_WEAPON.projectileRadius + (rank - 1) * 14) * areaMult,
        );
        theoreticalDps = Math.round((pulseDmg / pulseCd) * 10) / 10;
        currentStatSummary = `Dano/Pulso: ${pulseDmg} • Raio: ${radius}px • Recarga: ${pulseCd.toFixed(2)}s`;
        scalesWith = 'Dano, Vel. Ataque (Recarga), Área';
      } else if (upgrade.id === 'upgrade_frag_grenade') {
        const baseGrenadeDmg = FRAG_GRENADE_WEAPON.baseDamage + (rank - 1) * 18;
        const expDmg = calculateEffectiveDamage(baseGrenadeDmg, dmgMult);
        const baseGrenadeCd = Math.max(
          3.1,
          FRAG_GRENADE_WEAPON.baseCooldownSec - (rank - 1) * 0.35,
        );
        const expCd = calculateEffectiveCooldown(baseGrenadeCd, atkSpdMult);
        const radius = Math.round(
          (FRAG_GRENADE_WEAPON.projectileRadius + (rank - 1) * 12) * areaMult,
        );
        theoreticalDps = Math.round((expDmg / expCd) * 10) / 10;
        currentStatSummary = `Dano/Explosão: ${expDmg} • Raio: ${radius}px • Recarga: ${expCd.toFixed(2)}s`;
        scalesWith = 'Dano, Vel. Ataque (Recarga), Vel. Projétil (Arremesso), Área';
      } else if (upgrade.id === 'upgrade_combat_drone') {
        const baseDroneDmg = COMBAT_DRONE_WEAPON.baseDamage + (rank - 1) * 1.5;
        const shotDmg = calculateEffectiveDamage(baseDroneDmg, dmgMult);
        const shotCd = Math.max(
          0.07,
          calculateEffectiveCooldown(COMBAT_DRONE_WEAPON.baseCooldownSec, atkSpdMult),
        );
        const activeDur = (8.8 + (rank - 1) * 0.6) * Math.max(0.5, durMult);
        theoreticalDps = Math.round((shotDmg / shotCd) * 0.6 * 10) / 10;
        currentStatSummary = `Dano/Tiro: ${shotDmg} • Cadência: ${shotCd.toFixed(2)}s • Voo: ${activeDur.toFixed(1)}s`;
        scalesWith = 'Dano, Vel. Ataque (Cadência/Recarga), Vel. Projétil, Duração';
      }

      const dps =
        totalDamage > 0 && elapsedSec > 0
          ? Math.round((totalDamage / activeSec) * 10) / 10
          : theoreticalDps;
      const dpm = Math.round(dps * 60);

      return {
        totalDamage,
        dps,
        dpm,
        currentStatSummary,
        scalesWith,
      };
    }

    // Itens passivos: exibe bônus acumulado calculado diretamente dos modificadores reais
    const mods = upgrade.modifiers;
    switch (upgrade.id) {
      case 'upgrade_damage':
        return {
          currentStatSummary: `Bônus Acumulado: +${Math.round(rank * (mods.damageMultiplierAdd ?? 0.25) * 100)}% Dano`,
          scalesWith: 'Dano de todas as armas',
        };
      case 'upgrade_attack_speed':
        return {
          currentStatSummary: `Bônus Acumulado: +${Math.round(rank * (mods.attackSpeedMultiplierAdd ?? 0.14) * 100)}% Vel. Ataque`,
          scalesWith: 'Tempo de recarga de todas as armas',
        };
      case 'upgrade_multishot':
        return {
          currentStatSummary: `Bônus Acumulado: +${rank * (mods.bonusProjectilesAdd ?? 1)} Projétil(eis)`,
          scalesWith: 'Disparos da Pistola e correntes dos Nunchakus',
        };
      case 'upgrade_move_speed':
        return {
          currentStatSummary: `Bônus Acumulado: +${Math.round(rank * (mods.moveSpeedMultiplierAdd ?? 0.14) * 100)}% Vel. Movimento`,
          scalesWith: 'Velocidade de deslocamento do sobrevivente',
        };
      case 'upgrade_vitality':
        return {
          currentStatSummary: `Bônus Acumulado: +${rank * (mods.maxHpAdd ?? 25)} Vida Máxima (+${mods.healAmount ?? 35} HP curados/nível)`,
          scalesWith: 'Vida Máxima e sobrevivência na partida',
        };
      case 'upgrade_magnet':
        return {
          currentStatSummary: `Bônus Acumulado: +${Math.round(rank * (mods.magnetRadiusMultiplierAdd ?? 0.35) * 100)}% Alcance de Coleta`,
          scalesWith: 'Raio magnético de atração das Gemas de XP',
        };
      case 'upgrade_duration':
        return {
          currentStatSummary: `Bônus Acumulado: +${Math.round(rank * (mods.durationMultiplierAdd ?? 0.1) * 100)}% Duração`,
          scalesWith: 'Tempo ativo dos Nunchakus e do Drone de Combate',
        };
      case 'upgrade_area':
        return {
          currentStatSummary: `Bônus Acumulado: +${Math.round(rank * (mods.areaMultiplierAdd ?? 0.08) * 100)}% Área`,
          scalesWith: 'Raio da Granada Frag, Pulso Eletromagnético, Nunchakus e projéteis da Pistola',
        };
      case 'upgrade_luck':
        return {
          currentStatSummary: `Bônus Acumulado: +${Math.round(rank * (mods.luckMultiplierAdd ?? 0.08) * 100)}% Sorte (WIP - sem efeito ativo)`,
          scalesWith: 'Sistema de Sorte passiva (WIP - ainda não implementado)',
        };
      default:
        return {
          currentStatSummary: `Nível ${rank}/${upgrade.maxRank}`,
          scalesWith: 'Atributos do sobrevivente',
        };
    }
  }
}
