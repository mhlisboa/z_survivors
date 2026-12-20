import type Phaser from 'phaser';
import {
  DEPTH_LAYER,
  PERSPECTIVE,
  SIMULATION_CONFIG,
  TEXTURE_KEYS,
} from '../core/Constants';
import type { WeaponConfig } from '../core/Types';
import {
  ASTRAL_NOVA_WEAPON,
  COMBAT_DRONE_WEAPON,
  FRAG_GRENADE_WEAPON,
  ORBITAL_BLADES_WEAPON,
} from '../data/weapons.data';
import type { Enemy } from '../entities/Enemy';
import type { Player } from '../entities/Player';
import type { ProjectilePool } from '../pools/ProjectilePool';
import {
  calculateEffectiveCooldown,
  calculateEffectiveDamage,
  calculateWeaponProjectileCount,
  computeEllipticalOrbitPoint,
  computeProjectileSpreadAngle,
  findDensestEnemyClusterTarget,
} from '../utils/CombatMath';
import { calculateWorldDepth } from '../utils/MathUtils';
import type { AudioSystem } from './AudioSystem';
import type { SpatialHashGrid } from './SpatialHashGrid';

export type NunchakuPhase = 'RECHARGING' | 'EXTENDING' | 'ACTIVE' | 'RETRACTING';

export interface OrbitalBladeVisual {
  readonly sprite: Phaser.GameObjects.Image;
  readonly shadow: Phaser.GameObjects.Image;
  x: number;
  y: number;
  active: boolean;
  extensionRatio: number;
  phase: NunchakuPhase;
}

export interface NunchakuVisualState {
  readonly phase: NunchakuPhase;
  readonly extensionRatio: number;
  readonly angularSpeedRad: number;
  readonly stateTimer: number;
}

export type GrenadePhase = 'INACTIVE' | 'AIRBORNE' | 'GROUND_ARMED' | 'DETONATING';

export interface ActiveGrenadeVisual {
  active: boolean;
  phase: GrenadePhase;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
  elevationY: number;
  rotationRad: number;
  phaseTimer: number;
  flightDurationSec: number;
  fuseDurationSec: number;
  detonationDurationSec: number;
  explosionRadiusX: number;
  damage: number;
  zoneProgress: number;
}

export interface DroneVisualState {
  readonly active: boolean;
  readonly x: number;
  readonly y: number;
  readonly elevationY: number;
  readonly aimAngleRad: number;
  readonly rotorAngleRad: number;
}

/**
 * Sistema de Armas e Habilidades Automáticas (Fases 3 a 5):
 * 1. Arma Principal (Cajado Rúnico): mira e dispara no inimigo mais próximo via SpatialHashGrid.
 * 2. Lâminas Orbitais 3/4: giram em elipse 2.5D ao redor do jogador com Y-Sorting dinâmico.
 * 3. Pulso Astral (Área 3/4): emite ondas de choque elípticas no solo a cada ciclo.
 */
export class WeaponSystem {
  private readonly weaponConfig: WeaponConfig;
  private readonly projectilePool: ProjectilePool;
  private readonly spatialGrid: SpatialHashGrid<Enemy>;
  private readonly audioSystem: AudioSystem;
  private readonly targetScratch: Enemy[] = [];
  private readonly orbitalBlades: OrbitalBladeVisual[] = [];
  private readonly grenades: ActiveGrenadeVisual[] = [];
  private readonly novaGraphics: Phaser.GameObjects.Graphics;

  private cooldownTimer = 0;
  private orbitPhaseRad = 0;
  private nunchakuPhase: NunchakuPhase = 'RECHARGING';
  private nunchakuStateTimer = 0.05;
  private nunchakuExtensionRatio = 0;
  private nunchakuAngularSpeedRad = 0;
  private readonly nunchakuExtendDurationSec = 0.36;
  private readonly nunchakuRetractDurationSec = 0.34;
  private novaCooldownTimer = 2.4;
  private grenadeCooldownTimer = 1.2;
  private novaVisualTimer = 0;
  private novaVisualDuration = 0.28;
  private novaVisualMaxRadiusX = 95;
  private novaCenterX = 0;
  private novaCenterY = 0;

