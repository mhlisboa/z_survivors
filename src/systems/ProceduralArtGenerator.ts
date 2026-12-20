import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../core/Constants';
import { PLAYER_SPRITE_DATA } from '../data/player_sprites_base64';

/**
 * Gera texturas em Pixel Art com perspectiva Top-Down 3/4 (2.5D) diretamente na GPU/Canvas.
 * Isso garante nitidez absoluta (1:1 pixel) e permite validar imediatamente Y-Sorting,
 * sombras projetadas, faces superiores vs. faces frontais e footprints.
 */
export class ProceduralArtGenerator {
  public static generateAll(scene: Phaser.Scene): void {
    this.createFloorTileTexture(scene);
    this.createWallTileTexture(scene);
    this.createShadowTexture(scene);
    this.createPlayerTextures(scene);
    this.createEnemyTextures(scene);
    this.createProjectileTextures(scene);
    this.createXpGemTextures(scene);
    this.createRewardPouchTexture(scene);
    this.createNovaRingPixelTexture(scene);
    this.createGrenadeRingPixelTexture(scene);
    this.createPillarTexture(scene);
    this.createTreeTexture(scene);
    this.createCollegeGroundTextures(scene);
    this.createInventoryItemIcons(scene);
  }

  /**
   * Texturas do terreno do college: gramado, piso de blocos de pedra da praça e tijolos aparentes.
   */
  private static createCollegeGroundTextures(scene: Phaser.Scene): void {
    // 1. Gramado noturno 32x32 com tufos pixelados determinísticos
    const grass = this.createCanvas(scene, TEXTURE_KEYS.GRASS_TILE, 32, 32);
    if (grass) {
      grass.fillStyle = '#1f3a2a';
      grass.fillRect(0, 0, 32, 32);
      grass.fillStyle = '#25452f';
      grass.fillRect(0, 0, 16, 16);
      grass.fillRect(16, 16, 16, 16);
      const blades: ReadonlyArray<readonly [number, number, string]> = [
        [3, 4, '#2f5a3b'],
        [11, 9, '#183024'],
        [22, 5, '#2f5a3b'],
        [27, 13, '#183024'],
        [8, 21, '#2f5a3b'],
        [19, 24, '#183024'],
        [28, 28, '#2f5a3b'],
        [14, 29, '#2a5036'],
      ];
      for (const [bx, by, color] of blades) {
        grass.fillStyle = color;
        grass.fillRect(bx, by, 1, 2);
        grass.fillRect(bx + 2, by + 1, 1, 2);
      }
      this.refreshTexture(scene, TEXTURE_KEYS.GRASS_TILE);
    }

    // 2. Piso de blocos de pedra (paver) 32x32 em padrão de tijolos deslocados
    const paver = this.createCanvas(scene, TEXTURE_KEYS.PAVER_TILE, 32, 32);
    if (paver) {
      paver.fillStyle = '#3a3f4b';
      paver.fillRect(0, 0, 32, 32);
      const rows: ReadonlyArray<readonly [number, number, string]> = [
        [0, 0, '#7b8190'],
        [8, 8, '#6f7685'],
        [16, 0, '#777d8c'],
        [24, 8, '#6a7180'],
      ];
      for (const [by, offset, color] of rows) {
        for (let bx = -16 + offset; bx < 32; bx += 16) {
          paver.fillStyle = color;
          paver.fillRect(Math.max(0, bx + 1), by + 1, Math.min(14, 32 - Math.max(0, bx + 1)), 6);
          paver.fillStyle = '#9097a6';
          paver.fillRect(Math.max(0, bx + 1), by + 1, Math.min(14, 32 - Math.max(0, bx + 1)), 1);
        }
      }
      this.refreshTexture(scene, TEXTURE_KEYS.PAVER_TILE);
    }

    // 3. Tijolo aparente vermelho 32x32 (muros e fachada)
    const brick = this.createCanvas(scene, TEXTURE_KEYS.BRICK_WALL_TILE, 32, 32);
    if (brick) {
      brick.fillStyle = '#4a2a24';
      brick.fillRect(0, 0, 32, 32);
      for (let row = 0; row < 4; row++) {
        const by = row * 8;
        const offset = row % 2 === 0 ? 0 : 8;
        for (let bx = -16 + offset; bx < 32; bx += 16) {
          const x0 = Math.max(0, bx + 1);
          const w = Math.min(14, 32 - x0);
          if (w <= 0) continue;
          brick.fillStyle = row % 2 === 0 ? '#9c4a3c' : '#8b4033';
          brick.fillRect(x0, by + 1, w, 6);
          brick.fillStyle = '#b25b4a';
          brick.fillRect(x0, by + 1, w, 1);
        }
      }
      this.refreshTexture(scene, TEXTURE_KEYS.BRICK_WALL_TILE);
    }
  }

