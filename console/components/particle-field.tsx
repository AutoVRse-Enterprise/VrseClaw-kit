'use client';

import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  isViolet: boolean;
  type: 'ambient' | 'cursor';
}

function createAmbientParticle(w: number, h: number, startAtBottom = true): Particle {
  return {
    x: Math.random() * w,
    // Spawn just below the bottom edge; when seeding initially, spread across the full height
    y: startAtBottom ? h + Math.random() * 20 : Math.random() * h,
    vx: (Math.random() - 0.5) * 0.3,
    vy: -(Math.random() * 0.5 + 0.2), // 0.2–0.7 px/frame upward
    life: 0,
    maxLife: 1, // unused for ambient — position drives fade instead
    size: Math.random() * 1.5 + 0.5,
    isViolet: Math.random() < 0.7,
    type: 'ambient',
  };
}

function createCursorParticle(x: number, y: number): Particle {
  const angle = Math.random() * Math.PI * 2;
  const speed = Math.random() * 0.8 + 0.2;
  return {
    x: x + (Math.random() - 0.5) * 8,
    y: y + (Math.random() - 0.5) * 8,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed - 0.3,
    life: 0,
    maxLife: 50 + Math.random() * 30,
    size: Math.random() * 1.2 + 0.4,
    isViolet: Math.random() < 0.7,
    type: 'cursor',
  };
}

export default function ParticleField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf: number;
    const particles: Particle[] = [];
    const AMBIENT_COUNT = 60;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    // Seed ambient particles spread across the full canvas so they're visible immediately
    for (let i = 0; i < AMBIENT_COUNT; i++) {
      particles.push(createAmbientParticle(canvas.width, canvas.height, false));
    }

    const onMouseMove = (e: MouseEvent) => {
      for (let i = 0; i < 2; i++) {
        particles.push(createCursorParticle(e.clientX, e.clientY));
      }
    };
    window.addEventListener('mousemove', onMouseMove);

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.99;

        let alpha: number;

        if (p.type === 'ambient') {
          // Respawn at bottom when particle exits the top
          if (p.y < -10) {
            particles[i] = createAmbientParticle(canvas.width, canvas.height, true);
            continue;
          }
          // Fade in over the bottom 10% of screen, fade out over the top 10%
          const progress = 1 - p.y / canvas.height; // 0 at bottom, 1 at top
          const fadeIn  = Math.min(1, progress / 0.08);
          const fadeOut = Math.min(1, (1 - progress) / 0.08);
          alpha = Math.min(fadeIn, fadeOut) * 0.3;
        } else {
          // Cursor particles: life-based bell curve
          p.life++;
          if (p.life >= p.maxLife) {
            particles.splice(i, 1);
            continue;
          }
          alpha = Math.sin((p.life / p.maxLife) * Math.PI) * 0.5;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.isViolet
          ? `rgba(204, 151, 255, ${alpha})`
          : `rgba(255, 255, 255, ${alpha})`;
        ctx.fill();
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 1,
      }}
    />
  );
}
