import { useCallback, useEffect, useState } from 'react';

export type SoundFxKind = 'click' | 'chip' | 'tick' | 'win' | 'bomb' | 'cashout';

const MUTE_STORAGE_KEY = 'crvper_sound_fx_muted_v1';

let sharedCtx: AudioContext | null = null;
let audioUnlocked = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return sharedCtx;
}

function readMutedPref(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function triggerHaptic(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignored on devices/browsers disallowing vibration
  }
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec = 0
): void {
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playSoundFx(kind: SoundFxKind, muted = readMutedPref()): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  switch (kind) {
    case 'click':
      playTone(ctx, 560, 420, 0.055, 'triangle', 0.06);
      triggerHaptic(8);
      break;
    case 'chip':
      playTone(ctx, 780, 980, 0.065, 'sine', 0.065);
      triggerHaptic(12);
      break;
    case 'tick':
      playTone(ctx, 920, 880, 0.032, 'sine', 0.03);
      break;
    case 'win':
      playTone(ctx, 523.25, 523.25, 0.14, 'triangle', 0.08, 0);
      playTone(ctx, 659.25, 659.25, 0.14, 'triangle', 0.08, 0.075);
      playTone(ctx, 783.99, 783.99, 0.22, 'sine', 0.09, 0.15);
      triggerHaptic([18, 30, 24]);
      break;
    case 'cashout':
      playTone(ctx, 587.33, 880, 0.12, 'triangle', 0.08, 0);
      playTone(ctx, 1046.5, 1174.66, 0.2, 'sine', 0.085, 0.09);
      triggerHaptic([16, 20, 32]);
      break;
    case 'bomb':
      playTone(ctx, 160, 48, 0.28, 'sawtooth', 0.1, 0);
      playTone(ctx, 110, 36, 0.32, 'square', 0.05, 0.02);
      triggerHaptic([45, 30, 60]);
      break;
    default:
      break;
  }
}

export function useSoundFx() {
  const [muted, setMutedState] = useState<boolean>(readMutedPref);

  // Safely unlock AudioContext on the first user gesture
  useEffect(() => {
    if (typeof window === 'undefined' || audioUnlocked) return;
    const unlock = () => {
      const ctx = getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      audioUnlocked = true;
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    window.addEventListener('keydown', unlock, { passive: true, once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const setMuted = useCallback((next: boolean) => {
    setMutedState(next);
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, next ? '1' : '0');
    } catch {}
  }, []);

  const toggleMute = useCallback(() => {
    setMuted(!muted);
  }, [muted, setMuted]);

  const play = useCallback(
    (kind: SoundFxKind) => {
      playSoundFx(kind, muted);
    },
    [muted]
  );

  return { muted, setMuted, toggleMute, play };
}

export default useSoundFx;
