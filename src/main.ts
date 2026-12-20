import Phaser from 'phaser';
import { gameConfig } from './core/GameConfig';

/**
 * Ponto de entrada da aplicação Browser Survivors.
 */
export function startGame(): Phaser.Game {
  return new Phaser.Game(gameConfig);
}

startGame();
