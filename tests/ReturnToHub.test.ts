import Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => {
  type Listener = (...args: unknown[]) => void;
  class MockEventEmitter {
    private readonly listeners = new Map<string, Listener[]>();

    public on(event: string, fn: Listener, context?: unknown): this {
      const bound = context ? fn.bind(context) : fn;
      const arr = this.listeners.get(event) ?? [];
      arr.push(bound);
      this.listeners.set(event, arr);
      return this;
    }

    public once(event: string, fn: Listener, context?: unknown): this {
      const wrapper: Listener = (...args: unknown[]) => {
        this.off(event, wrapper);
        (context ? fn.bind(context) : fn)(...args);
      };
      return this.on(event, wrapper);
    }

    public off(event: string, fn?: Listener): this {
      if (!fn) {
        this.listeners.delete(event);
        return this;
      }
      const arr = this.listeners.get(event);
      if (arr) {
        this.listeners.set(
          event,
          arr.filter((l) => l !== fn),
        );
      }
      return this;
    }

    public emit(event: string, ...args: unknown[]): boolean {
      const arr = this.listeners.get(event);
      if (!arr || arr.length === 0) {
        return false;
      }
      for (const fn of [...arr]) {
        fn(...args);
      }
      return true;
    }

    public removeAllListeners(): this {
      this.listeners.clear();
      return this;
    }
  }

  class MockScene {}

  const PhaserMock = {
    Scene: MockScene,
    Events: {
      EventEmitter: MockEventEmitter,
    },
    Scenes: {
      Events: {
        SHUTDOWN: 'shutdown',
      },
    },
    Input: {
      Keyboard: {
        KeyCodes: {
          W: 87,
          A: 65,
          S: 83,
          D: 68,
          UP: 38,
          LEFT: 37,
          DOWN: 40,
          RIGHT: 39,
          F: 70,
          G: 71,
          M: 77,
          ESC: 27,
          P: 80,
          TAB: 9,
          R: 82,
          X: 88,
          ONE: 49,
          TWO: 50,
          THREE: 51,
        },
      },
    },
    GameObjects: {
      Text: class MockText {},
      Container: class MockContainer {},
    },
    Display: {
      Color: {
        HexStringToColor: (hex: string) => ({
          color: Number.parseInt(hex.replace('#', ''), 16) || 0,
        }),
      },
    },
  };

  return {
    default: PhaserMock,
    ...PhaserMock,
  };
});

import { EventBus } from '../src/core/EventBus';
import { HubScene } from '../src/scenes/HubScene';
import { UIScene } from '../src/scenes/UIScene';

interface Destroyable {
  destroy(): void;
}

