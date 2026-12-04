"use client";

import { useEffect, useRef } from "react";

type V3 = { x: number; y: number; z: number };

const NODE_COUNT = 26;
const LINKS_PER_NODE = 3;
const TARGET_FPS = 30;
const FRAME_INTERVAL = 1000 / TARGET_FPS;
const ROTATION_SPEED = 0.00012;

/**
 * Núcleo wireframe do Phantom — uma esfera de pontos brancos conectados em
 * malha, rodando devagar. Inspirado em pontos-em-superfície tipo Fibonacci
 * sphere, com depth fade pra dar dimensionalidade.
 *
 * Aria: decorativo (`aria-hidden` no wrapper).
 *
 * Otimizações:
 * - Canvas 2D, sem WebGL.
 * - Topologia (vizinhos + arestas) é pré-computada uma vez em mount — só a
 *   projeção e o desenho rodam por frame.
 * - 30fps via gating no rAF.
 * - DPR clampado a 2.
 *
 * @param size lado em px do quadrado (default 220).
 */
export default function PhantomCore({ size = 220 }: { size?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const angleRef = useRef<number>(0);
  const lastTRef = useRef<number>(0);

  const verticesRef = useRef<V3[]>([]);
  const edgesRef = useRef<Array<[number, number]>>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const phi = Math.PI * (3 - Math.sqrt(5));
    const verts: V3[] = [];
    for (let i = 0; i < NODE_COUNT; i++) {
      const y = 1 - (i / (NODE_COUNT - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const theta = phi * i;
      verts.push({ x: Math.cos(theta) * r, y, z: Math.sin(theta) * r });
    }
    verticesRef.current = verts;

    const edges: Array<[number, number]> = [];
    const seen = new Set<string>();
    for (let i = 0; i < verts.length; i++) {
      const dists: Array<{ j: number; d: number }> = [];
      for (let j = 0; j < verts.length; j++) {
        if (i === j) continue;
        const dx = verts[i].x - verts[j].x;
        const dy = verts[i].y - verts[j].y;
        const dz = verts[i].z - verts[j].z;
        dists.push({ j, d: dx * dx + dy * dy + dz * dz });
      }
      dists.sort((a, b) => a.d - b.d);
      for (let k = 0; k < LINKS_PER_NODE; k++) {
        const j = dists[k].j;
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push([Math.min(i, j), Math.max(i, j)]);
      }
    }
    edgesRef.current = edges;

    const radius = size * 0.36;
    const cx = size / 2;
    const cy = size / 2;

    const render = (t: number) => {
      animRef.current = requestAnimationFrame(render);
      if (t - lastFrameRef.current < FRAME_INTERVAL) return;
      const dt = lastTRef.current === 0 ? 16 : t - lastTRef.current;
      lastTRef.current = t;
      lastFrameRef.current = t;

      angleRef.current += ROTATION_SPEED * dt;
      const a = angleRef.current;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const tilt = 0.35;
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);

      ctx.clearRect(0, 0, size, size);

      const projected = verticesRef.current.map((v) => {
        const x1 = v.x * ca + v.z * sa;
        const z1 = -v.x * sa + v.z * ca;
        const y2 = v.y * ct - z1 * st;
        const z2 = v.y * st + z1 * ct;
        return {
          px: cx + x1 * radius,
          py: cy + y2 * radius,
          z: z2,
        };
      });

      for (let i = 0; i < edgesRef.current.length; i++) {
        const [a1, b1] = edgesRef.current[i];
        const p = projected[a1];
        const q = projected[b1];
        const avgZ = (p.z + q.z) * 0.5;
        const depth = (avgZ + 1) / 2;
        const alpha = 0.08 + depth * 0.45;
        ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(q.px, q.py);
        ctx.stroke();
      }

      for (let i = 0; i < projected.length; i++) {
        const p = projected[i];
        const depth = (p.z + 1) / 2;
        const r = 1.2 + depth * 1.1;
        const alpha = 0.4 + depth * 0.55;
        ctx.fillStyle = `rgba(255,255,255,${alpha})`;
        ctx.beginPath();
        ctx.arc(p.px, p.py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    animRef.current = requestAnimationFrame(render);

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [size]);

  return (
    <div
      className="relative"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <canvas ref={canvasRef} className="absolute inset-0" />
      <svg
        viewBox="0 0 200 200"
        className="absolute inset-0 h-full w-full"
        aria-hidden
      >
        <circle
          cx="100"
          cy="100"
          r="96"
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="0.4"
        />
        <circle
          cx="100"
          cy="100"
          r="82"
          fill="none"
          stroke="rgba(255,255,255,0.04)"
          strokeWidth="0.4"
          strokeDasharray="0.5 4"
        />
      </svg>
    </div>
  );
}
