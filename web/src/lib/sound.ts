"use client";

/**
 * Apple / Linear-grade Web Audio API tactile sound engine.
 * Pure synthesis — zero audio asset bloat, <1ms latency, Safari/iOS/Chrome safe.
 */

let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!audioCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      audioCtx = new Ctor();
    }
    if (audioCtx.state === "suspended") {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

/**
 * Whisper-quiet 18ms glass micro-tick for buttons and links.
 * High-pass filtered sine+triangle burst, gain ~0.038.
 */
export function playClick(): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.setValueAtTime(0.7, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.038, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.019);

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.018);

    const overtone = ctx.createOscillator();
    overtone.type = "sine";
    overtone.frequency.setValueAtTime(2420, now);
    overtone.frequency.exponentialRampToValueAtTime(1320, now + 0.014);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.35, now);

    osc.connect(filter);
    overtone.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.022);
    overtone.stop(now + 0.022);
  } catch {
    // Never surface audio errors to UI or console
  }
}

/**
 * Tactile liquid-glass switch click.
 * rising=true: gentle upward harmonic (Light / EN / active).
 * rising=false: warm softer downward thock (Dark / 中文 / off).
 */
export function playToggle(rising = true): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(rising ? 1350 : 920, now);
    filter.Q.setValueAtTime(1.1, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(rising ? 0.042 : 0.038, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);

    const osc = ctx.createOscillator();
    osc.type = "sine";
    if (rising) {
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(1020, now + 0.032);
    } else {
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(460, now + 0.034);
    }

    const shimmer = ctx.createOscillator();
    shimmer.type = "triangle";
    shimmer.frequency.setValueAtTime(rising ? 1820 : 1120, now);
    shimmer.frequency.exponentialRampToValueAtTime(rising ? 2180 : 780, now + 0.022);

    const shimmerGain = ctx.createGain();
    shimmerGain.gain.setValueAtTime(0.22, now);

    osc.connect(filter);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    shimmer.start(now);
    osc.stop(now + 0.04);
    shimmer.stop(now + 0.03);
  } catch {
    // Silent fallback
  }
}

/**
 * Soft airy glass pop for opening/closing drawers and modals (CornerSidebar, WalletModal).
 */
export function playDrawer(open: boolean): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const dur = open ? 0.068 : 0.056;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(open ? 2400 : 1600, now);
    filter.frequency.exponentialRampToValueAtTime(open ? 1200 : 680, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(open ? 0.036 : 0.03, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const osc = ctx.createOscillator();
    osc.type = "sine";
    if (open) {
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + dur);
    } else {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(300, now + dur);
    }

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + dur + 0.005);
  } catch {
    // Silent fallback
  }
}

/**
 * Subtle crystalline alert chime when the Crash Simulator crosses the 80% Blind Liquidation line.
 */
export function playThreshold(): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [
      { freq: 880, delay: 0, dur: 0.14, peak: 0.04 },
      { freq: 1318.5, delay: 0.048, dur: 0.17, peak: 0.034 },
    ];

    for (const n of notes) {
      const t0 = now + n.delay;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(n.peak, t0 + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);

      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(n.freq, t0);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.01);
    }
  } catch {
    // Silent fallback
  }
}
