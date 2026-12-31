import React, { useEffect, useRef, useState } from 'react';
import { SYMBOL_IDS, MULTIPLIER_VALUES } from '../../services/templeGemsEngine';
import { TempleGemSymbol } from './TempleGemsSymbols';

const FACES = 12;
const FACE_ANGLE = 360 / FACES; // 30 deg per face on cylindrical drum
// With 12 faces, each visible arc shows top (-30°), center (0°), and bottom (+30°) curving back!

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e) => setReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

/**
 * True CSS 3D Cylindrical Drum Reel (12-sided cylinder rotating on X-axis).
 * Guarantees that after physical overshoot/bounce deceleration completes,
 * the exact server-authoritative [top, mid, bot] symbols occupy faces -1, 0, +1.
 */
export function TempleGemsDrum3D({
  colIndex,
  symbols, // [top, mid, bot]
  spinning,
  bounced,
  winningRows, // Set of row indices 0,1,2 that matched
  isDeadSpin,
  previewRows, // Optional Set of row indices highlighted by 5-line legend
  faceHeight = 76
}) {
  const reduced = useReducedMotion();
  const drumRef = useRef(null);
  const angleRef = useRef(0);
  const rafRef = useRef(null);

  // Cylinder radius so faces meet seamlessly around 12-sided prism
  const radius = Math.round(faceHeight / (2 * Math.tan(Math.PI / FACES)));

  // Populate 12 drum faces; faces 11 (top -30°), 0 (center 0°), 1 (bottom +30°) hold exact outcome!
  const faces = Array.from({ length: FACES }, (_, i) => {
    if (i === 11) return { sym: symbols[0], rowIdx: 0 };
    if (i === 0) return { sym: symbols[1], rowIdx: 1 };
    if (i === 1) return { sym: symbols[2], rowIdx: 2 };
    return {
      sym: SYMBOL_IDS[(i * 3 + colIndex * 2) % SYMBOL_IDS.length],
      rowIdx: null
    };
  });

  useEffect(() => {
    const el = drumRef.current;
    if (!el) return;

    if (reduced) {
      el.style.transform = `translateZ(-${radius}px) rotateX(0deg)`;
      return;
    }

    if (spinning) {
      let lastTs = performance.now();
      const speedDegPerSec = 980 + colIndex * 110;
      const tick = (now) => {
        const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
        lastTs = now;
        angleRef.current = (angleRef.current - speedDegPerSec * dt) % 360;
        el.style.transform = `translateZ(-${radius}px) rotateX(${angleRef.current}deg)`;
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
      return () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
      };
    }

    // Settle back to 0° with smooth overshoot spring bounce (11° -> -4° -> 0°)
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const startTs = performance.now();
    const dur = 280;
    const settle = (now) => {
      const p = Math.min(1, (now - startTs) / dur);
      // Damped cosine overshoot
      const deg = bounced ? Math.cos(p * Math.PI * 1.5) * (1 - p) * 14 : 0;
      angleRef.current = deg;
      el.style.transform = `translateZ(-${radius}px) rotateX(${deg}deg)`;
      if (p < 1) {
        rafRef.current = requestAnimationFrame(settle);
      } else {
        angleRef.current = 0;
        el.style.transform = `translateZ(-${radius}px) rotateX(0deg)`;
      }
    };
    rafRef.current = requestAnimationFrame(settle);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [spinning, bounced, colIndex, radius, reduced]);

  // Height of 3 curved visible slots: center + top/bottom projected vertically
  const viewportHeight = faceHeight * 3 - 26;

  return (
    <div
      className={`relative rounded-2xl border overflow-hidden bg-[#06090e] transition-colors duration-200 ${
        spinning
          ? 'border-emerald-400/55 shadow-[0_0_16px_rgba(34,197,94,0.2)]'
          : bounced
          ? 'border-amber-400/85'
          : winningRows.size > 0
          ? 'border-[#22c55e]/80'
          : isDeadSpin
          ? 'border-amber-500/25'
          : 'border-slate-700/80'
      }`}
      style={{
        height: viewportHeight,
        perspective: '620px',
        perspectiveOrigin: '50% 50%'
      }}
    >
      {/* Top & bottom cylindrical depth shading + glass curvature */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#040609] via-[#040609]/65 to-transparent z-20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#040609] via-[#040609]/65 to-transparent z-20"
      />
      {/* Subtle vertical specular glass highlight along drum cylinder */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-[14%] w-[22%] bg-gradient-to-r from-transparent via-white/[0.06] to-transparent z-20"
      />

      {/* 3D Rotating Cylinder Strip */}
      <div className="relative w-full h-full flex items-center justify-center">
        <div
          ref={drumRef}
          className="relative w-full will-change-transform"
          style={{
            height: faceHeight,
            transformStyle: 'preserve-3d',
            transform: `translateZ(-${radius}px) rotateX(0deg)`
          }}
        >
          {faces.map((face, i) => {
            const rotX = -i * FACE_ANGLE; // face 11 -> +30° (top), face 0 -> 0° (center), face 1 -> -30° (bottom)
            const isWin = face.rowIdx !== null && winningRows.has(face.rowIdx);
            const isPreview = face.rowIdx !== null && previewRows?.has(face.rowIdx);
            const isDim = isDeadSpin && !spinning && face.rowIdx !== null && !isWin;
            const isCenterFace = face.rowIdx === 1;

            return (
              <div
                key={i}
                className={`absolute inset-0 flex items-center justify-center px-1 backface-hidden transition-colors duration-200 ${
                  isWin
                    ? 'bg-emerald-500/22 ring-inset ring-2 ring-[#22c55e] rounded-xl'
                    : isPreview
                    ? 'bg-amber-400/14 ring-inset ring-1 ring-amber-400/70 rounded-xl'
                    : isCenterFace
                    ? 'bg-[#101920]/95 border-y border-amber-500/25'
                    : 'bg-[#090f15]/95'
                }`}
                style={{
                  transform: `rotateX(${rotX}deg) translateZ(${radius}px)`,
                  backfaceVisibility: 'hidden',
                  height: faceHeight
                }}
              >
                <TempleGemSymbol
                  symbolId={face.sym}
                  isWinning={isWin && !spinning}
                  isWildHighlight={face.sym === 'WILD' && !spinning && !isDim}
                  isDimmed={isDim}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Separate 3D Metallic Cylindrical Multiplier Drum (Column 4 / Right Rail).
 * Engraved metallic plates (1x / 2x / 3x / 5x / 10x / 15x).
 * Displays electric glow ONLY when a winning line is active; dims to STANDBY on dead spins.
 */
export function MultiplierDrum3D({
  multReel, // [top, mid, bot]
  spinning,
  bounced,
  hasWin,
  isDeadSpin,
  faceHeight = 76
}) {
  const reduced = useReducedMotion();
  const drumRef = useRef(null);
  const angleRef = useRef(0);
  const rafRef = useRef(null);
  const radius = Math.round(faceHeight / (2 * Math.tan(Math.PI / FACES)));

  const faces = Array.from({ length: FACES }, (_, i) => {
    if (i === 11) return { val: multReel[0], rowIdx: 0 };
    if (i === 0) return { val: multReel[1], rowIdx: 1 };
    if (i === 1) return { val: multReel[2], rowIdx: 2 };
    return {
      val: MULTIPLIER_VALUES[(i + 1) % MULTIPLIER_VALUES.length],
      rowIdx: null
    };
  });

  useEffect(() => {
    const el = drumRef.current;
    if (!el) return;

    if (reduced) {
      el.style.transform = `translateZ(-${radius}px) rotateX(0deg)`;
      return;
    }

    if (spinning) {
      let lastTs = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
        lastTs = now;
        angleRef.current = (angleRef.current - 1220 * dt) % 360;
        el.style.transform = `translateZ(-${radius}px) rotateX(${angleRef.current}deg)`;
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
      return () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
      };
    }

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const startTs = performance.now();
    const dur = 310;
    const settle = (now) => {
      const p = Math.min(1, (now - startTs) / dur);
      const deg = bounced ? Math.cos(p * Math.PI * 1.5) * (1 - p) * 16 : 0;
      angleRef.current = deg;
      el.style.transform = `translateZ(-${radius}px) rotateX(${deg}deg)`;
      if (p < 1) {
        rafRef.current = requestAnimationFrame(settle);
      } else {
        angleRef.current = 0;
        el.style.transform = `translateZ(-${radius}px) rotateX(0deg)`;
      }
    };
    rafRef.current = requestAnimationFrame(settle);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [spinning, bounced, radius, reduced]);

  const viewportHeight = faceHeight * 3 - 26;

  return (
    <div
      className={`relative rounded-2xl border overflow-hidden transition-all duration-300 ${
        hasWin && !spinning
          ? 'border-[#22c55e] bg-[#0c1d13] shadow-[0_0_22px_rgba(34,197,94,0.38)]'
          : spinning
          ? 'border-amber-400/80 bg-[#141108] shadow-[0_0_16px_rgba(234,179,8,0.28)]'
          : isDeadSpin
          ? 'border-slate-700/70 bg-[#0a0d12]'
          : 'border-amber-500/60 bg-[#141006]'
      }`}
      style={{
        height: viewportHeight,
        perspective: '620px',
        perspectiveOrigin: '50% 50%'
      }}
    >
      {/* Curved top & bottom shading */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#040609] via-[#040609]/68 to-transparent z-20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#040609] via-[#040609]/68 to-transparent z-20"
      />
      {/* Metallic center bezel detent lines */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[72px] border-y-2 z-20 transition-colors ${
          hasWin && !spinning
            ? 'border-[#22c55e] bg-emerald-400/[0.06]'
            : isDeadSpin && !spinning
            ? 'border-slate-600/60 bg-transparent'
            : 'border-amber-400/75 bg-amber-400/[0.04]'
        }`}
      />

      <div className="relative w-full h-full flex items-center justify-center">
        <div
          ref={drumRef}
          className="relative w-full will-change-transform"
          style={{
            height: faceHeight,
            transformStyle: 'preserve-3d',
            transform: `translateZ(-${radius}px) rotateX(0deg)`
          }}
        >
          {faces.map((face, i) => {
            const rotX = -i * FACE_ANGLE;
            const isActive = face.rowIdx === 1;
            const isHigh = face.val >= 10;
            const standby = isDeadSpin && !spinning && isActive;

            return (
              <div
                key={i}
                className={`absolute inset-0 flex flex-col items-center justify-center rounded-xl transition-all ${
                  isActive
                    ? hasWin && !spinning
                      ? 'bg-gradient-to-b from-emerald-500/35 to-[#062112] text-emerald-200'
                      : standby
                      ? 'bg-[#12161d] text-slate-400'
                      : isHigh
                      ? 'bg-gradient-to-b from-amber-400/95 to-amber-600 text-[#191002]'
                      : 'bg-gradient-to-b from-[#2a2009] to-[#110e06] text-amber-300'
                    : 'bg-[#0b0f14] text-slate-500'
                }`}
                style={{
                  transform: `rotateX(${rotX}deg) translateZ(${radius}px)`,
                  backfaceVisibility: 'hidden',
                  height: faceHeight
                }}
              >
                <span
                  className={`font-black tabular-nums leading-none ${
                    isActive ? 'text-xl sm:text-2xl' : 'text-base'
                  }`}
                >
                  {face.val}×
                </span>
                {isActive && (
                  <span
                    className={`text-[8px] font-extrabold uppercase tracking-wider mt-0.5 ${
                      hasWin && !spinning
                        ? 'text-[#4ade80]'
                        : standby
                        ? 'text-slate-500'
                        : isHigh
                        ? 'text-[#2b1a02]'
                        : 'text-amber-300/80'
                    }`}
                  >
                    {hasWin && !spinning ? 'APPLIED' : standby ? 'STANDBY' : 'MULT'}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
