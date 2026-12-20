import Phaser from 'phaser';
import type { Vector2D } from '../core/Types';
import { normalizeVector } from '../utils/MathUtils';

interface MovementKeys {
  W: Phaser.Input.Keyboard.Key;
  A: Phaser.Input.Keyboard.Key;
  S: Phaser.Input.Keyboard.Key;
  D: Phaser.Input.Keyboard.Key;
  UP: Phaser.Input.Keyboard.Key;
  LEFT: Phaser.Input.Keyboard.Key;
  DOWN: Phaser.Input.Keyboard.Key;
  RIGHT: Phaser.Input.Keyboard.Key;
}

export interface InputCallbacks {
  readonly onToggleDebugFootprints?: () => void;
  readonly onTriggerStressSpawn?: () => void;
  readonly onToggleAudioMute?: () => void;
  readonly onTogglePause?: () => void;
  readonly onInventoryHoldChange?: (isHeld: boolean) => void;
}

/**
 * Sistema de leitura de entrada do jogador (WASD + Setas Direcionais).
 * Sempre retorna um vetor normalizado (\|v\| <= 1) para garantir velocidade uniforme em todas as direções.
 */
export class InputSystem {
  private readonly keys: MovementKeys | null = null;

  public constructor(scene: Phaser.Scene, callbacks?: InputCallbacks) {
    const keyboard = scene.input.keyboard;
    if (!keyboard) {
      return;
    }

    // Impede que a tecla TAB retire o foco do jogo ou trave a leitura de teclado
    if (typeof window !== 'undefined') {
      const onWindowKey = (e: KeyboardEvent): void => {
        if (e.key === 'Tab') {
          e.preventDefault();
        }
      };
      const onWindowBlur = (): void => {
        callbacks?.onInventoryHoldChange?.(false);
      };
      window.addEventListener('keydown', onWindowKey);
      window.addEventListener('keyup', onWindowKey);
      window.addEventListener('blur', onWindowBlur);

      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        window.removeEventListener('keydown', onWindowKey);
        window.removeEventListener('keyup', onWindowKey);
        window.removeEventListener('blur', onWindowBlur);
      });
    }

    this.keys = keyboard.addKeys({
      W: Phaser.Input.Keyboard.KeyCodes.W,
      A: Phaser.Input.Keyboard.KeyCodes.A,
      S: Phaser.Input.Keyboard.KeyCodes.S,
      D: Phaser.Input.Keyboard.KeyCodes.D,
      UP: Phaser.Input.Keyboard.KeyCodes.UP,
      LEFT: Phaser.Input.Keyboard.KeyCodes.LEFT,
      DOWN: Phaser.Input.Keyboard.KeyCodes.DOWN,
      RIGHT: Phaser.Input.Keyboard.KeyCodes.RIGHT,
    }) as MovementKeys;

    if (callbacks?.onToggleDebugFootprints) {
      const fKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F);
      const onFDown = (): void => {
        callbacks.onToggleDebugFootprints?.();
      };
      fKey.on('down', onFDown);

      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        fKey.off('down', onFDown);
      });
    }

    if (callbacks?.onTriggerStressSpawn) {
      const gKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.G);
      const onGDown = (): void => {
        callbacks.onTriggerStressSpawn?.();
      };
      gKey.on('down', onGDown);

      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        gKey.off('down', onGDown);
      });
    }

    if (callbacks?.onToggleAudioMute) {
      const mKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.M);
      const onMDown = (): void => {
        callbacks.onToggleAudioMute?.();
      };
      mKey.on('down', onMDown);

      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        mKey.off('down', onMDown);
      });
    }

    if (callbacks?.onTogglePause) {
      const escKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
      const pKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.P);

      const onPausePressed = (): void => {
        callbacks.onTogglePause?.();
      };

      escKey.on('down', onPausePressed);
      pKey.on('down', onPausePressed);

      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        escKey.off('down', onPausePressed);
        pKey.off('down', onPausePressed);
      });
    }

    if (callbacks?.onInventoryHoldChange) {
      const tabKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TAB);
      const onTabDown = (): void => {
        callbacks.onInventoryHoldChange?.(true);
      };
      const onTabUp = (): void => {
        callbacks.onInventoryHoldChange?.(false);
      };
      tabKey.on('down', onTabDown);
      tabKey.on('up', onTabUp);

      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        tabKey.off('down', onTabDown);
        tabKey.off('up', onTabUp);
      });
    }
  }

  public getMovementVector(): Vector2D {
    if (!this.keys) {
      return { x: 0, y: 0 };
    }

    let vx = 0;
    let vy = 0;

    if (this.keys.A.isDown || this.keys.LEFT.isDown) {
      vx -= 1;
    }
    if (this.keys.D.isDown || this.keys.RIGHT.isDown) {
      vx += 1;
    }
    if (this.keys.W.isDown || this.keys.UP.isDown) {
      vy -= 1;
    }
    if (this.keys.S.isDown || this.keys.DOWN.isDown) {
      vy += 1;
    }

    return normalizeVector(vx, vy);
  }
}
