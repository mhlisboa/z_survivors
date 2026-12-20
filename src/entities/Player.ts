import Phaser from 'phaser';
import {
  DEPTH_LAYER,
  INVENTORY_CONFIG,
  PERSPECTIVE,
  RUN_ACTIONS_CONFIG,
  SIMULATION_CONFIG,
  TEXTURE_KEYS,
} from '../core/Constants';
import type {
  ArenaConfig,
  BossHudState,
  CharacterConfig,
  EllipticalFootprint,
  InventoryCapacityState,
  MatchState,
  PermanentUpgradeId,
  PermanentUpgradeLevels,
  PlayerBuildStats,
  PlayerHudTelemetry,
  UpgradeEffectModifiers,
  Vector2D,
} from '../core/Types';
import { PERMANENT_UPGRADES_CATALOG } from '../data/upgrades.data';
import {
  clampFootprintToArena,
  resolveFootprintObstacleCollision,
} from '../utils/MathUtils';

export interface TelemetrySnapshotParams {
  readonly level: number;
  readonly currentXp: number;
  readonly requiredXp: number;
  readonly activeEnemies: number;
  readonly pooledEnemies: number;
  readonly activeProjectiles: number;
  readonly activeGems: number;
  readonly killCount: number;
  readonly elapsedSec: number;
  readonly bestTimeSec: number;
  readonly bestKills: number;
  readonly audioMuted: boolean;
  readonly fps: number;
  readonly matchState: MatchState;
  readonly bossHud?: BossHudState;
  readonly inventory?: InventoryCapacityState;
}

/**
 * Entidade do Jogador em perspectiva Top-Down 3/4.
 * - Coordenada lógica (this.x, this.y) representa os pés do personagem no plano do chão.
 * - Origin do sprite definido em (0.5, 1.0).
 * - Possui atributos escaláveis por melhorias (Upgrades), barra de vida no mundo e i-frames de contato.
 */
export class Player {
  public x: number;
  public y: number;
  public hp: number;
  public maxHp: number;
  public moveSpeed: number;
  public magnetRadius: number;
  public damageMultiplier: number;
  public attackSpeedMultiplier: number;
  public projectileSpeedMultiplier: number;
  public bonusProjectiles = 0;
  public orbitalBladesCount = 0;
  public astralNovaRank = 0;
  public fragGrenadeRank = 0;
  public combatDroneRank = 0;

  // Estatísticas de build adicionais (preparadas e expandíveis)
  public regenPerSec = 0;
  public luckMultiplier = 1.0;
  public lifestealPercent = 0;
  public durationMultiplier = 1.0;
  public areaMultiplier = 1.0;
  public difficultyMultiplier = 1.0;
  public experienceMultiplier = 1.0;
  public maxWeaponSlots: number = INVENTORY_CONFIG.BASE_WEAPON_SLOTS;
  public maxPassiveSlots: number = INVENTORY_CONFIG.BASE_PASSIVE_SLOTS;
  public maxRerolls: number = RUN_ACTIONS_CONFIG.BASE_REROLLS_PER_RUN;
  public maxSkips: number = RUN_ACTIONS_CONFIG.BASE_SKIPS_PER_RUN;
  public maxBanishes: number = RUN_ACTIONS_CONFIG.BASE_BANISHES_PER_RUN;
  public dnaCollected = 0;

  private readonly baseMaxHp: number;
  private readonly baseMoveSpeed: number;
  private readonly baseMagnetRadius: number;
  private readonly baseDamageMultiplier: number;
  private readonly baseAttackSpeedMultiplier: number;
  private readonly baseProjectileSpeedMultiplier: number;

  // Modificadores permanentes (Loja de DNA - aplicados de forma idempotente)
  private permDamageAdd = 0;
  private permMaxHpAdd = 0;
  private permRegenAdd = 0;
  private permAttackSpeedAdd = 0;
  private permProjectileSpeedAdd = 0;
  private permMoveSpeedAdd = 0;
  private permProjectilesAdd = 0;
  private permMagnetAdd = 0;
  private permLuckAdd = 0;
  private permLifestealAdd = 0;
  private permDurationAdd = 0;
  private permAreaAdd = 0;
  private permDifficultyAdd = 0;
  /** Bônus de dificuldade crescente do Modo Infinito (somado à Dificuldade do DNA). */
  private infiniteDifficultyAdd = 0;
  private permExperienceAdd = 0;
  private permWeaponSlotsAdd = 0;
  private permPassiveSlotsAdd = 0;
  private permRerollsAdd = 0;
  private permSkipsAdd = 0;
  private permBanishesAdd = 0;

