"use client";

/**
 * Apple / Linear-grade Web Audio API tactile sound engine.
 * Pure synthesis — zero audio asset bloat, mobile-Safari/Chrome safe, clearly audible on phone speakers.
 *
 * Mobile notes:
 *  - iOS/Android only allow an AudioContext to start inside a user gesture, so installAudioUnlock()
 *    attaches one-time listeners on touchstart / pointerdown / click that create + resume the context
 *    and play a 1-sample silent buffer to wake the audio hardware.
 *  - If a sound is requested while the context is still suspended (the unlocking gesture itself),
 *    it is queued and played as soon as resume() settles, or on the following click as a fallback.
 */

let audioCtx: AudioContext | null = null;
let unlocked = false;
let pending: Array<() => void> = [];
let unlockInstalled = false;

function createContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!audioCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      audioCtx = new Ctor();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

/** Play a single silent sample so iOS/Android wake the Web Audio output path. */
function playSilentBuffer(ctx: AudioContext) {
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // ignore
  }
}

function flushPending() {
  const jobs = pending;
  pending = [];
  for (const job of jobs) {
    try {
      job();
    } catch {
      // ignore
    }
  }
}

/** Create/resume the AudioContext synchronously inside a user gesture. Safe to call repeatedly. */
export function unlockAudio(): void {
  const ctx = createContext();
  if (!ctx) return;
  playSilentBuffer(ctx);
  if (ctx.state === "running") {
    unlocked = true;
    flushPending();
    return;
  }
  try {
    const p = ctx.resume();
    if (p && typeof p.then === "function") {
      p.then(() => {
        unlocked = true;
        flushPending();
      }).catch(() => {});
    }
  } catch {
    // ignore
  }
}

/** Install one-time gesture listeners that unlock audio on mobile + desktop. */
export function installAudioUnlock(): () => void {
  if (typeof window === "undefined" || unlockInstalled) return () => {};
  unlockInstalled = true;
  const opts: AddEventListenerOptions = { capture: true, passive: true };
  const onGesture = () => {
    unlockAudio();
    // Click fallback: if a sound queued during pointerdown is still waiting, play it now.
    if (audioCtx && audioCtx.state === "running") flushPending();
  };
  window.addEventListener("touchstart", onGesture, opts);
  window.addEventListener("pointerdown", onGesture, opts);
  window.addEventListener("click", onGesture, opts);
  window.addEventListener("keydown", onGesture, opts);
  return () => {
    window.removeEventListener("touchstart", onGesture, opts);
    window.removeEventListener("pointerdown", onGesture, opts);
    window.removeEventListener("click", onGesture, opts);
    window.removeEventListener("keydown", onGesture, opts);
    unlockInstalled = false;
  };
}

/** Run a synth job once the context is running; queue it if the context is still unlocking. */
function withRunningContext(job: (ctx: AudioContext) => void): void {
  const ctx = createContext();
  if (!ctx) return;
  if (ctx.state === "running") {
    unlocked = true;
    try {
      job(ctx);
    } catch {
      // Never surface audio errors to UI or console
    }
    return;
  }
  // Suspended: resume and defer the sound slightly so it is not swallowed by the unlock.
  pending.push(() => {
    try {
      job(ctx);
    } catch {
      // ignore
    }
  });
  if (pending.length > 4) pending = pending.slice(-4);
  try {
    const p = ctx.resume();
    if (p && typeof p.then === "function") {
      p.then(() => {
        unlocked = true;
        // Small delay lets the hardware settle after resume on mobile.
        window.setTimeout(flushPending, unlocked ? 0 : 12);
      }).catch(() => {});
    }
  } catch {
    // ignore
  }
}

function envGain(ctx: AudioContext, peak: number, attack: number, dur: number, t0: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  return g;
}

/**
 * Clearly audible 55ms layered tactile click for buttons and links.
 * Warm 380Hz → 140Hz sine thock (body) + crisp 1850Hz filtered click transient (reads on phone speakers).
 * Peak gain 0.24.
 */