  private static createCanvas(
    scene: Phaser.Scene,
    key: string,
    width: number,
    height: number,
  ): CanvasRenderingContext2D | null {
    if (scene.textures.exists(key)) {
      scene.textures.remove(key);
    }
    const canvasTex = scene.textures.createCanvas(key, width, height);
    if (!canvasTex) {
      return null;
    }
    const ctx = canvasTex.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);
    return ctx;
  }

  private static refreshTexture(scene: Phaser.Scene, key: string): void {
    const tex = scene.textures.get(key);
    if (tex && tex instanceof Phaser.Textures.CanvasTexture) {
      tex.refresh();
    }
  }

  /**
   * Piso de pedra musgosa 32x32 com sutil profundidade nos rejuntes.
   */
  private static createFloorTileTexture(scene: Phaser.Scene): void {
    const ctx = this.createCanvas(scene, TEXTURE_KEYS.FLOOR_TILE, 32, 32);
    if (!ctx) return;

    // Base escura de ardósia/grama noturna
    ctx.fillStyle = '#232b38';
    ctx.fillRect(0, 0, 32, 32);

    // Ladrilhos internos com chanfro superior claro (luz vinda do norte/topo) e sombra inferior
    ctx.fillStyle = '#293242';
    ctx.fillRect(1, 1, 14, 14);
    ctx.fillRect(17, 1, 14, 14);
    ctx.fillRect(1, 17, 14, 14);
    ctx.fillRect(17, 17, 14, 14);

    // Borda iluminada no topo de cada laje (efeito 3/4 no solo)
    ctx.fillStyle = '#323d50';
    ctx.fillRect(1, 1, 14, 1);
    ctx.fillRect(17, 1, 14, 1);
    ctx.fillRect(1, 17, 14, 1);
    ctx.fillRect(17, 17, 14, 1);

    // Detalhes sutis de musgo/pedrinhas
    ctx.fillStyle = '#2e443b';
    ctx.fillRect(4, 12, 3, 2);
    ctx.fillRect(22, 26, 4, 2);

    ctx.fillStyle = '#1b222c';
    ctx.fillRect(0, 15, 32, 1);
    ctx.fillRect(0, 31, 32, 1);
    ctx.fillRect(15, 0, 1, 32);
    ctx.fillRect(31, 0, 1, 32);

    this.refreshTexture(scene, TEXTURE_KEYS.FLOOR_TILE);
  }

  /**
   * Muro perimetral em perspectiva 3/4 (topo visível + face frontal sombreada).
   */
  private static createWallTileTexture(scene: Phaser.Scene): void {
    const ctx = this.createCanvas(scene, TEXTURE_KEYS.WALL_TOP_TILE, 32, 32);
    if (!ctx) return;

    // Topo da muralha (0..18)
    ctx.fillStyle = '#475368';
    ctx.fillRect(0, 0, 32, 18);

    // Borda iluminada entre o topo e a face frontal
    ctx.fillStyle = '#62718c';
    ctx.fillRect(0, 16, 32, 2);

    // Face frontal vertical (18..32) - mais escura para evidenciar a inclinação 3/4
    ctx.fillStyle = '#2c3442';
    ctx.fillRect(0, 18, 32, 14);

    // Divisões de blocos de pedra
    ctx.fillStyle = '#1d222b';
    ctx.fillRect(15, 0, 2, 18);
    ctx.fillRect(7, 18, 2, 14);
    ctx.fillRect(23, 18, 2, 14);
    ctx.fillRect(0, 30, 32, 2);

    this.refreshTexture(scene, TEXTURE_KEYS.WALL_TOP_TILE);
  }

  /**
   * Sombra elíptica semitransparente projetada no plano do chão.
   */
  private static createShadowTexture(scene: Phaser.Scene): void {
    const ctx = this.createCanvas(scene, TEXTURE_KEYS.SHADOW_ELLIPSE, 32, 16);
    if (!ctx) return;

    // Elipse externa suave em pixel art
    ctx.fillStyle = 'rgba(8, 10, 15, 0.35)';
    this.fillPixelEllipse(ctx, 16, 8, 14, 6);

    // Núcleo da sombra mais denso diretamente sob os pés
    ctx.fillStyle = 'rgba(5, 7, 12, 0.55)';
    this.fillPixelEllipse(ctx, 16, 8, 10, 4);

    this.refreshTexture(scene, TEXTURE_KEYS.SHADOW_ELLIPSE);
  }

  /**
   * Sprites do Personagem Principal (32x32) baseados na arte enviada pelo usuário
   * (Policial tático/sobrevivente com fuzil, colete e distintivo) com animação de caminhada fluida.
   */
  private static createPlayerTextures(scene: Phaser.Scene): void {
    this.loadBase64ImageTexture(scene, TEXTURE_KEYS.PLAYER_IDLE, PLAYER_SPRITE_DATA.IDLE);
    this.loadBase64ImageTexture(scene, TEXTURE_KEYS.PLAYER_WALK_1, PLAYER_SPRITE_DATA.WALK_1);
    this.loadBase64ImageTexture(scene, TEXTURE_KEYS.PLAYER_WALK_2, PLAYER_SPRITE_DATA.WALK_2);
    this.loadBase64ImageTexture(scene, TEXTURE_KEYS.PLAYER_WALK_3, PLAYER_SPRITE_DATA.WALK_3);
    this.loadBase64ImageTexture(scene, TEXTURE_KEYS.PLAYER_WALK_4, PLAYER_SPRITE_DATA.WALK_4);
  }

  private static loadBase64ImageTexture(scene: Phaser.Scene, key: string, base64Uri: string): void {
    if (scene.textures.exists(key)) {
      scene.textures.remove(key);
    }
    const canvasTex = scene.textures.createCanvas(key, 32, 32);
    if (!canvasTex) return;

    const ctx = canvasTex.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 32, 32);

    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0);
      canvasTex.refresh();
    };
    img.src = base64Uri;
  }

  /**
   * Gera os tipos de inimigos em pixel art perspectiva 3/4:
   * 1. Zumbi Básico (Pele esverdeada em decomposição, roupas esfarrapadas, braços estendidos)
   * 2. Zumbi Gordo/Balofo (Silhueta obesa, abdômen avantajado, pele pálida/esverdeada doentia)
   * 3. Fantasma/Espectro (Silhueta etérea fantasmagórica translúcida, olhos ocos brilhantes, cauda vaporosa)
   * 4. Zumbi Armadurado Elite (Zumbi imponente com elmo de ferro, peitoral e ombreiras de placa de metal)
   */
  private static createEnemyTextures(scene: Phaser.Scene): void {
    this.drawZombieSwarmFrame(scene, TEXTURE_KEYS.ENEMY_SWARM_1, -1, 1);
    this.drawZombieSwarmFrame(scene, TEXTURE_KEYS.ENEMY_SWARM_2, 1, -1);
    this.drawFatZombieTankFrame(scene, TEXTURE_KEYS.ENEMY_TANK_1, -1, 1);
    this.drawFatZombieTankFrame(scene, TEXTURE_KEYS.ENEMY_TANK_2, 1, -1);
    this.drawGhostWraithFrame(scene, TEXTURE_KEYS.ENEMY_WRAITH_1, 0);
    this.drawGhostWraithFrame(scene, TEXTURE_KEYS.ENEMY_WRAITH_2, -2);
    this.drawArmoredZombieEliteFrame(scene, TEXTURE_KEYS.ENEMY_ELITE_1, -1, 1);
    this.drawArmoredZombieEliteFrame(scene, TEXTURE_KEYS.ENEMY_ELITE_2, 1, -1);
    this.drawMiniBossFrame(scene, TEXTURE_KEYS.ENEMY_MINIBOSS_1, -1, 1);
    this.drawMiniBossFrame(scene, TEXTURE_KEYS.ENEMY_MINIBOSS_2, 1, -1);
    this.drawFinalBossFrame(scene, TEXTURE_KEYS.ENEMY_FINALBOSS_1, -1, 1);
    this.drawFinalBossFrame(scene, TEXTURE_KEYS.ENEMY_FINALBOSS_2, 1, -1);
  }

  /**
   * 1. Zumbi Básico (20x26): Estilo cartunesco/divertido inspirado na referência.
   * Cabeça grande arredondada com mandíbula caída, olhos grandes expressivos (um maior arregalado e pupila torta),
   * dentes aparentes, camisa esfarrapada, braços estendidos e postura curvada com passinhos desengonçados.
   */
  private static drawZombieSwarmFrame(
    scene: Phaser.Scene,
    key: string,
    leftFootOffset: number,
    rightFootOffset: number,
  ): void {
    const width = 22;
    const height = 28;
    const ctx = this.createCanvas(scene, key, width, height);
    if (!ctx) return;

    const bob = leftFootOffset < 0 ? -1 : 0;
    const footL = Math.min(0, leftFootOffset);
    const footR = Math.min(0, rightFootOffset);

    // Paleta cartum:
    const cSkinDark = '#3d5a45';
    const cSkinMid = '#60805c';
    const cSkinLight = '#86a873';
    const cShirtDark = '#3d3846';
    const cShirtMid = '#585366';
    const cShirtLight = '#777288';
    const cPantsDark = '#2b303a';
    const cPantsMid = '#414856';
    const cEyeWhite = '#f4f1de';
    const cMouth = '#261414';
    const cTeeth = '#ede0d4';

    // Pés / Botas rasgadas (y = 23..27)
    ctx.fillStyle = cPantsDark;
    ctx.fillRect(6, 23 + footL, 3, 3);
    ctx.fillRect(13, 23 + footR, 3, 3);
    ctx.fillStyle = cSkinMid; // dedos saindo do sapato rasgado
    ctx.fillRect(5, 25 + footL, 2, 2);
    ctx.fillRect(15, 25 + footR, 2, 2);

    // Pernas (calças rasgadas)
    ctx.fillStyle = cPantsMid;
    ctx.fillRect(6, 18 + footL, 4, 6);
    ctx.fillRect(12, 18 + footR, 4, 6);
    ctx.fillStyle = cPantsDark;
    ctx.fillRect(7, 21 + footL, 2, 1);
    ctx.fillRect(13, 21 + footR, 2, 1);

    // Tronco / Camisa esfarrapada (y = 12..18)
    ctx.fillStyle = cShirtDark;
    ctx.fillRect(5, 13 + bob, 12, 6);
    ctx.fillStyle = cShirtMid;
    ctx.fillRect(6, 13 + bob, 10, 5);
    ctx.fillStyle = cShirtLight;
    ctx.fillRect(7, 13 + bob, 3, 3);
    // Barra rasgada da camisa
    ctx.fillStyle = cShirtDark;
    ctx.fillRect(5, 18 + bob, 2, 1);
    ctx.fillRect(9, 18 + bob, 2, 1);
    ctx.fillRect(14, 18 + bob, 2, 1);

    // Braços de zumbi estendidos para frente (com perspectiva e dedos desengonçados)
    // Braço esquerdo
    ctx.fillStyle = cShirtMid;
    ctx.fillRect(3, 13 + bob, 3, 3);
    ctx.fillStyle = cSkinMid;
    ctx.fillRect(1, 14 + bob, 3, 3);
    ctx.fillStyle = cSkinLight;
    ctx.fillRect(0, 14 + bob, 2, 2);

    // Braço direito
    ctx.fillStyle = cShirtMid;
    ctx.fillRect(16, 13 + bob, 3, 3);
    ctx.fillStyle = cSkinMid;
    ctx.fillRect(18, 14 + bob, 3, 3);
    ctx.fillStyle = cSkinLight;
    ctx.fillRect(19, 14 + bob, 2, 2);

    // Cabeça arredondada grande (estilo cartum / cabeçudo, y = 3..13)
    ctx.fillStyle = cSkinDark;
    ctx.fillRect(6, 3 + bob, 10, 10);
    ctx.fillRect(5, 4 + bob, 12, 8);
    ctx.fillRect(4, 5 + bob, 14, 6);

    ctx.fillStyle = cSkinMid;
    ctx.fillRect(6, 4 + bob, 10, 8);
    ctx.fillRect(5, 5 + bob, 12, 6);

    ctx.fillStyle = cSkinLight; // iluminação no topo da cabeça
    ctx.fillRect(7, 4 + bob, 7, 2);
    ctx.fillRect(6, 5 + bob, 3, 2);

    // Detalhe de cabelo desgrenhado ou cicatriz na cabeça
    ctx.fillStyle = '#283618';
    ctx.fillRect(8, 2 + bob, 2, 2);
    ctx.fillRect(12, 2 + bob, 3, 2);

    // Olhos cartum divertidos (um grande arregalado e outro menor torto)
    // Olho esquerdo (grande arregalado)
    ctx.fillStyle = cEyeWhite;
    ctx.fillRect(5, 6 + bob, 4, 4);
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(6, 7 + bob, 2, 2); // pupila

    // Olho direito (menor, meio torto/caído)
    ctx.fillStyle = cEyeWhite;
    ctx.fillRect(12, 7 + bob, 3, 3);
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(13, 8 + bob, 2, 2);

    // Boca aberta boba de zumbi com queixo caído
    ctx.fillStyle = cMouth;
    ctx.fillRect(7, 10 + bob, 7, 3);
    // Dentes salientes brancos/amarelados
    ctx.fillStyle = cTeeth;
    ctx.fillRect(8, 10 + bob, 2, 1);
    ctx.fillRect(12, 10 + bob, 1, 1);
    ctx.fillRect(10, 12 + bob, 2, 1);

    this.refreshTexture(scene, key);
  }

  /**
   * 2. Zumbi Gordo/Balofo (32x40): Tanque cartunesco com enorme barriga arredondada,
   * camisa apertada rasgando no umbigo, papada e expressão boba/faminta.
   */
  private static drawFatZombieTankFrame(
    scene: Phaser.Scene,
    key: string,
    leftFootOffset: number,
    rightFootOffset: number,
  ): void {
    const width = 34;
    const height = 40;
    const ctx = this.createCanvas(scene, key, width, height);
    if (!ctx) return;

    const bob = leftFootOffset < 0 ? -1 : 0;
    const footL = Math.min(0, leftFootOffset);
    const footR = Math.min(0, rightFootOffset);

    // Paleta cartum:
    const cSkinDark = '#435e47';
    const cSkinMid = '#658b62';
    const cSkinLight = '#8db587';
    const cBellyLight = '#a6c99f';
    const cShirtDark = '#5c4d3c';
    const cShirtMid = '#826e56';
    const cPantsDark = '#262930';
    const cPantsMid = '#3d424d';
    const cEyeWhite = '#f4f1de';
    const cMouth = '#261414';
    const cTeeth = '#ede0d4';

    // Pernas curtas e grossas com botinhas
    ctx.fillStyle = cPantsDark;
    ctx.fillRect(8, 32 + footL, 6, 7);
    ctx.fillRect(20, 32 + footR, 6, 7);
    ctx.fillStyle = cPantsMid;
    ctx.fillRect(9, 32 + footL, 4, 5);
    ctx.fillRect(21, 32 + footR, 4, 5);
    // Sapatos rasgados com dedos gordinhos verdes para fora
    ctx.fillStyle = cSkinMid;
    ctx.fillRect(7, 37 + footL, 3, 2);
    ctx.fillRect(23, 37 + footR, 3, 2);

    // Braços gorduchos caídos aos lados
    // Braço esquerdo
    ctx.fillStyle = cSkinDark;
    ctx.fillRect(2, 17 + bob, 5, 11);
    ctx.fillStyle = cSkinMid;
    ctx.fillRect(3, 18 + bob, 4, 9);
    ctx.fillStyle = cSkinLight;
    ctx.fillRect(3, 25 + bob, 4, 3); // mão gordinha

    // Braço direito
    ctx.fillStyle = cSkinDark;
    ctx.fillRect(27, 17 + bob, 5, 11);
    ctx.fillStyle = cSkinMid;
    ctx.fillRect(27, 18 + bob, 4, 9);
    ctx.fillStyle = cSkinLight;
    ctx.fillRect(27, 25 + bob, 4, 3); // mão gordinha

    // Enorme Barriga Redonda / Tronco Obeso (y = 14..32)
    // Contorno da barriga
    ctx.fillStyle = cSkinDark;
    this.fillPixelEllipse(ctx, 17, 24 + bob, 12, 10);
    // Preenchimento da pele da pança
    ctx.fillStyle = cSkinMid;
    this.fillPixelEllipse(ctx, 17, 24 + bob, 11, 9);
    // Centro brilhante/esticado da barriga
    ctx.fillStyle = cBellyLight;
    this.fillPixelEllipse(ctx, 17, 25 + bob, 8, 6);

    // Camiseta apertada encolhida no peito que não fecha na barriga
    ctx.fillStyle = cShirtDark;
    ctx.fillRect(7, 14 + bob, 20, 6);
    ctx.fillRect(6, 16 + bob, 22, 3);
    ctx.fillStyle = cShirtMid;
    ctx.fillRect(8, 15 + bob, 18, 4);

    // Umbigo profundo e cicatriz/remendo cômico na pança
    ctx.fillStyle = '#2d4231';
    ctx.fillRect(16, 27 + bob, 2, 2);
    ctx.fillStyle = '#6f1d1b'; // cicatriz
    ctx.fillRect(11, 22 + bob, 4, 1);
    ctx.fillRect(13, 21 + bob, 1, 3);

    // Cabeça gorda arredondada com papada dupla (y = 3..14)
    ctx.fillStyle = cSkinDark;
    this.fillPixelEllipse(ctx, 17, 9 + bob, 8, 6);
    ctx.fillStyle = cSkinMid;
    this.fillPixelEllipse(ctx, 17, 9 + bob, 7, 5);
    ctx.fillStyle = cSkinLight;
    ctx.fillRect(14, 5 + bob, 6, 2); // brilho no topo da careca

    // Tufos de cabelo espetados engraçados
    ctx.fillStyle = '#283618';
    ctx.fillRect(16, 2 + bob, 2, 2);
    ctx.fillRect(13, 3 + bob, 1, 2);
    ctx.fillRect(19, 3 + bob, 1, 2);

    // Olhos arregalados bobos com pupilas olhando para direções diferentes
    ctx.fillStyle = cEyeWhite;
    ctx.fillRect(11, 7 + bob, 4, 4);
    ctx.fillRect(18, 7 + bob, 4, 4);
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(12, 7 + bob, 2, 2); // vesgo
    ctx.fillRect(20, 9 + bob, 2, 2);

    // Boca aberta salivando / com dentes soltos
    ctx.fillStyle = cMouth;
    ctx.fillRect(13, 11 + bob, 8, 3);
    ctx.fillStyle = cTeeth;
    ctx.fillRect(14, 11 + bob, 2, 1);
    ctx.fillRect(18, 11 + bob, 2, 1);
    // Gota de baba verde/doentia caindo
    ctx.fillStyle = '#9ef01a';
    ctx.fillRect(19, 14 + bob, 1, 2);

    this.refreshTexture(scene, key);
  }

  /**
   * 3. Fantasma/Espectro (24x28): Fantasminha divertido estilo cartum,
   * corpo vaporoso ondulado, cauda ectoplásmica em onda, olhões vazios brilhantes e sorriso travesso.
   */
  private static drawGhostWraithFrame(
    scene: Phaser.Scene,
    key: string,
    hoverOffsetY: number,
  ): void {
    const width = 24;
    const height = 28;
    const ctx = this.createCanvas(scene, key, width, height);
    if (!ctx) return;

    // Paleta de fantasma:
    const cGlow = 'rgba(162, 210, 255, 0.25)';
    const cGhostOuter = '#0077b6';
    const cGhostMid = '#48cae4';
    const cGhostLight = '#ade8f4';
    const cGhostWhite = '#e0f7fa';
    const cEyes = '#03045e';

    // Brilho suave externo
    ctx.fillStyle = cGlow;
    this.fillPixelEllipse(ctx, 12, 12 + hoverOffsetY, 10, 11);

    // Cabeça arredondada grande e corpo vaporoso (y = 3..20)
    ctx.fillStyle = cGhostOuter;
    this.fillPixelEllipse(ctx, 12, 10 + hoverOffsetY, 8, 8);
    ctx.fillRect(5, 11 + hoverOffsetY, 14, 9);

    ctx.fillStyle = cGhostMid;
    this.fillPixelEllipse(ctx, 12, 10 + hoverOffsetY, 7, 7);
    ctx.fillRect(6, 11 + hoverOffsetY, 12, 8);

    ctx.fillStyle = cGhostLight;
    this.fillPixelEllipse(ctx, 11, 9 + hoverOffsetY, 5, 5);
    ctx.fillRect(7, 11 + hoverOffsetY, 9, 6);

    ctx.fillStyle = cGhostWhite; // luz superior
    ctx.fillRect(9, 4 + hoverOffsetY, 5, 3);

    // Bracinhos fantasmagóricos esvoaçantes fofos/assustadores
    ctx.fillStyle = cGhostMid;
    ctx.fillRect(3, 12 + hoverOffsetY, 3, 3);
    ctx.fillRect(2, 13 + hoverOffsetY, 2, 3);
    ctx.fillRect(18, 12 + hoverOffsetY, 3, 3);
    ctx.fillRect(20, 13 + hoverOffsetY, 2, 3);

    // Olhos ovais expressivos de fantasma
    ctx.fillStyle = cEyes;
    this.fillPixelEllipse(ctx, 9, 10 + hoverOffsetY, 2, 3);
    this.fillPixelEllipse(ctx, 15, 10 + hoverOffsetY, 2, 3);
    // Ponto de luz ciano no fundo do olhar
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(9, 9 + hoverOffsetY, 1, 1);
    ctx.fillRect(15, 9 + hoverOffsetY, 1, 1);

    // Boca em "O" de assombração divertida ("Booo!")
    ctx.fillStyle = cEyes;
    this.fillPixelEllipse(ctx, 12, 14 + hoverOffsetY, 2, 2);

    // Cauda espectral ondulante com pontinhas vaporosas (y = 19..26)
    ctx.fillStyle = cGhostMid;
    ctx.fillRect(6, 19 + hoverOffsetY, 3, 4);
    ctx.fillRect(11, 19 + hoverOffsetY, 3, 6);
    ctx.fillRect(16, 19 + hoverOffsetY, 3, 3);

    ctx.fillStyle = cGhostLight;
    ctx.fillRect(7, 22 + hoverOffsetY, 2, 3);
    ctx.fillRect(12, 24 + hoverOffsetY, 2, 3);
    ctx.fillRect(17, 21 + hoverOffsetY, 2, 2);

    this.refreshTexture(scene, key);
  }

  /**
   * 4. Zumbi Armadurado Elite (38x48): Zumbi guerreiro imponente porém divertido/carismático,
   * elmo de cavaleiro amassado com fenda nos olhos, ombreiras de metal com tachas, peitoral de placas e espada curta.
   */
  private static drawArmoredZombieEliteFrame(
    scene: Phaser.Scene,
    key: string,
    leftFootOffset: number,
    rightFootOffset: number,
  ): void {
    const width = 38;
    const height = 48;
    const ctx = this.createCanvas(scene, key, width, height);
    if (!ctx) return;

    const bob = leftFootOffset < 0 ? -1 : 0;
    const footL = Math.min(0, leftFootOffset);
    const footR = Math.min(0, rightFootOffset);

    // Paleta cavaleiro zumbi:
    const cMetalDark = '#2b2d42';
    const cMetalMid = '#4a4e69';
    const cMetalLight = '#8d99ae';
    const cMetalShine = '#edf2f4';
    const cRust = '#9a031e';
    const cSkinMid = '#588157';
    const cGold = '#ffbe0b';

    // Botas de metal pesadas
    ctx.fillStyle = cMetalDark;
    ctx.fillRect(10, 38 + footL, 7, 8);
    ctx.fillRect(21, 38 + footR, 7, 8);
    ctx.fillStyle = cMetalMid;
    ctx.fillRect(11, 40 + footL, 5, 5);
    ctx.fillRect(22, 40 + footR, 5, 5);
    ctx.fillStyle = cSkinMid; // dedão zumbi saindo pela bota furada
    ctx.fillRect(8, 43 + footL, 2, 2);

    // Pernas (grevas de placas)
    ctx.fillStyle = cMetalDark;
    ctx.fillRect(11, 30 + footL, 5, 9);
    ctx.fillRect(22, 30 + footR, 5, 9);
    ctx.fillStyle = cMetalMid;
    ctx.fillRect(12, 31 + footL, 3, 7);
    ctx.fillRect(23, 31 + footR, 3, 7);

    // Saia de cota de malha / túnica rasgada
    ctx.fillStyle = '#1b1b1e';
    ctx.fillRect(10, 26 + bob, 18, 5);
    ctx.fillStyle = cRust;
    ctx.fillRect(11, 29 + bob, 3, 3);
    ctx.fillRect(17, 29 + bob, 4, 3);
    ctx.fillRect(24, 29 + bob, 3, 2);

    // Braço esquerdo (com manopla)
    ctx.fillStyle = cMetalMid;
    ctx.fillRect(6, 18 + bob, 4, 10);
    ctx.fillStyle = cMetalLight;
    ctx.fillRect(5, 27 + bob, 5, 4);

    // Braço direito (segurando espada enferrujada)
    ctx.fillStyle = cMetalMid;
    ctx.fillRect(28, 18 + bob, 4, 10);
    ctx.fillStyle = cMetalLight;
    ctx.fillRect(28, 27 + bob, 5, 4);
    // Espadinha torta na mão
    ctx.fillStyle = cMetalLight;
    ctx.fillRect(32, 19 + bob, 2, 14);
    ctx.fillRect(30, 26 + bob, 6, 2); // guarda
    ctx.fillStyle = cRust;
    ctx.fillRect(32, 21 + bob, 2, 3);

    // Peitoral de aço maciço abaulado
    ctx.fillStyle = cMetalDark;
    ctx.fillRect(11, 14 + bob, 16, 13);
    ctx.fillStyle = cMetalMid;
    ctx.fillRect(12, 15 + bob, 14, 11);
    ctx.fillStyle = cMetalLight;
    ctx.fillRect(13, 16 + bob, 12, 8);
    // Rachadura no peitoral mostrando costela apodrecida
    ctx.fillStyle = '#0f1710';
    ctx.fillRect(16, 19 + bob, 4, 4);
    ctx.fillStyle = cSkinMid;
    ctx.fillRect(17, 20 + bob, 2, 2);

    // Ombreiras redondas imponentes com tachas de ferro
    ctx.fillStyle = cMetalDark;
    this.fillPixelEllipse(ctx, 9, 16 + bob, 5, 4);
    this.fillPixelEllipse(ctx, 29, 16 + bob, 5, 4);
    ctx.fillStyle = cMetalMid;
    this.fillPixelEllipse(ctx, 9, 16 + bob, 4, 3);
    this.fillPixelEllipse(ctx, 29, 16 + bob, 4, 3);
    ctx.fillStyle = cGold; // tachas douradas
    ctx.fillRect(8, 15 + bob, 2, 2);
    ctx.fillRect(28, 15 + bob, 2, 2);

    // Elmo de Cavaleiro Medieval Arredondado (y = 2..14)
    ctx.fillStyle = cMetalDark;
    this.fillPixelEllipse(ctx, 19, 8 + bob, 8, 7);
    ctx.fillStyle = cMetalMid;
    this.fillPixelEllipse(ctx, 19, 8 + bob, 7, 6);
    ctx.fillStyle = cMetalLight;
    ctx.fillRect(15, 3 + bob, 7, 3);
    ctx.fillStyle = cMetalShine;
    ctx.fillRect(16, 4 + bob, 4, 1);

    // Crista/Penacho engraçado torto no topo do elmo
    ctx.fillStyle = cRust;
    ctx.fillRect(18, 0 + bob, 2, 3);
    ctx.fillRect(17, 1 + bob, 4, 2);

    // Viseira do elmo com fenda horizontal e olhos esbugalhados zumbis brilhando
    ctx.fillStyle = '#0f0f14';
    ctx.fillRect(14, 8 + bob, 10, 3);
    // Olhos zumbis cômicos espiando pela fresta
    ctx.fillStyle = '#70e000';
    ctx.fillRect(15, 9 + bob, 2, 1);
    ctx.fillRect(21, 9 + bob, 2, 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(16, 9 + bob, 1, 1);
    ctx.fillRect(22, 9 + bob, 1, 1);

    // Queixo da armadura aberto com mandíbula esverdeada aparecendo
    ctx.fillStyle = cSkinMid;
    ctx.fillRect(17, 12 + bob, 4, 2);

    this.refreshTexture(scene, key);
  }

  private static drawMiniBossFrame(
    scene: Phaser.Scene,
    key: string,
    leftFootOffset: number,
    rightFootOffset: number,
  ): void {
    const ctx = this.createCanvas(scene, key, 44, 54);
    if (!ctx) return;

    const bob = leftFootOffset < 0 ? -1 : 0;

    // Silhueta colossal do Guardião Colosso (5 min)
    ctx.fillStyle = '#12081f';
    ctx.fillRect(4, 5 + bob, 36, 44);

    // Crista e Chifres Imperiais Ametista/Ouro (3/4 top)
    ctx.fillStyle = '#f72585';
    ctx.fillRect(3, 2 + bob, 6, 9);
    ctx.fillRect(35, 2 + bob, 6, 9);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(16, 1 + bob, 12, 5);

    // Ombreiras Superiores Blindadas (3/4 top face)
    ctx.fillStyle = '#7209b7';
    ctx.fillRect(5, 6 + bob, 34, 10);
    ctx.fillStyle = '#b5179e';
    ctx.fillRect(7, 6 + bob, 30, 4);

    // Torso de Batalha Pesado
    ctx.fillStyle = '#3a0ca3';
    ctx.fillRect(7, 16 + bob, 30, 24);

    // Núcleo Rúnico Triplo no Peito
    ctx.fillStyle = '#4cc9f0';
    ctx.fillRect(16, 20 + bob, 12, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(19, 23 + bob, 6, 6);

    // Manoplas Laterais
    ctx.fillStyle = '#240046';
    ctx.fillRect(2, 16 + bob, 6, 20);
    ctx.fillRect(36, 16 + bob, 6, 20);

    // Grevas Pesadas na Base
    ctx.fillStyle = '#10002b';
    ctx.fillRect(9, 41 + Math.min(0, leftFootOffset), 10, 11);
    ctx.fillRect(25, 41 + Math.min(0, rightFootOffset), 10, 11);

    this.refreshTexture(scene, key);
  }

  private static drawFinalBossFrame(
    scene: Phaser.Scene,
    key: string,
    leftFootOffset: number,
    rightFootOffset: number,
  ): void {
    const ctx = this.createCanvas(scene, key, 52, 64);
    if (!ctx) return;

    const bob = leftFootOffset < 0 ? -1 : 0;

    // Aura/Manto Abissal e Silhueta do Senhor do Abismo (Boss Final 10 min)
    ctx.fillStyle = '#0d0414';
    ctx.fillRect(4, 4 + bob, 44, 54);

    // Asas/Ombreiras Abissais com Pontas Douradas
    ctx.fillStyle = '#9d0208';
    ctx.fillRect(2, 8 + bob, 48, 12);
    ctx.fillStyle = '#ffba08';
    ctx.fillRect(2, 4 + bob, 6, 8);
    ctx.fillRect(44, 4 + bob, 6, 8);
    ctx.fillRect(18, 1 + bob, 16, 6);

    // Coroa Solar Corrompida no Topo (3/4)
    ctx.fillStyle = '#fff3b0';
    ctx.fillRect(21, 2 + bob, 10, 3);

    // Face e Olhos Abissais
    ctx.fillStyle = '#1a051d';
    ctx.fillRect(18, 9 + bob, 16, 8);
    ctx.fillStyle = '#00f5d4';
    ctx.fillRect(20, 12 + bob, 4, 3);
    ctx.fillRect(28, 12 + bob, 4, 3);

    // Armadura Peitoral Soberana
    ctx.fillStyle = '#370617';
    ctx.fillRect(8, 19 + bob, 36, 28);
    ctx.fillStyle = '#dc2f02';
    ctx.fillRect(11, 21 + bob, 30, 5);

    // Coração Astral Pulsante no Centro
    ctx.fillStyle = '#ffba08';
    ctx.fillRect(18, 27 + bob, 16, 14);
    ctx.fillStyle = '#00f5d4';
    ctx.fillRect(21, 30 + bob, 10, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(24, 32 + bob, 4, 4);

    // Botas Soberanas na Base
    ctx.fillStyle = '#1f030e';
    ctx.fillRect(11, 48 + Math.min(0, leftFootOffset), 12, 13);
    ctx.fillRect(29, 48 + Math.min(0, rightFootOffset), 12, 13);

    this.refreshTexture(scene, key);
  }

  /**
   * Bala de Pistola (14x8), Bastão de Nunchaku (18x18) e Corrente Metálica do Nunchaku (16x8).
   */
  private static createProjectileTextures(scene: Phaser.Scene): void {
    // 1. Bala de Pistola (orientada para +X)
    const ctx = this.createCanvas(scene, TEXTURE_KEYS.PROJECTILE_ARCANE_BOLT, 14, 8);
    if (ctx) {
      // Rastro luminoso curto atrás da bala
      ctx.fillStyle = 'rgba(255, 190, 11, 0.55)';
      ctx.fillRect(0, 3, 4, 2);

      // Contorno metálico escuro do projétil
      ctx.fillStyle = '#1b1f29';
      ctx.fillRect(3, 1, 9, 6);
      ctx.fillRect(12, 2, 2, 4);

      // Cápsula/corpo de latão dourado
      ctx.fillStyle = '#e09f3e';
      ctx.fillRect(4, 2, 5, 4);
      ctx.fillStyle = '#ffbe0b';
      ctx.fillRect(4, 2, 5, 2);

      // Ponta balística de cobre/aço brilhante
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(9, 2, 3, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(10, 3, 3, 2);

      this.refreshTexture(scene, TEXTURE_KEYS.PROJECTILE_ARCANE_BOLT);
    }

    // 2. Bastão de Nunchaku (18x18, orientado ao longo do eixo X com ponta externa em x=16)
    const bladeCtx = this.createCanvas(scene, TEXTURE_KEYS.ORBITAL_BLADE, 18, 18);
    if (bladeCtx) {
      // Contorno escuro do bastão de Nunchaku
      bladeCtx.fillStyle = '#11151f';
      bladeCtx.fillRect(1, 5, 16, 8);

      // Anel metálico de conexão na base interna (x=2..4)
      bladeCtx.fillStyle = '#94a3b8';
      bladeCtx.fillRect(2, 6, 3, 6);
      bladeCtx.fillStyle = '#e2e8f0';
      bladeCtx.fillRect(2, 6, 3, 2);

      // Corpo do bastão (madeira escura / fibra tática com frisos)
      bladeCtx.fillStyle = '#2b3040';
      bladeCtx.fillRect(5, 6, 8, 6);
      bladeCtx.fillStyle = '#475569';
      bladeCtx.fillRect(5, 6, 8, 2);

      // Ponteira metálica reforçada dourada/aço na extremidade externa (x=13..16)
      bladeCtx.fillStyle = '#d97706';
      bladeCtx.fillRect(13, 6, 3, 6);
      bladeCtx.fillStyle = '#ffd166';
      bladeCtx.fillRect(13, 6, 3, 3);
      bladeCtx.fillStyle = '#ffffff';
      bladeCtx.fillRect(15, 7, 1, 2);

      this.refreshTexture(scene, TEXTURE_KEYS.ORBITAL_BLADE);
    }

    // 3. Elos da Corrente do Nunchaku (16x8, repetível horizontalmente)
    const chainCtx = this.createCanvas(scene, TEXTURE_KEYS.NUNCHAKU_CHAIN, 16, 8);
    if (chainCtx) {
      // Elo aberto 1 (x=0..8)
      chainCtx.fillStyle = '#0f172a';
      chainCtx.fillRect(0, 1, 8, 6);
      chainCtx.fillStyle = '#94a3b8';
      chainCtx.fillRect(1, 2, 6, 4);
      chainCtx.fillStyle = '#e2e8f0';
      chainCtx.fillRect(2, 2, 4, 1);
      chainCtx.clearRect(2, 3, 4, 2);

      // Elo transversal 2 (x=8..16)
      chainCtx.fillStyle = '#0f172a';
      chainCtx.fillRect(8, 2, 8, 4);
      chainCtx.fillStyle = '#cbd5e1';
      chainCtx.fillRect(9, 3, 6, 2);
      chainCtx.fillStyle = '#ffffff';
      chainCtx.fillRect(10, 3, 4, 1);

      this.refreshTexture(scene, TEXTURE_KEYS.NUNCHAKU_CHAIN);
    }

    // 4. Disparo Linear do Drone (16x6, linha fina estilo blaster sem brilho/glow, orientado para +X)
    const droneDartCtx = this.createCanvas(scene, TEXTURE_KEYS.PROJECTILE_DRONE_DART, 16, 6);
    if (droneDartCtx) {
      // Borda fina fosca para definição sem glow
      droneDartCtx.fillStyle = '#7a2e2e';
      droneDartCtx.fillRect(0, 2, 16, 2);

      // Linha central sólida fosca (vermelho-coral fosco estilo feixe linear, sem branco/neon)
      droneDartCtx.fillStyle = '#c84b31';
      droneDartCtx.fillRect(1, 2, 14, 2);

      this.refreshTexture(scene, TEXTURE_KEYS.PROJECTILE_DRONE_DART);
    }
  }

  /**
   * Gemas de XP em 3 tiers visuais (Safira, Esmeralda e Ouro) com lapidação em pixel art.
   */
  private static createXpGemTextures(scene: Phaser.Scene): void {
    this.drawCrystalGem(scene, TEXTURE_KEYS.XP_GEM_SMALL, '#1e6091', '#48cae4', '#caf0f8');
    this.drawCrystalGem(scene, TEXTURE_KEYS.XP_GEM_MEDIUM, '#1b4332', '#40916c', '#b7e4c7');
    this.drawCrystalGem(scene, TEXTURE_KEYS.XP_GEM_LARGE, '#9c6644', '#ffbe0b', '#fff3b0');
  }

  /**
   * Saquinho de Recompensa (16x18) dropado por inimigos de Elite ao morrer.
   */
  private static createRewardPouchTexture(scene: Phaser.Scene): void {
    const ctx = this.createCanvas(scene, TEXTURE_KEYS.REWARD_POUCH, 16, 18);
    if (!ctx) return;

    // Contorno escuro do saquinho
    ctx.fillStyle = '#241006';
    ctx.fillRect(4, 2, 8, 3);
    ctx.fillRect(3, 5, 10, 2);
    ctx.fillRect(2, 7, 12, 9);
    ctx.fillRect(4, 16, 8, 1);

    // Topo franzido do saco + cordão dourado
    ctx.fillStyle = '#9c411c';
    ctx.fillRect(5, 3, 6, 2);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(4, 5, 8, 2);

    // Corpo de couro/veludo carmesim-dourado
    ctx.fillStyle = '#b54922';
    ctx.fillRect(3, 7, 10, 8);
    ctx.fillStyle = '#d96b38';
    ctx.fillRect(4, 8, 6, 6);

    // Emblema de estrela/gema dourada no centro do saquinho
    ctx.fillStyle = '#ffbe0b';
    ctx.fillRect(6, 9, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(7, 10, 2, 2);

    this.refreshTexture(scene, TEXTURE_KEYS.REWARD_POUCH);
  }

  private static drawCrystalGem(
    scene: Phaser.Scene,
    key: string,
    borderColor: string,
    bodyColor: string,
    highlightColor: string,
  ): void {
    const ctx = this.createCanvas(scene, key, 12, 14);
    if (!ctx) return;

    // Silhueta losangular de cristal
    ctx.fillStyle = borderColor;
    ctx.fillRect(4, 1, 4, 12);
    ctx.fillRect(2, 3, 8, 8);
    ctx.fillRect(1, 5, 10, 4);

    // Corpo lapidado
    ctx.fillStyle = bodyColor;
    ctx.fillRect(4, 2, 4, 10);
    ctx.fillRect(3, 4, 6, 6);
    ctx.fillRect(2, 5, 8, 4);

    // Brilho superior esquerdo (reflexo 3/4)
    ctx.fillStyle = highlightColor;
    ctx.fillRect(4, 3, 2, 3);
    ctx.fillRect(3, 5, 2, 2);

    this.refreshTexture(scene, key);
  }

  /**
   * Pilar de pedra rúnico 3/4 (32x56).
   * Mostra claramente a face superior quadrada em perspectiva + face frontal vertical esculpida.
   * A base toca o chão nos últimos ~14 pixels inferiores.
   */
  private static createPillarTexture(scene: Phaser.Scene): void {
    const ctx = this.createCanvas(scene, TEXTURE_KEYS.PROP_PILLAR, 32, 56);
    if (!ctx) return;

    // Contorno geral
    ctx.fillStyle = '#171c26';
    ctx.fillRect(3, 2, 26, 52);

    // Face Superior do Pilar (0..14) - mais clara pois aponta para o céu (perspectiva 3/4)
    ctx.fillStyle = '#7c8ca6';
    ctx.fillRect(4, 3, 24, 11);
    ctx.fillStyle = '#99aac4';
    ctx.fillRect(5, 4, 22, 3);

    // Chanfro entre topo e frente
    ctx.fillStyle = '#b4c5de';
    ctx.fillRect(4, 13, 24, 2);

    // Corpo Frontal Vertical (15..48)
    ctx.fillStyle = '#4e5b73';
    ctx.fillRect(5, 15, 22, 33);

    // Sombra lateral direita para dar volume 2.5D
    ctx.fillStyle = '#384254';
    ctx.fillRect(21, 15, 6, 33);

    // Runa brilhante entalhada na face frontal
    ctx.fillStyle = '#4deeea';
    ctx.fillRect(14, 22, 4, 14);
    ctx.fillRect(11, 26, 10, 2);
    ctx.fillRect(12, 31, 8, 2);

    // Pedestal / Base nos pés (46..54) onde ocorre a colisão física (footprint)
    ctx.fillStyle = '#62718c';
    ctx.fillRect(3, 45, 26, 4);
    ctx.fillStyle = '#343e4f';
    ctx.fillRect(3, 49, 26, 5);

    this.refreshTexture(scene, TEXTURE_KEYS.PROP_PILLAR);
  }

  /**
   * Árvore Antiga 3/4 (48x64).
   * Possui tronco estreito na base (y = 48..63) e copa volumosa acima (y = 2..48).
   * Ideal para demonstrar o jogador passando atrás da copa e na frente do tronco.
   */
  private static createTreeTexture(scene: Phaser.Scene): void {
    const ctx = this.createCanvas(scene, TEXTURE_KEYS.PROP_TREE, 48, 64);
    if (!ctx) return;

    // Tronco e raízes na base (y = 42..62, centro x = 24)
    ctx.fillStyle = '#291b14';
    ctx.fillRect(17, 42, 14, 20);
    ctx.fillStyle = '#543828';
    ctx.fillRect(19, 42, 10, 19);
    ctx.fillStyle = '#704c37';
    ctx.fillRect(20, 42, 4, 18);

    // Camada inferior da copa (sombra da folhagem)
    ctx.fillStyle = '#18362b';
    this.fillPixelEllipse(ctx, 24, 32, 21, 16);

    // Camada média da copa
    ctx.fillStyle = '#24523b';
    this.fillPixelEllipse(ctx, 24, 27, 20, 15);

    // Camada superior iluminada (topo da árvore visto na câmera 3/4)
    ctx.fillStyle = '#36754f';
    this.fillPixelEllipse(ctx, 24, 21, 17, 12);

    // Destaques de folhas no topo
    ctx.fillStyle = '#52a367';
    this.fillPixelEllipse(ctx, 22, 16, 11, 7);

    this.refreshTexture(scene, TEXTURE_KEYS.PROP_TREE);
  }

  /**
   * Textura em Pixel Art para o Pulso Astral (onda de choque rúnica com borda em degraus de pixel).
   */
  private static createNovaRingPixelTexture(scene: Phaser.Scene): void {
    const size = 64;
    const ctx = this.createCanvas(scene, TEXTURE_KEYS.NOVA_RING_PIXEL, size, size);
    if (!ctx) return;

    const center = size / 2;
    const outerRadius = size / 2 - 2;
    const innerRadius = outerRadius - 6;

    // Área interna translúcida em pixel art
    for (let y = -outerRadius; y <= outerRadius; y += 2) {
      for (let x = -outerRadius; x <= outerRadius; x += 2) {
        const dSq = x * x + y * y;
        if (dSq <= outerRadius * outerRadius && dSq >= innerRadius * innerRadius) {
          // Borda externa pontilhada em pixel art
          ctx.fillStyle = (x + y) % 4 === 0 ? '#ffffff' : '#72efdd';
          ctx.fillRect(center + x, center + y, 2, 2);
        } else if (dSq < innerRadius * innerRadius && dSq >= (innerRadius - 8) * (innerRadius - 8)) {
          // Preenchimento brilhante interno
          if ((x * y) % 3 === 0) {
            ctx.fillStyle = '#48cae4';
            ctx.fillRect(center + x, center + y, 2, 2);
          }
        }
      }
    }

    this.refreshTexture(scene, TEXTURE_KEYS.NOVA_RING_PIXEL);
  }

  /**
   * Textura em Pixel Art simplificada para a Zona Demarcada da Explosão de Granada.
   * Mantém apenas as medidas (64x64, raio 30) e o perímetro limpo em vermelho, sem preenchimento interno.
   */
  private static createGrenadeRingPixelTexture(scene: Phaser.Scene): void {
    const size = 64;
    const ctx = this.createCanvas(scene, TEXTURE_KEYS.GRENADE_RING_PIXEL, size, size);
    if (!ctx) return;

    const center = size / 2;
    const outerRadius = size / 2 - 2;
    const innerRadius = outerRadius - 3;

    for (let y = -outerRadius; y <= outerRadius; y += 2) {
      for (let x = -outerRadius; x <= outerRadius; x += 2) {
        const dSq = x * x + y * y;
        if (dSq <= outerRadius * outerRadius && dSq >= innerRadius * innerRadius) {
          // Apenas o anel de perímetro vermelho limpo em degraus de pixel, sem elementos internos
          ctx.fillStyle = '#ff2a2a';
          ctx.fillRect(center + x, center + y, 2, 2);
        }
      }
    }

    this.refreshTexture(scene, TEXTURE_KEYS.GRENADE_RING_PIXEL);
  }

  /**
   * Gera ícones gráficos 24x24 em Pixel Art para todas as Armas, Itens Passivos e Upgrades de DNA.
   * Não utiliza emojis; cada ícone possui silhueta própria, paleta de alto contraste e contorno escuro.
   */
  private static createInventoryItemIcons(scene: Phaser.Scene): void {
    const drawIcon = (
      key: string,
      painter: (ctx: CanvasRenderingContext2D) => void,
    ): void => {
      const ctx = this.createCanvas(scene, key, 24, 24);
      if (!ctx) return;
      ctx.clearRect(0, 0, 24, 24);
      painter(ctx);
      this.refreshTexture(scene, key);
    };

    // 1. Pistola Tática (ICON_WEAPON_PISTOL)
    drawIcon(TEXTURE_KEYS.ICON_WEAPON_PISTOL, (ctx) => {
      ctx.fillStyle = '#070a12';
      ctx.fillRect(3, 6, 17, 7);
      ctx.fillRect(4, 12, 6, 8);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(4, 7, 15, 4);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(4, 7, 14, 2);
      ctx.fillStyle = '#475569';
      ctx.fillRect(5, 11, 4, 8);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(17, 5, 2, 2);
      ctx.fillRect(10, 12, 2, 2);
    });

    // 2. Nunchakus (ICON_WEAPON_NUNCHAKU)
    drawIcon(TEXTURE_KEYS.ICON_WEAPON_NUNCHAKU, (ctx) => {
      ctx.fillStyle = '#070a12';
      ctx.fillRect(3, 7, 6, 14);
      ctx.fillRect(15, 7, 6, 14);
      // Corrente superior
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(7, 4, 3, 2);
      ctx.fillRect(11, 3, 2, 2);
      ctx.fillRect(14, 4, 3, 2);
      // Bastões
      ctx.fillStyle = '#b45309';
      ctx.fillRect(4, 8, 4, 12);
      ctx.fillRect(16, 8, 4, 12);
      ctx.fillStyle = '#ffbe0b';
      ctx.fillRect(4, 8, 4, 3);
      ctx.fillRect(16, 8, 4, 3);
      ctx.fillRect(4, 17, 4, 2);
      ctx.fillRect(16, 17, 4, 2);
    });

    // 3. Pulso Eletromagnético (ICON_WEAPON_EMP)
    drawIcon(TEXTURE_KEYS.ICON_WEAPON_EMP, (ctx) => {
      ctx.fillStyle = '#0e7490';
      this.fillPixelEllipse(ctx, 12, 12, 10, 10);
      ctx.fillStyle = '#070a12';
      this.fillPixelEllipse(ctx, 12, 12, 8, 8);
      ctx.fillStyle = '#72efdd';
      this.fillPixelEllipse(ctx, 12, 12, 6, 6);
      ctx.fillStyle = '#070a12';
      this.fillPixelEllipse(ctx, 12, 12, 4, 4);
      ctx.fillStyle = '#ffffff';
      this.fillPixelEllipse(ctx, 12, 12, 2, 2);
      ctx.fillStyle = '#72efdd';
      ctx.fillRect(11, 1, 2, 3);
      ctx.fillRect(11, 20, 2, 3);
      ctx.fillRect(1, 11, 3, 2);
      ctx.fillRect(20, 11, 3, 2);
    });

    // 4. Granada Frag (ICON_WEAPON_GRENADE)
    drawIcon(TEXTURE_KEYS.ICON_WEAPON_GRENADE, (ctx) => {
      ctx.fillStyle = '#070a12';
      this.fillPixelEllipse(ctx, 12, 14, 7, 8);
      ctx.fillStyle = '#991b1b';
      this.fillPixelEllipse(ctx, 12, 14, 6, 7);
      ctx.fillStyle = '#ff4d4d';
      ctx.fillRect(8, 10, 3, 3);
      ctx.fillRect(13, 10, 3, 3);
      ctx.fillRect(8, 15, 3, 3);
      ctx.fillRect(13, 15, 3, 3);
      // Espoleta e pino
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(10, 4, 4, 3);
      ctx.fillRect(14, 5, 4, 5);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(7, 4, 3, 3);
    });

    // 5. Drone de Combate (ICON_WEAPON_DRONE)
    drawIcon(TEXTURE_KEYS.ICON_WEAPON_DRONE, (ctx) => {
      // Braços em X
      ctx.fillStyle = '#64748b';
      for (let i = 4; i <= 18; i++) {
        ctx.fillRect(i, i, 2, 2);
        ctx.fillRect(22 - i, i, 2, 2);
      }
      // 4 Rotores nos cantos
      const rotors: ReadonlyArray<readonly [number, number]> = [
        [5, 5],
        [19, 5],
        [5, 19],
        [19, 19],
      ];
      for (const [rx, ry] of rotors) {
        ctx.fillStyle = '#070a12';
        this.fillPixelEllipse(ctx, rx, ry, 4, 4);
        ctx.fillStyle = '#94a3b8';
        this.fillPixelEllipse(ctx, rx, ry, 3, 3);
      }
      // Chassi central e núcleo ciano
      ctx.fillStyle = '#1e293b';
      this.fillPixelEllipse(ctx, 12, 12, 5, 5);
      ctx.fillStyle = '#00f5d4';
      this.fillPixelEllipse(ctx, 12, 12, 3, 3);
    });

    // 6. Soro Mutagênico / Dano (ICON_PASSIVE_DAMAGE) — frasco de soro brilhante
    drawIcon(TEXTURE_KEYS.ICON_PASSIVE_DAMAGE, (ctx) => {
      // Contorno externo da ampola/frasco
      ctx.fillStyle = '#070a12';
      ctx.fillRect(9, 2, 6, 4);
      ctx.fillRect(7, 6, 10, 4);
      ctx.fillRect(5, 9, 14, 12);
      // Tampa metálica e gargalo
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(10, 3, 4, 2);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(9, 6, 6, 3);
      // Vidro e líquido mutagênico vermelho-carmesim
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(6, 10, 12, 10);
      ctx.fillStyle = '#ff4d6d';
      ctx.fillRect(7, 12, 10, 7);
      // Brilho/bolhas no líquido
      ctx.fillStyle = '#ffb3c1';
      ctx.fillRect(8, 13, 3, 2);
      ctx.fillRect(13, 15, 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(8, 10, 2, 2);
    });

    // 7. Injeção de Adrenalina / Vel. Ataque (ICON_PASSIVE_ATTACK_SPEED) — seringa tática
    drawIcon(TEXTURE_KEYS.ICON_PASSIVE_ATTACK_SPEED, (ctx) => {
      // Contorno escuro (agulha à direita, êmbolo à esquerda)
      ctx.fillStyle = '#070a12';
      ctx.fillRect(2, 9, 4, 6);
      ctx.fillRect(5, 8, 12, 8);
      ctx.fillRect(17, 11, 5, 2);
      // Êmbolo e corpo da seringa
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(3, 10, 2, 4);
      ctx.fillRect(4, 11, 3, 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(6, 9, 10, 6);
      // Líquido de adrenalina ciano-elétrico + marcações
      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(7, 10, 8, 4);
      ctx.fillStyle = '#73f7ff';
      ctx.fillRect(8, 10, 6, 2);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(9, 9, 1, 2);
      ctx.fillRect(12, 9, 1, 2);
      // Agulha metálica
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(17, 11, 4, 1);
    });

    // 8. Cano Serrado / Multishot (ICON_PASSIVE_MULTISHOT) — escopeta de cano duplo curto
    drawIcon(TEXTURE_KEYS.ICON_PASSIVE_MULTISHOT, (ctx) => {
      // Contorno escuro
      ctx.fillStyle = '#070a12';
      ctx.fillRect(2, 12, 6, 7);
      ctx.fillRect(6, 8, 15, 8);
      // Coronha/cabo de madeira
      ctx.fillStyle = '#92400e';
      ctx.fillRect(3, 13, 5, 5);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(4, 13, 4, 3);
      // Receptor e cano duplo serrado em aço
      ctx.fillStyle = '#475569';
      ctx.fillRect(8, 9, 12, 6);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(8, 9, 12, 2);
      ctx.fillRect(8, 12, 12, 2);
      // Brilho metálico e boca do cano
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(10, 9, 8, 1);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(20, 9, 1, 2);
      ctx.fillRect(20, 12, 1, 2);
    });

    // 9. Energético / Vel. Movimento (ICON_PASSIVE_MOVE_SPEED) — lata de energético
    drawIcon(TEXTURE_KEYS.ICON_PASSIVE_MOVE_SPEED, (ctx) => {
      ctx.fillStyle = '#070a12';
      ctx.fillRect(6, 3, 12, 18);
      // Lata verde-esmeralda
      ctx.fillStyle = '#059669';
      ctx.fillRect(7, 5, 10, 14);
      ctx.fillStyle = '#06d6a0';
      ctx.fillRect(8, 6, 7, 12);
      // Tampa e base metálicas
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(7, 4, 10, 2);
      ctx.fillRect(7, 18, 10, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(9, 4, 4, 1);
      // Raio amarelo no rótulo
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(12, 7, 2, 3);
      ctx.fillRect(10, 10, 4, 2);
      ctx.fillRect(11, 12, 2, 3);
    });

    // 10. Kit de Primeiros Socorros / Vida (ICON_PASSIVE_VITALITY) — maleta médica
    drawIcon(TEXTURE_KEYS.ICON_PASSIVE_VITALITY, (ctx) => {
      // Alça superior e corpo da maleta
      ctx.fillStyle = '#070a12';
      ctx.fillRect(8, 3, 8, 4);
      ctx.fillRect(3, 6, 18, 15);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(9, 4, 6, 2);
      // Maleta branca com sombra inferior
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(4, 7, 16, 13);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(4, 17, 16, 3);
      // Cruz médica verde-água/esmeralda de alto contraste
      ctx.fillStyle = '#10b981';
      ctx.fillRect(10, 9, 4, 9);
      ctx.fillRect(8, 12, 8, 3);
      ctx.fillStyle = '#2ec4b6';
      ctx.fillRect(11, 10, 2, 7);
    });

    // 11. Radar Portátil / Alcance de Coleta (ICON_PASSIVE_MAGNET)
    drawIcon(TEXTURE_KEYS.ICON_PASSIVE_MAGNET, (ctx) => {
      // Antena superior
      ctx.fillStyle = '#070a12';
      ctx.fillRect(16, 2, 3, 5);
      ctx.fillRect(4, 5, 16, 16);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(17, 3, 1, 3);
      // Carcaça tática escura
      ctx.fillStyle = '#334155';
      ctx.fillRect(5, 6, 14, 14);
      // Visor circular do radar
      ctx.fillStyle = '#0f172a';
      this.fillPixelEllipse(ctx, 12, 13, 5, 5);
      // Varredura e ponto-alvo em roxo/ciano
      ctx.fillStyle = '#c77dff';
      ctx.fillRect(11, 10, 2, 4);
      ctx.fillRect(12, 13, 3, 1);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(9, 11, 2, 2);
      ctx.fillRect(14, 15, 2, 2);
    });

    // 11b. Máscara de Oxigênio / Duração (ICON_PASSIVE_DURATION)
    drawIcon(TEXTURE_KEYS.ICON_PASSIVE_DURATION, (ctx) => {
      ctx.fillStyle = '#070a12';
      this.fillPixelEllipse(ctx, 12, 11, 8, 7);
      ctx.fillRect(6, 14, 12, 7);
      // Alça lateral e corpo azul-claro da máscara
      ctx.fillStyle = '#475569';
      ctx.fillRect(4, 10, 16, 3);
      ctx.fillStyle = '#8ecae6';
      this.fillPixelEllipse(ctx, 12, 11, 6, 5);
      // Viseira escura e respirador frontal
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(8, 8, 8, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(9, 9, 3, 2);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(9, 14, 6, 5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(10, 15, 4, 3);
    });

    // 11c. Munições Modificadas / Área (ICON_PASSIVE_AREA) — projéteis ponta-oca expansivos
    drawIcon(TEXTURE_KEYS.ICON_PASSIVE_AREA, (ctx) => {
      const cols = [5, 13];
      for (const x of cols) {
        ctx.fillStyle = '#070a12';
        ctx.fillRect(x - 1, 3, 8, 18);
        // Estojo bronze/laranja
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(x, 10, 6, 10);
        ctx.fillStyle = '#f4a261';
        ctx.fillRect(x + 1, 10, 4, 8);
        // Ponta modificada com anel identificador
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(x, 6, 6, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + 2, 4, 2, 3);
      }
    });

    // 11d. Biscoito da Sorte (WIP) / Sorte (ICON_PASSIVE_LUCK)
    drawIcon(TEXTURE_KEYS.ICON_PASSIVE_LUCK, (ctx) => {
      ctx.fillStyle = '#070a12';
      this.fillPixelEllipse(ctx, 12, 13, 9, 6);
      // Massa dourada dobrada do biscoito
      ctx.fillStyle = '#d97706';
      this.fillPixelEllipse(ctx, 12, 13, 8, 5);
      ctx.fillStyle = '#fbbf24';
      this.fillPixelEllipse(ctx, 11, 12, 6, 4);
      // Dobra central escura
      ctx.fillStyle = '#92400e';
      ctx.fillRect(10, 12, 4, 5);
      // Tirinha branca da sorte saindo do biscoito
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(15, 8, 6, 3);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(17, 9, 3, 1);
    });

    // 12. Kit de Emergência (ICON_FALLBACK_HEAL) — bolsa de resgate compacta
    drawIcon(TEXTURE_KEYS.ICON_FALLBACK_HEAL, (ctx) => {
      ctx.fillStyle = '#070a12';
      ctx.fillRect(4, 5, 16, 15);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(5, 6, 14, 13);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(10, 8, 4, 9);
      ctx.fillRect(8, 11, 8, 3);
    });

    // 13. Recursos Genéticos (ICON_FALLBACK_DNA) — cápsula criogênica de DNA
    drawIcon(TEXTURE_KEYS.ICON_FALLBACK_DNA, (ctx) => {
      ctx.fillStyle = '#070a12';
      ctx.fillRect(6, 2, 12, 20);
      ctx.fillStyle = '#475569';
      ctx.fillRect(7, 3, 10, 3);
      ctx.fillRect(7, 18, 10, 3);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(7, 6, 10, 12);
      // Hélice de DNA interna
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(8, 7, 3, 2);
      ctx.fillRect(13, 7, 3, 2);
      ctx.fillRect(10, 10, 4, 2);
      ctx.fillRect(8, 13, 3, 2);
      ctx.fillRect(13, 13, 3, 2);
      ctx.fillStyle = '#73f7ff';
      ctx.fillRect(10, 8, 4, 1);
      ctx.fillRect(10, 14, 4, 1);
    });

    // 14. Ícones extras da Loja de DNA (Regen, Sorte, Roubo de Vida, Duração, Área, Dificuldade, XP, Slots)
    drawIcon(TEXTURE_KEYS.ICON_PERM_REGEN, (ctx) => {
      ctx.fillStyle = '#070a12';
      this.fillPixelEllipse(ctx, 12, 14, 7, 7);
      ctx.fillStyle = '#ef4444';
      this.fillPixelEllipse(ctx, 12, 14, 5, 5);
      ctx.fillRect(10, 5, 4, 6);
      ctx.fillRect(11, 3, 2, 3);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(9, 12, 2, 3);
    });

    drawIcon(TEXTURE_KEYS.ICON_PERM_LUCK, (ctx) => {
      ctx.fillStyle = '#22c55e';
      this.fillPixelEllipse(ctx, 9, 9, 4, 4);
      this.fillPixelEllipse(ctx, 15, 9, 4, 4);
      this.fillPixelEllipse(ctx, 9, 15, 4, 4);
      this.fillPixelEllipse(ctx, 15, 15, 4, 4);
      ctx.fillStyle = '#86efac';
      ctx.fillRect(11, 11, 2, 9);
    });

    drawIcon(TEXTURE_KEYS.ICON_PERM_LIFESTEAL, (ctx) => {
      ctx.fillStyle = '#e11d48';
      ctx.fillRect(3, 8, 18, 6);
      ctx.fillRect(7, 6, 10, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(8, 14, 2, 4);
      ctx.fillRect(14, 14, 2, 4);
    });

    drawIcon(TEXTURE_KEYS.ICON_PERM_DURATION, (ctx) => {
      ctx.fillStyle = '#070a12';
      this.fillPixelEllipse(ctx, 12, 13, 8, 8);
      ctx.fillStyle = '#38bdf8';
      this.fillPixelEllipse(ctx, 12, 13, 6, 6);
      ctx.fillStyle = '#0f172a';
      this.fillPixelEllipse(ctx, 12, 13, 4, 4);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(11, 9, 2, 5);
      ctx.fillRect(12, 12, 4, 2);
      ctx.fillRect(10, 3, 4, 2);
    });

    drawIcon(TEXTURE_KEYS.ICON_PERM_AREA, (ctx) => {
      ctx.fillStyle = '#fb923c';
      this.fillPixelEllipse(ctx, 12, 12, 9, 9);
      ctx.fillStyle = '#ef4444';
      this.fillPixelEllipse(ctx, 12, 12, 6, 6);
      ctx.fillStyle = '#fde047';
      this.fillPixelEllipse(ctx, 12, 12, 3, 3);
    });

    drawIcon(TEXTURE_KEYS.ICON_PERM_DIFFICULTY, (ctx) => {
      ctx.fillStyle = '#cbd5e1';
      this.fillPixelEllipse(ctx, 12, 10, 7, 6);
      ctx.fillRect(8, 14, 8, 5);
      ctx.fillStyle = '#070a12';
      ctx.fillRect(8, 9, 3, 3);
      ctx.fillRect(13, 9, 3, 3);
      ctx.fillRect(10, 16, 1, 3);
      ctx.fillRect(13, 16, 1, 3);
    });

    drawIcon(TEXTURE_KEYS.ICON_PERM_EXPERIENCE, (ctx) => {
      ctx.fillStyle = '#fde047';
      ctx.fillRect(11, 2, 2, 20);
      ctx.fillRect(2, 11, 20, 2);
      ctx.fillRect(7, 7, 10, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(9, 9, 6, 6);
    });

    // Coldres de Armas (ICON_PERM_WEAPON_SLOTS)
    drawIcon(TEXTURE_KEYS.ICON_PERM_WEAPON_SLOTS, (ctx) => {
      ctx.fillStyle = '#070a12';
      ctx.fillRect(2, 5, 14, 14);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(3, 6, 12, 12);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(5, 8, 8, 8);
      // Sinal de +
      ctx.fillStyle = '#2ec4b6';
      ctx.fillRect(17, 10, 5, 3);
      ctx.fillRect(18, 8, 3, 7);
    });

    // Compartimentos Táticos Passivos (ICON_PERM_PASSIVE_SLOTS)
    drawIcon(TEXTURE_KEYS.ICON_PERM_PASSIVE_SLOTS, (ctx) => {
      ctx.fillStyle = '#070a12';
      ctx.fillRect(2, 5, 14, 14);
      ctx.fillStyle = '#4deeea';
      ctx.fillRect(3, 6, 12, 12);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(5, 8, 8, 8);
      // Sinal de +
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(17, 10, 5, 3);
      ctx.fillRect(18, 8, 3, 7);
    });

    // Reroll (ICON_PERM_REROLL) — dado/setas ciano-dourado
    drawIcon(TEXTURE_KEYS.ICON_PERM_REROLL, (ctx) => {
      ctx.fillStyle = '#070a12';
      ctx.fillRect(3, 3, 18, 18);
      ctx.fillStyle = '#4deeea';
      ctx.fillRect(4, 4, 16, 16);
      ctx.fillStyle = '#111726';
      ctx.fillRect(6, 6, 12, 12);
      // Pontos do dado / re-rolagem
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(8, 8, 3, 3);
      ctx.fillRect(13, 8, 3, 3);
      ctx.fillRect(8, 13, 3, 3);
      ctx.fillRect(13, 13, 3, 3);
    });

    // Skip (ICON_PERM_SKIP) — dupla seta de avanço rápido
    drawIcon(TEXTURE_KEYS.ICON_PERM_SKIP, (ctx) => {
      ctx.fillStyle = '#070a12';
      ctx.fillRect(3, 5, 18, 14);
      ctx.fillStyle = '#94a3b8';
      // Seta 1 (>>)
      ctx.fillRect(5, 7, 2, 10);
      ctx.fillRect(7, 8, 2, 8);
      ctx.fillRect(9, 10, 2, 4);
      // Seta 2
      ctx.fillStyle = '#73f7ff';
      ctx.fillRect(12, 7, 2, 10);
      ctx.fillRect(14, 8, 2, 8);
      ctx.fillRect(16, 10, 2, 4);
    });

    // Banish (ICON_PERM_BANISH) — X de banimento vermelho
    drawIcon(TEXTURE_KEYS.ICON_PERM_BANISH, (ctx) => {
      ctx.fillStyle = '#070a12';
      ctx.fillRect(3, 3, 18, 18);
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(4, 4, 16, 16);
      ctx.fillStyle = '#ff6b6b';
      for (let i = 0; i < 10; i++) {
        ctx.fillRect(7 + i, 7 + i, 2, 2);
        ctx.fillRect(15 - i, 7 + i, 2, 2);
      }
    });
  }

  private static fillPixelEllipse(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
  ): void {
    for (let y = -ry; y <= ry; y++) {
      for (let x = -rx; x <= rx; x++) {
        const nx = x / rx;
        const ny = y / ry;
        if (nx * nx + ny * ny <= 1.0) {
          ctx.fillRect(cx + x, cy + y, 1, 1);
        }
      }
    }
  }
}
