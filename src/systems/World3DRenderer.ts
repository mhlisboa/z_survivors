import type Phaser from 'phaser';
import * as THREE from 'three';
import {
  GAME_RESOLUTION,
  SIMULATION_CONFIG,
  TEXTURE_KEYS,
} from '../core/Constants';
import type { ArenaConfig, Vector2D } from '../core/Types';
import type { Enemy } from '../entities/Enemy';
import type { Player } from '../entities/Player';
import type { Projectile } from '../entities/Projectile';
import type { RewardPouch } from '../entities/RewardPouch';
import type { XpGem } from '../entities/XpGem';
import type { ActiveGrenadeVisual, DroneVisualState, OrbitalBladeVisual } from './WeaponSystem';

interface BillboardSlot {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly shadow: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  currentTexKey: string;
  isFlashing: boolean;
}

interface Grenade3DSlot {
  readonly bodyGroup: THREE.Group;
  readonly shadow: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  readonly zoneMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly zoneMat: THREE.MeshBasicMaterial;
}

interface Drone3DSlot {
  readonly group: THREE.Group;
  readonly shadow: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  readonly rotors: THREE.Object3D[];
  readonly turret: THREE.Group;
  readonly light: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  currentYaw: number;
  currentBank: number;
}

interface NunchakuChain3DSlot {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly texture: THREE.Texture | null;
}

let sharedWebGLRenderer: THREE.WebGLRenderer | null = null;

/**
 * Renderizador 3D HD-2D (Estilo Octopath Traveler / Pokébonk) construído com Three.js.
 * - O cenário (chão, muralhas com ameias, pilares rúnicos, árvores, iluminação dinâmica e neblina)
 *   é renderizado como geometria 3D real com câmera em perspectiva inclinada (~40°).
 * - Personagens, inimigos, projéteis, lâminas orbitais e gemas de XP são renderizados como
 *   Sprites 2D em Pixel Art (Billboards) posicionados em pé dentro do mundo 3D.
 */
