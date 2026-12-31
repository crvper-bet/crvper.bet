import React from 'react';
import type { GameId } from '../../lib/gameEngine/types.ts';

/**
 * Custom 16:10 isometric/3D slate-and-neon vector poster illustrations for each of the
 * 10 Crvper.bet 3D Originals so every lobby card matches the Top 6 poster height & visual richness.
 */
export default function OriginalsPosterArt({ gameId }: { gameId: GameId }) {
  return (
    <svg
      viewBox="0 0 360 225"
      width={720}
      height={450}
      aria-hidden="true"
      className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
    >
      <defs>
        <radialGradient id={`glow-${gameId}`} cx="55%" cy="42%" r="65%">
          <stop offset="0%" stopColor="#1e3a5f" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#0c121d" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#070b12" stopOpacity="1" />
        </radialGradient>
        <linearGradient id="emeraldGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
        <linearGradient id="amberGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#ca8a04" />
        </linearGradient>
      </defs>

      <rect width="360" height="225" fill={`url(#glow-${gameId})`} />

      {/* Subtle 3D perspective floor grid */}
      <g stroke="#38bdf8" strokeOpacity="0.14" strokeWidth="1">
        <line x1="20" y1="188" x2="340" y2="188" />
        <line x1="55" y1="166" x2="305" y2="166" />
        <line x1="90" y1="146" x2="270" y2="146" />
        <line x1="180" y1="138" x2="180" y2="225" />
        <line x1="135" y1="142" x2="60" y2="225" />
        <line x1="225" y1="142" x2="300" y2="225" />
      </g>

      {gameId === 'orbital-surge' && (
        <g>
          <path d="M90 175 C135 155, 225 140, 210 108 C195 76, 130 84, 155 54 C178 28, 255 32, 290 48" fill="none" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" opacity="0.85" />
          <ellipse cx="180" cy="116" rx="74" ry="22" fill="none" stroke="#818cf8" strokeWidth="2" strokeDasharray="6 5" opacity="0.6" />
          <circle cx="256" cy="42" r="14" fill="url(#skyGrad)" />
          <circle cx="256" cy="42" r="22" fill="none" stroke="#38bdf8" strokeOpacity="0.45" strokeWidth="2" />
          <text x="64" y="96" fill="#ecfdf5" fontSize="28" fontWeight="900" fontFamily="monospace">8.42×</text>
        </g>
      )}

      {gameId === 'helios-pendulum' && (
        <g>
          <circle cx="180" cy="112" r="66" fill="none" stroke="#818cf8" strokeWidth="3.5" opacity="0.65" />
          <ellipse cx="180" cy="112" rx="46" ry="70" transform="rotate(-24 180 112)" fill="none" stroke="#38bdf8" strokeWidth="2.5" opacity="0.7" />
          <line x1="180" y1="42" x2="236" y2="144" stroke="#e2e8f0" strokeWidth="2.5" />
          <line x1="180" y1="42" x2="124" y2="144" stroke="#38bdf8" strokeWidth="2.5" />
          <circle cx="180" cy="42" r="8" fill="#eab308" />
          <circle cx="236" cy="144" r="15" fill="url(#emeraldGrad)" />
          <circle cx="124" cy="144" r="15" fill="#818cf8" />
        </g>
      )}

      {gameId === 'roller-spin-777' && (
        <g>
          <rect x="64" y="54" width="232" height="114" rx="18" fill="#121b2a" stroke="#eab308" strokeWidth="2.5" />
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <rect x={80 + i * 70} y="68" width="58" height="86" rx="10" fill="#070b12" stroke="#38bdf8" strokeOpacity="0.5" strokeWidth="1.5" />
              <text x={109 + i * 70} y="120" textAnchor="middle" fill="#fde047" fontSize="24" fontWeight="900">777</text>
            </g>
          ))}
          <line x1="56" y1="111" x2="304" y2="111" stroke="#10b981" strokeWidth="3" strokeOpacity="0.85" />
        </g>
      )}

      {gameId === 'hyperion-pillar' && (
        <g>
          <rect x="166" y="48" width="28" height="122" rx="10" fill="#192538" stroke="#38bdf8" strokeWidth="2.5" />
          <circle cx="102" cy="88" r="16" fill="#192538" stroke="#10b981" strokeWidth="3" />
          <circle cx="258" cy="88" r="16" fill="#192538" stroke="#10b981" strokeWidth="3" />
          <circle cx="124" cy="142" r="14" fill="#192538" stroke="#eab308" strokeWidth="2.5" />
          <circle cx="236" cy="142" r="14" fill="#192538" stroke="#eab308" strokeWidth="2.5" />
          <circle cx="180" cy="70" r="9" fill="url(#skyGrad)" />
        </g>
      )}

      {gameId === 'chronos-vault' && (
        <g>
          <rect x="96" y="42" width="168" height="136" rx="18" fill="#121b2a" stroke="#10b981" strokeWidth="2.5" />
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((idx) => {
            const c = idx % 3;
            const r = Math.floor(idx / 3);
            const safe = idx === 0 || idx === 4 || idx === 8;
            return (
              <rect
                key={idx}
                x={116 + c * 46}
                y={56 + r * 38}
                width="36"
                height="28"
                rx="7"
                fill={safe ? '#10b981' : '#192538'}
                fillOpacity={safe ? 0.35 : 0.95}
                stroke={safe ? '#34d399' : '#334155'}
                strokeWidth="1.5"
              />
            );
          })}
        </g>
      )}

      {gameId === 'tectonic-ridge' && (
        <g>
          {[0, 1, 2, 3, 4].map((t) => {
            const y = 148 - t * 22;
            const w = 180 - t * 20;
            const x = 180 - w / 2;
            return (
              <rect
                key={t}
                x={x}
                y={y}
                width={w}
                height="16"
                rx="5"
                fill={t === 3 ? '#10b981' : '#192538'}
                fillOpacity={t === 3 ? 0.45 : 0.95}
                stroke={t === 3 ? '#34d399' : '#38bdf8'}
                strokeOpacity={0.65}
                strokeWidth="1.5"
              />
            );
          })}
        </g>
      )}

      {gameId === 'prism-foundry' && (
        <g>
          <polygon points="180,46 132,146 228,146" fill="#192538" fillOpacity="0.8" stroke="#818cf8" strokeWidth="2.5" />
          <line x1="56" y1="114" x2="152" y2="104" stroke="#38bdf8" strokeWidth="4" />
          <line x1="204" y1="96" x2="306" y2="74" stroke="#10b981" strokeWidth="3.5" />
          <line x1="208" y1="112" x2="306" y2="112" stroke="#818cf8" strokeWidth="3.5" />
          <line x1="212" y1="128" x2="306" y2="150" stroke="#eab308" strokeWidth="3.5" />
        </g>
      )}

      {gameId === 'aether-astrolabe' && (
        <g>
          <circle cx="180" cy="112" r="62" fill="none" stroke="#38bdf8" strokeWidth="3" opacity="0.7" />
          <circle cx="180" cy="112" r="44" fill="none" stroke="#818cf8" strokeWidth="2" strokeDasharray="8 6" />
          <circle cx="180" cy="112" r="24" fill="#121b2a" stroke="#eab308" strokeWidth="2.5" />
          <line x1="180" y1="112" x2="232" y2="72" stroke="#10b981" strokeWidth="4" strokeLinecap="round" />
          <circle cx="180" cy="112" r="7" fill="#10b981" />
        </g>
      )}

      {gameId === 'cipher-roulette' && (
        <g>
          <ellipse cx="180" cy="114" rx="84" ry="54" fill="#121b2a" stroke="#eab308" strokeWidth="3" />
          <ellipse cx="180" cy="114" rx="60" ry="38" fill="#070b12" stroke="#10b981" strokeWidth="3" strokeDasharray="14 6" />
          <ellipse cx="180" cy="114" rx="28" ry="18" fill="#192538" stroke="#38bdf8" strokeWidth="2" />
          <circle cx="228" cy="92" r="7" fill="#f8fafc" />
        </g>
      )}

      {gameId === 'titan-baccarat-3d' && (
        <g>
          <ellipse cx="180" cy="126" rx="112" ry="56" fill="#0f2922" stroke="#eab308" strokeWidth="2.5" />
          <rect x="96" y="64" width="44" height="62" rx="7" fill="#f8fafc" transform="rotate(-10 118 95)" />
          <rect x="132" y="68" width="44" height="62" rx="7" fill="#f1f5f9" transform="rotate(6 154 99)" />
          <text x="116" y="103" textAnchor="middle" fill="#0f172a" fontSize="18" fontWeight="900">A♠</text>
          <rect x="208" y="64" width="44" height="62" rx="7" fill="#f8fafc" transform="rotate(8 230 95)" />
          <text x="230" y="102" textAnchor="middle" fill="#e11d48" fontSize="18" fontWeight="900">9♥</text>
        </g>
      )}
    </svg>
  );
}
