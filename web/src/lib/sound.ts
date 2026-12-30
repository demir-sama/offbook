"use client";

/**
 * Apple / Linear-grade Web Audio API tactile sound engine.
 * Pure synthesis — zero audio asset bloat, mobile-Safari/Chrome safe, clearly audible on phone speakers.
 *
 * Mobile recovery notes:
 *  - iOS Safari / WebKit require a valid user activation (touchend / click / keydown) to unlock or
 *    resume an AudioContext; pointerdown/touchstart alone are not always sufficient on iOS.
 *  - After tab backgrounding, app switching (e.g. MetaMask), or OS audio interruptions, mobile
 *    browsers can leave AudioContext in "closed", iOS "interrupted", or a zombie "running" state
 *    where currentTime stops advancing. We detect all three and transparently recreate the context
 *    on the next user gesture, without altering sound timbre/volume or overriding the silent switch.
 */

type ExtendedAudioState = AudioContextState | "interrupted";

let audioCtx: AudioContext | null = null;
let pending: Array<() => void> = [];
let unlockInstalled = false;
let lastObservedWallMs = 0;
let lastObservedCtxTime = -1;
let needsRecoveryCheck = false;

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function dropContext() {
  const prev = audioCtx;
  audioCtx = null;
  lastObservedWallMs = 0;
  lastObservedCtxTime = -1;
  needsRecoveryCheck = false;
  if (prev) {
    try {
      prev.onstatechange = null;
      if ((prev.state as ExtendedAudioState) !== "closed") {
        void prev.close().catch(() => {});
      }
    } catch {
      // ignore
    }
  }
}

/** Detect an iOS/mobile zombie AudioContext whose clock stopped advancing while reporting "running". */
function isContextStalled(ctx: AudioContext): boolean {
  if (ctx.state !== "running") return false;
  const nowWall = Date.now();
  const nowCtx = ctx.currentTime;
  if (lastObservedWallMs > 0 && nowWall - lastObservedWallMs > 250) {
    if (nowCtx <= lastObservedCtxTime + 0.0005) {
      return true;
    }
  }
  lastObservedWallMs = nowWall;
  lastObservedCtxTime = nowCtx;
  return false;
}

function createContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (audioCtx) {
      const state = audioCtx.state as ExtendedAudioState;
      if (state === "closed" || isContextStalled(audioCtx)) {
        dropContext();
      } else if (needsRecoveryCheck && (state === "interrupted" || state === "suspended")) {
        // After backgrounding/interruption, try resuming first; if interrupted fails we recreate below.
        needsRecoveryCheck = false;
      }
    }
    if (!audioCtx) {
      const Ctor = getAudioContextCtor();
      if (!Ctor) return null;
      const ctx = new Ctor();
      ctx.onstatechange = () => {
        const s = ctx.state as ExtendedAudioState;
        if (s === "closed") {
          if (audioCtx === ctx) dropContext();
        } else if (s === "running") {
          lastObservedWallMs = Date.now();
          lastObservedCtxTime = ctx.currentTime;
          flushPending();
        }
      };
      audioCtx = ctx;
      lastObservedWallMs = 0;
      lastObservedCtxTime = -1;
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

/** Reset internal audio state (used in tests and recovery). */
export function _resetAudioEngineForTest(): void {
  pending = [];
  dropContext();
}

/** Create/resume the AudioContext synchronously inside a user gesture. Safe to call repeatedly. */
export function unlockAudio(): void {
  const ctx = createContext();
  if (!ctx) return;
  const state = ctx.state as ExtendedAudioState;
  if (state === "running") {
    if (pending.length > 0) flushPending();
    return;
  }
  playSilentBuffer(ctx);
  try {
    const p = ctx.resume();
    if (p && typeof p.then === "function") {
      p.then(() => {
        if (audioCtx === ctx && ctx.state === "running") {
          lastObservedWallMs = Date.now();
          lastObservedCtxTime = ctx.currentTime;
          flushPending();
        }
      }).catch(() => {
        // If an interrupted/broken context refuses to resume, drop it so the next gesture recreates it.
        if (audioCtx === ctx && (ctx.state as ExtendedAudioState) !== "running") {
          dropContext();
        }
      });
    }
  } catch {
    dropContext();
  }
}

/** Install gesture + lifecycle listeners that unlock and recover audio on mobile + desktop. */
export function installAudioUnlock(): () => void {
  if (typeof window === "undefined" || unlockInstalled) return () => {};
  unlockInstalled = true;
  const opts: AddEventListenerOptions = { capture: true, passive: true };
  const onGesture = () => {
    unlockAudio();
  };
  const onVisibility = () => {
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      needsRecoveryCheck = true;
      if (audioCtx && (audioCtx.state as ExtendedAudioState) === "closed") {
        dropContext();
      }
    }
  };
  const onPageShow = (e: PageTransitionEvent) => {
    if (e.persisted) {
      // Restored from bfcache: AudioContext may be stale or interrupted.
      needsRecoveryCheck = true;
      if (audioCtx && (audioCtx.state as ExtendedAudioState) !== "running") {
        dropContext();
      }
    }
  };
  window.addEventListener("touchstart", onGesture, opts);
  window.addEventListener("touchend", onGesture, opts);
  window.addEventListener("pointerdown", onGesture, opts);
  window.addEventListener("click", onGesture, opts);
  window.addEventListener("keydown", onGesture, opts);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pageshow", onPageShow);
  return () => {
    window.removeEventListener("touchstart", onGesture, opts);
    window.removeEventListener("touchend", onGesture, opts);
    window.removeEventListener("pointerdown", onGesture, opts);
    window.removeEventListener("click", onGesture, opts);
    window.removeEventListener("keydown", onGesture, opts);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pageshow", onPageShow);
    unlockInstalled = false;
  };
}

