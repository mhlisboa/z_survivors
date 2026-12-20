import { SIMULATION_CONFIG } from '../core/Constants';
import type { UpgradeId } from '../core/Types';
import type { Player } from '../entities/Player';
import type { RewardPouch } from '../entities/RewardPouch';
import type { XpGem } from '../entities/XpGem';
import type { RewardPouchPool } from '../pools/RewardPouchPool';
import type { XpGemPool } from '../pools/XpGemPool';

/**
 * Calcula a quantidade de XP necessária para avançar do `level` atual para `level + 1`.
 * Curva suave nos primeiros níveis para feedback rápido e progressiva nos níveis seguintes.
 */
export function calculateXpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.round(8 + (safeLevel - 1) * 7 + Math.pow(safeLevel - 1, 1.35) * 3);
}

/**
 * Sistema de Experiência, Saquinhos de Recompensa e Progressão de Nível:
 * - Gerencia a atração magnética e coleta das gemas de XP ativas e saquinhos/itens de recompensa.
 * - Controla o XP atual, nível do jogador, fila de Level Ups e fila de recompensas de Elite
 *   (que concedem um upgrade SEM aumentar o nível do jogador).
 * - Respeita a capacidade do inventário: itens recusados por falta de espaço permanecem ativos no cenário.
 */
export class ProgressionSystem {
  private readonly gemPool: XpGemPool;
  private readonly pouchPool?: RewardPouchPool;
  private readonly toCollectGems: XpGem[] = [];
  private readonly toCollectPouches: RewardPouch[] = [];
  private readonly pendingSpecificUpgrades: UpgradeId[] = [];

  private level = 1;
  private currentXp = 0;
  private requiredXp = calculateXpRequiredForLevel(1);
  private pendingLevelUps = 0;
  private pendingFreeUpgrades = 0;
  private xpFractionAccumulator = 0;

  public constructor(gemPool: XpGemPool, pouchPool?: RewardPouchPool) {
    this.gemPool = gemPool;
    this.pouchPool = pouchPool;
  }

  public spawnGem(x: number, y: number, xpValue: number): void {
    this.gemPool.spawnOrMerge(x, y, xpValue);
  }

  public spawnRewardPouch(x: number, y: number, upgradeId?: UpgradeId): RewardPouch | null {
    return this.pouchPool?.spawn(x, y, upgradeId) ?? null;
  }

