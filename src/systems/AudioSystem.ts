import { GRENADE_EXPLODE_WAV_BASE64 } from '../data/audio_samples.data';

/**
 * Tipos de efeitos sonoros suportados pelo sintetizador WebAudio procedural.
 */
export type SfxId =
  | 'shoot'
  | 'drone_shoot'
  | 'hit'
  | 'kill'
  | 'xp_pickup'
  | 'nova_pulse'
  | 'grenade_throw'
  | 'grenade_explode'
  | 'player_hurt'
  | 'level_up'
  | 'game_over';

const SFX_MIN_INTERVAL_MS: Readonly<Record<SfxId, number>> = {
  shoot: 65,
  drone_shoot: 38,
  hit: 45,
  kill: 55,
  xp_pickup: 40,
  nova_pulse: 180,
  grenade_throw: 140,
  grenade_explode: 160,
  player_hurt: 200,
  level_up: 250,
  game_over: 500,
} as const;

/**
 * Sistema de Áudio Procedural WebAudio (Fase 5):
 * - Sintetiza efeitos sonoros estilo retrô/arcade diretamente na Web Audio API (zero arquivos externos).
 * - Possui throttling por tipo de efeito sonoro para impedir saturação de volume quando dezenas
 *   de inimigos são atingidos simultaneamente.
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private muted: boolean;
  private readonly lastPlayedMs = new Map<SfxId, number>();
  private grenadeExplodeBuffer: AudioBuffer | null = null;
  private isDecodingGrenade = false;

  public constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  /**
   * Verifica se o efeito sonoro respeita a janela mínima de throttling.
   * Exposto publicamente para validação determinística em testes unitários.
   */
  public canPlaySfx(id: SfxId, nowMs: number): boolean {
    if (this.muted) {
      return false;
    }
    const minInterval = SFX_MIN_INTERVAL_MS[id];
    const last = this.lastPlayedMs.get(id);
    if (last !== undefined && nowMs - last < minInterval) {
      return false;
    }
    this.lastPlayedMs.set(id, nowMs);
    return true;
  }

  public play(id: SfxId): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!this.canPlaySfx(id, nowMs)) {
      return;
    }

    const audioCtx = this.ensureContext();
    if (!audioCtx) {
      return;
    }

    const t = audioCtx.currentTime;

    switch (id) {
      case 'shoot':
        this.playTone(audioCtx, 'sawtooth', 390, 95, 0.055, 0.05, t);
        this.playTone(audioCtx, 'square', 220, 70, 0.04, 0.035, t);
        break;
      case 'drone_shoot':
        this.playTone(audioCtx, 'triangle', 620, 240, 0.038, 0.03, t);
        break;
      case 'hit':
        this.playTone(audioCtx, 'square', 190, 95, 0.04, 0.035, t);
        break;
      case 'kill':
        this.playTone(audioCtx, 'sawtooth', 260, 110, 0.065, 0.045, t);
        break;
      case 'xp_pickup':
        this.playTone(audioCtx, 'sine', 660, 980, 0.06, 0.045, t);
        break;
      case 'nova_pulse':
        this.playTone(audioCtx, 'sine', 280, 90, 0.18, 0.07, t);
        break;
      case 'grenade_throw':
        this.playTone(audioCtx, 'triangle', 320, 560, 0.09, 0.05, t);
        break;
      case 'grenade_explode':
        if (this.grenadeExplodeBuffer) {
          this.playBuffer(audioCtx, this.grenadeExplodeBuffer, 0.52, t);
        } else {
          this.playTone(audioCtx, 'sawtooth', 165, 36, 0.24, 0.095, t);
          this.playTone(audioCtx, 'square', 95, 28, 0.28, 0.075, t + 0.02);
        }
        break;
      case 'player_hurt':
        this.playTone(audioCtx, 'sawtooth', 150, 65, 0.14, 0.08, t);
        break;
      case 'level_up':
        this.playTone(audioCtx, 'triangle', 440, 440, 0.08, 0.06, t);
        this.playTone(audioCtx, 'triangle', 554, 554, 0.08, 0.06, t + 0.08);
        this.playTone(audioCtx, 'triangle', 659, 880, 0.16, 0.07, t + 0.16);
        break;
      case 'game_over':
        this.playTone(audioCtx, 'sawtooth', 300, 220, 0.16, 0.07, t);
        this.playTone(audioCtx, 'sawtooth', 210, 110, 0.28, 0.08, t + 0.17);
        break;
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') {
      return null;
    }
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        try {
          this.ctx = new AudioCtor();
        } catch {
          return null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Ignora bloqueio de autoplay antes da primeira interação
      });
    }
    if (this.ctx) {
      this.initAudioBuffers(this.ctx);
    }
    return this.ctx;
  }

  private initAudioBuffers(ctx: AudioContext): void {
    if (this.grenadeExplodeBuffer || this.isDecodingGrenade) {
      return;
    }
    this.isDecodingGrenade = true;
    try {
      const arrayBuffer = this.base64ToArrayBuffer(GRENADE_EXPLODE_WAV_BASE64);
      ctx.decodeAudioData(
        arrayBuffer,
        (decoded) => {
          this.grenadeExplodeBuffer = decoded;
          this.isDecodingGrenade = false;
        },
        () => {
          this.isDecodingGrenade = false;
        },
      );
    } catch {
      this.isDecodingGrenade = false;
    }
  }

  private base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binaryString =
      typeof atob !== 'undefined'
        ? atob(base64)
        : (
            globalThis as unknown as {
              Buffer?: { from(s: string, e: string): { toString(e: string): string } };
            }
          ).Buffer
            ?.from(base64, 'base64')
            .toString('binary') ?? '';
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  }

  private playBuffer(
    ctx: AudioContext,
    buffer: AudioBuffer,
    gainLevel: number,
    startTime: number,
  ): void {
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(gainLevel, startTime);
      source.connect(gainNode);
      gainNode.connect(ctx.destination);
      source.start(startTime);
    } catch {
      // Ignora falhas em abas em background
    }
  }

  private playTone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    durationSec: number,
    peakGain: number,
    startTime: number,
  ): void {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, startTime);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + durationSec);

      gain.gain.setValueAtTime(peakGain, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + durationSec);
    } catch {
      // Ignora falhas de áudio em abas em background
    }
  }
}