/** Run a synth job once the context is running; queue it if the context is still unlocking. */
function withRunningContext(job: (ctx: AudioContext) => void): void {
  const ctx = createContext();
  if (!ctx) return;
  if (ctx.state === "running") {
    try {
      job(ctx);
    } catch {
      // Never surface audio errors to UI or console
    }
    return;
  }
  // Suspended or interrupted: queue and attempt resume (touchend/click unlock will also flush).
  pending.push(() => {
    const active = createContext();
    if (!active || active.state !== "running") return;
    try {
      job(active);
    } catch {
      // ignore
    }
  });
  if (pending.length > 4) pending = pending.slice(-4);
  try {
    playSilentBuffer(ctx);
    const p = ctx.resume();
    if (p && typeof p.then === "function") {
      p.then(() => {
        if (audioCtx === ctx && ctx.state === "running") {
          lastObservedWallMs = Date.now();
          lastObservedCtxTime = ctx.currentTime;
          flushPending();
        }
      }).catch(() => {
        if (audioCtx === ctx && (ctx.state as ExtendedAudioState) !== "running") {
          dropContext();
        }
      });
    }
  } catch {
    dropContext();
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

/* ------------------------------------------------------------------ */
/* Transaction outcome sounds                                          */
/* ------------------------------------------------------------------ */

const SOUND_STORAGE_KEY = "offbook-sound";

/** Mirrors the SoundProvider mute toggle so non-React callers (hooks, session) respect it too. */
export function isSoundEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(SOUND_STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

// Guard against the same outcome chiming twice in quick succession (e.g. a writer and its caller both signalling).
const lastOutcomeAt: Record<"success" | "error", number> = { success: 0, error: 0 };
function outcomeAllowed(kind: "success" | "error"): boolean {
  if (!isSoundEnabled()) return false;
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (now - lastOutcomeAt[kind] < 250) return false;
  lastOutcomeAt[kind] = now;
  return true;
}

/** Shared output bus with a gentle limiter so layered notes never clip or distort. */
function outcomeBus(ctx: AudioContext): AudioNode {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.setValueAtTime(-6, ctx.currentTime);
  limiter.knee.setValueAtTime(6, ctx.currentTime);
  limiter.ratio.setValueAtTime(8, ctx.currentTime);
  limiter.attack.setValueAtTime(0.002, ctx.currentTime);
  limiter.release.setValueAtTime(0.12, ctx.currentTime);
  limiter.connect(ctx.destination);
  return limiter;
}

/**
 * ~380ms Apple Pay / Stripe-style crystalline confirmation chime.
 * Ascending C-major arpeggio C6 (1046.5Hz) -> E6 (1318.5Hz) -> G6 (1568Hz), each with a soft
 * octave sparkle, over a warm C5 (523.25Hz) sine shimmer. 6ms attack, smooth exponential decay.
 * Peak gain ~0.28 so it rings clearly on phone speakers.
 */
export function playTxSuccess(): void {
  if (!outcomeAllowed("success")) return;
  withRunningContext((ctx) => {
    const now = ctx.currentTime;
    const bus = outcomeBus(ctx);

    // Warm foundation shimmer
    const base = ctx.createOscillator();
    base.type = "sine";
    base.frequency.setValueAtTime(523.25, now);
    const baseGain = envGain(ctx, 0.1, 0.012, 0.36, now);
    base.connect(baseGain);
    baseGain.connect(bus);
    base.start(now);
    base.stop(now + 0.38);

    const notes = [
      { freq: 1046.5, at: 0, dur: 0.24, peak: 0.2 },
      { freq: 1318.51, at: 0.07, dur: 0.25, peak: 0.22 },
      { freq: 1567.98, at: 0.14, dur: 0.24, peak: 0.28 },
    ];
    for (const n of notes) {
      const t0 = now + n.at;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(n.freq, t0);

      // Octave sparkle, slightly detuned for a glassy shimmer
      const sparkle = ctx.createOscillator();
      sparkle.type = "sine";
      sparkle.frequency.setValueAtTime(n.freq * 2, t0);
      sparkle.detune.setValueAtTime(4, t0);
      const sparkleGain = ctx.createGain();
      sparkleGain.gain.setValueAtTime(0.09, t0);

      // Bell-like triangle partial one octave up, very quiet
      const bell = ctx.createOscillator();
      bell.type = "triangle";
      bell.frequency.setValueAtTime(n.freq * 3, t0);
      const bellGain = ctx.createGain();
      bellGain.gain.setValueAtTime(0.025, t0);

      const g = envGain(ctx, n.peak, 0.006, n.dur, t0);
      osc.connect(g);
      sparkle.connect(sparkleGain);
      sparkleGain.connect(g);
      bell.connect(bellGain);
      bellGain.connect(g);
      g.connect(bus);

      osc.start(t0);
      sparkle.start(t0);
      bell.start(t0);
      osc.stop(t0 + n.dur + 0.01);
      sparkle.stop(t0 + n.dur + 0.01);
      bell.stop(t0 + n.dur + 0.01);
    }
  });
}

/**
 * ~190ms soft, polite 2-note descending muted-glass tone (340Hz -> 220Hz) for a failed,
 * reverted, or wallet-rejected transaction. Peak gain ~0.18.
 */
export function playTxError(): void {
  if (!outcomeAllowed("error")) return;
  withRunningContext((ctx) => {
    const now = ctx.currentTime;
    const bus = outcomeBus(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.setValueAtTime(0.7, now);
    filter.connect(bus);

    const notes = [
      { freq: 340, at: 0, dur: 0.1 },
      { freq: 220, at: 0.085, dur: 0.105 },
    ];
    for (const n of notes) {
      const t0 = now + n.at;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(n.freq, t0);
      const body = ctx.createOscillator();
      body.type = "triangle";
      body.frequency.setValueAtTime(n.freq, t0);
      const bodyGain = ctx.createGain();
      bodyGain.gain.setValueAtTime(0.22, t0);
      const g = envGain(ctx, 0.18, 0.008, n.dur, t0);
      osc.connect(g);
      body.connect(bodyGain);
      bodyGain.connect(g);
      g.connect(filter);
      osc.start(t0);
      body.start(t0);
      osc.stop(t0 + n.dur + 0.01);
      body.stop(t0 + n.dur + 0.01);
    }
  });
}