  // Drone de Combate 3D
  private droneActive = false;
  private dronePhase: 'RECHARGING' | 'DESCENDING' | 'ACTIVE' | 'ASCENDING' = 'RECHARGING';
  private droneStateTimer = 0.5;
  private droneShootTimer = 0;
  private droneX = 0;
  private droneY = 0;
  private droneElevationY = 38;
  private droneAimAngleRad = 0;
  private droneRotorAngleRad = 0;
  private droneOrbitAngleRad = 0;
  private droneHasTargetLock = false;
  private readonly droneSkyElevationY = 195;
  private readonly droneTransitionDurationSec = 0.65;

  public constructor(
    scene: Phaser.Scene,
    weaponConfig: WeaponConfig,
    projectilePool: ProjectilePool,
    spatialGrid: SpatialHashGrid<Enemy>,
    audioSystem: AudioSystem,
  ) {
    this.weaponConfig = weaponConfig;
    this.projectilePool = projectilePool;
    this.spatialGrid = spatialGrid;
    this.audioSystem = audioSystem;

    // Pré-aloca lâminas orbitais 2.5D (Zero-GC)
    for (let i = 0; i < SIMULATION_CONFIG.ORBITAL_BLADES_POOL_CAPACITY; i++) {
      const shadow = scene.add
        .image(0, 0, TEXTURE_KEYS.SHADOW_ELLIPSE)
        .setOrigin(0.5, 0.5)
        .setDisplaySize(12, 7)
        .setDepth(DEPTH_LAYER.SHADOWS)
        .setActive(false)
        .setVisible(false);

      const sprite = scene.add
        .image(0, 0, TEXTURE_KEYS.ORBITAL_BLADE)
        .setOrigin(0.5, 0.5)
        .setActive(false)
        .setVisible(false);

      this.orbitalBlades.push({
        sprite,
        shadow,
        x: 0,
        y: 0,
        active: false,
        extensionRatio: 0,
        phase: 'RECHARGING',
      });
    }

    // Pré-aloca estados de granadas 3D (Zero-GC)
    for (let i = 0; i < SIMULATION_CONFIG.GRENADE_POOL_CAPACITY; i++) {
      this.grenades.push({
        active: false,
        phase: 'INACTIVE',
        startX: 0,
        startY: 0,
        targetX: 0,
        targetY: 0,
        x: 0,
        y: 0,
        elevationY: 0,
        rotationRad: 0,
        phaseTimer: 0,
        flightDurationSec: 0.34,
        fuseDurationSec: FRAG_GRENADE_WEAPON.projectileLifetimeSec,
        detonationDurationSec: 0.14,
        explosionRadiusX: FRAG_GRENADE_WEAPON.projectileRadius,
        damage: FRAG_GRENADE_WEAPON.baseDamage,
        zoneProgress: 0,
      });
    }

    this.novaGraphics = scene.add.graphics();
    this.novaGraphics.setDepth(DEPTH_LAYER.GROUND_INDICATORS);
  }

  public update(
    dt: number,
    player: Player,
    onTriggerNovaPulse?: (centerX: number, centerY: number, radiusX: number, damage: number) => void,
    onTriggerGrenadeExplosion?: (
      centerX: number,
      centerY: number,
      radiusX: number,
      damage: number,
    ) => void,
  ): void {
    this.updatePrimaryWeapon(dt, player);
    this.updateOrbitalBlades(dt, player);
    this.updateAstralNova(dt, player, onTriggerNovaPulse);
    this.updateFragGrenades(dt, player, onTriggerGrenadeExplosion);
    this.updateCombatDrone(dt, player);
  }

  public getActiveOrbitalBlades(): readonly OrbitalBladeVisual[] {
    return this.orbitalBlades;
  }

  public getNunchakuVisualState(): NunchakuVisualState {
    return {
      phase: this.nunchakuPhase,
      extensionRatio: this.nunchakuExtensionRatio,
      angularSpeedRad: this.nunchakuAngularSpeedRad,
      stateTimer: this.nunchakuStateTimer,
    };
  }