export function playClick(): void {
  withRunningContext((ctx) => {
    const now = ctx.currentTime;
    const dur = 0.055;

    // Body: warm low thock
    const body = ctx.createOscillator();
    body.type = "sine";
    body.frequency.setValueAtTime(380, now);
    body.frequency.exponentialRampToValueAtTime(140, now + dur);
    const bodyGain = envGain(ctx, 0.24, 0.002, dur, now);
    body.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    body.start(now);
    body.stop(now + dur + 0.01);

    // Transient: crisp filtered click
    const tick = ctx.createOscillator();
    tick.type = "triangle";
    tick.frequency.setValueAtTime(1850, now);
    tick.frequency.exponentialRampToValueAtTime(1500, now + 0.02);
    const tickFilter = ctx.createBiquadFilter();
    tickFilter.type = "bandpass";
    tickFilter.frequency.setValueAtTime(1850, now);
    tickFilter.Q.setValueAtTime(1.2, now);
    const tickGain = envGain(ctx, 0.16, 0.001, 0.024, now);
    tick.connect(tickFilter);
    tickFilter.connect(tickGain);
    tickGain.connect(ctx.destination);
    tick.start(now);
    tick.stop(now + 0.03);
  });
}

/**
 * 85ms crisp dual-note glass switch.
 * rising=true: 520Hz → 880Hz (Light / EN / active). rising=false: 680Hz → 390Hz (Dark / 中文 / off).
 * Peak gain 0.26.
 */
export function playToggle(rising = true): void {
  withRunningContext((ctx) => {
    const now = ctx.currentTime;
    const notes = rising
      ? [
          { f: 520, at: 0 },
          { f: 880, at: 0.04 },
        ]
      : [
          { f: 680, at: 0 },
          { f: 390, at: 0.04 },
        ];
    for (const n of notes) {
      const t0 = now + n.at;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(n.f, t0);
      const harm = ctx.createOscillator();
      harm.type = "triangle";
      harm.frequency.setValueAtTime(n.f * 2, t0);
      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.18, t0);
      const g = envGain(ctx, 0.26, 0.003, 0.045, t0);
      osc.connect(g);
      harm.connect(harmGain);
      harmGain.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      harm.start(t0);
      osc.stop(t0 + 0.05);
      harm.stop(t0 + 0.05);
    }
  });
}

/**
 * 110ms soft glass whoosh/pop for opening/closing drawers and modals. Peak gain 0.22.
 */
export function playDrawer(open: boolean): void {
  withRunningContext((ctx) => {
    const now = ctx.currentTime;
    const dur = 0.11;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(open ? 3200 : 2200, now);
    filter.frequency.exponentialRampToValueAtTime(open ? 1400 : 700, now + dur);

    const gain = envGain(ctx, 0.22, 0.008, dur, now);

    const osc = ctx.createOscillator();
    osc.type = "sine";
    if (open) {
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + dur);
    } else {
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + dur);
    }
    const body = ctx.createOscillator();
    body.type = "triangle";
    body.frequency.setValueAtTime(open ? 170 : 220, now);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.5, now);

    osc.connect(filter);
    body.connect(bodyGain);
    bodyGain.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    body.start(now);
    osc.stop(now + dur + 0.01);
    body.stop(now + dur + 0.01);
  });
}

/**
 * 220ms crisp 2-note crystalline ping when the Crash Simulator crosses the 80% Blind Liquidation line.
 * Peak gain 0.28.
 */
export function playThreshold(): void {
  withRunningContext((ctx) => {
    const now = ctx.currentTime;
    const notes = [
      { freq: 987.77, delay: 0 },
      { freq: 1479.98, delay: 0.07 },
    ];
    for (const n of notes) {
      const t0 = now + n.delay;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(n.freq, t0);
      const shimmer = ctx.createOscillator();
      shimmer.type = "sine";
      shimmer.frequency.setValueAtTime(n.freq * 3, t0);
      const shimmerGain = ctx.createGain();
      shimmerGain.gain.setValueAtTime(0.12, t0);
      const g = envGain(ctx, 0.28, 0.004, 0.15, t0);
      osc.connect(g);
      shimmer.connect(shimmerGain);
      shimmerGain.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      shimmer.start(t0);
      osc.stop(t0 + 0.16);
      shimmer.stop(t0 + 0.16);
    }
  });
}