export class World3DRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene3D: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly playerLight: THREE.PointLight;

  private readonly texMap = new Map<string, THREE.Texture>();
  private playerBillboard!: BillboardSlot;
  private readonly enemyBillboards: BillboardSlot[] = [];
  private readonly projectileBillboards: BillboardSlot[] = [];
  private readonly orbitalBillboards: BillboardSlot[] = [];
  private readonly orbitalChains: NunchakuChain3DSlot[] = [];
  private readonly gemBillboards: BillboardSlot[] = [];
  private readonly pouchBillboards: BillboardSlot[] = [];
  private readonly grenadeSlots: Grenade3DSlot[] = [];
  private droneSlot!: Drone3DSlot;
  private fountainAnim: {
    readonly surfaceTex: THREE.Texture;
    readonly sparkleTex: THREE.Texture;
    readonly fallTex: THREE.Texture;
    readonly jet: THREE.Mesh;
  } | null = null;

  private novaMesh!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private novaMat!: THREE.MeshBasicMaterial;
  private readonly debugGroup = new THREE.Group();
  private playerDebugRing!: THREE.LineLoop;
  private readonly enemyDebugRings: THREE.LineLoop[] = [];
  private readonly orbitalDebugRings: THREE.LineLoop[] = [];

  private readonly tempVec3 = new THREE.Vector3();
  private readonly cameraPitchRad = -0.68; // ~ -39 graus de inclinação 3D (Octopath / Pokébonk)
  
  // Altura e distância base da câmera (zoom factor)
  // Max zoom in: escala 1.0 (altura 235, distância 275 - configuração anterior)
  // Padrão novo: um pouco mais distante (escala ~1.20)
  // Max zoom out: um pouco mais distante que o novo padrão (escala ~1.40)
  private readonly baseCamHeight = 235;
  private readonly baseCamDistanceZ = 275;
  private currentZoomFactor = 1.2; // Novo padrão mais distante
  private targetZoomFactor = 1.2;
  private readonly minZoomFactor = 1.0; // Máximo zoom in (como estava antes)
  private readonly maxZoomFactor = 1.45; // Máximo zoom out (um pouco mais que o novo padrão)

  public constructor(phaserScene: Phaser.Scene, arena: ArenaConfig) {
    const canvas = document.getElementById('three-world-canvas') as HTMLCanvasElement;
    if (!sharedWebGLRenderer) {
      sharedWebGLRenderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        powerPreference: 'high-performance',
      });
      sharedWebGLRenderer.setClearColor(0x090c14, 1);
    }
    this.renderer = sharedWebGLRenderer;

    this.scene3D = new THREE.Scene();
    this.scene3D.fog = new THREE.FogExp2(0x090c14, 0.00115);

    const initialW = window.innerWidth || GAME_RESOLUTION.WIDTH;
    const initialH = window.innerHeight || GAME_RESOLUTION.HEIGHT;

    this.camera = new THREE.PerspectiveCamera(
      38,
      initialW / initialH,
      10,
      2200,
    );
    const initialCamHeight = this.baseCamHeight * this.currentZoomFactor;
    const initialCamDistZ = this.baseCamDistanceZ * this.currentZoomFactor;
    this.camera.position.set(arena.width / 2, initialCamHeight, arena.height / 2 + initialCamDistZ);
    this.camera.lookAt(arena.width / 2, 10, arena.height / 2 - 14);
    this.camera.updateMatrixWorld();

    // Iluminação 3D estilo HD-2D (Luz atmosférica + Sol direcional quente + Luz arcana no herói)
    const hemiLight = new THREE.HemisphereLight(0x90caf9, 0x1b2436, 0.95);
    this.scene3D.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xffe0b2, 1.35);
    dirLight.position.set(arena.width * 0.3, 480, arena.height * 0.85);
    this.scene3D.add(dirLight);

    this.playerLight = new THREE.PointLight(0x5ce6ff, 2.2, 260, 1.4);
    this.playerLight.position.set(arena.width / 2, 32, arena.height / 2);
    this.scene3D.add(this.playerLight);

    this.importPhaserCanvasTextures(phaserScene);
    this.build3DArenaEnvironment(arena);
    this.preallocateBillboardPools();
    this.buildDebugFootprintMeshes(arena);

    this.syncCanvasSizeWithPhaser(phaserScene);
    window.addEventListener('resize', this.onWindowResize);
    window.addEventListener('wheel', this.onWindowWheel, { passive: false });

    phaserScene.events.once('shutdown', () => {
      window.removeEventListener('resize', this.onWindowResize);
      window.removeEventListener('wheel', this.onWindowWheel);
      this.disposeSceneResources();
    });
  }

  private readonly onWindowWheel = (e: WheelEvent): void => {
    // Zoom in quando scrolla para cima (deltaY < 0), zoom out quando scrolla para baixo (deltaY > 0)
    const zoomStep = 0.05;
    if (e.deltaY < 0) {
      this.targetZoomFactor = Math.max(this.minZoomFactor, this.targetZoomFactor - zoomStep);
    } else if (e.deltaY > 0) {
      this.targetZoomFactor = Math.min(this.maxZoomFactor, this.targetZoomFactor + zoomStep);
    }
  };

  private readonly onWindowResize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (width > 0 && height > 0) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height, false);
    }
  };

  private syncCanvasSizeWithPhaser(phaserScene: Phaser.Scene): void {
    const width = window.innerWidth || phaserScene.scale.width;
    const height = window.innerHeight || phaserScene.scale.height;
    this.renderer.setSize(width, height, false);
    setTimeout(() => this.onWindowResize(), 20);
    phaserScene.scale.on('resize', this.onWindowResize);
  }

  private importPhaserCanvasTextures(phaserScene: Phaser.Scene): void {
    const keys = Object.values(TEXTURE_KEYS);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i]!;
      const phaserTex = phaserScene.textures.get(key);
      const sourceImage = phaserTex?.getSourceImage() as
        | HTMLCanvasElement
        | HTMLImageElement
        | undefined;
      if (!sourceImage) continue;

      const threeTex = new THREE.Texture(sourceImage);
      threeTex.magFilter = THREE.NearestFilter;
      threeTex.minFilter = THREE.NearestFilter;
      threeTex.colorSpace = THREE.SRGBColorSpace;
      threeTex.needsUpdate = true;
      this.texMap.set(key, threeTex);
    }
  }

  private build3DArenaEnvironment(arena: ArenaConfig): void {
    const { width, wallThickness } = arena;
    const northDepth = arena.northWallDepth ?? wallThickness;

    this.buildCollegeGround(arena, northDepth);
    this.buildCollegeBoundaryWalls(arena, northDepth);
    this.buildUniversityFacade(width);
    this.buildCollegeProps(arena);
  }

  private createRepeatTexture(key: string, repeatX: number, repeatY: number): THREE.Texture | null {
    const tex = this.texMap.get(key)?.clone();
    if (!tex) return null;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Gramado, praça de blocos de pedra e caminhos pavimentados norte-sul.
   */
  private buildCollegeGround(arena: ArenaConfig, northDepth: number): void {
    const { width, height } = arena;

    const grassGeo = new THREE.PlaneGeometry(width, height);
    grassGeo.rotateX(-Math.PI / 2);
    const grass = new THREE.Mesh(
      grassGeo,
      new THREE.MeshStandardMaterial({
        map: this.createRepeatTexture(TEXTURE_KEYS.GRASS_TILE, width / 32, height / 32),
        roughness: 0.95,
        metalness: 0.02,
      }),
    );
    grass.position.set(width / 2, 0, height / 2);
    this.scene3D.add(grass);

    const addPaved = (cx: number, cz: number, w: number, d: number, y: number): void => {
      const geo = new THREE.PlaneGeometry(w, d);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          map: this.createRepeatTexture(TEXTURE_KEYS.PAVER_TILE, w / 32, d / 32),
          roughness: 0.85,
          metalness: 0.05,
        }),
      );
      mesh.position.set(cx, y, cz);
      this.scene3D.add(mesh);
    };

    // Caminhos de pedra naturais (irregulares, com grama entre as lajes) fora da praça
    const plaza = arena.plaza;
    if (plaza) {
      this.buildNaturalStonePaths(arena, northDepth);

      // Meio-fio escuro sob o piso da praça + piso de blocos/tijolos de pedra
      const curbGeo = new THREE.PlaneGeometry(plaza.halfWidth * 2 + 16, plaza.halfHeight * 2 + 16);
      curbGeo.rotateX(-Math.PI / 2);
      const curb = new THREE.Mesh(curbGeo, new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.9 }));
      curb.position.set(plaza.centerX, 0.08, plaza.centerY);
      this.scene3D.add(curb);
      addPaved(plaza.centerX, plaza.centerY, plaza.halfWidth * 2, plaza.halfHeight * 2, 0.12);
    }
  }

  /**
   * Caminhos de pedra naturais: lajes individuais com formato/rotação/tom variados, bordas esfarrapadas
   * e buracos onde a grama aparece. Cobre a trilha norte-sul fora da praça, a "saia" de pedras ao redor
   * da praça e as entradas dos portões laterais e sul. Determinístico (PRNG com semente fixa).
   */
  private buildNaturalStonePaths(arena: ArenaConfig, northDepth: number): void {
    const { width, height, wallThickness } = arena;
    const plaza = arena.plaza;
    if (!plaza) return;

    let seed = 0x1f3a9;
    const rand = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    interface Slab {
      x: number;
      z: number;
      w: number;
      d: number;
      rot: number;
      shade: number;
    }
    const slabs: Slab[] = [];
    const pushSlab = (x: number, z: number, scale = 1): void => {
      if (x < wallThickness + 8 || x > width - wallThickness - 8) return;
      if (z < northDepth + 2 || z > height - wallThickness - 4) return;
      slabs.push({
        x,
        z,
        w: (11 + rand() * 7) * scale,
        d: (8 + rand() * 5) * scale,
        rot: (rand() - 0.5) * 0.5,
        shade: 0.72 + rand() * 0.4,
      });
    };

    const cx = width / 2;
    const cellW = 18;
    const cellD = 13;

    // Trilha vertical sinuosa com bordas irregulares e buracos
    const addTrail = (z0: number, z1: number, halfW: number): void => {
      for (let z = z0 + cellD / 2; z < z1; z += cellD) {
        const meander = Math.sin(z * 0.012) * 12;
        const halfNow = halfW + Math.sin(z * 0.031 + 1.7) * 10;
        for (let x = -halfNow; x <= halfNow; x += cellW) {
          const edge = Math.abs(x) / halfNow;
          let keep = edge < 0.3 ? 0.92 : 1.12 - edge * 0.95;
          if (Math.sin(z * 0.045 + x * 0.021) > 0.72) keep *= 0.18;
          if (rand() < keep) {
            pushSlab(cx + meander + x + (rand() - 0.5) * 5, z + (rand() - 0.5) * 4);
          }
        }
      }
    };
    addTrail(northDepth + 4, plaza.centerY - plaza.halfHeight - 8, 64);
    addTrail(plaza.centerY + plaza.halfHeight + 8, height - wallThickness - 4, 64);

    // Lajes soltas ao redor do perímetro da praça (a pedra "vaza" para a grama)
    for (let k = 0; k < 110; k++) {
      const side = Math.floor(rand() * 4);
      const out = 16 + rand() * rand() * 80;
      const t = rand() * 2 - 1;
      let x = plaza.centerX;
      let z = plaza.centerY;
      if (side === 0) {
        x += t * (plaza.halfWidth + out);
        z -= plaza.halfHeight + out;
      } else if (side === 1) {
        x += t * (plaza.halfWidth + out);
        z += plaza.halfHeight + out;
      } else if (side === 2) {
        x -= plaza.halfWidth + out;
        z += t * (plaza.halfHeight + out);
      } else {
        x += plaza.halfWidth + out;
        z += t * (plaza.halfHeight + out);
      }
      pushSlab(x, z, 0.9);
    }

    // Aprons de pedras espalhadas diante dos portões oeste, leste e sul
    const gateZ = plaza.centerY;
    const addApron = (gx: number, gz: number, dirX: number, dirZ: number, spread: number): void => {
      for (let k = 0; k < 34; k++) {
        const dist = 10 + rand() * rand() * 110;
        const lateral = (rand() * 2 - 1) * spread * (1 - dist / 220);
        pushSlab(gx + dirX * dist + dirZ * lateral, gz + dirZ * dist + dirX * lateral, 0.95);
      }
    };
    addApron(wallThickness + 6, gateZ, 1, 0, 90);
    addApron(width - wallThickness - 6, gateZ, -1, 0, 90);
    addApron(cx, height - wallThickness - 6, 0, -1, 130);

    if (slabs.length === 0) return;

    const slabMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.03 });
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1.6, 1), slabMat, slabs.length);
    const dummy = new THREE.Object3D();
    const baseColor = new THREE.Color(0x7d8494);
    const tint = new THREE.Color();
    for (let i = 0; i < slabs.length; i++) {
      const s = slabs[i]!;
      dummy.position.set(s.x, 0.8, s.z);
      dummy.rotation.set(0, s.rot, 0);
      dummy.scale.set(s.w, 1, s.d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      tint.copy(baseColor).multiplyScalar(s.shade);
      mesh.setColorAt(i, tint);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.scene3D.add(mesh);
  }

  /**
   * Muros baixos de tijolo ao redor do terreno (oeste, leste, sul) com portões de ferro fechados.
   * O lado norte é ocupado pela fachada da universidade.
   */
  private buildCollegeBoundaryWalls(arena: ArenaConfig, northDepth: number): void {
    const { width, height, wallThickness } = arena;
    const wallHeight = 30;
    const gateCenterZ = arena.plaza?.centerY ?? height / 2;
    const sideGateLength = 200;
    const southGateLength = 285;

    const brickMat = (len: number): THREE.MeshStandardMaterial =>
      new THREE.MeshStandardMaterial({
        map: this.createRepeatTexture(TEXTURE_KEYS.BRICK_WALL_TILE, len / 32, wallHeight / 32),
        roughness: 0.85,
      });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x9aa3b2, roughness: 0.6 });

    // Segmento de muro ao longo de X (alongX = true) ou Z
    const addWall = (alongX: boolean, centerX: number, centerZ: number, length: number): void => {
      if (length <= 0) return;
      const sx = alongX ? length : wallThickness;
      const sz = alongX ? wallThickness : length;
      const body = new THREE.Mesh(new THREE.BoxGeometry(sx, wallHeight, sz), brickMat(length));
      body.position.set(centerX, wallHeight / 2, centerZ);
      this.scene3D.add(body);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(sx + (alongX ? 0 : 6), 5, sz + (alongX ? 6 : 0)), capMat);
      cap.position.set(centerX, wallHeight + 2.5, centerZ);
      this.scene3D.add(cap);
    };

    // Oeste e leste: do prédio até o muro sul, com abertura de portão
    const sideStart = northDepth - 40;
    const sideEnd = height;
    for (const wx of [wallThickness / 2, width - wallThickness / 2]) {
      const gateStart = gateCenterZ - sideGateLength / 2;
      const gateEnd = gateCenterZ + sideGateLength / 2;
      addWall(false, wx, (sideStart + gateStart) / 2, gateStart - sideStart);
      addWall(false, wx, (gateEnd + sideEnd) / 2, sideEnd - gateEnd);
    }

    // Sul: abertura de portão central
    const southZ = height - wallThickness / 2;
    const southGateStart = width / 2 - southGateLength / 2;
    const southGateEnd = width / 2 + southGateLength / 2;
    addWall(true, southGateStart / 2, southZ, southGateStart);
    addWall(true, (southGateEnd + width) / 2, southZ, width - southGateEnd);

    // Pilares de tijolo intermediários ao longo dos muros
    const pierMat = new THREE.MeshStandardMaterial({
      map: this.createRepeatTexture(TEXTURE_KEYS.BRICK_WALL_TILE, 1.25, 1.6),
      roughness: 0.85,
    });
    const pierGeo = new THREE.BoxGeometry(wallThickness + 8, wallHeight + 12, wallThickness + 8);
    const pierCapGeo = new THREE.BoxGeometry(wallThickness + 14, 5, wallThickness + 14);
    const addPier = (px: number, pz: number): void => {
      const pier = new THREE.Mesh(pierGeo, pierMat);
      pier.position.set(px, (wallHeight + 12) / 2, pz);
      this.scene3D.add(pier);
      const cap = new THREE.Mesh(pierCapGeo, capMat);
      cap.position.set(px, wallHeight + 14.5, pz);
      this.scene3D.add(cap);
    };
    for (let z = sideStart + 120; z < height - 80; z += 240) {
      if (Math.abs(z - gateCenterZ) < sideGateLength / 2 + 40) continue;
      addPier(wallThickness / 2, z);
      addPier(width - wallThickness / 2, z);
    }
    for (let x = 120; x < width - 80; x += 240) {
      if (Math.abs(x - width / 2) < southGateLength / 2 + 40) continue;
      addPier(x, southZ);
    }
    // Cantos sul
    addPier(wallThickness / 2, southZ);
    addPier(width - wallThickness / 2, southZ);

    // Portões de ferro fechados (oeste, leste, sul)
    this.buildIronGate(wallThickness / 2, gateCenterZ, sideGateLength, true);
    this.buildIronGate(width - wallThickness / 2, gateCenterZ, sideGateLength, true);
    this.buildIronGate(width / 2, southZ, southGateLength, false);
  }

  /**
   * Portão duplo de ferro fechado entre dois pilares de pedra.
   */
  private buildIronGate(x: number, z: number, length: number, alongZ: boolean): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    if (alongZ) group.rotation.y = Math.PI / 2;

    const gateHeight = 46;
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xaab2c0, roughness: 0.6 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1d222c, roughness: 0.5, metalness: 0.5 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.4, metalness: 0.6 });

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(16, gateHeight + 22, 20), stoneMat);
      post.position.set(side * (length / 2 + 4), (gateHeight + 22) / 2, 0);
      group.add(post);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(6, 8, 6), stoneMat);
      ball.position.set(side * (length / 2 + 4), gateHeight + 28, 0);
      group.add(ball);
    }

    // Moldura superior e inferior + travessa central
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(length, 3, 3), ironMat);
    topRail.position.y = gateHeight;
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(length, 2.4, 2.4), ironMat);
    midRail.position.y = gateHeight * 0.55;
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(length, 3, 3), ironMat);
    botRail.position.y = 5;
    group.add(topRail, midRail, botRail);

    // Barras verticais com ponta dourada; folhas separadas por uma fresta central
    const barGeo = new THREE.BoxGeometry(1.8, gateHeight, 1.8);
    const tipGeo = new THREE.ConeGeometry(2.2, 5, 4);
    const barCount = Math.floor(length / 8);
    for (let i = 0; i <= barCount; i++) {
      const bx = -length / 2 + (i * length) / barCount;
      if (Math.abs(bx) < 1.5) continue;
      const bar = new THREE.Mesh(barGeo, ironMat);
      bar.position.set(bx, gateHeight / 2, 0);
      const tip = new THREE.Mesh(tipGeo, goldMat);
      tip.position.set(bx, gateHeight + 2.5, 0);
      group.add(bar, tip);
    }
    // Medalhão central dourado
    const medallion = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 2.4, 12), goldMat);
    medallion.rotation.x = Math.PI / 2;
    medallion.position.set(0, gateHeight * 0.55, 0);
    group.add(medallion);

    this.scene3D.add(group);
  }

  /**
   * Fachada da universidade (norte): prédio de tijolos, janelas iluminadas, pórtico com colunas brancas,
   * frontão, torre do relógio e portas principais fechadas.
   */
  private buildUniversityFacade(width: number): void {
    const cx = width / 2;
    const bodyDepth = 150;
    const bodyHeight = 112;
    const group = new THREE.Group();

    const brickMat = new THREE.MeshStandardMaterial({
      map: this.createRepeatTexture(TEXTURE_KEYS.BRICK_WALL_TILE, width / 32, bodyHeight / 32),
      roughness: 0.85,
    });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xb4bcc8, roughness: 0.6 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe6e9ef, roughness: 0.5 });
    const slateMat = new THREE.MeshStandardMaterial({ color: 0x3a4350, roughness: 0.8, flatShading: true });

    // Corpo principal, plinto de pedra, cornija e telhado
    const body = new THREE.Mesh(new THREE.BoxGeometry(width, bodyHeight, bodyDepth), brickMat);
    body.position.set(cx, bodyHeight / 2, bodyDepth / 2);
    group.add(body);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(width, 10, bodyDepth + 6), stoneMat);
    plinth.position.set(cx, 5, (bodyDepth + 6) / 2);
    group.add(plinth);

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(width, 6, bodyDepth + 10), stoneMat);
    cornice.position.set(cx, bodyHeight + 3, (bodyDepth + 10) / 2 - 2);
    group.add(cornice);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(width - 24, 12, bodyDepth - 20), slateMat);
    roof.position.set(cx, bodyHeight + 12, (bodyDepth - 20) / 2 + 6);
    group.add(roof);

    // Janelas (2 andares) em InstancedMesh; metade acesa em tom quente
    const entranceHalf = 200;
    const windowXs: number[] = [];
    for (let x = 56; x < width - 40; x += 56) {
      if (Math.abs(x - cx) < entranceHalf) continue;
      windowXs.push(x);
    }
    const rowYs = [30, 74];
    const frameGeo = new THREE.BoxGeometry(20, 30, 2);
    const glassGeo = new THREE.BoxGeometry(14, 24, 2.4);
    const frames = new THREE.InstancedMesh(frameGeo, whiteMat, windowXs.length * rowYs.length);
    const glass = new THREE.InstancedMesh(
      glassGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      windowXs.length * rowYs.length,
    );
    const dummy = new THREE.Object3D();
    const litColor = new THREE.Color(0xf2c46b);
    const darkColor = new THREE.Color(0x1f3149);
    let instance = 0;
    for (let r = 0; r < rowYs.length; r++) {
      for (let i = 0; i < windowXs.length; i++) {
        dummy.position.set(windowXs[i]!, rowYs[r]!, bodyDepth + 1);
        dummy.updateMatrix();
        frames.setMatrixAt(instance, dummy.matrix);
        dummy.position.z = bodyDepth + 1.6;
        dummy.updateMatrix();
        glass.setMatrixAt(instance, dummy.matrix);
        glass.setColorAt(instance, (i * 7 + r * 3) % 5 < 2 ? litColor : darkColor);
        instance++;
      }
    }
    frames.instanceMatrix.needsUpdate = true;
    glass.instanceMatrix.needsUpdate = true;
    if (glass.instanceColor) glass.instanceColor.needsUpdate = true;
    group.add(frames, glass);

    // Bloco central do pórtico (projeta-se para a frente)
    const porticoWidth = 460;
    const porticoDepth = 40;
    const porticoHeight = 126;
    const portico = new THREE.Mesh(
      new THREE.BoxGeometry(porticoWidth, porticoHeight, porticoDepth),
      new THREE.MeshStandardMaterial({
        map: this.createRepeatTexture(TEXTURE_KEYS.BRICK_WALL_TILE, porticoWidth / 32, porticoHeight / 32),
        roughness: 0.85,
      }),
    );
    portico.position.set(cx, porticoHeight / 2, bodyDepth + porticoDepth / 2 - 4);
    group.add(portico);
    const frontZ = bodyDepth + porticoDepth - 4;

    // Seis colunas brancas, entablamento e frontão triangular
    const columnGeo = new THREE.CylinderGeometry(6.5, 7.5, 96, 12);
    const columnBaseGeo = new THREE.BoxGeometry(18, 5, 18);
    for (let i = 0; i < 6; i++) {
      const colX = cx - 200 + i * 80;
      const column = new THREE.Mesh(columnGeo, whiteMat);
      column.position.set(colX, 10 + 48, frontZ + 14);
      group.add(column);
      const base = new THREE.Mesh(columnBaseGeo, stoneMat);
      base.position.set(colX, 12.5, frontZ + 14);
      group.add(base);
      const capital = new THREE.Mesh(columnBaseGeo, stoneMat);
      capital.position.set(colX, 108, frontZ + 14);
      group.add(capital);
    }
    const entablature = new THREE.Mesh(new THREE.BoxGeometry(porticoWidth + 20, 14, 38), whiteMat);
    entablature.position.set(cx, 117, frontZ + 6);
    group.add(entablature);

    const pedimentGeo = new THREE.CylinderGeometry(1, 1, 14, 3);
    pedimentGeo.rotateX(-Math.PI / 2);
    const pediment = new THREE.Mesh(pedimentGeo, whiteMat);
    const pedimentHeight = 62;
    pediment.scale.set((porticoWidth + 30) / Math.sqrt(3), pedimentHeight / 1.5, 1);
    pediment.position.set(cx, 124 + (pedimentHeight / 1.5) * 0.5, frontZ + 6);
    group.add(pediment);

    // Portas principais fechadas (madeira escura com arco)
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x4a2f1c, roughness: 0.7 });
    const doorTrim = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.4, metalness: 0.5 });
    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(54, 62, 3), doorMat);
      leaf.position.set(cx + side * 28, 41, frontZ + 0.8);
      group.add(leaf);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(2, 8, 3), doorTrim);
      handle.position.set(cx + side * 6, 40, frontZ + 3);
      group.add(handle);
    }
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(122, 5, 4), stoneMat);
    doorFrame.position.set(cx, 75, frontZ + 1);
    group.add(doorFrame);

    // Degraus de entrada
    for (let s = 0; s < 3; s++) {
      const stepHeight = (s + 1) * 3;
      const step = new THREE.Mesh(new THREE.BoxGeometry(300 - s * 24, stepHeight, 12), stoneMat);
      step.position.set(cx, stepHeight / 2, frontZ + 24 - s * 8);
      group.add(step);
    }

    // Torre do relógio sobre o pórtico
    const towerBaseY = bodyHeight + 18;
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(54, 72, 54),
      new THREE.MeshStandardMaterial({
        map: this.createRepeatTexture(TEXTURE_KEYS.BRICK_WALL_TILE, 1.7, 2.3),
        roughness: 0.85,
      }),
    );
    tower.position.set(cx, towerBaseY + 36, 70);
    group.add(tower);
    const towerCap = new THREE.Mesh(new THREE.BoxGeometry(62, 5, 62), stoneMat);
    towerCap.position.set(cx, towerBaseY + 74.5, 70);
    group.add(towerCap);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(40, 46, 4), slateMat);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(cx, towerBaseY + 100, 70);
    group.add(spire);
    const clockFace = new THREE.Mesh(
      new THREE.CircleGeometry(16, 20),
      new THREE.MeshBasicMaterial({ color: 0xf1ece0 }),
    );
    clockFace.position.set(cx, towerBaseY + 44, 70 + 27.4);
    group.add(clockFace);
    const handMat = new THREE.MeshBasicMaterial({ color: 0x1b1f27 });
    const hourHand = new THREE.Mesh(new THREE.BoxGeometry(2, 9, 0.6), handMat);
    hourHand.position.set(cx, towerBaseY + 47, 70 + 27.9);
    const minuteHand = new THREE.Mesh(new THREE.BoxGeometry(1.4, 13, 0.6), handMat);
    minuteHand.position.set(cx + 5, towerBaseY + 45, 70 + 27.9);
    minuteHand.rotation.z = -Math.PI / 3;
    group.add(hourHand, minuteHand);

    this.scene3D.add(group);
  }

  /**
   * Fonte, cercas, postes de luz, pedras, pilares e árvores definidos em arena.obstacles.
   */
  private buildCollegeProps(arena: ArenaConfig): void {
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x3d4b66, roughness: 0.5, metalness: 0.5 });
    const fenceHeight = 46;
    const railGeoH = new THREE.BoxGeometry(20.4, 2.2, 2.2);
    const railGeoV = new THREE.BoxGeometry(2.2, 2.2, 20.4);
    const barGeo = new THREE.BoxGeometry(1.8, fenceHeight - 6, 1.8);
    const barTipGeo = new THREE.ConeGeometry(2.0, 5, 4);
    const fencePostGeo = new THREE.BoxGeometry(4.2, fenceHeight + 4, 4.2);
    const fenceFinialGeo = new THREE.SphereGeometry(3.2, 8, 6);

    const lampIronMat = new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.5, metalness: 0.5 });
    const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd98a });
    const lampPoleGeo = new THREE.CylinderGeometry(1.6, 2.2, 50, 8);
    const lampBaseGeo = new THREE.CylinderGeometry(4.2, 5, 7, 8);
    const lampHeadGeo = new THREE.BoxGeometry(7, 9, 7);
    const lampCapGeo = new THREE.ConeGeometry(6, 5, 4);
    const lampPoolGeo = new THREE.CircleGeometry(46, 28);
    lampPoolGeo.rotateX(-Math.PI / 2);

    // Poça de luz com degradê radial suave (sem borda marcada)
    const poolCanvas = document.createElement('canvas');
    poolCanvas.width = 128;
    poolCanvas.height = 128;
    const poolCtx = poolCanvas.getContext('2d');
    if (poolCtx) {
      const grad = poolCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255,255,255,0.9)');
      grad.addColorStop(0.45, 'rgba(255,255,255,0.35)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      poolCtx.fillStyle = grad;
      poolCtx.fillRect(0, 0, 128, 128);
    }
    const poolTex = new THREE.CanvasTexture(poolCanvas);
    poolTex.colorSpace = THREE.SRGBColorSpace;
    const lampPoolMat = new THREE.MeshBasicMaterial({
      color: 0xffd98a,
      map: poolTex,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Cone de luz volumétrico muito suave: a intensidade esvanece nas silhuetas (efeito fresnel),
    // eliminando as linhas das bordas, e também com a altura em direção ao chão.
    const lampBeamHeight = 58;
    const lampBeamGeo = new THREE.ConeGeometry(44, lampBeamHeight, 32, 1, true);
    const lampBeamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(0xffd98a) },
        uIntensity: { value: 0.24 },
        uHeight: { value: lampBeamHeight },
      },
      vertexShader: `
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying float vH;
        uniform float uHeight;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormalV = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          vH = clamp(position.y / uHeight + 0.5, 0.0, 1.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying float vH;
        uniform vec3 uColor;
        uniform float uIntensity;
        void main() {
          float facing = abs(dot(normalize(vNormalV), normalize(vViewDir)));
          float edgeSoft = pow(facing, 1.5);
          float heightFade = vH * vH;
          gl_FragColor = vec4(uColor, edgeSoft * heightFade * uIntensity);
        }
      `,
    });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.95, flatShading: true });

    for (let i = 0; i < arena.obstacles.length; i++) {
      const obs = arena.obstacles[i];
      if (!obs) continue;

      switch (obs.kind) {
        case 'pillar':
          this.build3DPillar(obs.x, obs.y);
          break;
        case 'tree':
          this.build3DTree(obs.x, obs.y);
          break;
        case 'fountain':
          this.build3DFountain(obs.x, obs.y);
          break;
        case 'fence': {
          const horizontal = obs.visualWidth >= obs.visualHeight;
          const seg = new THREE.Group();
          seg.position.set(obs.x, 0, obs.y);
          // Três travessas contínuas (as pontas se encontram entre segmentos vizinhos)
          for (const railY of [fenceHeight - 6, fenceHeight * 0.5, 6]) {
            const rail = new THREE.Mesh(horizontal ? railGeoH : railGeoV, ironMat);
            rail.position.y = railY;
            seg.add(rail);
          }
          // Poste grosso com ponteira no centro de cada segmento + barras com ponta de lança
          const post = new THREE.Mesh(fencePostGeo, ironMat);
          post.position.y = (fenceHeight + 4) / 2;
          const finial = new THREE.Mesh(fenceFinialGeo, ironMat);
          finial.position.y = fenceHeight + 6;
          seg.add(post, finial);
          for (const off of [-5, 5]) {
            const bar = new THREE.Mesh(barGeo, ironMat);
            bar.position.set(horizontal ? off : 0, (fenceHeight - 6) / 2 + 3, horizontal ? 0 : off);
            const tip = new THREE.Mesh(barTipGeo, ironMat);
            tip.position.set(horizontal ? off : 0, fenceHeight - 1.5, horizontal ? 0 : off);
            seg.add(bar, tip);
          }
          this.scene3D.add(seg);
          break;
        }
        case 'lamp': {
          const lamp = new THREE.Group();
          lamp.position.set(obs.x, 0, obs.y);
          const pool = new THREE.Mesh(lampPoolGeo, lampPoolMat);
          pool.position.y = 0.3;
          const base = new THREE.Mesh(lampBaseGeo, lampIronMat);
          base.position.y = 3.5;
          const pole = new THREE.Mesh(lampPoleGeo, lampIronMat);
          pole.position.y = 32;
          const head = new THREE.Mesh(lampHeadGeo, lampGlowMat);
          head.position.y = 61;
          const cap = new THREE.Mesh(lampCapGeo, lampIronMat);
          cap.rotation.y = Math.PI / 4;
          cap.position.y = 68;
          const beam = new THREE.Mesh(lampBeamGeo, lampBeamMat);
          beam.position.y = lampBeamHeight / 2 + 2;
          lamp.add(pool, base, pole, head, cap, beam);
          this.scene3D.add(lamp);
          break;
        }
        case 'rock': {
          const r = obs.footprintRadiusX;
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 1.05, 0), rockMat);
          rock.scale.set(1.0, 0.68, 0.85);
          rock.rotation.y = (obs.x * 0.017 + obs.y * 0.011) % (Math.PI * 2);
          rock.position.set(obs.x, r * 0.5, obs.y);
          this.scene3D.add(rock);
          const shadow = this.createShadowDisc(r * 1.3);
          shadow.position.set(obs.x, 0.2, obs.y);
          this.scene3D.add(shadow);
          break;
        }
      }
    }
  }

  /**
   * Cria uma textura pixel art (NearestFilter, repetível) a partir de um desenho em canvas 2D.
   */
  private createPixelCanvasTexture(
    w: number,
    h: number,
    repeatX: number,
    repeatY: number,
    draw: (ctx: CanvasRenderingContext2D) => void,
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      draw(ctx);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private build3DFountain(x: number, z: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9aa3b2, roughness: 0.65, flatShading: true });
    const lightStoneMat = new THREE.MeshStandardMaterial({ color: 0xc3cad6, roughness: 0.55, flatShading: true });

    // Texturas pixel art de água: superfície (ondulações), brilhos e cortina de queda
    const surfaceTex = this.createPixelCanvasTexture(32, 32, 3, 3, (ctx) => {
      ctx.fillStyle = '#2b6aa3';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#3a82bf';
      for (let row = 0; row < 8; row++) {
        const y = row * 4 + 1;
        const off = (row * 7) % 16;
        ctx.fillRect(off, y, 9, 1);
        ctx.fillRect((off + 16) % 32, y + 2, 7, 1);
      }
      ctx.fillStyle = '#5fb4e6';
      for (let row = 0; row < 8; row++) {
        const y = row * 4;
        const off = (row * 11 + 3) % 28;
        ctx.fillRect(off, y, 4, 1);
      }
    });
    const sparkleTex = this.createPixelCanvasTexture(32, 32, 2, 2, (ctx) => {
      ctx.clearRect(0, 0, 32, 32);
      ctx.fillStyle = 'rgba(214,240,255,0.95)';
      const pts: ReadonlyArray<readonly [number, number]> = [
        [4, 5], [19, 3], [27, 12], [11, 17], [23, 24], [6, 28], [15, 9], [30, 29],
      ];
      for (const [px, py] of pts) {
        ctx.fillRect(px, py, 2, 1);
        ctx.fillRect(px, py + 1, 1, 1);
      }
    });
    const fallTex = this.createPixelCanvasTexture(16, 32, 4, 1, (ctx) => {
      ctx.clearRect(0, 0, 16, 32);
      for (let col = 0; col < 16; col += 2) {
        ctx.fillStyle = col % 4 === 0 ? 'rgba(120,190,235,0.85)' : 'rgba(190,230,255,0.9)';
        const len = 14 + ((col * 5) % 12);
        const start = (col * 3) % 32;
        ctx.fillRect(col, start, 1, Math.min(len, 32 - start));
        if (start + len > 32) ctx.fillRect(col, 0, 1, start + len - 32);
      }
    });

    const surfaceMat = new THREE.MeshBasicMaterial({ map: surfaceTex, transparent: true, opacity: 0.95 });
    const sparkleMat = new THREE.MeshBasicMaterial({
      map: sparkleTex,
      transparent: true,
      depthWrite: false,
    });
    const fallMat = new THREE.MeshBasicMaterial({
      map: fallTex,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Bacia de pedra com anel superior e água visível acima do tampo
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(48, 50, 12, 16), stoneMat);
    basin.position.y = 6;
    const rimGeo = new THREE.RingGeometry(42, 49, 16);
    rimGeo.rotateX(-Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, lightStoneMat);
    rim.position.y = 12.2;
    const waterGeo = new THREE.CircleGeometry(43, 24);
    waterGeo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(waterGeo, surfaceMat);
    water.position.y = 12.5;
    const sparkleGeo = new THREE.CircleGeometry(43, 24);
    sparkleGeo.rotateX(-Math.PI / 2);
    const sparkle = new THREE.Mesh(sparkleGeo, sparkleMat);
    sparkle.position.y = 12.9;
    group.add(basin, rim, water, sparkle);

    // Pedestal, bacia superior com água e coluna central
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(7, 9, 24, 10), stoneMat);
    pedestal.position.y = 22;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(21, 12, 7, 12), lightStoneMat);
    bowl.position.y = 34;
    const bowlWaterGeo = new THREE.CircleGeometry(18.5, 16);
    bowlWaterGeo.rotateX(-Math.PI / 2);
    const bowlWater = new THREE.Mesh(bowlWaterGeo, surfaceMat);
    bowlWater.position.y = 37.9;
    const column = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 4.5, 16, 8), stoneMat);
    column.position.y = 45;
    const topBowl = new THREE.Mesh(new THREE.CylinderGeometry(9, 5, 4, 10), lightStoneMat);
    topBowl.position.y = 54;
    group.add(pedestal, bowl, bowlWater, column, topBowl);

    // Cortina de água caindo da bacia superior até a bacia inferior
    const fallGeo = new THREE.CylinderGeometry(21.5, 25, 25, 24, 1, true);
    const fall = new THREE.Mesh(fallGeo, fallMat);
    fall.position.y = 25;
    group.add(fall);

    // Jato central que sobe e escorre da bacia de cima
    const jetMat = new THREE.MeshBasicMaterial({
      map: fallTex,
      color: 0xdff2ff,
      transparent: true,
      opacity: 0.85,
    });
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 2.6, 15, 8), jetMat);
    jet.position.y = 63;
    group.add(jet);

    group.add(this.createShadowDisc(56));
    this.scene3D.add(group);

    this.fountainAnim = { surfaceTex, sparkleTex, fallTex, jet };
  }

  /**
   * Anima a água da fonte em passos discretos (estilo pixel art): ondulações em deriva diagonal,
   * brilhos em contra-fluxo, cortina de queda descendo e jato pulsando.
   */
  private updateFountainWater(): void {
    const anim = this.fountainAnim;
    if (!anim) return;
    const t = performance.now() / 1000;
    anim.surfaceTex.offset.set(Math.floor(t * 4) / 32, -Math.floor(t * 2.5) / 32);
    anim.sparkleTex.offset.set(-Math.floor(t * 3) / 32, Math.floor(t * 4) / 32);
    anim.fallTex.offset.set(0, Math.floor(t * 14) / 32);
    anim.jet.scale.y = 1 + Math.sin(t * 6) * 0.12;
  }
  private build3DPillar(x: number, z: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const shadow = this.createShadowDisc(18);
    group.add(shadow);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x5c6b84,
      roughness: 0.65,
      metalness: 0.15,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x8294b0,
      roughness: 0.55,
    });
    const runeMat = new THREE.MeshBasicMaterial({
      color: 0x4deeea,
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(24, 9, 24), capMat);
    base.position.y = 4.5;
    group.add(base);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(18, 40, 18), stoneMat);
    shaft.position.y = 29;
    group.add(shaft);

    const runeCore = new THREE.Mesh(new THREE.BoxGeometry(19.2, 10, 6), runeMat);
    runeCore.position.y = 30;
    group.add(runeCore);

    const runeCross = new THREE.Mesh(new THREE.BoxGeometry(6, 10, 19.2), runeMat);
    runeCross.position.y = 30;
    group.add(runeCross);

    const topCap = new THREE.Mesh(new THREE.BoxGeometry(25, 8, 25), capMat);
    topCap.position.y = 53;
    group.add(topCap);

    this.scene3D.add(group);
  }

  private build3DTree(x: number, z: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const shadow = this.createShadowDisc(22);
    group.add(shadow);

    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x5c3d2e,
      roughness: 0.9,
    });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 8.5, 22, 8), trunkMat);
    trunk.position.y = 11;
    group.add(trunk);

    const foliageDark = new THREE.MeshStandardMaterial({
      color: 0x1e4d38,
      roughness: 0.8,
      flatShading: true,
    });
    const foliageMid = new THREE.MeshStandardMaterial({
      color: 0x2d6a4f,
      roughness: 0.75,
      flatShading: true,
    });
    const foliageBright = new THREE.MeshStandardMaterial({
      color: 0x40916c,
      roughness: 0.7,
      flatShading: true,
    });

    const cone1 = new THREE.Mesh(new THREE.ConeGeometry(24, 24, 7), foliageDark);
    cone1.position.y = 28;
    group.add(cone1);

    const cone2 = new THREE.Mesh(new THREE.ConeGeometry(20, 22, 7), foliageMid);
    cone2.position.y = 41;
    group.add(cone2);

    const cone3 = new THREE.Mesh(new THREE.ConeGeometry(14, 18, 7), foliageBright);
    cone3.position.y = 53;
    group.add(cone3);

    this.scene3D.add(group);
  }

  private createShadowDisc(radius: number): THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial> {
    const geo = new THREE.CircleGeometry(radius, 16);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x05070c,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.2;
    return mesh;
  }

  private createBillboardSlot(
    width: number,
    height: number,
    shadowRadius: number,
    initialTexKey: string,
    anchorBottom = true,
  ): BillboardSlot {
    const geo = new THREE.PlaneGeometry(width, height);
    if (anchorBottom) {
      geo.translate(0, height / 2, 0);
    }

    const mat = new THREE.MeshBasicMaterial({
      map: this.texMap.get(initialTexKey) ?? null,
      transparent: true,
      alphaTest: 0.1,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = this.cameraPitchRad;
    mesh.visible = false;
    this.scene3D.add(mesh);

    const shadow = this.createShadowDisc(shadowRadius);
    shadow.visible = false;
    this.scene3D.add(shadow);

    return {
      mesh,
      shadow,
      currentTexKey: initialTexKey,
      isFlashing: false,
    };
  }

  private preallocateBillboardPools(): void {
    this.playerBillboard = this.createBillboardSlot(30, 32, 10, TEXTURE_KEYS.PLAYER_IDLE, true);
    this.playerBillboard.mesh.visible = true;
    this.playerBillboard.mesh.material.depthWrite = true;
    this.playerBillboard.mesh.renderOrder = 25;
    this.playerBillboard.shadow.visible = true;

    for (let i = 0; i < SIMULATION_CONFIG.ENEMY_POOL_INITIAL_CAPACITY; i++) {
      this.enemyBillboards.push(
        this.createBillboardSlot(24, 28, 9, TEXTURE_KEYS.ENEMY_SWARM_1, true),
      );
    }

    for (let i = 0; i < SIMULATION_CONFIG.PROJECTILE_POOL_MAX_ACTIVE; i++) {
      this.projectileBillboards.push(
        this.createBillboardSlot(14, 8, 4, TEXTURE_KEYS.PROJECTILE_ARCANE_BOLT, false),
      );
    }

    const baseChainTex = this.texMap.get(TEXTURE_KEYS.NUNCHAKU_CHAIN) ?? null;
    for (let i = 0; i < SIMULATION_CONFIG.ORBITAL_BLADES_POOL_CAPACITY; i++) {
      const nunchakuSlot = this.createBillboardSlot(
        18,
        18,
        6,
        TEXTURE_KEYS.ORBITAL_BLADE,
        false,
      );
      nunchakuSlot.mesh.renderOrder = 26;
      this.orbitalBillboards.push(nunchakuSlot);

      const chainTex = baseChainTex ? baseChainTex.clone() : null;
      if (chainTex) {
        chainTex.wrapS = THREE.RepeatWrapping;
        chainTex.wrapT = THREE.ClampToEdgeWrapping;
        chainTex.magFilter = THREE.NearestFilter;
        chainTex.minFilter = THREE.NearestFilter;
        chainTex.colorSpace = THREE.SRGBColorSpace;
        chainTex.needsUpdate = true;
      }

      const chainGeo = new THREE.PlaneGeometry(1.0, 4.5);
      chainGeo.rotateX(-Math.PI / 2);
      const chainMat = new THREE.MeshBasicMaterial({
        map: chainTex,
        transparent: true,
        alphaTest: 0.15,
        side: THREE.DoubleSide,
        depthWrite: false,
        depthTest: true,
      });
      const chainMesh = new THREE.Mesh(chainGeo, chainMat);
      chainMesh.renderOrder = 8;
      chainMesh.visible = false;
      this.scene3D.add(chainMesh);

      this.orbitalChains.push({
        mesh: chainMesh,
        texture: chainTex,
      });
    }

    for (let i = 0; i < SIMULATION_CONFIG.XPGEM_POOL_INITIAL_CAPACITY; i++) {
      this.gemBillboards.push(
        this.createBillboardSlot(13, 15, 5, TEXTURE_KEYS.XP_GEM_SMALL, true),
      );
    }

    for (let i = 0; i < SIMULATION_CONFIG.REWARD_POUCH_POOL_CAPACITY; i++) {
      this.pouchBillboards.push(
        this.createBillboardSlot(18, 20, 7, TEXTURE_KEYS.REWARD_POUCH, true),
      );
    }

    // 6. Pulso Astral em Pixel Art no plano do chão (textura pixelada com NearestFilter no plano XZ)
    const novaTex = this.texMap.get(TEXTURE_KEYS.NOVA_RING_PIXEL) ?? null;
    const novaGeo = new THREE.PlaneGeometry(2.0, 2.0);
    novaGeo.rotateX(-Math.PI / 2);
    this.novaMat = new THREE.MeshBasicMaterial({
      map: novaTex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.novaMesh = new THREE.Mesh(novaGeo, this.novaMat);
    this.novaMesh.position.y = 0.6;
    this.novaMesh.visible = false;
    this.scene3D.add(this.novaMesh);

    // 7. Pool de Granadas 3D simples + Zona Demarcada de Explosão Vermelha (mesmo molde do Pulso Astral)
    const grenadeRingTex = this.texMap.get(TEXTURE_KEYS.GRENADE_RING_PIXEL) ?? null;
    const grenadeBodyGeo = new THREE.DodecahedronGeometry(4.6, 0);
    const grenadeBodyMat = new THREE.MeshStandardMaterial({
      color: 0x354a36,
      roughness: 0.6,
      metalness: 0.35,
      flatShading: true,
    });
    const grenadeBandGeo = new THREE.CylinderGeometry(4.75, 4.75, 1.8, 10);
    const grenadeBandMat = new THREE.MeshBasicMaterial({
      color: 0xff3b3b,
    });
    const grenadePinGeo = new THREE.CylinderGeometry(1.6, 2.0, 2.6, 8);
    const grenadePinMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.4,
      metalness: 0.6,
    });

    for (let i = 0; i < SIMULATION_CONFIG.GRENADE_POOL_CAPACITY; i++) {
      const bodyGroup = new THREE.Group();
      const coreMesh = new THREE.Mesh(grenadeBodyGeo, grenadeBodyMat);
      const bandMesh = new THREE.Mesh(grenadeBandGeo, grenadeBandMat);
      const pinMesh = new THREE.Mesh(grenadePinGeo, grenadePinMat);
      pinMesh.position.y = 4.6;
      bodyGroup.add(coreMesh, bandMesh, pinMesh);
      bodyGroup.visible = false;
      this.scene3D.add(bodyGroup);

      const shadow = this.createShadowDisc(6);
      shadow.visible = false;
      this.scene3D.add(shadow);

      const zoneGeo = new THREE.PlaneGeometry(2.0, 2.0);
      zoneGeo.rotateX(-Math.PI / 2);
      const zoneMat = new THREE.MeshBasicMaterial({
        map: grenadeRingTex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const zoneMesh = new THREE.Mesh(zoneGeo, zoneMat);
      zoneMesh.position.y = 0.62;
      zoneMesh.visible = false;
      this.scene3D.add(zoneMesh);

      this.grenadeSlots.push({
        bodyGroup,
        shadow,
        zoneMesh,
        zoneMat,
      });
    }

    // 8. Drone de Combate Tático 3D (quadricóptero blindado cinza sobrevoando a arena)
    const droneGroup = new THREE.Group();
    const droneShadow = this.createShadowDisc(8.5);
    droneShadow.visible = false;
    this.scene3D.add(droneShadow);

    const hullLightGreyMat = new THREE.MeshStandardMaterial({
      color: 0xb0bac7,
      roughness: 0.5,
      metalness: 0.15,
      flatShading: true,
    });
    const hullMidGreyMat = new THREE.MeshStandardMaterial({
      color: 0x8590a0,
      roughness: 0.55,
      metalness: 0.18,
      flatShading: true,
    });
    const hullDarkGreyMat = new THREE.MeshStandardMaterial({
      color: 0x56606e,
      roughness: 0.6,
      metalness: 0.22,
      flatShading: true,
    });
    const droneLightMat = new THREE.MeshBasicMaterial({
      color: 0x00f5d4,
    });
    const rotorBladeMat = new THREE.MeshBasicMaterial({
      color: 0xdbe2ec,
    });
    const rotorBlurMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Chassi central octogonal + carenagem superior cinza clara
    const corePod = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 3.6, 2.2, 8),
      hullMidGreyMat,
    );
    const spineArmor = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 2.5, 7.6),
      hullLightGreyMat,
    );
    spineArmor.position.y = 0.25;
    const topDome = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 3.6, 1.3, 8),
      hullLightGreyMat,
    );
    topDome.position.y = 1.65;
    const lightMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.3, 0.55, 8),
      droneLightMat,
    );
    lightMesh.position.y = 2.4;
    droneGroup.add(corePod, spineArmor, topDome, lightMesh);

    // 4 Braços diagonais em X sustentando os motores e anéis protetores (ducts)
    const arm1 = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.9, 1.5), hullMidGreyMat);
    arm1.position.y = 0.2;
    arm1.rotation.y = Math.PI / 4;
    const arm2 = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.9, 1.5), hullMidGreyMat);
    arm2.position.y = 0.2;
    arm2.rotation.y = -Math.PI / 4;
    droneGroup.add(arm1, arm2);

    // 4 Motores com anel de proteção (shroud) e hélices duplas cruzadas
    const droneRotors: THREE.Object3D[] = [];
    const motorPodGeo = new THREE.CylinderGeometry(1.3, 1.1, 1.8, 8);
    const shroudGeo = new THREE.TorusGeometry(3.2, 0.42, 6, 12);
    shroudGeo.rotateX(Math.PI / 2);
    const blurDiscGeo = new THREE.CircleGeometry(2.9, 12);
    blurDiscGeo.rotateX(-Math.PI / 2);
    const bladeGeo1 = new THREE.BoxGeometry(5.3, 0.22, 0.72);
    const bladeGeo2 = new THREE.BoxGeometry(0.72, 0.22, 5.3);

    const rotorOffsets = [
      { x: 6.2, z: 6.2 },
      { x: -6.2, z: 6.2 },
      { x: 6.2, z: -6.2 },
      { x: -6.2, z: -6.2 },
    ];
    for (let r = 0; r < 4; r++) {
      const rx = rotorOffsets[r]!.x;
      const rz = rotorOffsets[r]!.z;

      const motorPod = new THREE.Mesh(motorPodGeo, hullDarkGreyMat);
      motorPod.position.set(rx, 0.4, rz);

      const shroudRing = new THREE.Mesh(shroudGeo, hullLightGreyMat);
      shroudRing.position.set(rx, 0.9, rz);

      const blurDisc = new THREE.Mesh(blurDiscGeo, rotorBlurMat);
      blurDisc.position.set(rx, 1.0, rz);

      const rotorSpinner = new THREE.Group();
      rotorSpinner.position.set(rx, 1.1, rz);
      const bladeA = new THREE.Mesh(bladeGeo1, rotorBladeMat);
      const bladeB = new THREE.Mesh(bladeGeo2, rotorBladeMat);
      const hubCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.65, 0.5, 6),
        hullDarkGreyMat,
      );
      rotorSpinner.add(bladeA, bladeB, hubCap);

      droneGroup.add(motorPod, shroudRing, blurDisc, rotorSpinner);
      droneRotors.push(rotorSpinner);
    }

    // Torreta inferior giratória (gimbal) com cano duplo
    const turretGroup = new THREE.Group();
    turretGroup.position.y = -1.5;
    const turretBase = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 1.7, 1.4, 8),
      hullDarkGreyMat,
    );
    const barrelGeo = new THREE.CylinderGeometry(0.45, 0.45, 5.0, 6);
    barrelGeo.rotateX(Math.PI / 2);
    const barrel1 = new THREE.Mesh(barrelGeo, hullMidGreyMat);
    barrel1.position.set(0.85, -0.2, 2.4);
    const barrel2 = new THREE.Mesh(barrelGeo, hullMidGreyMat);
    barrel2.position.set(-0.85, -0.2, 2.4);
    turretGroup.add(turretBase, barrel1, barrel2);
    droneGroup.add(turretGroup);

    droneGroup.rotation.order = 'YXZ';
    droneGroup.visible = false;
    this.scene3D.add(droneGroup);

    this.droneSlot = {
      group: droneGroup,
      shadow: droneShadow,
      rotors: droneRotors,
      turret: turretGroup,
      light: lightMesh,
      currentYaw: 0,
      currentBank: 0,
    };
  }

  private buildDebugFootprintMeshes(arena: ArenaConfig): void {
    this.debugGroup.visible = false;
    this.debugGroup.renderOrder = 999;
    this.scene3D.add(this.debugGroup);

    const obsMat = new THREE.LineBasicMaterial({
      color: 0xff6b4a,
      depthTest: false,
      transparent: true,
      opacity: 0.95,
    });
    for (let i = 0; i < arena.obstacles.length; i++) {
      const obs = arena.obstacles[i];
      if (!obs) continue;
      const ring = this.createWireCircle(obs.footprintRadiusX, obsMat);
      ring.position.set(obs.x, 0.8, obs.y);
      ring.renderOrder = 999;
      this.debugGroup.add(ring);
    }

    const playerMat = new THREE.LineBasicMaterial({
      color: 0x00f5d4,
      depthTest: false,
      transparent: true,
      opacity: 1.0,
    });
    this.playerDebugRing = this.createWireCircle(9, playerMat);
    this.playerDebugRing.renderOrder = 999;
    this.debugGroup.add(this.playerDebugRing);

    // Anéis de debug para os pés dos inimigos (sempre visíveis sobre o piso quando Debug = ON)
    const enemyMat = new THREE.LineBasicMaterial({
      color: 0xff4dff,
      depthTest: false,
      transparent: true,
      opacity: 0.9,
    });
    for (let i = 0; i < SIMULATION_CONFIG.ENEMY_POOL_INITIAL_CAPACITY; i++) {
      const ring = this.createWireCircle(8, enemyMat);
      ring.visible = false;
      ring.renderOrder = 999;
      this.enemyDebugRings.push(ring);
      this.debugGroup.add(ring);
    }

    const orbitalDebugMat = new THREE.LineBasicMaterial({
      color: 0xffd166,
      depthTest: false,
      transparent: true,
      opacity: 0.95,
    });
    for (let i = 0; i < SIMULATION_CONFIG.ORBITAL_BLADES_POOL_CAPACITY; i++) {
      const ring = this.createWireCircle(12, orbitalDebugMat);
      ring.visible = false;
      ring.renderOrder = 999;
      this.orbitalDebugRings.push(ring);
      this.debugGroup.add(ring);
    }
  }

  private createWireCircle(radius: number, material: THREE.LineBasicMaterial): THREE.LineLoop {
    const points: THREE.Vector3[] = [];
    const segments = 24;
    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(theta) * radius, 0, Math.sin(theta) * radius));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    return new THREE.LineLoop(geo, material);
  }

  public setDebugVisible(visible: boolean): void {
    this.debugGroup.visible = visible;
  }

  public projectWorldToScreen(worldX: number, elevationY: number, worldZ: number): Vector2D {
    this.tempVec3.set(worldX, elevationY, worldZ).project(this.camera);

    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || window.innerWidth || GAME_RESOLUTION.WIDTH;
    const h = canvas.clientHeight || window.innerHeight || GAME_RESOLUTION.HEIGHT;

    return {
      x: (this.tempVec3.x * 0.5 + 0.5) * w,
      y: (-this.tempVec3.y * 0.5 + 0.5) * h,
    };
  }

  public getGroundViewportBounds(playerX: number, playerY: number): {
    x: number;
    y: number;
    width: number;
    height: number;
  } {
    const aspect = this.camera.aspect || 16 / 9;
    const viewH = 460 * this.currentZoomFactor;
    const viewW = viewH * aspect;
    return {
      x: playerX - viewW / 2,
      // Devido ao ângulo inclinado para frente da câmera, o centro visual no solo fica ligeiramente ao norte da posição do player
      y: playerY - viewH / 2 - 20 * this.currentZoomFactor,
      width: viewW,
      height: viewH,
    };
  }

  public renderFrame(
    player: Player,
    enemies: readonly Enemy[],
    projectiles: readonly Projectile[],
    orbitalBlades: readonly OrbitalBladeVisual[],
    gems: readonly XpGem[],
    pouches: readonly RewardPouch[] = [],
    grenades: readonly ActiveGrenadeVisual[] = [],
    drone?: DroneVisualState,
  ): void {
    // 1. Suaviza a transição de zoom
    this.currentZoomFactor += (this.targetZoomFactor - this.currentZoomFactor) * 0.15;
    const camHeight = this.baseCamHeight * this.currentZoomFactor;
    const camDistanceZ = this.baseCamDistanceZ * this.currentZoomFactor;

    // Atualiza Câmera 3D em perspectiva acompanhando suavemente o jogador
    const targetCamX = player.x;
    const targetCamY = camHeight;
    const targetCamZ = player.y + camDistanceZ;

    this.camera.position.lerp(
      this.tempVec3.set(targetCamX, targetCamY, targetCamZ),
      0.16,
    );
    const lookX = this.camera.position.x;
    const lookZ = this.camera.position.z - camDistanceZ - 14;
    this.camera.lookAt(lookX, 10, lookZ);
    this.camera.updateMatrixWorld();

    // 2. Atualiza Luz Arcana e Billboard 2D do Jogador
    this.playerLight.position.set(player.x, 34, player.y + 6);
    this.syncSlotTexture(this.playerBillboard, player.sprite.texture.key);
    this.playerBillboard.mesh.position.set(player.x, 0, player.y);
    this.playerBillboard.mesh.scale.x = player.sprite.flipX ? -1 : 1;
    this.playerBillboard.mesh.material.opacity = player.sprite.alpha;
    this.playerBillboard.shadow.position.set(player.x, 0.2, player.y);

    if (this.debugGroup.visible) {
      this.playerDebugRing.position.set(player.x, 0.8, player.y);
    }

    // 3. Atualiza Billboards 2D dos Inimigos no espaço 3D
    const activeEnemyCount = enemies.length;
    for (let i = 0; i < this.enemyBillboards.length; i++) {
      const slot = this.enemyBillboards[i]!;
      const debugRing = this.enemyDebugRings[i];

      if (i < activeEnemyCount) {
        const enemy = enemies[i]!;
        slot.mesh.visible = true;
        slot.shadow.visible = true;

        this.syncSlotTexture(slot, enemy.sprite.texture.key);
        slot.mesh.position.set(enemy.x, 0, enemy.y);

        const scaleMult =
          enemy.archetypeId === 'enemy_final_boss_overlord'
            ? 2.45
            : enemy.archetypeId === 'enemy_miniboss_champion'
              ? 2.05
              : enemy.archetypeId === 'enemy_elite_warlord'
                ? 1.65
                : enemy.archetypeId === 'enemy_tank_golem'
                  ? 1.35
                  : 1.0;
        slot.mesh.scale.set(enemy.sprite.flipX ? -scaleMult : scaleMult, scaleMult, 1);

        const isTinted = enemy.sprite.isTinted;
        if (isTinted !== slot.isFlashing) {
          slot.isFlashing = isTinted;
          // Quando toma dano (isTinted), faz o flash branco puro nos pixels do sprite mantendo a transparência
          slot.mesh.material.color.setHex(isTinted ? 0xffffff : 0xffffff);
          if (isTinted) {
            slot.mesh.material.color.setRGB(3.0, 3.0, 3.0); // Sobresaturação branca de flash sem colorir o fundo transparente
          } else {
            slot.mesh.material.color.setRGB(1.0, 1.0, 1.0);
          }
        }

        slot.shadow.position.set(enemy.x, 0.2, enemy.y);
        slot.shadow.scale.setScalar(scaleMult);

        if (debugRing) {
          debugRing.visible = this.debugGroup.visible;
          debugRing.position.set(enemy.x, 0.8, enemy.y);
          debugRing.scale.setScalar(enemy.footprintRadiusX / 8);
        }
      } else {
        if (slot.mesh.visible) {
          slot.mesh.visible = false;
          slot.shadow.visible = false;
        }
        if (debugRing && debugRing.visible) {
          debugRing.visible = false;
        }
      }
    }

    // 4. Atualiza Billboards 2D dos Projéteis (Balas e Disparos Lineares orientados na direção do tiro)
    const activeProjCount = projectiles.length;
    const droneBoltAltitude = drone && drone.active ? drone.elevationY - 1.5 : 36.5;
    for (let i = 0; i < this.projectileBillboards.length; i++) {
      const slot = this.projectileBillboards[i]!;
      if (i < activeProjCount) {
        const proj = projectiles[i]!;
        const texKey = proj.sprite.texture.key;
        const isDroneBolt = texKey === TEXTURE_KEYS.PROJECTILE_DRONE_DART;

        this.syncSlotTexture(slot, texKey);
        slot.mesh.visible = true;
        slot.shadow.visible = !isDroneBolt;
        slot.mesh.position.set(proj.x, isDroneBolt ? droneBoltAltitude : 14, proj.y);
        slot.mesh.rotation.z = -Math.atan2(proj.vy, proj.vx);
        slot.mesh.scale.set(isDroneBolt ? 1.25 : 1.0, isDroneBolt ? 0.55 : 1.0, 1.0);
        slot.shadow.position.set(proj.x, 0.2, proj.y);
      } else if (slot.mesh.visible) {
        slot.mesh.visible = false;
        slot.shadow.visible = false;
      }
    }

    // 5. Atualiza Billboards 2D dos Nunchakus e Correntes ligando o Perímetro do Jogador até a Ponta do Nunchaku
    for (let i = 0; i < this.orbitalBillboards.length; i++) {
      const slot = this.orbitalBillboards[i]!;
      const chainSlot = this.orbitalChains[i];
      const debugRing = this.orbitalDebugRings[i];
      const blade = orbitalBlades[i];
      if (blade && blade.active) {
        const ext = Math.max(0.12, Math.min(1, blade.extensionRatio ?? 1));
        const dx = blade.x - player.x;
        const dz = blade.y - player.y;
        const radialAngle = Math.atan2(dz, dx);
        const dist = Math.hypot(dx, dz);
        const dirX = dist > 0.001 ? dx / dist : 1;
        const dirZ = dist > 0.001 ? dz / dist : 0;

        // Arco vertical de chicote durante a saída (EXTENDING) e recolhimento (RETRACTING) da corrente
        const whipArcY = ext < 0.99 ? Math.sin(ext * Math.PI) * 3.2 : 0;
        const batonScale = 0.72 + 0.28 * ext;

        // Posiciona o bastão recuado ao longo do raio para que sua PONTA EXTERNA coincida exatamente com (blade.x, blade.y)
        const batonOffset = 4 * batonScale;
        const batonCenterX = blade.x - dirX * batonOffset;
        const batonCenterZ = blade.y - dirZ * batonOffset;

        slot.mesh.visible = true;
        slot.shadow.visible = true;
        slot.mesh.position.set(batonCenterX, 7.5 + whipArcY, batonCenterZ);
        slot.mesh.rotation.z = -radialAngle - (1 - ext) * 1.1;
        slot.mesh.scale.set(batonScale, batonScale, 1);
        slot.shadow.position.set(blade.x, 0.2, blade.y);
        slot.shadow.scale.set(batonScale, batonScale, 1);

        if (debugRing) {
          debugRing.visible = this.debugGroup.visible;
          debugRing.position.set(blade.x, 0.9, blade.y);
          debugRing.scale.setScalar(player.areaMultiplier);
        }

        if (chainSlot) {
          // A corrente parte da cintura/mão do personagem (playerStartOffset) e se estende animadamente até a base do Nunchaku,
          // desenrolando os elos na saída (EXTENDING) e recolhendo de volta na volta (RETRACTING).
          const playerStartOffset = Math.min(10, dist * 0.36);
          const startX = player.x + dirX * playerStartOffset;
          const startZ = player.y + dirZ * playerStartOffset;
          const endX = blade.x - dirX * (2 * batonScale);
          const endZ = blade.y - dirZ * (2 * batonScale);
          const chainDx = endX - startX;
          const chainDz = endZ - startZ;
          const totalChainLen = Math.max(1.5, Math.hypot(chainDx, chainDz));

          chainSlot.mesh.visible = dist > 4.5;
          chainSlot.mesh.position.set(
            (startX + endX) * 0.5,
            7.2 + whipArcY * 0.5,
            (startZ + endZ) * 0.5,
          );
          chainSlot.mesh.rotation.set(0, -radialAngle, 0);
          chainSlot.mesh.scale.set(totalChainLen, 1, 1);
          if (chainSlot.texture) {
            chainSlot.texture.repeat.set(Math.max(0.35, totalChainLen / 9), 1);
            chainSlot.texture.offset.x = -(1 - ext) * 1.8;
          }
        }
      } else {
        if (slot.mesh.visible) {
          slot.mesh.visible = false;
          slot.shadow.visible = false;
        }
        if (chainSlot && chainSlot.mesh.visible) {
          chainSlot.mesh.visible = false;
        }
        if (debugRing && debugRing.visible) {
          debugRing.visible = false;
        }
      }
    }

    // 6. Atualiza Billboards 2D das Gemas de XP
    const activeGemCount = gems.length;
    for (let i = 0; i < this.gemBillboards.length; i++) {
      const slot = this.gemBillboards[i]!;
      if (i < activeGemCount) {
        const gem = gems[i]!;
        slot.mesh.visible = true;
        slot.shadow.visible = true;
        this.syncSlotTexture(slot, gem.sprite.texture.key);
        slot.mesh.position.set(gem.x, 0, gem.y);
        slot.shadow.position.set(gem.x, 0.2, gem.y);
      } else if (slot.mesh.visible) {
        slot.mesh.visible = false;
        slot.shadow.visible = false;
      }
    }

    // 7. Atualiza Billboards 2D dos Saquinhos de Recompensa
    const activePouchCount = pouches.length;
    for (let i = 0; i < this.pouchBillboards.length; i++) {
      const slot = this.pouchBillboards[i]!;
      if (i < activePouchCount) {
        const pouch = pouches[i]!;
        slot.mesh.visible = true;
        slot.shadow.visible = true;
        this.syncSlotTexture(slot, pouch.sprite.texture.key);
        slot.mesh.position.set(pouch.x, 0, pouch.y);
        slot.shadow.position.set(pouch.x, 0.2, pouch.y);
      } else if (slot.mesh.visible) {
        slot.mesh.visible = false;
        slot.shadow.visible = false;
      }
    }

    // 8. Atualiza Objetos 3D de Granada e Zonas de Explosão Vermelhas no Chão
    for (let i = 0; i < this.grenadeSlots.length; i++) {
      const slot = this.grenadeSlots[i]!;
      const g = grenades[i];
      if (!g || !g.active || g.phase === 'INACTIVE') {
        if (slot.bodyGroup.visible) slot.bodyGroup.visible = false;
        if (slot.shadow.visible) slot.shadow.visible = false;
        if (slot.zoneMesh.visible) slot.zoneMesh.visible = false;
        continue;
      }

      if (g.phase === 'AIRBORNE') {
        slot.bodyGroup.visible = true;
        slot.bodyGroup.position.set(g.x, g.elevationY, g.y);
        slot.bodyGroup.rotation.set(g.rotationRad, g.rotationRad * 0.6, g.rotationRad * 0.8);
        slot.bodyGroup.scale.setScalar(1.0);

        slot.shadow.visible = true;
        slot.shadow.position.set(g.x, 0.2, g.y);
        const shadowScale = Math.max(0.55, 1.0 - (g.elevationY - 3.5) / 90);
        slot.shadow.scale.setScalar(shadowScale);

        // Enquanto está no ar, a área de explosão ainda não surgiu no chão
        slot.zoneMesh.visible = false;
      } else if (g.phase === 'GROUND_ARMED') {
        slot.bodyGroup.visible = true;
        slot.bodyGroup.position.set(g.x, 3.8, g.y);
        slot.bodyGroup.rotation.set(0.35, g.rotationRad * 0.4, 0.2);
        const pulseScale = 1.0 + Math.sin(g.zoneProgress * Math.PI * 6) * 0.14;
        slot.bodyGroup.scale.setScalar(pulseScale);

        slot.shadow.visible = true;
        slot.shadow.position.set(g.x, 0.2, g.y);
        slot.shadow.scale.setScalar(1.0);

        // Quando a granada aterrissa no chão, o perímetro vermelho surge e expande rapidamente até o tamanho final
        slot.zoneMesh.visible = true;
        slot.zoneMesh.position.set(g.targetX, 0.62, g.targetY);
        const steppedProgress = Math.max(0.1, Math.floor(g.zoneProgress * 18) / 18);
        const currentR = Math.max(4, g.explosionRadiusX * steppedProgress);
        slot.zoneMesh.scale.set(currentR, 1, currentR);
        slot.zoneMat.color.setRGB(1.0, 1.0, 1.0);
        slot.zoneMat.opacity = 0.65 + 0.3 * g.zoneProgress;
      } else if (g.phase === 'DETONATING') {
        slot.bodyGroup.visible = false;
        slot.shadow.visible = false;

        slot.zoneMesh.visible = true;
        slot.zoneMesh.position.set(g.targetX, 0.62, g.targetY);
        slot.zoneMesh.scale.set(g.explosionRadiusX, 1, g.explosionRadiusX);
        const fade = Math.max(0, 1 - g.phaseTimer / Math.max(0.04, g.detonationDurationSec));
        slot.zoneMat.color.setRGB(2.4, 1.35, 1.35);
        slot.zoneMat.opacity = fade;
      }
    }

    // 9. Atualiza Drone de Combate 3D sobrevoando a arena e atirando
    if (drone && drone.active) {
      const isFirstFrameActive = !this.droneSlot.group.visible;
      this.droneSlot.group.visible = true;

      this.droneSlot.group.position.set(drone.x, drone.elevationY, drone.y);

      // Orientação fluida e aerodinâmica para o alvo com banking dinâmico
      const targetYaw = -drone.aimAngleRad + Math.PI / 2;
      if (isFirstFrameActive) {
        this.droneSlot.currentYaw = targetYaw;
        this.droneSlot.currentBank = 0;
      }

      let yawDiff = (targetYaw - this.droneSlot.currentYaw) % (Math.PI * 2);
      if (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      if (yawDiff > Math.PI) yawDiff -= Math.PI * 2;

      this.droneSlot.currentYaw += yawDiff * 0.16;

      const targetBank = Math.max(-0.24, Math.min(0.24, yawDiff * 0.75));
      this.droneSlot.currentBank += (targetBank - this.droneSlot.currentBank) * 0.14;

      const tacticalPitch = 0.12;
      const idleWobble = Math.sin(drone.rotorAngleRad * 0.15) * 0.04;
      this.droneSlot.group.rotation.set(
        tacticalPitch,
        this.droneSlot.currentYaw,
        this.droneSlot.currentBank + idleWobble,
      );
      this.droneSlot.turret.rotation.set(0, 0, 0);

      const shadowRatio = Math.max(0, 1.0 - (drone.elevationY - 35) / 145);
      if (shadowRatio > 0.08) {
        this.droneSlot.shadow.visible = true;
        this.droneSlot.shadow.position.set(drone.x, 0.22, drone.y);
        this.droneSlot.shadow.scale.setScalar(0.85 * shadowRatio);
      } else {
        this.droneSlot.shadow.visible = false;
      }

      // Gira as hélices
      for (let r = 0; r < this.droneSlot.rotors.length; r++) {
        this.droneSlot.rotors[r]!.rotation.y =
          drone.rotorAngleRad + (r % 2 === 0 ? 0 : Math.PI / 2);
      }
    } else {
      if (this.droneSlot.group.visible) {
        this.droneSlot.group.visible = false;
      }
      if (this.droneSlot.shadow.visible) {
        this.droneSlot.shadow.visible = false;
      }
    }

    this.updateFountainWater();
    this.renderer.render(this.scene3D, this.camera);
  }

  public update3DNovaRing(centerX: number, centerZ: number, radius: number, progress: number): void {
    if (progress <= 0 || progress >= 1) {
      this.novaMesh.visible = false;
      return;
    }
    this.novaMesh.visible = true;
    this.novaMesh.position.set(centerX, 0.6, centerZ);

    // Efeito de passos discretos de pixel art na expansão (animação escalonada em 'degraus')
    const steppedProgress = Math.floor(progress * 14) / 14;
    const currentR = Math.max(1, radius * steppedProgress);

    this.novaMesh.scale.set(currentR, 1, currentR);
    const alpha = Math.max(0, 1 - progress);
    this.novaMat.opacity = alpha * 0.95;
  }

  private syncSlotTexture(slot: BillboardSlot, texKey: string): void {
    if (slot.currentTexKey === texKey) {
      return;
    }
    const tex = this.texMap.get(texKey);
    if (tex) {
      slot.mesh.material.map = tex;
      slot.mesh.material.needsUpdate = true;
      slot.currentTexKey = texKey;
    }
  }

  private disposeSceneResources(): void {
    this.scene3D.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineLoop) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material?.dispose();
        }
      }
    });
    this.texMap.forEach((t) => t.dispose());
    for (let i = 0; i < this.orbitalChains.length; i++) {
      this.orbitalChains[i]?.texture?.dispose();
    }
    this.texMap.clear();
  }
}