  public getActiveGrenades(): readonly ActiveGrenadeVisual[] {
    return this.grenades;
  }

  public getDroneVisualState(): DroneVisualState {
    return {
      active: this.droneActive,
      x: this.droneX,
      y: this.droneY,
      elevationY: this.droneElevationY,
      aimAngleRad: this.droneAimAngleRad,
      rotorAngleRad: this.droneRotorAngleRad,
    };
  }

  public getNovaVisualState(): {
    readonly active: boolean;
    readonly centerX: number;
    readonly centerY: number;
    readonly maxRadiusX: number;
    readonly progress: number;
  } {
    const active = this.novaVisualTimer > 0;
    const denom = Math.max(0.05, this.novaVisualDuration);
    const progress = active ? 1 - this.novaVisualTimer / denom : 0;
    return {
      active,
      centerX: this.novaCenterX,
      centerY: this.novaCenterY,
      maxRadiusX: this.novaVisualMaxRadiusX,
      progress,
    };
  }

  private updatePrimaryWeapon(dt: number, player: Player): void {
    this.cooldownTimer -= dt;
    if (this.cooldownTimer > 0) {
      return;
    }

    const nearestEnemy = this.spatialGrid.findNearest(
      player.x,
      player.y,
      this.weaponConfig.targetRange,
      this.targetScratch,
    );

    if (!nearestEnemy) {
      this.cooldownTimer = 0.04;
      return;
    }

    const effectiveCooldown = calculateEffectiveCooldown(
      this.weaponConfig.baseCooldownSec,
      player.attackSpeedMultiplier,
    );
    this.cooldownTimer = effectiveCooldown;

    const baseAngle = Math.atan2(nearestEnemy.y - player.y, nearestEnemy.x - player.x);
    const totalProjectiles = calculateWeaponProjectileCount(
      this.weaponConfig.baseProjectileCount,
      player.bonusProjectiles,
    );
    const effectiveDamage = calculateEffectiveDamage(
      this.weaponConfig.baseDamage,
      player.damageMultiplier,
    );
    const effectiveRadius = Math.max(
      2,
      Math.round(this.weaponConfig.projectileRadius * player.areaMultiplier),
    );
    const projSpeedMult = Math.max(0.2, player.projectileSpeedMultiplier ?? 1.0);
    const effectiveSpeed = this.weaponConfig.projectileSpeed * projSpeedMult;
    const maxRange =
      this.weaponConfig.maxRange ??
      this.weaponConfig.projectileSpeed * this.weaponConfig.projectileLifetimeSec;
    const effectiveLifetime = maxRange / Math.max(1, effectiveSpeed);

    for (let i = 0; i < totalProjectiles; i++) {
      const angle = computeProjectileSpreadAngle(
        baseAngle,
        i,
        totalProjectiles,
        this.weaponConfig.spreadAngleRad,
      );
      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);

      this.projectilePool.spawn({
        x: player.x + dirX * 8,
        y: player.y + dirY * 6,
        dirX,
        dirY,
        speed: effectiveSpeed,
        radius: effectiveRadius,
        damage: effectiveDamage,
        knockbackForce: this.weaponConfig.knockbackForce,
        lifetimeSec: effectiveLifetime,
        textureKey: this.weaponConfig.textureKey,
        sourceWeaponId: this.weaponConfig.id,
      });
    }

