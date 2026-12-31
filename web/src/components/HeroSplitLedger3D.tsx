"use client";

import NextImage from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTheme } from "./ThemeProvider";

const LOGO_SRC = "/models/offbook-logo-v3.webp";
const CYCLE_DURATION_MS = 9000; // Slow, deliberate 9.0s full inspection sweep
const MAGNIFICATION = 1.4; // Clean upright 1.4x optical magnification
const EDGE_MAGNIFICATION = 1.47; // Subtle sapphire meniscus at outer 12% only
const STATIC_PHASE = 0.56; // Reduced-motion poised frame over the 24k gold bar

// Closed-loop waypoints in normalized [0..1] logo-canvas coordinates
const WAYPOINTS: ReadonlyArray<readonly [number, number]> = [
  [0.30, 0.37], // 0: Upper left public ledger lines (dwell)
  [0.30, 0.61], // 1: Lower left public ledger lines
  [0.50, 0.49], // 2: Center platinum spine glide
  [0.69, 0.47], // 3: Right private vault 24k gold bar (dwell)
  [0.72, 0.66], // 4: Lower gold accent line & emerald edge
  [0.54, 0.27], // 5: Graceful high return arc across top
];

/**
 * Smooth periodic Catmull-Rom interpolation across closed waypoints (C1 continuous, zero seam).
 */
function sampleClosedSpline(u: number): [number, number] {
  const n = WAYPOINTS.length;
  const wrapped = ((u % 1) + 1) % 1;
  const scaled = wrapped * n;
  const i1 = Math.floor(scaled) % n;
  const t = scaled - Math.floor(scaled);

  const p0 = WAYPOINTS[(i1 - 1 + n) % n];
  const p1 = WAYPOINTS[i1];
  const p2 = WAYPOINTS[(i1 + 1) % n];
  const p3 = WAYPOINTS[(i1 + 2) % n];

  const t2 = t * t;
  const t3 = t2 * t;

  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);

  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);

  return [x, y];
}

/**
 * Deliberate optical-inspection time warp:
 * Gently slows down for brief pauses over the left public ledger (~0.02)
 * and the right private 24k gold bar (~0.50), while staying strictly monotonic and seamless.
 */
function easeInspectionPhase(rawPhase: number): number {
  const p = ((rawPhase % 1) + 1) % 1;
  const dwellLeft = -0.024 * Math.sin(p * Math.PI * 2) * Math.exp(-Math.pow(Math.sin(p * Math.PI) * 3.2, 2));
  const pRight = (p - 0.5 + 1) % 1;
  const dwellRight = -0.028 * Math.sin(pRight * Math.PI * 2) * Math.exp(-Math.pow(Math.sin(pRight * Math.PI) * 3.4, 2));
  return (((p + dwellLeft + dwellRight) % 1) + 1) % 1;
}

/**
 * Draws the high-res Blender logo + floating precision optical magnifying lens at 60fps.
 */
