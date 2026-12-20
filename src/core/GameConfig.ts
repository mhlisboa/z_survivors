import Phaser from 'phaser';
import { BootScene } from '../scenes/BootScene';
import { GameScene } from '../scenes/GameScene';
import { HubScene } from '../scenes/HubScene';
import { UIScene } from '../scenes/UIScene';

/**
 * Configuração principal do Phaser 3 atuando em conjunto com o World3DRenderer (Three.js HD-2D).
 * - transparent: true permite que o canvas 3D (Three.js) logo abaixo renderize o cenário 3D
 *   e os sprites 2D Billboard, enquanto o Phaser gerencia o loop, input e HUD nítido sobreposto.
 */
export const gameConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: '100%',
  height: '100%',
  transparent: true,
  pixelArt: false,
  roundPixels: true,
  antialias: true,
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.NO_CENTER,
    width: '100%',
    height: '100%',
  },
  scene: [BootScene, HubScene, GameScene, UIScene],
};