function createSceneHarness(): {
  sceneEvents: Phaser.Events.EventEmitter;
  scaleEvents: Phaser.Events.EventEmitter;
  keyboardEmitter: Phaser.Events.EventEmitter;
  destroyDisplayObjects: () => void;
  context: Record<string, unknown>;
} {
  const sceneEvents = new Phaser.Events.EventEmitter();
  const scaleEvents = new Phaser.Events.EventEmitter();
  const keyboardEmitter = new Phaser.Events.EventEmitter();
  const keyMap = new Map<number, Phaser.Events.EventEmitter>();
  let createdObjects: Destroyable[] = [];

  const track = <T extends Destroyable>(obj: T): T => {
    createdObjects.push(obj);
    return obj;
  };

  const makeGraphics = () => {
    let destroyed = false;
    const g = {
      visible: true,
      clear: () => g,
      fillStyle: () => g,
      fillRect: () => g,
      fillRoundedRect: () => g,
      fillCircle: () => g,
      lineStyle: () => g,
      strokeRect: () => g,
      strokeRoundedRect: () => g,
      strokeCircle: () => g,
      lineBetween: () => g,
      setVisible: (v: boolean) => {
        g.visible = v;
        return g;
      },
      setPosition: () => g,
      setAlpha: () => g,
      setDepth: () => g,
      setScale: () => g,
      destroy: () => {
        destroyed = true;
      },
      get destroyed() {
        return destroyed;
      },
    };
    return track(g);
  };

  const makeText = (_x: number, _y: number, initialText = '') => {
    let destroyed = false;
    const t = {
      text: initialText,
      visible: true,
      color: '#ffffff',
      setOrigin: () => t,
      setText: (val: string) => {
        if (destroyed) {
          throw new TypeError("Cannot read properties of null (reading 'drawImage')");
        }
        t.text = val;
        return t;
      },
      setColor: (c: string) => {
        if (destroyed) {
          throw new TypeError("Cannot read properties of null (reading 'drawImage')");
        }
        t.color = c;
        return t;
      },
      setPosition: () => t,
      setX: () => t,
      setY: () => t,
      setVisible: (v: boolean) => {
        t.visible = v;
        return t;
      },
      setAlpha: () => t,
      setDepth: () => t,
      setScale: () => t,
      setFontSize: () => t,
      setWordWrapWidth: () => t,
      setInteractive: () => t,
      on: () => t,
      updateText: () => {
        if (destroyed) {
          throw new TypeError("Cannot read properties of null (reading 'drawImage')");
        }
        return t;
      },
      destroy: () => {
        destroyed = true;
      },
    };
    return track(t);
  };

  const makeShape = () => {
    const emitter = new Phaser.Events.EventEmitter();
    const s = {
      visible: true,
      setOrigin: () => s,
      setInteractive: () => s,
      setVisible: (v: boolean) => {
        s.visible = v;
        return s;
      },
      setSize: () => s,
      setPosition: () => s,
      setDepth: () => s,
      on: (event: string, fn: (...args: unknown[]) => void) => {
        emitter.on(event, fn);
        return s;
      },
      off: (event: string, fn?: (...args: unknown[]) => void) => {
        emitter.off(event, fn);
        return s;
      },
      destroy: () => {
        emitter.removeAllListeners();
      },
    };
    return track(s);
  };

  const makeImage = () => {
    const img = {
      visible: true,
      textureKey: '',
      setDisplaySize: () => img,
      setOrigin: () => img,
      setVisible: (v: boolean) => {
        img.visible = v;
        return img;
      },
      setTexture: (k: string) => {
        img.textureKey = k;
        return img;
      },
      setPosition: () => img,
      setAlpha: () => img,
      setScale: () => img,
      setTint: () => img,
      clearTint: () => img,
      destroy: () => {},
    };
    return track(img);
  };

  const makeContainer = (_x: number, _y: number, children: unknown[] = []) => {
    const c = {
      list: [...children] as unknown[],
      visible: true,
      x: _x,
      y: _y,
      add: (item: unknown) => {
        if (Array.isArray(item)) {
          c.list.push(...item);
        } else {
          c.list.push(item);
        }
        return c;
      },
      removeAll: (destroyChildren?: boolean) => {
        if (destroyChildren) {
          for (const child of c.list) {
            if (child && typeof (child as Destroyable).destroy === 'function') {
              (child as Destroyable).destroy();
            }
          }
        }
        c.list.length = 0;
        return c;
      },
      setVisible: (v: boolean) => {
        c.visible = v;
        return c;
      },
      setPosition: (nx: number, ny: number) => {
        c.x = nx;
        c.y = ny;
        return c;
      },
      setScale: () => c,
      setAlpha: () => c,
      setDepth: () => c,
      destroy: () => {
        c.removeAll(true);
      },
    };
    return track(c);
  };

  const context: Record<string, unknown> = {
    events: sceneEvents,
    scale: Object.assign(scaleEvents, { width: 1280, height: 720 }),
    textures: {
      exists: () => false,
    },
    children: {
      list: [] as unknown[],
    },
    scene: {
      isActive: () => true,
      start: vi.fn(),
      launch: vi.fn(),
      stop: vi.fn(),
    },
    input: {
      keyboard: Object.assign(keyboardEmitter, {
        addKey: (code: number) => {
          let k = keyMap.get(code);
          if (!k) {
            k = new Phaser.Events.EventEmitter();
            keyMap.set(code, k);
          }
          return k;
        },
      }),
    },
    add: {
      graphics: () => makeGraphics(),
      text: (x: number, y: number, txt: string) => makeText(x, y, txt),
      circle: () => makeShape(),
      rectangle: () => makeShape(),
      image: () => makeImage(),
      container: (x: number, y: number, children?: unknown[]) => makeContainer(x, y, children),
    },
  };

  return {
    sceneEvents,
    scaleEvents,
    keyboardEmitter,
    destroyDisplayObjects: () => {
      const toDestroy = createdObjects;
      createdObjects = [];
      for (const obj of toDestroy) {
        obj.destroy();
      }
    },
    context,
  };
}

describe('Retorno ao Hub ao fim da partida', () => {
  it('recria o HubScene após SHUTDOWN sem tocar em textos destruídos das abas de fase', () => {
    vi.stubGlobal('document', { getElementById: () => null });
    try {
      const hubScene = new HubScene();
      const harness = createSceneHarness();
      Object.assign(hubScene, harness.context);

      // Primeira abertura do Hub
      expect(() => hubScene.create()).not.toThrow();

      // Simula início da partida: Phaser emite SHUTDOWN e destrói todos os GameObjects da cena
      harness.sceneEvents.emit(Phaser.Scenes.Events.SHUTDOWN);
      harness.destroyDisplayObjects();

      // Retorno ao Hub após fim de partida: Phaser reutiliza a instância e chama create() novamente
      expect(() => hubScene.create()).not.toThrow();

      const mainContainer = (hubScene as unknown as { mainContainer: { visible: boolean } })
        .mainContainer;
      expect(mainContainer.visible).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('remove listener gameover:return-hub no SHUTDOWN da UIScene (sem duplicação entre partidas)', () => {
    EventBus.removeAllListeners();
    const uiScene = new UIScene();
    const harness = createSceneHarness();
    Object.assign(uiScene, harness.context);

    const onReturnToHub = vi.fn();
    EventBus.on('match:return-to-hub', onReturnToHub);

    // Partida 1 -> shutdown
    uiScene.create();
    harness.sceneEvents.emit(Phaser.Scenes.Events.SHUTDOWN);
    harness.destroyDisplayObjects();

    // Partida 2 -> clique em [ HUB / MENU ] emite 'gameover:return-hub' uma única vez
    uiScene.create();
    harness.sceneEvents.emit('gameover:return-hub');

    expect(onReturnToHub).toHaveBeenCalledTimes(1);

    // Cleanup
    harness.sceneEvents.emit(Phaser.Scenes.Events.SHUTDOWN);
    EventBus.removeAllListeners();
  });
});