  // Modificadores temporários (Level Up na partida)
  private runDamageAdd = 0;
  private runMaxHpAdd = 0;
  private runAttackSpeedAdd = 0;
  private runProjectileSpeedAdd = 0;
  private runMoveSpeedAdd = 0;
  private runProjectilesAdd = 0;
  private runMagnetAdd = 0;
  private runDurationAdd = 0;
  private runAreaAdd = 0;
  /** WIP: bônus de Sorte de itens passivos acumulado, mas ainda NÃO aplicado a `luckMultiplier`. */
  private runLuckAddWip = 0;

  private moveSpeedMultiplier = 1.0;
  private magnetRadiusMultiplier = 1.0;
  private regenAccumulator = 0;

  public readonly footprintRadiusX: number;
  public readonly footprintRadiusY: number;

  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Image;
  private readonly worldHealthBar: Phaser.GameObjects.Graphics;

  private facingX = 1;
  private facingY = 0;
  private isMoving = false;
  private walkAnimTimer = 0;
  private walkFrameIndex = 0;
  private contactInvulnTimer = 0;

  public constructor(
    scene: Phaser.Scene,
    startX: number,
    startY: number,
    config: CharacterConfig,
  ) {
    this.x = startX;
    this.y = startY;
    this.baseMaxHp = config.baseStats.maxHp;
    this.maxHp = this.baseMaxHp;
    this.hp = this.maxHp;
    this.baseMoveSpeed = config.baseStats.moveSpeed;
    this.moveSpeed = this.baseMoveSpeed;
    this.baseMagnetRadius = config.baseStats.magnetRadius;
    this.magnetRadius = this.baseMagnetRadius;
    this.baseDamageMultiplier = config.baseStats.damageMultiplier;
    this.damageMultiplier = this.baseDamageMultiplier;
    this.baseAttackSpeedMultiplier = config.baseStats.attackSpeedMultiplier;
    this.attackSpeedMultiplier = this.baseAttackSpeedMultiplier;
    this.baseProjectileSpeedMultiplier = config.baseStats.projectileSpeedMultiplier ?? 1.0;
    this.projectileSpeedMultiplier = this.baseProjectileSpeedMultiplier;

    this.footprintRadiusX = config.footprintRadius;
    this.footprintRadiusY = Math.round(config.footprintRadius * PERSPECTIVE.GROUND_Y_RATIO);

    // Sombra e Sprite são renderizados como Billboards 2D no mundo 3D pelo World3DRenderer
    this.shadow = scene.add.image(this.x, this.y + 1, TEXTURE_KEYS.SHADOW_ELLIPSE);
    this.shadow.setOrigin(0.5, 0.5);
    this.shadow.setVisible(false);

    this.sprite = scene.add.sprite(this.x, this.y, TEXTURE_KEYS.PLAYER_IDLE);
    this.sprite.setOrigin(0.5, 1.0);
    this.sprite.setVisible(false);

    // Barra de vida compacta projetada na tela sobre os pés do jogador
    this.worldHealthBar = scene.add.graphics();
    this.worldHealthBar.setDepth(DEPTH_LAYER.PLAYER_WORLD_UI);
  }