  /**
   * Atualiza atração magnética das gemas dentro do `magnetRadius` do jogador e coleta
   * gemas e saquinhos de recompensa que tocam seus pés, respeitando a capacidade do inventário.
   */
  public update(
    dt: number,
    player: Player,
    onGemCollected?: () => void,
    onPouchCollected?: () => void,
    canCollectPouch?: (pouch: RewardPouch) => boolean,
    onPouchRefused?: (pouch: RewardPouch) => void,
  ): void {
    const activeGems = this.gemPool.getActiveGems();
    this.toCollectGems.length = 0;

    const magnetRadiusSq = player.magnetRadius * player.magnetRadius;
    const collectRadiusSq =
      (player.footprintRadiusX + SIMULATION_CONFIG.XPGEM_COLLECT_RADIUS) *
      (player.footprintRadiusX + SIMULATION_CONFIG.XPGEM_COLLECT_RADIUS);

    for (let i = 0; i < activeGems.length; i++) {
      const gem = activeGems[i];
      if (!gem || !gem.active) continue;

      const dx = player.x - gem.x;
      const dy = player.y - gem.y;
      const distSq = dx * dx + dy * dy;

      if (distSq <= collectRadiusSq) {
        this.toCollectGems.push(gem);
        continue;
      }

      if (!gem.magnetized && distSq <= magnetRadiusSq) {
        gem.magnetized = true;
      }

      if (gem.magnetized) {
        gem.pullSpeed += SIMULATION_CONFIG.XPGEM_MAGNET_ACCEL * dt;
        const dist = Math.sqrt(distSq);
        const step = gem.pullSpeed * dt;

        if (step >= dist) {
          this.toCollectGems.push(gem);
        } else {
          gem.x += (dx / dist) * step;
          gem.y += (dy / dist) * step;
          gem.syncVisualPosition();
        }
      }
    }

    const xpScale =
      (player.experienceMultiplier ?? 1) *
      (player.difficultyMultiplier ?? 1) *
      (1 + ((player.luckMultiplier ?? 1) - 1) * 0.25);

    for (let i = 0; i < this.toCollectGems.length; i++) {
      const gem = this.toCollectGems[i];
      if (gem && gem.active) {
        const totalExactXp = gem.xpValue * xpScale + this.xpFractionAccumulator;
        const effectiveXp = Math.max(1, Math.floor(totalExactXp + 1e-6));
        this.xpFractionAccumulator = Math.max(0, totalExactXp - effectiveXp);
        this.addXp(effectiveXp);
        this.gemPool.release(gem);
        onGemCollected?.();
      }
    }
    this.toCollectGems.length = 0;

    // Coleta dos Saquinhos de Recompensa / Itens de Elite:
    // NÃO são atraídos pelo alcance magnético (magnetRadius) — o jogador deve passar diretamente sobre eles.
    // Se a capacidade da categoria estiver lotada, a coleta é recusada e o item permanece ativo no cenário.
    if (this.pouchPool) {
      const activePouches = this.pouchPool.getActivePouches();
      this.toCollectPouches.length = 0;

      const pouchDirectTouchRadius =
        player.footprintRadiusX + SIMULATION_CONFIG.REWARD_POUCH_COLLECT_RADIUS;
      const pouchDirectTouchRadiusSq = pouchDirectTouchRadius * pouchDirectTouchRadius;

      for (let i = 0; i < activePouches.length; i++) {
        const pouch = activePouches[i];
        if (!pouch || !pouch.active) continue;

        const dx = player.x - pouch.x;
        const dy = player.y - pouch.y;
        const distSq = dx * dx + dy * dy;

        if (distSq <= pouchDirectTouchRadiusSq) {
          const allowed = canCollectPouch ? canCollectPouch(pouch) : true;
          if (allowed) {
            this.toCollectPouches.push(pouch);
          } else {
            onPouchRefused?.(pouch);
          }
        }
      }

      for (let i = 0; i < this.toCollectPouches.length; i++) {
        const pouch = this.toCollectPouches[i];
        if (pouch && pouch.active) {
          const allowedNow = canCollectPouch ? canCollectPouch(pouch) : true;
          if (!allowedNow) {
            onPouchRefused?.(pouch);
            continue;
          }

          if (pouch.upgradeId) {
            this.pendingSpecificUpgrades.push(pouch.upgradeId);
          } else {
            this.grantFreeRewardUpgrade();
          }
          this.pouchPool.release(pouch);
          onPouchCollected?.();
        }
      }
      this.toCollectPouches.length = 0;
    }
  }

  public addXp(amount: number): void {
    if (amount <= 0) {
      return;
    }

    this.currentXp += amount;
    while (this.currentXp >= this.requiredXp) {
      this.currentXp -= this.requiredXp;
      this.level++;
      this.requiredXp = calculateXpRequiredForLevel(this.level);
      this.pendingLevelUps++;
    }
  }

  /**
   * Concede um upgrade gratuito (proveniente de Saquinho de Recompensa) SEM alterar o nível ou XP do jogador.
   */
  public grantFreeRewardUpgrade(): void {
    this.pendingFreeUpgrades++;
  }

  public hasPendingSpecificUpgrade(): boolean {
    return this.pendingSpecificUpgrades.length > 0;
  }

  public consumePendingSpecificUpgrade(): UpgradeId | undefined {
    return this.pendingSpecificUpgrades.shift();
  }

  public hasPendingFreeUpgrade(): boolean {
    return this.pendingFreeUpgrades > 0;
  }

  public consumePendingFreeUpgrade(): boolean {
    if (this.pendingFreeUpgrades <= 0) {
      return false;
    }
    this.pendingFreeUpgrades--;
    return true;
  }

  public hasPendingLevelUp(): boolean {
    return this.pendingLevelUps > 0;
  }

  public consumePendingLevelUp(): boolean {
    if (this.pendingLevelUps <= 0) {
      return false;
    }
    this.pendingLevelUps--;
    return true;
  }

  public getLevel(): number {
    return this.level;
  }

  public getCurrentXp(): number {
    return this.currentXp;
  }

  public getRequiredXp(): number {
    return this.requiredXp;
  }
}
