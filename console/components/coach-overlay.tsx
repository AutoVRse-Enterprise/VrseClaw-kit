'use client';

import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

/**
 * A single step in a guided coach tour.
 * `target` is a CSS selector for the element to spotlight (e.g. `[data-coach="mode-sop"]`),
 * or `null` for a centered intro card with no spotlight.
 * `typeDemo` (optional) animates sample text being typed — for future input-field steps.
 */
export interface CoachStep {
  target: string | null;
  title: string;
  body: string;
  typeDemo?: { text: string };
}

interface Rect { top: number; left: number; width: number; height: number; }

const PAD = 8;        // spotlight padding around the target
const BUBBLE_W = 340; // instruction bubble width
const GAP = 16;       // gap between target and bubble

/**
 * A dependency-free, live "spotlight" coach overlay. Dims the page, highlights the
 * real target element with an animated arrow + instruction bubble, and steps through
 * a list of {@link CoachStep}s. Portals to document.body so it floats above all layout.
 *
 * Controlled via `open` / `onClose`; manages its own step index (resets on open).
 * Extend a tour by adding steps — input-field steps can set `typeDemo` to show a
 * ghost-typed sample inside the bubble.
 */
export default function CoachOverlay({
  steps,
  open,
  onClose,
}: {
  steps: CoachStep[];
  open: boolean;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [typed, setTyped] = useState('');

  useEffect(() => setMounted(true), []);
  useEffect(() => { if (open) setI(0); }, [open]);

  const step: CoachStep | undefined = steps[i];

  // Measure the current target's viewport rect (re-run on scroll/resize).
  const measure = useCallback(() => {
    if (!open || !step || !step.target) { setRect(null); return; }
    const el = document.querySelector(step.target) as HTMLElement | null;
    if (!el) { setRect(null); return; }
    const r = el.getBoundingClientRect();
    setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [open, step]);

  // Scroll the target into view on step change, then keep the rect fresh.
  useEffect(() => {
    if (!open) return;
    if (step?.target) {
      const el = document.querySelector(step.target) as HTMLElement | null;
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    measure();
    const settle = setTimeout(measure, 80);
    const onWin = () => measure();
    window.addEventListener('resize', onWin);
    window.addEventListener('scroll', onWin, true);
    return () => {
      clearTimeout(settle);
      window.removeEventListener('resize', onWin);
      window.removeEventListener('scroll', onWin, true);
    };
  }, [open, step, measure]);

  // Keyboard: Esc closes, arrows navigate.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') setI((v) => Math.min(v + 1, steps.length - 1));
      else if (e.key === 'ArrowLeft') setI((v) => Math.max(v - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, steps.length]);

  // Ghost-typing demo (only when a step opts in).
  useEffect(() => {
    setTyped('');
    if (!open) return;
    const demo = steps[i]?.typeDemo;
    if (!demo) return;
    let n = 0;
    const id = setInterval(() => {
      n += 1;
      setTyped(demo.text.slice(0, n));
      if (n >= demo.text.length) clearInterval(id);
    }, 45);
    return () => clearInterval(id);
  }, [open, i, steps]);

  if (!mounted || !open || !step) return null;

  const first = i === 0;
  const last = i === steps.length - 1;

  // ── Position the bubble + arrow relative to the target ──
  let bubbleStyle: CSSProperties;
  let arrow: { style: CSSProperties; icon: string } | null = null;

  if (!rect) {
    bubbleStyle = { top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: BUBBLE_W };
  } else {
    const centerX = rect.left + rect.width / 2;
    const left = Math.max(GAP, Math.min(centerX - BUBBLE_W / 2, window.innerWidth - BUBBLE_W - GAP));
    const spaceBelow = window.innerHeight - (rect.top + rect.height);
    const placeBelow = spaceBelow > 240 || spaceBelow > rect.top;
    if (placeBelow) {
      bubbleStyle = { top: rect.top + rect.height + PAD + GAP + 14, left, width: BUBBLE_W };
      arrow = { style: { top: rect.top + rect.height + PAD - 2, left: centerX - 12 }, icon: 'arrow_upward' };
    } else {
      bubbleStyle = { bottom: window.innerHeight - rect.top + PAD + GAP + 14, left, width: BUBBLE_W };
      arrow = { style: { top: rect.top - PAD - 26, left: centerX - 12 }, icon: 'arrow_downward' };
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[300]" role="dialog" aria-modal="true" aria-label="Guided tour">
      {/* Click blocker — dims fully only when there is no spotlight target */}
      <div className={`absolute inset-0 ${rect ? '' : 'bg-[#050506]/75'}`} onClick={(e) => e.stopPropagation()} />

      {/* Spotlight cutout — the huge box-shadow forms the dim around the hole */}
      {rect && (
        <div
          className="absolute rounded-xl border-2 border-primary/70 transition-all duration-300 pointer-events-none"
          style={{
            top: rect.top - PAD,
            left: rect.left - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
            boxShadow: '0 0 0 9999px rgba(5,5,6,0.75)',
          }}
        />
      )}

      {/* Animated arrow pointing at the target */}
      {arrow && (
        <span
          className="material-symbols-outlined absolute text-primary text-[24px] animate-bounce pointer-events-none drop-shadow-[0_0_8px_rgba(204,151,255,0.6)]"
          style={arrow.style}
        >
          {arrow.icon}
        </span>
      )}

      {/* Instruction bubble */}
      <div
        className="absolute rounded-2xl border border-primary/30 bg-surface-container/95 backdrop-blur-xl shadow-[0_0_40px_rgba(156,72,234,0.25)] p-5"
        style={bubbleStyle}
      >
        <button
          onClick={onClose}
          className="absolute top-3 right-3 text-slate-500 hover:text-white transition-colors"
          aria-label="Close tour"
        >
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>

        <p className="font-label text-[10px] uppercase tracking-[0.3em] text-primary mb-1.5">
          Guide · {i + 1}/{steps.length}
        </p>
        <h3 className="font-headline font-bold text-base text-white mb-1.5 pr-6">{step.title}</h3>
        <p className="text-sm text-on-surface-variant leading-relaxed">{step.body}</p>

        {step.typeDemo && (
          <div className="mt-3 rounded-lg bg-surface-container-low border border-white/10 px-3 py-2">
            <p className="font-label text-[9px] uppercase tracking-widest text-slate-500 mb-1">Example</p>
            <p className="font-mono text-xs text-slate-300 break-all">
              {typed}<span className="animate-pulse text-primary">▍</span>
            </p>
          </div>
        )}

        {/* Controls */}
        <div className="flex items-center justify-between mt-4">
          <div className="flex items-center gap-1.5">
            {steps.map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all ${idx === i ? 'w-4 bg-primary' : 'w-1.5 bg-white/20'}`}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            {!first && (
              <button
                onClick={() => setI((v) => Math.max(v - 1, 0))}
                className="px-3 py-1.5 rounded-lg text-xs font-label text-slate-300 hover:text-white border border-white/10 hover:border-white/20 transition-colors"
              >
                Back
              </button>
            )}
            <button
              onClick={() => (last ? onClose() : setI((v) => Math.min(v + 1, steps.length - 1)))}
              className="px-4 py-1.5 rounded-lg text-xs font-bold font-label bg-primary/20 text-primary border border-primary/30 hover:bg-primary/30 transition-colors"
            >
              {last ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Per-cue "first-run glow" state for a coach hint trigger. Pass a unique `key` per
 * area (e.g. 'new-build', 'open-project', 'build-correction'). `glow` is true until
 * the user first opens THAT cue (tracked in localStorage); call `markSeen()` on press.
 * Each area glows independently until its own first press, then stays subtle.
 */
export function useCoachHint(key: string) {
  const storageKey = `vrse.coachHint.${key}`;
  const [glow, setGlow] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(storageKey) !== '1') setGlow(true);
    } catch { /* storage unavailable — stay subtle */ }
  }, [storageKey]);
  const markSeen = useCallback(() => {
    setGlow(false);
    try { localStorage.setItem(storageKey, '1'); } catch { /* ignore */ }
  }, [storageKey]);
  return { glow, markSeen };
}