  /**
   * Aplica os níveis de atributos permanentes adquiridos na Loja de DNA ao jogador.
   * Método idempotente: mesmo se invocado mais de uma vez na mesma instância,
   * recalcula os bônus permanentes a partir de `levels` sem duplicar efeitos.
   */
  public applyPermanentUpgrades(levels?: PermanentUpgradeLevels): void {
    const getLvl = (id: PermanentUpgradeId): number => {
      const cfg = PERMANENT_UPGRADES_CATALOG[id];
      const raw = levels?.[id] ?? 0;
      return Math.min(cfg.maxLevel, Math.max(0, Math.floor(raw)));
    };

    const prevPermMaxHpAdd = this.permMaxHpAdd;

    this.permDamageAdd = getLvl('damage') * PERMANENT_UPGRADES_CATALOG.damage.bonusPerLevel;
    this.permMaxHpAdd = getLvl('max_hp') * PERMANENT_UPGRADES_CATALOG.max_hp.bonusPerLevel;
    this.permRegenAdd = getLvl('regen') * PERMANENT_UPGRADES_CATALOG.regen.bonusPerLevel;
    this.permAttackSpeedAdd =
      getLvl('attack_speed') * PERMANENT_UPGRADES_CATALOG.attack_speed.bonusPerLevel;
    this.permMoveSpeedAdd =
      getLvl('move_speed') * PERMANENT_UPGRADES_CATALOG.move_speed.bonusPerLevel;
    this.permProjectilesAdd =
      getLvl('projectiles') * PERMANENT_UPGRADES_CATALOG.projectiles.bonusPerLevel;
    this.permMagnetAdd = getLvl('magnet') * PERMANENT_UPGRADES_CATALOG.magnet.bonusPerLevel;
    this.permLuckAdd = getLvl('luck') * PERMANENT_UPGRADES_CATALOG.luck.bonusPerLevel;
    this.permLifestealAdd =
      getLvl('lifesteal') * PERMANENT_UPGRADES_CATALOG.lifesteal.bonusPerLevel;
    this.permDurationAdd =
      getLvl('duration') * PERMANENT_UPGRADES_CATALOG.duration.bonusPerLevel;
    this.permAreaAdd = getLvl('area') * PERMANENT_UPGRADES_CATALOG.area.bonusPerLevel;
    this.permDifficultyAdd =
      getLvl('difficulty') * PERMANENT_UPGRADES_CATALOG.difficulty.bonusPerLevel;
    this.permExperienceAdd =
      getLvl('experience') * PERMANENT_UPGRADES_CATALOG.experience.bonusPerLevel;
    this.permWeaponSlotsAdd =
      getLvl('weapon_slots') * PERMANENT_UPGRADES_CATALOG.weapon_slots.bonusPerLevel;
    this.permPassiveSlotsAdd =
      getLvl('passive_slots') * PERMANENT_UPGRADES_CATALOG.passive_slots.bonusPerLevel;
    this.permRerollsAdd = getLvl('reroll') * PERMANENT_UPGRADES_CATALOG.reroll.bonusPerLevel;
    this.permSkipsAdd = getLvl('skip') * PERMANENT_UPGRADES_CATALOG.skip.bonusPerLevel;
    this.permBanishesAdd = getLvl('banish') * PERMANENT_UPGRADES_CATALOG.banish.bonusPerLevel;

    const hpDelta = this.permMaxHpAdd - prevPermMaxHpAdd;
    this.recalculateStats();

    if (hpDelta !== 0) {
      this.hp = Math.min(this.maxHp, Math.max(1, this.hp + hpDelta));
    }
    this.drawWorldHealthBar();
  }

  private recalculateStats(): void {
    this.damageMultiplier = Number(
      (this.baseDamageMultiplier + this.permDamageAdd + this.runDamageAdd).toFixed(4),
    );
    this.maxHp = Math.round(this.baseMaxHp + this.permMaxHpAdd + this.runMaxHpAdd);
    this.regenPerSec = Number(this.permRegenAdd.toFixed(4));
    this.attackSpeedMultiplier = Number(
      (
        this.baseAttackSpeedMultiplier +
        this.permAttackSpeedAdd +
        this.runAttackSpeedAdd
      ).toFixed(4),
    );
    this.projectileSpeedMultiplier = Number(
      (
        this.baseProjectileSpeedMultiplier +
        this.permProjectileSpeedAdd +
        this.runProjectileSpeedAdd
      ).toFixed(4),
    );
    this.moveSpeedMultiplier = 1.0 + this.permMoveSpeedAdd + this.runMoveSpeedAdd;
    this.moveSpeed = Math.round(this.baseMoveSpeed * this.moveSpeedMultiplier);
    this.bonusProjectiles = Math.round(this.permProjectilesAdd + this.runProjectilesAdd);
    this.magnetRadiusMultiplier = 1.0 + this.permMagnetAdd + this.runMagnetAdd;
    this.magnetRadius = Math.round(this.baseMagnetRadius * this.magnetRadiusMultiplier);
    this.luckMultiplier = Number((1.0 + this.permLuckAdd).toFixed(4));
    this.lifestealPercent = Math.round(this.permLifestealAdd);
    this.durationMultiplier = Number(
      (1.0 + this.permDurationAdd + this.runDurationAdd).toFixed(4),
    );
    this.areaMultiplier = Number((1.0 + this.permAreaAdd + this.runAreaAdd).toFixed(4));
    this.difficultyMultiplier = Number(
      (1.0 + this.permDifficultyAdd + this.infiniteDifficultyAdd).toFixed(4),
    );
    this.experienceMultiplier = Number((1.0 + this.permExperienceAdd).toFixed(4));
    this.maxWeaponSlots = Math.min(
      INVENTORY_CONFIG.MAX_WEAPON_SLOTS,
      Math.max(
        INVENTORY_CONFIG.BASE_WEAPON_SLOTS,
        Math.round(INVENTORY_CONFIG.BASE_WEAPON_SLOTS + this.permWeaponSlotsAdd),
      ),
    );
    this.maxPassiveSlots = Math.min(
      INVENTORY_CONFIG.MAX_PASSIVE_SLOTS,
      Math.max(
        INVENTORY_CONFIG.BASE_PASSIVE_SLOTS,
        Math.round(INVENTORY_CONFIG.BASE_PASSIVE_SLOTS + this.permPassiveSlotsAdd),
      ),
    );
    this.maxRerolls = Math.min(
      RUN_ACTIONS_CONFIG.MAX_REROLLS_PER_RUN,
      Math.max(
        RUN_ACTIONS_CONFIG.BASE_REROLLS_PER_RUN,
        Math.round(RUN_ACTIONS_CONFIG.BASE_REROLLS_PER_RUN + this.permRerollsAdd),
      ),
    );
    this.maxSkips = Math.min(
      RUN_ACTIONS_CONFIG.MAX_SKIPS_PER_RUN,
      Math.max(
        RUN_ACTIONS_CONFIG.BASE_SKIPS_PER_RUN,
        Math.round(RUN_ACTIONS_CONFIG.BASE_SKIPS_PER_RUN + this.permSkipsAdd),
      ),
    );
    this.maxBanishes = Math.min(
      RUN_ACTIONS_CONFIG.MAX_BANISHES_PER_RUN,
      Math.max(
        RUN_ACTIONS_CONFIG.BASE_BANISHES_PER_RUN,
        Math.round(RUN_ACTIONS_CONFIG.BASE_BANISHES_PER_RUN + this.permBanishesAdd),
      ),
    );
  }