function drawScene(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  phase: number,
  isLight: boolean
) {
  ctx.clearRect(0, 0, w, h);

  // Fit 1600x1280 master image cleanly inside canvas with subtle breathing room for lens shadow
  const imgAspect = img.naturalWidth / Math.max(img.naturalHeight, 1);
  const pad = Math.min(w, h) * 0.03;
  const availW = w - pad * 2;
  const availH = h - pad * 2;
  let drawW = availW;
  let drawH = drawW / imgAspect;
  if (drawH > availH) {
    drawH = availH;
    drawW = drawH * imgAspect;
  }
  const drawX = (w - drawW) * 0.5;
  const drawY = (h - drawH) * 0.5;

  // 1. Base high-resolution Blender 3D logo
  ctx.drawImage(img, drawX, drawY, drawW, drawH);

  // 2. Lens position along the seamless inspection curve
  const eased = easeInspectionPhase(phase);
  const [nx, ny] = sampleClosedSpline(eased);
  const lx = drawX + nx * drawW;
  const ly = drawY + ny * drawH;
  const radius = Math.min(drawW, drawH) * 0.205;
  const rimWidth = Math.max(2.2, radius * 0.042);
  const innerRadius = radius - rimWidth * 0.55;

  // How much the lens is currently over the right emerald/gold side (0..1)
  const rightBias = Math.max(0, Math.min(1, (nx - 0.44) / 0.18));

  // 3. Soft floating cast shadow onto the logo surface below the lens
  ctx.save();
  const shadowOffX = radius * 0.10;
  const shadowOffY = radius * 0.17;
  const shadowGrad = ctx.createRadialGradient(
    lx + shadowOffX,
    ly + shadowOffY,
    radius * 0.55,
    lx + shadowOffX,
    ly + shadowOffY,
    radius * 1.24
  );
  if (isLight) {
    shadowGrad.addColorStop(0, "rgba(15, 23, 42, 0.20)");
    shadowGrad.addColorStop(0.68, "rgba(15, 23, 42, 0.10)");
    shadowGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
  } else {
    shadowGrad.addColorStop(0, "rgba(0, 0, 0, 0.44)");
    shadowGrad.addColorStop(0.68, "rgba(0, 0, 0, 0.22)");
    shadowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  }
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.arc(lx + shadowOffX, ly + shadowOffY, radius * 1.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 4. Circular optical glass aperture (clean upright 1.40x magnification)
  ctx.save();
  ctx.beginPath();
  ctx.arc(lx, ly, innerRadius, 0, Math.PI * 2);
  ctx.clip();

  // Subtle translucent crystal backing so lens reads clearly even over transparent edges
  const glassBack = ctx.createRadialGradient(
    lx - innerRadius * 0.28,
    ly - innerRadius * 0.28,
    innerRadius * 0.08,
    lx,
    ly,
    innerRadius
  );
  if (isLight) {
    glassBack.addColorStop(0, "rgba(255, 255, 255, 0.28)");
    glassBack.addColorStop(0.75, "rgba(236, 244, 252, 0.14)");
    glassBack.addColorStop(1, "rgba(203, 213, 225, 0.22)");
  } else {
    glassBack.addColorStop(0, "rgba(255, 255, 255, 0.10)");
    glassBack.addColorStop(0.75, "rgba(20, 30, 44, 0.18)");
    glassBack.addColorStop(1, "rgba(8, 13, 22, 0.34)");
  }
  ctx.fillStyle = glassBack;
  ctx.fillRect(lx - innerRadius, ly - innerRadius, innerRadius * 2, innerRadius * 2);

  // Core upright 1.40x magnified sample from the 1600x1280 Blender master
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const magW = drawW * MAGNIFICATION;
  const magH = drawH * MAGNIFICATION;
  const magX = lx - (lx - drawX) * MAGNIFICATION;
  const magY = ly - (ly - drawY) * MAGNIFICATION;
  ctx.drawImage(img, magX, magY, magW, magH);

  // Subtle sapphire meniscus ring at the outer 12% edge only (never warps or inverts center)
  ctx.save();
  ctx.beginPath();
  ctx.arc(lx, ly, innerRadius, 0, Math.PI * 2);
  ctx.arc(lx, ly, innerRadius * 0.88, 0, Math.PI * 2, true);
  ctx.clip();
  ctx.globalAlpha = 0.42;
  const edgeW = drawW * EDGE_MAGNIFICATION;
  const edgeH = drawH * EDGE_MAGNIFICATION;
  const edgeX = lx - (lx - drawX) * EDGE_MAGNIFICATION;
  const edgeY = ly - (ly - drawY) * EDGE_MAGNIFICATION;
  ctx.drawImage(img, edgeX, edgeY, edgeW, edgeH);
  ctx.restore();

  // Gentle optical clarity lift (illuminates inspected detail)
  const clarityGrad = ctx.createRadialGradient(
    lx - innerRadius * 0.22,
    ly - innerRadius * 0.22,
    0,
    lx,
    ly,
    innerRadius
  );
  clarityGrad.addColorStop(0, "rgba(255, 255, 255, 0.13)");
  clarityGrad.addColorStop(0.55, "rgba(255, 255, 255, 0.03)");
  clarityGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = clarityGrad;
  ctx.fillRect(lx - innerRadius, ly - innerRadius, innerRadius * 2, innerRadius * 2);

  // Soft curved upper-left glass specular dome highlight
  ctx.save();
  ctx.translate(lx - innerRadius * 0.28, ly - innerRadius * 0.34);
  ctx.rotate(-Math.PI * 0.24);
  const specGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, innerRadius * 0.56);
  specGrad.addColorStop(0, isLight ? "rgba(255, 255, 255, 0.52)" : "rgba(255, 255, 255, 0.36)");
  specGrad.addColorStop(0.55, isLight ? "rgba(255, 255, 255, 0.16)" : "rgba(255, 255, 255, 0.10)");
  specGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = specGrad;
  ctx.scale(1.25, 0.56);
  ctx.beginPath();
  ctx.arc(0, 0, innerRadius * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle lower-right secondary bounce sheen (picks up faint mint/gold tint over right page)
  ctx.save();
  ctx.translate(lx + innerRadius * 0.34, ly + innerRadius * 0.38);
  ctx.rotate(-Math.PI * 0.24);
  const bounceGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, innerRadius * 0.42);
  const br = Math.round(210 + rightBias * 45);
  const bg = Math.round(230 + rightBias * 20);
  const bb = Math.round(248 - rightBias * 70);
  const ba = isLight ? 0.22 : 0.18;
  bounceGrad.addColorStop(0, "rgba(" + br + ", " + bg + ", " + bb + ", " + ba + ")");
  bounceGrad.addColorStop(1, "rgba(" + br + ", " + bg + ", " + bb + ", 0)");
  ctx.fillStyle = bounceGrad;
  ctx.scale(1.15, 0.48);
  ctx.beginPath();
  ctx.arc(0, 0, innerRadius * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Inner subtle optical depth vignette at the very edge of the crystal
  const edgeVignette = ctx.createRadialGradient(lx, ly, innerRadius * 0.80, lx, ly, innerRadius);
  edgeVignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  edgeVignette.addColorStop(0.86, isLight ? "rgba(15, 23, 42, 0.06)" : "rgba(0, 0, 0, 0.14)");
  edgeVignette.addColorStop(1, isLight ? "rgba(15, 23, 42, 0.16)" : "rgba(255, 255, 255, 0.18)");
  ctx.fillStyle = edgeVignette;
  ctx.fillRect(lx - innerRadius, ly - innerRadius, innerRadius * 2, innerRadius * 2);

  ctx.restore(); // end glass aperture clip

  // 5. Thin, refined brushed-platinum bezel rim (dynamic highlight angle shifts as lens glides)
  const lightAngle = -Math.PI * 0.72 + (nx - 0.5) * 0.65;
  const gx0 = lx + Math.cos(lightAngle) * radius;
  const gy0 = ly + Math.sin(lightAngle) * radius;
  const gx1 = lx - Math.cos(lightAngle) * radius;
  const gy1 = ly - Math.sin(lightAngle) * radius;

  const rimGrad = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
  if (isLight) {
    rimGrad.addColorStop(0.0, "#ffffff");
    rimGrad.addColorStop(0.22, "#cbd5e1");
    rimGrad.addColorStop(0.52, "#64748b");
    rimGrad.addColorStop(0.78, "#94a3b8");
    rimGrad.addColorStop(1.0, "#e2e8f0");
  } else {
    rimGrad.addColorStop(0.0, "#f8fafc");
    rimGrad.addColorStop(0.22, "#b8c4d4");
    rimGrad.addColorStop(0.52, "#596577");
    rimGrad.addColorStop(0.78, "#9aa7b8");
    rimGrad.addColorStop(1.0, rightBias > 0.35 ? "#d9f5e8" : "#e2e8f0");
  }

  // Outer micro-chamfer hairline for crisp definition on both dark & light backgrounds
  ctx.save();
  ctx.beginPath();
  ctx.arc(lx, ly, radius + rimWidth * 0.42, 0, Math.PI * 2);
  ctx.strokeStyle = isLight ? "rgba(15, 23, 42, 0.24)" : "rgba(0, 0, 0, 0.52)";
  ctx.lineWidth = Math.max(0.85, rimWidth * 0.22);
  ctx.stroke();

  // Main sleek thin brushed-platinum rim
  ctx.beginPath();
  ctx.arc(lx, ly, radius, 0, Math.PI * 2);
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = rimWidth;
  ctx.stroke();

  // Crisp inner optical glass lip highlight
  ctx.beginPath();
  ctx.arc(lx, ly, innerRadius, 0, Math.PI * 2);
  ctx.strokeStyle = isLight ? "rgba(255, 255, 255, 0.82)" : "rgba(255, 255, 255, 0.65)";
  ctx.lineWidth = Math.max(0.85, rimWidth * 0.24);
  ctx.stroke();
  ctx.restore();
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function getReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export function HeroSplitLedger3D() {
  const { theme } = useTheme();
  const isLight = theme === "light";

  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [inView, setInView] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);
  const [imgReady, setImgReady] = useState(false);

  // Smooth damped pointer tilt (desktop hover only, zero React re-renders)
  const tiltRef = useRef({ tx: 0, ty: 0, cx: 0, cy: 0 });
  const elapsedRef = useRef(0);

  // Respect prefers-reduced-motion ONLY (mobile gets full 60fps animation!)
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);

  // Pause automatically when offscreen
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        setInView(entries.some((e) => e.isIntersecting));
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Pause automatically when browser tab is backgrounded
  useEffect(() => {
    const onVis = () => setPageVisible(document.visibilityState === "visible");
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Load single lightweight 59 KB high-res Blender master WebP
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (cancelled) return;
      imgRef.current = img;
      setImgReady(true);
    };
    img.src = LOGO_SRC;
    return () => {
      cancelled = true;
    };
  }, []);

  // 60fps high-DPI canvas loop on BOTH desktop and mobile (static single draw for reduced motion)
  useEffect(() => {
    if (!imgReady || !imgRef.current) return;
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = imgRef.current;

    const syncSize = () => {
      const rect = stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const cssW = Math.max(240, Math.round(rect.width));
      const cssH = Math.max(190, Math.round(rect.height));
      const pxW = Math.round(cssW * dpr);
      const pxH = Math.round(cssH * dpr);
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW;
        canvas.height = pxH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { cssW, cssH };
    };

    let dims = syncSize();
    const ro = new ResizeObserver(() => {
      dims = syncSize();
      if (reducedMotion || !inView || !pageVisible) {
        const phase = reducedMotion ? STATIC_PHASE : (elapsedRef.current / CYCLE_DURATION_MS) % 1;
        drawScene(ctx, img, dims.cssW, dims.cssH, phase, isLight);
      }
    });
    ro.observe(stage);

    if (reducedMotion) {
      tiltRef.current = { tx: 0, ty: 0, cx: 0, cy: 0 };
      stage.style.transform = "";
      drawScene(ctx, img, dims.cssW, dims.cssH, STATIC_PHASE, isLight);
      return () => ro.disconnect();
    }

    if (!inView || !pageVisible) {
      drawScene(ctx, img, dims.cssW, dims.cssH, (elapsedRef.current / CYCLE_DURATION_MS) % 1, isLight);
      return () => ro.disconnect();
    }

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(Math.max(now - lastTime, 0), 50);
      lastTime = now;
      elapsedRef.current = (elapsedRef.current + dt) % CYCLE_DURATION_MS;

      const phase = elapsedRef.current / CYCLE_DURATION_MS;
      drawScene(ctx, img, dims.cssW, dims.cssH, phase, isLight);

      // Gentle damped 3D hover tilt
      const tilt = tiltRef.current;
      const damp = 1 - Math.exp(-5.5 * (dt / 1000));
      tilt.cx += (tilt.tx - tilt.cx) * damp;
      tilt.cy += (tilt.ty - tilt.cy) * damp;
      if (Math.abs(tilt.cx) > 0.001 || Math.abs(tilt.cy) > 0.001) {
        stage.style.transform =
          "perspective(960px) rotateY(" +
          (tilt.cx * 4.0).toFixed(2) +
          "deg) rotateX(" +
          (-tilt.cy * 2.8).toFixed(2) +
          "deg)";
      } else if (stage.style.transform) {
        stage.style.transform = "";
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      stage.style.transform = "";
    };
  }, [imgReady, inView, pageVisible, reducedMotion, isLight]);

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (reducedMotion || e.pointerType === "touch") return;
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;
    tiltRef.current.tx = Math.max(-1, Math.min(1, nx));
    tiltRef.current.ty = Math.max(-1, Math.min(1, ny));
  }

  function handlePointerLeave() {
    tiltRef.current.tx = 0;
    tiltRef.current.ty = 0;
  }

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      data-lens-ready={imgReady ? "true" : "false"}
      role="img"
      aria-label="3D OffBook split-ledger logo with optical inspection lens"
      className="relative mx-auto flex h-[220px] w-full min-w-0 max-w-[300px] items-center justify-center overflow-hidden sm:h-[310px] sm:max-w-[410px] lg:h-[430px] lg:max-w-full"
    >
      {/* Subtle studio aura — in light mode adds a gentle cool-slate grounding halo so the clean white page separates crisply */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-2 rounded-full blur-3xl transition-opacity duration-500"
        style={{
          background: isLight
            ? "radial-gradient(ellipse at 44% 52%, rgba(15,23,42,0.11), rgba(62,224,161,0.12) 48%, rgba(243,186,47,0.10) 68%, transparent 80%)"
            : "radial-gradient(circle at 56% 50%, rgba(243,186,47,0.15), rgba(62,224,161,0.13) 48%, transparent 74%)",
        }}
      />

      <div
        ref={stageRef}
        className="relative flex h-full w-full min-w-0 max-w-full items-center justify-center will-change-transform"
        style={{
          filter: isLight
            ? "drop-shadow(0 3px 7px rgba(15, 23, 42, 0.16)) drop-shadow(0 20px 28px rgba(15, 23, 42, 0.18))"
            : "drop-shadow(0 24px 36px rgba(0, 0, 0, 0.56))",
        }}
      >
        {/* Instant base logo before canvas mounts (zero layout shift) */}
        <NextImage
          src={LOGO_SRC}
          alt="3D OffBook logo with a precision optical lens inspecting the public ledger and private emerald vault"
          fill
          sizes="(max-width: 768px) 360px, 520px"
          priority
          className={
            "select-none object-contain transition-opacity duration-200 " +
            (imgReady ? "opacity-0" : "opacity-100")
          }
          draggable={false}
        />

        {/* 60fps high-DPI optical inspection lens canvas — active on BOTH desktop and mobile */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={
            "pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200 " +
            (imgReady ? "opacity-100" : "opacity-0")
          }
        />
      </div>
    </div>
  );
}