    this.audioSystem.play('shoot');
  }

  private updateOrbitalBlades(dt: number, player: Player): void {
    const desiredCount =
      player.orbitalBladesCount > 0
        ? calculateWeaponProjectileCount(player.orbitalBladesCount, player.bonusProjectiles)
        : 0;
    const count = Math.min(this.orbitalBlades.length, desiredCount);
    if (count <= 0) {
      this.nunchakuPhase = 'RECHARGING';
      this.nunchakuStateTimer = 0.05;
      this.nunchakuExtensionRatio = 0;
      this.nunchakuAngularSpeedRad = 0;
      for (let i = 0; i < this.orbitalBlades.length; i++) {
        const blade = this.orbitalBlades[i];
        if (blade && (blade.active || blade.extensionRatio !== 0)) {
          blade.active = false;
          blade.extensionRatio = 0;
          blade.phase = 'RECHARGING';
          blade.sprite.setActive(false).setVisible(false);
          blade.shadow.setActive(false).setVisible(false);
        }
      }
      return;
    }

    // Ciclo baseado em Duração e Cooldown (similar ao Drone):
    // RECHARGING -> EXTENDING (corrente saindo para bater) -> ACTIVE (girando na órbita máxima) -> RETRACTING (corrente retornando)
    this.nunchakuStateTimer -= dt;
    if (this.nunchakuStateTimer <= 0) {
      if (this.nunchakuPhase === 'RECHARGING') {
        this.nunchakuPhase = 'EXTENDING';
        this.nunchakuStateTimer = this.nunchakuExtendDurationSec;
        this.nunchakuExtensionRatio = 0.14;
      } else if (this.nunchakuPhase === 'EXTENDING') {
        this.nunchakuPhase = 'ACTIVE';
        const baseActiveDuration = 4.6 + (player.orbitalBladesCount - 1) * 0.45;
        this.nunchakuStateTimer = baseActiveDuration * Math.max(0.4, player.durationMultiplier);
        this.nunchakuExtensionRatio = 1.0;
      } else if (this.nunchakuPhase === 'ACTIVE') {
        this.nunchakuPhase = 'RETRACTING';
        this.nunchakuStateTimer = this.nunchakuRetractDurationSec;
        this.nunchakuExtensionRatio = 1.0;
      } else {
        this.nunchakuPhase = 'RECHARGING';
        this.nunchakuExtensionRatio = 0;
        const baseCooldownSec = Math.max(1.2, 2.0 - (player.orbitalBladesCount - 1) * 0.12);
        this.nunchakuStateTimer = calculateEffectiveCooldown(
          baseCooldownSec,
          player.attackSpeedMultiplier ?? 1.0,
        );
      }
    }

    if (this.nunchakuPhase === 'RECHARGING') {
      this.nunchakuExtensionRatio = 0;
      for (let i = 0; i < this.orbitalBlades.length; i++) {
        const blade = this.orbitalBlades[i];
        if (blade && blade.active) {
          blade.active = false;
          blade.extensionRatio = 0;
          blade.phase = 'RECHARGING';
          blade.sprite.setActive(false).setVisible(false);
          blade.shadow.setActive(false).setVisible(false);
        }
      }
      return;
    }

    if (this.nunchakuPhase === 'EXTENDING') {
      const progress =
        1 - Math.max(0, this.nunchakuStateTimer) / Math.max(0.05, this.nunchakuExtendDurationSec);
      const easeOut = 1 - Math.pow(1 - progress, 3);
      this.nunchakuExtensionRatio = 0.14 + 0.86 * easeOut;
    } else if (this.nunchakuPhase === 'RETRACTING') {
      const progress =
        1 - Math.max(0, this.nunchakuStateTimer) / Math.max(0.05, this.nunchakuRetractDurationSec);
      const easeIn = Math.pow(progress, 2.2);
      this.nunchakuExtensionRatio = Math.max(0.12, 1 - 0.88 * easeIn);
    } else {
      this.nunchakuExtensionRatio = 1.0;
    }

    // A Velocidade de Projétil escala diretamente a velocidade que os Nunchakus giram
    const projSpeedMult = Math.max(0.4, player.projectileSpeedMultiplier ?? 1.0);
    const baseAngularSpeed = 3.2 * projSpeedMult;
    this.nunchakuAngularSpeedRad = baseAngularSpeed;
    const phaseWhipMultiplier = this.nunchakuPhase === 'EXTENDING' ? 1.18 : 1.0;
    const angularSpeed = baseAngularSpeed * phaseWhipMultiplier;
    this.orbitPhaseRad = (this.orbitPhaseRad + angularSpeed * dt) % (Math.PI * 2);

    const maxOrbitRadiusX = Math.round(
      ORBITAL_BLADES_WEAPON.targetRange * Math.max(0.5, player.areaMultiplier),
    );
    const orbitRadiusX = maxOrbitRadiusX * this.nunchakuExtensionRatio;
    const orbitRadiusY = orbitRadiusX * PERSPECTIVE.GROUND_Y_RATIO;
    const stepAngle = (Math.PI * 2) / count;

    for (let i = 0; i < this.orbitalBlades.length; i++) {
      const blade = this.orbitalBlades[i];
      if (!blade) continue;

      if (i < count) {
        if (!blade.active) {
          blade.active = true;
          blade.sprite.setActive(true).setVisible(false);
          blade.shadow.setActive(false).setVisible(false);
        }

        const angle = this.orbitPhaseRad + i * stepAngle;
        const pos = computeEllipticalOrbitPoint(
          player.x,
          player.y,
          orbitRadiusX,
          orbitRadiusY,
          angle,
        );

        blade.x = pos.x;
        blade.y = pos.y;
        blade.extensionRatio = this.nunchakuExtensionRatio;
        blade.phase = this.nunchakuPhase;
        blade.shadow.setPosition(pos.x, pos.y);
        blade.sprite.setPosition(pos.x, pos.y - SIMULATION_CONFIG.ORBITAL_Z_HEIGHT);
        blade.sprite.setRotation(angle * 2);
        // Y-Sorting: quando a lâmina está ao sul do jogador (pos.y > player.y), passa na frente dele!
        blade.sprite.setDepth(calculateWorldDepth(pos.y, 2));
      } else if (blade.active) {
        blade.active = false;
        blade.extensionRatio = 0;
        blade.phase = 'RECHARGING';
        blade.sprite.setActive(false).setVisible(false);
        blade.shadow.setActive(false).setVisible(false);
      }
    }
  }

  private updateAstralNova(
    dt: number,
    player: Player,
    onTriggerNovaPulse?: (centerX: number, centerY: number, radiusX: number, damage: number) => void,
  ): void {
    if (this.novaVisualTimer > 0) {
      this.novaVisualTimer = Math.max(0, this.novaVisualTimer - dt);
      // Mantém a posição visual e de pulso grudada na posição do jogador enquanto estiver ativo
      this.novaCenterX = player.x;
      this.novaCenterY = player.y;
    }
    this.novaGraphics.clear();

    if (player.astralNovaRank <= 0) {
      return;
    }

    this.novaCooldownTimer -= dt;
    if (this.novaCooldownTimer <= 0) {
      const baseNovaCooldown = Math.max(
        1.5,
        ASTRAL_NOVA_WEAPON.baseCooldownSec - (player.astralNovaRank - 1) * 0.28,
      );
      this.novaCooldownTimer = calculateEffectiveCooldown(
        baseNovaCooldown,
        player.attackSpeedMultiplier,
      );

      this.novaCenterX = player.x;
      this.novaCenterY = player.y;
      this.novaVisualMaxRadiusX = Math.round(
        (ASTRAL_NOVA_WEAPON.projectileRadius + (player.astralNovaRank - 1) * 14) *
          Math.max(0.5, player.areaMultiplier),
      );
      this.novaVisualDuration =
        ASTRAL_NOVA_WEAPON.projectileLifetimeSec * Math.max(0.5, player.durationMultiplier);
      this.novaVisualTimer = this.novaVisualDuration;

      const baseNovaDamage =
        ASTRAL_NOVA_WEAPON.baseDamage + (player.astralNovaRank - 1) * 6;
      const effectiveDamage = calculateEffectiveDamage(baseNovaDamage, player.damageMultiplier);

      this.audioSystem.play('nova_pulse');
      onTriggerNovaPulse?.(
        this.novaCenterX,
        this.novaCenterY,
        this.novaVisualMaxRadiusX,
        effectiveDamage,
      );
    }
  }

  private updateFragGrenades(
    dt: number,
    player: Player,
    onTriggerGrenadeExplosion?: (
      centerX: number,
      centerY: number,
      radiusX: number,
      damage: number,
    ) => void,
  ): void {
    // 1. Atualiza granadas em voo, armadas no chão (expandindo área vermelha) ou detonando
    for (let i = 0; i < this.grenades.length; i++) {
      const g = this.grenades[i];
      if (!g || !g.active) continue;

      g.phaseTimer += dt;

      if (g.phase === 'AIRBORNE') {
        const t = Math.min(1, g.phaseTimer / Math.max(0.05, g.flightDurationSec));
        g.x = g.startX + (g.targetX - g.startX) * t;
        g.y = g.startY + (g.targetY - g.startY) * t;
        // Arco parabólico 3D cadenciado
        g.elevationY = 14 * (1 - t) + 3.5 * t + 4 * 42 * t * (1 - t);
        g.rotationRad += 11.0 * dt;
        g.zoneProgress = 0;

        if (t >= 1) {
          g.phase = 'GROUND_ARMED';
          g.phaseTimer = 0;
          g.x = g.targetX;
          g.y = g.targetY;
          g.elevationY = 3.5;
          g.zoneProgress = 0.08;
        }
      } else if (g.phase === 'GROUND_ARMED') {
        const p = Math.min(1, g.phaseTimer / Math.max(0.05, g.fuseDurationSec));
        // Expande da área inicial (0.08) até o tamanho final (1.0) do perímetro antes de explodir
        g.zoneProgress = 0.08 + 0.92 * p;

        if (p >= 1) {
          g.phase = 'DETONATING';
          g.phaseTimer = 0;
          g.zoneProgress = 1.0;
          this.audioSystem.play('grenade_explode');
          onTriggerGrenadeExplosion?.(g.targetX, g.targetY, g.explosionRadiusX, g.damage);
        }
      } else if (g.phase === 'DETONATING') {
        if (g.phaseTimer >= g.detonationDurationSec) {
          g.active = false;
          g.phase = 'INACTIVE';
          g.zoneProgress = 0;
        }
      }
    }

    if (player.fragGrenadeRank <= 0) {
      return;
    }

    // 2. Verifica recarga para lançar nova granada na maior concentração de inimigos próximos
    this.grenadeCooldownTimer -= dt;
    if (this.grenadeCooldownTimer > 0) {
      return;
    }

    const areaScale = Math.max(0.5, player.areaMultiplier);
    const effectiveTargetRange = Math.round(
      (FRAG_GRENADE_WEAPON.targetRange + (player.fragGrenadeRank - 1) * 18) * areaScale,
    );
    const explosionRadiusX = Math.round(
      (FRAG_GRENADE_WEAPON.projectileRadius + (player.fragGrenadeRank - 1) * 12) * areaScale,
    );

    this.spatialGrid.queryRadius(
      player.x,
      player.y,
      effectiveTargetRange + explosionRadiusX,
      this.targetScratch,
    );

    const cluster = findDensestEnemyClusterTarget(
      player.x,
      player.y,
      this.targetScratch,
      effectiveTargetRange,
      explosionRadiusX,
    );

    if (!cluster) {
      this.grenadeCooldownTimer = 0.06;
      return;
    }

    let freeSlot: ActiveGrenadeVisual | null = null;
    for (let i = 0; i < this.grenades.length; i++) {
      const candidate = this.grenades[i];
      if (candidate && !candidate.active) {
        freeSlot = candidate;
        break;
      }
    }

    if (!freeSlot) {
      this.grenadeCooldownTimer = 0.1;
      return;
    }

    const baseGrenadeCooldown = Math.max(
      3.1,
      FRAG_GRENADE_WEAPON.baseCooldownSec - (player.fragGrenadeRank - 1) * 0.35,
    );
    this.grenadeCooldownTimer = calculateEffectiveCooldown(
      baseGrenadeCooldown,
      player.attackSpeedMultiplier,
    );

    const baseGrenadeDamage =
      FRAG_GRENADE_WEAPON.baseDamage + (player.fragGrenadeRank - 1) * 18;
    const effectiveDamage = calculateEffectiveDamage(baseGrenadeDamage, player.damageMultiplier);

    const throwDist = Math.hypot(cluster.x - player.x, cluster.y - player.y);
    const effectiveThrowSpeed =
      FRAG_GRENADE_WEAPON.projectileSpeed * Math.max(0.2, player.projectileSpeedMultiplier ?? 1.0);
    const flightDurationSec = Math.max(
      0.12,
      Math.min(0.42, throwDist / Math.max(90, effectiveThrowSpeed)),
    );

    freeSlot.active = true;
    freeSlot.phase = 'AIRBORNE';
    freeSlot.startX = player.x;
    freeSlot.startY = player.y;
    freeSlot.targetX = cluster.x;
    freeSlot.targetY = cluster.y;
    freeSlot.x = player.x;
    freeSlot.y = player.y;
    freeSlot.elevationY = 14;
    freeSlot.rotationRad = 0;
    freeSlot.phaseTimer = 0;
    freeSlot.flightDurationSec = flightDurationSec;
    freeSlot.fuseDurationSec = FRAG_GRENADE_WEAPON.projectileLifetimeSec;
    freeSlot.detonationDurationSec = 0.14;
    freeSlot.explosionRadiusX = explosionRadiusX;
    freeSlot.damage = effectiveDamage;
    freeSlot.zoneProgress = 0;

    this.audioSystem.play('grenade_throw');
  }

  private updateCombatDrone(dt: number, player: Player): void {
    if (player.combatDroneRank <= 0) {
      this.droneActive = false;
      this.dronePhase = 'RECHARGING';
      return;
    }

    this.droneStateTimer -= dt;

    if (this.droneStateTimer <= 0) {
      if (this.dronePhase === 'RECHARGING') {
        // Inicia descida vindo do céu
        this.dronePhase = 'DESCENDING';
        this.droneActive = true;
        this.droneHasTargetLock = false;
        this.droneStateTimer = this.droneTransitionDurationSec;
        this.droneX = player.x + Math.cos(this.droneOrbitAngleRad) * 26;
        this.droneY = player.y + Math.sin(this.droneOrbitAngleRad) * 16 - 8;
        this.droneElevationY = this.droneSkyElevationY;
      } else if (this.dronePhase === 'DESCENDING') {
        // Chegou na altura de voo: inicia fase ativa de combate
        this.dronePhase = 'ACTIVE';
        this.droneActive = true;
        const baseActiveDuration = 8.8 + (player.combatDroneRank - 1) * 0.6;
        this.droneStateTimer = baseActiveDuration * Math.max(0.5, player.durationMultiplier);
        this.droneShootTimer = 0.05;
      } else if (this.dronePhase === 'ACTIVE') {
        // Tempo ativo esgotado: sobe de volta para o céu antes de recarregar
        this.dronePhase = 'ASCENDING';
        this.droneActive = true;
        this.droneStateTimer = this.droneTransitionDurationSec;
      } else {
        // Concluiu subida para o céu: fica invisível em recarga
        this.dronePhase = 'RECHARGING';
        this.droneActive = false;
        const baseRecharge = Math.max(3.5, 9.2 - (player.combatDroneRank - 1) * 0.7);
        this.droneStateTimer = calculateEffectiveCooldown(
          baseRecharge,
          player.attackSpeedMultiplier,
        );
      }
    }

    if (!this.droneActive) {
      return;
    }

    // 1. Dinâmica de voo 3D sobrevoando o jogador (mantém física e órbita originais)
    this.droneRotorAngleRad += dt * 30.0;
    this.droneOrbitAngleRad += dt * 1.6;

    const targetX = player.x + Math.cos(this.droneOrbitAngleRad) * 26;
    const targetY = player.y + Math.sin(this.droneOrbitAngleRad) * 16 - 8;
    const lerpSpeed = Math.min(1.0, dt * 5.5);
    this.droneX += (targetX - this.droneX) * lerpSpeed;
    this.droneY += (targetY - this.droneY) * lerpSpeed;

    const cruiseElevationY = 38 + Math.sin(this.droneOrbitAngleRad * 2.2) * 2.6;

    if (this.dronePhase === 'DESCENDING') {
      const progress =
        1 - Math.max(0, this.droneStateTimer) / Math.max(0.05, this.droneTransitionDurationSec);
      const easeOut = 1 - Math.pow(1 - progress, 3);
      this.droneElevationY =
        this.droneSkyElevationY + (cruiseElevationY - this.droneSkyElevationY) * easeOut;
      return;
    }

    if (this.dronePhase === 'ASCENDING') {
      const progress =
        1 - Math.max(0, this.droneStateTimer) / Math.max(0.05, this.droneTransitionDurationSec);
      const easeIn = progress * progress * progress;
      this.droneElevationY =
        cruiseElevationY + (this.droneSkyElevationY - cruiseElevationY) * easeIn;
      return;
    }

    this.droneElevationY = cruiseElevationY;

    // 2. Localiza o inimigo mais próximo a partir da posição do Drone
    const nearestEnemy = this.spatialGrid.findNearest(
      this.droneX,
      this.droneY,
      COMBAT_DRONE_WEAPON.targetRange,
      this.targetScratch,
    );

    if (nearestEnemy) {
      const desiredAngle = Math.atan2(
        nearestEnemy.y - this.droneY,
        nearestEnemy.x - this.droneX,
      );

      if (!this.droneHasTargetLock) {
        this.droneAimAngleRad = desiredAngle;
        this.droneHasTargetLock = true;
      } else {
        // Transição angular fluida em direção ao novo alvo (menor arco)
        let diff = (desiredAngle - this.droneAimAngleRad) % (Math.PI * 2);
        if (diff < -Math.PI) diff += Math.PI * 2;
        if (diff > Math.PI) diff -= Math.PI * 2;

        const turnFactor = 1 - Math.exp(-dt * 6.5);
        this.droneAimAngleRad += diff * turnFactor;
      }
    }

    // 3. Cadência de tiro muito rápida (muitos disparos, baixo dano)
    this.droneShootTimer -= dt;
    if (this.droneShootTimer <= 0) {
      const baseShootInterval = COMBAT_DRONE_WEAPON.baseCooldownSec;
      this.droneShootTimer = Math.max(
        0.07,
        calculateEffectiveCooldown(baseShootInterval, player.attackSpeedMultiplier),
      );

      if (nearestEnemy) {
        const spread = (Math.random() - 0.5) * COMBAT_DRONE_WEAPON.spreadAngleRad * 2;
        const fireAngle = this.droneAimAngleRad + spread;
        const dirX = Math.cos(fireAngle);
        const dirY = Math.sin(fireAngle);

        const baseDamage =
          COMBAT_DRONE_WEAPON.baseDamage + (player.combatDroneRank - 1) * 1.5;
        const effectiveDamage = calculateEffectiveDamage(baseDamage, player.damageMultiplier);

        const muzzleOffset = 12.0;
        const spawnX = this.droneX + dirX * muzzleOffset;
        const spawnY = this.droneY + dirY * muzzleOffset;
        const effectiveDroneSpeed =
          COMBAT_DRONE_WEAPON.projectileSpeed * Math.max(0.2, player.projectileSpeedMultiplier ?? 1.0);
        const droneMaxRange =
          COMBAT_DRONE_WEAPON.maxRange ??
          COMBAT_DRONE_WEAPON.projectileSpeed * COMBAT_DRONE_WEAPON.projectileLifetimeSec;
        const effectiveDroneLifetime = droneMaxRange / Math.max(1, effectiveDroneSpeed);

        this.projectilePool.spawn({
          x: spawnX,
          y: spawnY,
          dirX,
          dirY,
          speed: effectiveDroneSpeed,
          radius: COMBAT_DRONE_WEAPON.projectileRadius,
          damage: effectiveDamage,
          knockbackForce: COMBAT_DRONE_WEAPON.knockbackForce,
          lifetimeSec: effectiveDroneLifetime,
          textureKey: COMBAT_DRONE_WEAPON.textureKey,
          sourceWeaponId: 'upgrade_combat_drone',
        });

        this.audioSystem.play('drone_shoot');
      }
    }
  }
}