  public update(
    dt: number,
    moveDir: Vector2D,
    arena: ArenaConfig,
    obstacles: readonly EllipticalFootprint[],
  ): void {
    // Regeneração contínua de HP (acumula frações e aplica pontos inteiros de vida)
    if (this.regenPerSec > 0 && this.hp > 0 && this.hp < this.maxHp) {
      this.regenAccumulator += this.regenPerSec * dt;
      if (this.regenAccumulator >= 1) {
        const healPoints = Math.floor(this.regenAccumulator);
        this.regenAccumulator -= healPoints;
        this.hp = Math.min(this.maxHp, this.hp + healPoints);
      }
    }

    if (this.contactInvulnTimer > 0) {
      this.contactInvulnTimer = Math.max(0, this.contactInvulnTimer - dt);
      if (this.contactInvulnTimer > 0) {
        const blink = Math.floor(this.contactInvulnTimer * 24) % 2 === 0;
        this.sprite.setAlpha(blink ? 0.55 : 1.0);
        if (this.contactInvulnTimer > SIMULATION_CONFIG.PLAYER_CONTACT_INVULN_SEC - 0.12) {
          this.sprite.setTint(0xff5a5f);
        } else {
          this.sprite.clearTint();
        }
      } else {
        this.sprite.setAlpha(1.0);
        this.sprite.clearTint();
      }
    }

    this.isMoving = moveDir.x !== 0 || moveDir.y !== 0;

    if (this.isMoving) {
      this.facingX = moveDir.x;
      this.facingY = moveDir.y;

      let nextX = this.x + moveDir.x * this.moveSpeed * dt;
      let nextY = this.y + moveDir.y * this.moveSpeed * dt;

      for (let i = 0; i < obstacles.length; i++) {
        const obs = obstacles[i];
        if (!obs) continue;
        const resolved = resolveFootprintObstacleCollision(
          nextX,
          nextY,
          this.footprintRadiusX,
          this.footprintRadiusY,
          obs,
        );
        nextX = resolved.x;
        nextY = resolved.y;
      }

      const clamped = clampFootprintToArena(
        nextX,
        nextY,
        this.footprintRadiusX,
        this.footprintRadiusY,
        arena.width,
        arena.height,
        arena.wallThickness,
        arena.northWallDepth ?? arena.wallThickness,
      );

      this.x = clamped.x;
      this.y = clamped.y;

      if (Math.abs(moveDir.x) > 0.01) {
        this.sprite.setFlipX(moveDir.x < 0);
      }

      this.walkAnimTimer += dt;
      // Cadência dinâmica proporcional à velocidade de movimento (passadas orgânicas sem deslize)
      const frameDuration = Math.max(0.06, 0.10 * (this.baseMoveSpeed / Math.max(1, this.moveSpeed)));
      if (this.walkAnimTimer >= frameDuration) {
        this.walkAnimTimer = 0;
        this.walkFrameIndex = (this.walkFrameIndex + 1) % 4;
        switch (this.walkFrameIndex) {
          case 0:
            this.sprite.setTexture(TEXTURE_KEYS.PLAYER_WALK_1);
            break;
          case 1:
            this.sprite.setTexture(TEXTURE_KEYS.PLAYER_WALK_2);
            break;
          case 2:
            this.sprite.setTexture(TEXTURE_KEYS.PLAYER_WALK_3);
            break;
          case 3:
            this.sprite.setTexture(TEXTURE_KEYS.PLAYER_WALK_4);
            break;
        }
      }
    } else {
      this.walkAnimTimer = 0;
      this.walkFrameIndex = 0;
      this.sprite.setTexture(TEXTURE_KEYS.PLAYER_IDLE);
    }

    this.sprite.setPosition(this.x, this.y);
    this.shadow.setPosition(this.x, this.y + 1);
    this.drawWorldHealthBar();
  }

