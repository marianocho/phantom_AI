"use client";

import { useEffect, useRef } from "react";

type Point = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
};

const POINT_COUNT = 80;
const LINK_RADIUS = 150;
const LINK_RADIUS_SQ = LINK_RADIUS * LINK_RADIUS;
const TARGET_FPS = 30;
const FRAME_INTERVAL = 1000 / TARGET_FPS;

/**
 * Fundo procedural do Phantom — uma rede esparsa de pontos brancos
 * conectados por fios finos entre vizinhos próximos. Estética de
 * visualização científica: monocromática, lenta, com muito vazio.
 *
 * Otimizações:
 * - Canvas 2D, sem WebGL.
 * - 30fps via gating no rAF.
 * - Pausa em `visibilitychange`.
 * - DPR clampado a 2.
 * - Conectividade O(n²) com n=80 → ~3k checks/frame, custo desprezível.
 * - Pares ordenados (i<j) evitam contar ligação duas vezes.
 * - `prefers-reduced-motion` zera o drift e mantém o frame estático.
 *
 * Em JSDOM `getContext('2d')` é null — o componente sai cedo e não renderiza.
 */
export default function ConstellationField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const pointsRef = useRef<Point[]>([]);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const pointerRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = mql.matches;
    const onMqlChange = () => {
      reducedMotionRef.current = mql.matches;
    };
    mql.addEventListener("change", onMqlChange);

    const rand = (a: number, b: number) => a + Math.random() * (b - a);

    const seed = (w: number, h: number) => {
      const pts: Point[] = [];
      for (let i = 0; i < POINT_COUNT; i++) {
        pts.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: rand(-0.08, 0.08),
          vy: rand(-0.08, 0.08),
          r: rand(0.7, 1.4),
          alpha: rand(0.25, 0.7),
        });
      }
      pointsRef.current = pts;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      sizeRef.current = { w, h, dpr };
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed(w, h);
    };

    const render = (t: number) => {
      animRef.current = requestAnimationFrame(render);
      if (t - lastFrameRef.current < FRAME_INTERVAL) return;
      lastFrameRef.current = t;

      const { w, h } = sizeRef.current;
      const pts = pointsRef.current;

      pointerRef.current.x += (pointerRef.current.tx - pointerRef.current.x) * 0.04;
      pointerRef.current.y += (pointerRef.current.ty - pointerRef.current.y) * 0.04;
      const px = pointerRef.current.x;
      const py = pointerRef.current.y;

      ctx.clearRect(0, 0, w, h);

      if (!reducedMotionRef.current) {
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < -10) p.x = w + 10;
          else if (p.x > w + 10) p.x = -10;
          if (p.y < -10) p.y = h + 10;
          else if (p.y > h + 10) p.y = -10;
        }
      }

      ctx.lineWidth = 0.6;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const ax = a.x + px * 0.5;
        const ay = a.y + py * 0.5;
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j];
          const bx = b.x + px * 0.5;
          const by = b.y + py * 0.5;
          const dx = ax - bx;
          const dy = ay - by;
          const d2 = dx * dx + dy * dy;
          if (d2 > LINK_RADIUS_SQ) continue;
          const alpha = (1 - d2 / LINK_RADIUS_SQ) * 0.18;
          ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
      }

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const x = p.x + px * 0.5;
        const y = p.y + py * 0.5;
        ctx.fillStyle = `rgba(255,255,255,${p.alpha})`;
        ctx.beginPath();
        ctx.arc(x, y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const { w, h } = sizeRef.current;
      pointerRef.current.tx = ((e.clientX / w) * 2 - 1) * 12;
      pointerRef.current.ty = ((e.clientY / h) * 2 - 1) * 10;
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (animRef.current) cancelAnimationFrame(animRef.current);
        animRef.current = null;
      } else if (!animRef.current) {
        lastFrameRef.current = 0;
        animRef.current = requestAnimationFrame(render);
      }
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    animRef.current = requestAnimationFrame(render);

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibility);
      mql.removeEventListener("change", onMqlChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full"
    />
  );
}
