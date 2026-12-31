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
    id: 'roller-spin-777',
    name: '777 Roller Spin',
    category: 'physics',
    tagline: 'Triple-drum 3D laser slot cabinet',
    rtpLabel: '97.0% RTP',
    volatility: 'Configurable',
    minStakeInr: MIN_STAKE_INR,
    maxPayoutInr: MAX_WIN_INR,
    maxMultiplierLabel: 'Up to 500×',
    accentHex: '#eab308',
    badgeText: '3D Spin'
  },
  {
    id: 'hyperion-pillar',
    name: 'Hyperion Pillar',
    category: 'physics',
    tagline: '3D rotating pillar & bumper vault',
    rtpLabel: '97.0% RTP',
    volatility: 'High',
    minStakeInr: MIN_STAKE_INR,
    maxPayoutInr: MAX_WIN_INR,
    maxMultiplierLabel: 'Up to 250×',
    accentHex: '#38bdf8',
    badgeText: '3D Pillar'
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

export const GAME_RULES_MAP: Record<GameId, { summary: string; paytable: string[] }> = {
  'orbital-surge': {
    summary: 'Launch a plasma probe along the helical rail and cash out before signal rupture.',
    paytable: ['Curve: M(t) up to 1,000.00×', 'Instant Bust Edge: 3.00% (97.0% RTP)', 'Supports Auto Cashout & Dual Bet Slot']
  },
  'helios-pendulum': {
    summary: 'Twin counter-rotating gyro arcs build multiplier energy per half-swing until apex shatter.',
    paytable: ['Curve: M(t) up to 500.00×', 'Base RTP: 97.0%', 'Supports Auto Lock Target']
  },
  'roller-spin-777': {
    summary: 'Triple 3D cylindrical reel drums evaluate 1, 3, or 5 laser paylines on a 40-stop weighted virtual drum.',
    paytable: ['777 Triple: 500×', '3X Triple: 60× | GEM Triple: 25×', 'BELL Triple: 12× | BAR Triple: 6× | STAR Triple: 3×', 'Any Pair 777: 15× | Any Pair 3X: 5× | Matched Pairs: 1.07×–4× (97.0% Exact EV)']
  },
  'hyperion-pillar': {
    summary: 'Fire an orb past the central rotating 3D pillar and 4 energized bumper nodes up to 250×.',
    paytable: ['Hyperion Core Jackpot: 250×', 'Chamber Lock: 25× | Orbit: 10×', 'Spinner: 5× | Dual/Triple Arc: 2×–3× | Slingshot: 1.25× (97.0% Exact EV)']
  },
  'chronos-vault': {
    summary: 'Uncover safe titanium tumblers inside the 5×5 vault while avoiding hidden alarms (1–12).',
    paytable: ['Multiplier: 0.97 × C(25, k) / C(25 - alarms, k)', 'Bank accumulated payout after any safe tumbler']
  },
  'tectonic-ridge': {
    summary: 'Ascend 8 basalt fault-line tiers by choosing an intact slab on each elevation.',
    paytable: ['3-Slab Mode: 1.45× up to 24.85×', '4-Slab Mode: 1.29× up to 9.69×', 'Theoretical RTP: 97.0%']
  },
  'prism-foundry': {
    summary: 'Route an additive laser beam through 6 optical condenser columns without overloading.',
    paytable: ['Convergent (4 cols, 1 fault): 1.29× to 5.45×', 'Spectrum (3 cols, 1 fault): 1.45× to 11.05×', 'Overdrive (2 cols, 1 fault): 1.94× to 62.08×']
  },
  'aether-astrolabe': {
    summary: 'Spin the 0.00–99.99 armillary azimuth dial and win if the needle falls Under or Over target.',
    paytable: ['Multiplier: floor((97 / winChancePct) × 100) / 100', 'Targets: 2–97 (97.0% RTP)']
  },
  'cipher-roulette': {
    summary: 'European 37-pocket 3D rotor supporting Straight (36×), Dozens (3×), and Even-Money (2×) bets.',
    paytable: ['Straight Up: 36× total return', 'Dozens: 3× | Red/Black/Even/Odd/1–18/19–36: 2×', 'European Single-Zero House Edge: 2.70% (97.3% RTP)']
  },
  'titan-baccarat-3d': {
    summary: '8-deck glass-shoe Punto Banco with standard third-card draw rules and Tie push refunds.',
    paytable: ['Player Win: 2.00× (Tie Push 1.00×)', 'Banker Win: 1.95× (Tie Push 1.00×)', 'Tie Bet Win: 9.00× (~98.9% Banker RTP)']
  }
};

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

export function get3DGameEntry(id: GameId): GameLobbyEntry | undefined {
  return NEW_3D_GAMES_REGISTRY.find((g) => g.id === id);
}