  /**
   * Restaura pontos de vida (usado por cura ou Roubo de Vida).
   */
  public heal(amount: number): void {
    if (amount <= 0 || this.hp <= 0) {
      return;
    }
    this.hp = Math.min(this.maxHp, this.hp + Math.round(amount));
    this.drawWorldHealthBar();
  }

  /**
   * Define o bônus de dificuldade do Modo Infinito (somado à Dificuldade permanente do DNA).
   * Afeta XP, DNA, HP/spawns de inimigos e demais sistemas que leem `difficultyMultiplier`.
   */
  public setInfiniteDifficultyBonus(bonus: number): void {
    this.infiniteDifficultyAdd = Math.max(0, Number.isFinite(bonus) ? bonus : 0);
    this.difficultyMultiplier = Number(
      (1.0 + this.permDifficultyAdd + this.infiniteDifficultyAdd).toFixed(4),
    );
  }

  /**
   * Concede DNA ao jogador na partida, escalado pelo multiplicador de Dificuldade.
   */
  public addDna(baseAmount: number): number {
    if (baseAmount <= 0) {
      return 0;
    }
    const effectiveDna = Math.max(1, Math.round(baseAmount * this.difficultyMultiplier));
    this.dnaCollected += effectiveDna;
    return effectiveDna;
  }

  /**
   * Aplica os modificadores de uma melhoria escolhida no modal de Level Up.
   */
  public applyUpgradeModifiers(mods: UpgradeEffectModifiers): void {
    if (mods.damageMultiplierAdd) {
      this.runDamageAdd += mods.damageMultiplierAdd;
    }
    if (mods.attackSpeedMultiplierAdd) {
      this.runAttackSpeedAdd += mods.attackSpeedMultiplierAdd;
    }
    if (mods.projectileSpeedMultiplierAdd) {
      this.runProjectileSpeedAdd += mods.projectileSpeedMultiplierAdd;
    }
    if (mods.bonusProjectilesAdd) {
      this.runProjectilesAdd += mods.bonusProjectilesAdd;
    }
    if (mods.moveSpeedMultiplierAdd) {
      this.runMoveSpeedAdd += mods.moveSpeedMultiplierAdd;
    }
    if (mods.maxHpAdd) {
      this.runMaxHpAdd += mods.maxHpAdd;
    }
    if (mods.magnetRadiusMultiplierAdd) {
      this.runMagnetAdd += mods.magnetRadiusMultiplierAdd;
    }
    if (mods.durationMultiplierAdd) {
      this.runDurationAdd += mods.durationMultiplierAdd;
    }
    if (mods.areaMultiplierAdd) {
      this.runAreaAdd += mods.areaMultiplierAdd;
    }
    if (mods.luckMultiplierAdd) {
      // WIP: apenas registra o bônus; NÃO altera `luckMultiplier` até o sistema de Sorte existir.
      this.runLuckAddWip += mods.luckMultiplierAdd;
    }
    if (mods.orbitalBladesAdd) {
      this.orbitalBladesCount += mods.orbitalBladesAdd;
    }
    if (mods.astralNovaRankAdd) {
      this.astralNovaRank += mods.astralNovaRankAdd;
    }
    if (mods.fragGrenadeRankAdd) {
      this.fragGrenadeRank += mods.fragGrenadeRankAdd;
    }
    if (mods.combatDroneRankAdd) {
      this.combatDroneRank += mods.combatDroneRankAdd;
    }

    this.recalculateStats();

    if (mods.healAmount) {
      this.hp = Math.min(this.maxHp, this.hp + mods.healAmount);
    }
    if (mods.dnaAmount) {
      this.addDna(mods.dnaAmount);
    }
    this.drawWorldHealthBar();
  }

