import type { GameCategory, GameId, GameLobbyEntry } from './types.ts';
import { MAX_WIN_INR, MIN_STAKE_INR } from './math.ts';

export const NEW_3D_GAMES_REGISTRY: readonly GameLobbyEntry[] = [
  {
    id: 'orbital-surge',
    name: 'Orbital Surge',
    category: 'crash',
    tagline: 'Helical plasma rail probe crash',
    rtpLabel: '97.0% RTP',
    volatility: 'High',
    minStakeInr: MIN_STAKE_INR,
    maxPayoutInr: MAX_WIN_INR,
    maxMultiplierLabel: 'Up to 1,000×',
    accentHex: '#38bdf8',
    badgeText: '3D Crash'
  },
  {
    id: 'helios-pendulum',
    name: 'Helios Pendulum',
    category: 'crash',
    tagline: 'Gyroscopic dual-arc compound surge',
    rtpLabel: '97.0% RTP',
    volatility: 'High',
    minStakeInr: MIN_STAKE_INR,
    maxPayoutInr: MAX_WIN_INR,
    maxMultiplierLabel: 'Up to 500×',
    accentHex: '#818cf8',
    badgeText: '3D Gyro'
  },
  {
    id: 'magma-sluice',
    name: 'Magma Sluice',
    category: 'physics',
    tagline: '14-pin 3D sluice Plinko drop',
    rtpLabel: '97.0% RTP',
    volatility: 'Configurable',
    minStakeInr: MIN_STAKE_INR,
    maxPayoutInr: MAX_WIN_INR,
    maxMultiplierLabel: 'Up to 120×',
    accentHex: '#f43f5e',
    badgeText: '3D Physics'
  },
  {
    id: 'hyperion-pinball',
    name: 'Hyperion Pinball',
    category: 'physics',
    tagline: '3D bumper & vault spinner cabinet',
    rtpLabel: '97.0% RTP',
    volatility: 'High',
    minStakeInr: MIN_STAKE_INR,
    maxPayoutInr: MAX_WIN_INR,
    maxMultiplierLabel: 'Up to 250×',
    accentHex: '#eab308',
    badgeText: '3D Cabinet'
  },
  {
    id: 'chronos-vault',
    name: 'Chronos Vault',
    category: 'grid',
    tagline: '5×5 titanium bank-vault matrix',
    rtpLabel: '97.0% RTP',
    volatility: 'Configurable',
    minStakeInr: MIN_STAKE_INR,
    maxPayoutInr: MAX_WIN_INR,
    maxMultiplierLabel: 'Combinatorial',
    accentHex: '#10b981',
    badgeText: '3D Vault'
  },
  {
    id: 'tectonic-ridge',
    name: 'Tectonic Ridge',
    category: 'grid',
    tagline: '8-tier basalt fault-line ascent',
    rtpLabel: '97.0% RTP',
    volatility: 'Medium',
    minStakeInr: MIN_STAKE_INR,
    maxPayoutInr: MAX_WIN_INR,
    maxMultiplierLabel: 'Up to 24.8×',
    accentHex: '#38bdf8',
    badgeText: '3D Climb'
  },
  {
    id: 'prism-foundry',
    name: 'Prism Foundry',
    category: 'grid',
    tagline: '6-column optical laser refraction',
    rtpLabel: '97.0% RTP',
    volatility: 'High',
    minStakeInr: MIN_STAKE_INR,
    maxPayoutInr: MAX_WIN_INR,
    maxMultiplierLabel: 'Up to 500×',
    accentHex: '#818cf8',
    badgeText: '3D Laser'
  },
  {
    id: 'aether-astrolabe',
    name: 'Aether Astrolabe',
    category: 'dice-wheel',
    tagline: 'Armillary 0.00–99.99 azimuth dial',
    rtpLabel: '97.0% RTP',
    volatility: 'Configurable',
    minStakeInr: MIN_STAKE_INR,
    maxPayoutInr: MAX_WIN_INR,
    maxMultiplierLabel: 'Up to 97×',
    accentHex: '#38bdf8',
    badgeText: '3D Dial'
  },
  {
    id: 'cipher-roulette',
    name: 'Cipher Roulette',
    category: 'dice-wheel',
    tagline: '37-pocket European 3D sector rotor',
    rtpLabel: '97.3% RTP',
    volatility: 'Configurable',
    minStakeInr: MIN_STAKE_INR,
    maxPayoutInr: MAX_WIN_INR,
    maxMultiplierLabel: 'Up to 36×',
    accentHex: '#10b981',
    badgeText: '3D Rotor'
  },
  {
    id: 'titan-baccarat-3d',
    name: 'Titan Baccarat 3D',
    category: 'table-arcade',
    tagline: '8-deck glass-shoe Punto Banco',
    rtpLabel: '98.9% RTP',
    volatility: 'Low',
    minStakeInr: MIN_STAKE_INR,
    maxPayoutInr: MAX_WIN_INR,
    maxMultiplierLabel: 'Up to 9× Tie',
    accentHex: '#eab308',
    badgeText: '3D Table'
  }
];

export function filter3DGames(
  category: GameCategory | 'all' = 'all',
  query = ''
): GameLobbyEntry[] {
  const q = query.trim().toLowerCase();
  return NEW_3D_GAMES_REGISTRY.filter((g) => {
    if (category !== 'all' && g.category !== category) return false;
    if (!q) return true;
    return (
      g.name.toLowerCase().includes(q) ||
      g.tagline.toLowerCase().includes(q) ||
      g.badgeText.toLowerCase().includes(q)
    );
  });
}

export function get3DGameEntry(gameId: GameId): GameLobbyEntry | undefined {
  return NEW_3D_GAMES_REGISTRY.find((g) => g.id === gameId);
}
