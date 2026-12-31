export type Game3DAudioEvent =
  | 'tap'
  | 'click'
  | 'chip'
  | 'tick'
  | 'reelTick'
  | 'reelLock'
  | 'surge_tick'
  | 'pendulum_tick'
  | 'bumper'
  | 'vault_click'
  | 'stone_step'
  | 'prism_charge'
  | 'rotor_tick'
  | 'card_snap'
  | 'cashout'
  | 'win'
  | 'jackpot'
  | 'bust'
  | 'alarm';

const MUTE_KEY = 'crvper_sound_fx_muted_v1';
const HAPTIC_KEY = 'crvper_haptic_disabled_v1';

class Game3DAudioSynth {
  private ctx: AudioContext | null = null;
  private muted = false;
  private hapticsDisabled = false;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.muted = localStorage.getItem(MUTE_KEY) === 'true';
        this.hapticsDisabled = localStorage.getItem(HAPTIC_KEY) === 'true';
      } catch {}
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(MUTE_KEY, String(next));
      }
    } catch {}
  }

  isHapticsEnabled(): boolean {
    return !this.hapticsDisabled;
  }

  setHapticsEnabled(enabled: boolean): void {
    this.hapticsDisabled = !enabled;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(HAPTIC_KEY, String(!enabled));
      }
    } catch {}
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  vibrate(pattern: number | number[]): void {
    if (this.hapticsDisabled || typeof navigator === 'undefined') return;
    try {
      navigator.vibrate?.(pattern);
    } catch {}
  }

  play(event: Game3DAudioEvent, stepValue = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) {
      // Even when audio is muted, allow guarded haptics if haptic toggle is enabled
      if (event === 'win' || event === 'jackpot') this.vibrate([30, 30, 60]);
      else if (event === 'bust' || event === 'alarm') this.vibrate([80, 40, 100]);
      return;
    }

    const t = ctx.currentTime;
    const tone = (
      freqStart: number,
      freqEnd: number,
      dur: number,
      type: OscillatorType,
      gainStart: number,
      delay = 0
    ) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freqStart, t + delay);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t + delay + dur);
      g.gain.setValueAtTime(gainStart, t + delay);
      g.gain.exponentialRampToValueAtTime(0.001, t + delay + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t + delay);
      o.stop(t + delay + dur);
    };

    try {
      switch (event) {
        case 'tap':
        case 'click':
          tone(760, 420, 0.035, 'sine', 0.06);
          break;
        case 'chip':
          tone(920, 1180, 0.045, 'triangle', 0.07);
          this.vibrate(10);
          break;
        case 'tick':
        case 'reelTick':
          tone(640 + (stepValue % 4) * 55, 380, 0.03, 'triangle', 0.05);
          break;
        case 'reelLock':
          tone(320 + stepValue * 85, 680 + stepValue * 90, 0.08, 'sine', 0.11);
          this.vibrate(18);
          break;
        case 'surge_tick':
          tone(280 + Math.min(stepValue * 45, 700), 320 + Math.min(stepValue * 55, 760), 0.06, 'sine', 0.045);
          break;
        case 'pendulum_tick':
          tone(540 + Math.min(stepValue * 40, 420), 260, 0.035, 'triangle', 0.07);
          break;
        case 'bumper':
          tone(480 + (stepValue % 5) * 90, 960, 0.07, 'triangle', 0.08);
          this.vibrate(16);
          break;
        case 'vault_click':
          tone(420 * Math.pow(1.07, Math.min(stepValue, 14)), 740, 0.11, 'sine', 0.12);
          this.vibrate(22);
          break;
        case 'stone_step':
          tone(180 + stepValue * 28, 120 + stepValue * 22, 0.09, 'triangle', 0.11);
          this.vibrate(20);
          break;
        case 'prism_charge':
          tone(520 * Math.pow(1.09, Math.min(stepValue, 8)), 1040, 0.13, 'sine', 0.11);
          this.vibrate(20);
          break;
        case 'rotor_tick':
          tone(680, 290, 0.025, 'triangle', 0.055);
          break;
        case 'card_snap':
          tone(360, 190, 0.04, 'sine', 0.08);
          this.vibrate(12);
          break;
        case 'cashout':
          [587.33, 739.99, 880, 1174.66].forEach((f, idx) =>
            tone(f, f * 1.02, 0.18, 'triangle', 0.14, idx * 0.045)
          );
          this.vibrate([25, 25, 50]);
          break;
        case 'win':
          [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) =>
            tone(f, f * 1.01, 0.22, 'triangle', 0.15, idx * 0.055)
          );
          this.vibrate([30, 30, 60]);
          break;
        case 'jackpot':
          [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, idx) =>
            tone(f, f * 1.03, 0.26, 'triangle', 0.16, idx * 0.05)
          );
          this.vibrate([40, 30, 40, 30, 90]);
          break;
        case 'alarm':
        case 'bust':
          tone(190, 58, 0.28, 'sawtooth', 0.14);
          this.vibrate([90, 40, 120]);
          break;
      }
    } catch {}
  }
}

export const audioHaptics3D = new Game3DAudioSynth();