  public tryApplyContactDamage(rawDamage: number): boolean {
    if (this.contactInvulnTimer > 0 || this.hp <= 0) {
      return false;
    }

    const damage = Math.max(1, Math.round(rawDamage));
    this.hp = Math.max(0, this.hp - damage);
    this.contactInvulnTimer = SIMULATION_CONFIG.PLAYER_CONTACT_INVULN_SEC;
    this.sprite.setTint(0xff5a5f);
    this.drawWorldHealthBar();
    return true;
  }

  public isDead(): boolean {
    return this.hp <= 0;
  }

  /** WIP: bônus de Sorte acumulado por itens passivos, ainda sem efeito no jogo. */
  public getPendingLuckBonusWip(): number {
    return Number(this.runLuckAddWip.toFixed(4));
  }

  public getFacingVector(): Vector2D {
    return { x: this.facingX, y: this.facingY };
  }

  public drawProjectedHealthBar(screenX: number, screenY: number): void {
    this.worldHealthBar.clear();
    const barWidth = 50;
    const barHeight = 7;
    const bx = Math.round(screenX - barWidth * 0.5);
    const by = Math.round(screenY + 6);

    this.worldHealthBar.fillStyle(0x090c12, 0.88);
    this.worldHealthBar.fillRect(bx - 2, by - 2, barWidth + 4, barHeight + 4);

    const hpRatio = this.maxHp > 0 ? Math.max(0, Math.min(1, this.hp / this.maxHp)) : 0;
    const fillWidth = Math.round(barWidth * hpRatio);
    if (fillWidth > 0) {
      const color = hpRatio > 0.35 ? 0x2ec4b6 : 0xe71d36;
      this.worldHealthBar.fillStyle(color, 1);
      this.worldHealthBar.fillRect(bx, by, fillWidth, barHeight);
    }
  }

  private drawWorldHealthBar(): void {
    // Atualizado por drawProjectedHealthBar após projeção 3D -> 2D
  }

  public getBuildStats(): PlayerBuildStats {
    return {
      damageMultiplier: this.damageMultiplier,
      currentHp: this.hp,
      maxHp: this.maxHp,
      regenPerSec: this.regenPerSec,
      attackSpeedMultiplier: this.attackSpeedMultiplier,
      projectileSpeedMultiplier: this.projectileSpeedMultiplier,
      moveSpeed: this.moveSpeed,
      projectilesTotal: 1 + this.bonusProjectiles,
      magnetRadius: this.magnetRadius,
      luckMultiplier: this.luckMultiplier,
      lifestealPercent: this.lifestealPercent,
      durationMultiplier: this.durationMultiplier,
      areaMultiplier: this.areaMultiplier,
      difficultyMultiplier: this.difficultyMultiplier,
      experienceMultiplier: this.experienceMultiplier,
    };
  }

  public getTelemetry(params: TelemetrySnapshotParams): PlayerHudTelemetry {
    return {
      x: Math.round(this.x),
      y: Math.round(this.y),
      depth: Math.round(this.sprite.depth),
      hp: this.hp,
      maxHp: this.maxHp,
      level: params.level,
      currentXp: params.currentXp,
      requiredXp: params.requiredXp,
      isMoving: this.isMoving,
      facingX: this.facingX,
      facingY: this.facingY,
      activeEnemies: params.activeEnemies,
      pooledEnemies: params.pooledEnemies,
      activeProjectiles: params.activeProjectiles,
      activeGems: params.activeGems,
      killCount: params.killCount,
      elapsedSec: params.elapsedSec,
      bestTimeSec: params.bestTimeSec,
      bestKills: params.bestKills,
      audioMuted: params.audioMuted,
      fps: Math.round(params.fps),
      matchState: params.matchState,
      dnaCollected: this.dnaCollected,
      bossHud: params.bossHud,
      inventory: params.inventory,
    };
  }
}
