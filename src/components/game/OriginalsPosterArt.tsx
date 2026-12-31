import React, { useState } from 'react';
import type { GameId } from '../../lib/gameEngine/types.ts';

const POSTER_ALT: Record<GameId, string> = {
  'orbital-surge': 'Titanium space probe ascending a glowing helical cyan plasma rail',
  'helios-pendulum': 'Counter-rotating brass and slate gyroscopic rings around a glowing core',
  'roller-spin-777': 'Three glossy 3D mechanical slot drums showing gold 777 symbols and laser payline',
  'hyperion-pillar': 'Vertical 3D arcade vault chamber with rotating cyan energy pillar and bumper domes',
  'chronos-vault': 'Armored titanium bank-vault 5x5 matrix revealing emerald diamonds',
  'tectonic-ridge': 'Stepped 3D basalt cliff risk-ladder with glowing emerald and sky-blue veins',
  'prism-foundry': 'Optical glass 3D prisms refracting additive sky-blue and emerald laser beams',
  'aether-astrolabe': 'Monumental 3D brass and titanium armillary sphere astrolabe dial',
  'cipher-roulette': 'European 3D dark-slate roulette wheel rotor with orbiting ivory ball',
  'titan-baccarat-3d': 'Dark emerald 3D baccarat felt table with glass shoe and suspended playing cards'
};

/**
 * Renders each 3D Original's high-contrast photorealistic 3D render plate from
 * `/assets/3d/<gameId>.jpg`, with a crisp dark-slate fallback if offline.
 */
export default function OriginalsPosterArt({ gameId }: { gameId: GameId }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        aria-hidden="true"
        className="w-full h-full bg-gradient-to-br from-[#121b2a] via-[#0c121d] to-[#070b12]"
      />
    );
  }

  return (
    <img
      src={`/assets/3d/${gameId}.jpg`}
      alt={POSTER_ALT[gameId] || gameId}
      width={720}
      height={450}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
    />
  );
}
