import { useEffect } from 'react';

const SITE_URL = 'https://www.crvper.org';
const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.png`;

const VIEW_METADATA = {
  home: {
    title: 'Crvper.bet - Online Betting App, Color Trading, WinGo & Aviator',
    description:
      'Crvper.bet is a fast mobile online betting app for color trading and colour prediction games. Play WinGo, Aviator, Neon Tower, Mines, and Plinko with instant UPI deposits and withdrawals.',
    path: '/'
  },
  auth: {
    title: 'Sign In or Create Account | Crvper.bet',
    description:
      'Create your Crvper.bet account to claim the ₹150 welcome bonus or sign in to access WinGo, Aviator, Mines, Plinko, and verified UPI banking.',
    path: '/?view=auth'
  },
  deposit: {
    title: 'Deposit Funds (UPI QR) | Crvper.bet',
    description:
      'Add funds securely via the official Crvper.bet UPI QR code or instant UPI intent with UTR proof verification.',
    path: '/?view=deposit'
  },
  withdraw: {
    title: 'Withdraw Funds | Crvper.bet',
    description:
      'Request verified direct UPI withdrawals from your Crvper.bet wallet with transparent 12-hour limits and wagering progress.',
    path: '/?view=withdraw'
  },
  wallet: {
    title: 'Wallet & Funds Vault | Crvper.bet',
    description:
      'View your Deposited, Bonus, Winnings, and Withdrawable INR balances plus your complete real-time transaction history on Crvper.bet.',
    path: '/?view=wallet'
  },
  activity: {
    title: 'Activity & Orders Ledger | Crvper.bet',
    description:
      'Track all deposits, withdrawals, bonuses, and game settlement records in one searchable ledger on Crvper.bet.',
    path: '/?view=activity'
  },
  account: {
    title: 'My Account, VIP & Security | Crvper.bet',
    description:
      'Manage your Crvper.bet player profile, VIP progress, password, active device sessions, and data privacy controls.',
    path: '/?view=account'
  },
  promoter: {
    title: 'Promoter & Partner Hub (20% Commission) | Crvper.bet',
    description:
      'Earn 20% recurring commission on referred deposits. Track live referrals, earnings, and payouts in the Crvper.bet Promoter Hub.',
    path: '/promoter'
  },
  admin: {
    title: 'Admin Control Center | Crvper.bet',
    description:
      'Secure staff operations dashboard for managing deposits, withdrawals, UPI settings, players, and audit logs on Crvper.bet.',
    path: '/?view=admin'
  }
};

const GAME_METADATA = {
  wingo: {
    title: 'Win Go Color Trading (30s / 1m / 3m / 5m) | Crvper.bet',
    description:
      'Play synchronized Win Go colour prediction rounds with live timers, Green/Violet/Red odds, 0–9 numbers, trend charts, and My Bets settlement history.',
    path: '/?game=wingo'
  },
  aviator: {
    title: 'Aviator Crash Multiplier | Crvper.bet',
    description:
      'Play live Aviator crash rounds with dual bet controls, auto cashout, and real-time flight multiplier curves on Crvper.bet.',
    path: '/?game=aviator'
  },
  mines: {
    title: 'Mines (4×4 Diamond Grid) | Crvper.bet',
    description:
      'Uncover emerald diamonds and avoid mines on the 4×4 grid with instant cashout multipliers on Crvper.bet.',
    path: '/?game=mines'
  },
  plinko: {
    title: 'Plinko (Up to 100× Drop) | Crvper.bet',
    description:
      'Drop 3D balls through Low, Medium, and High risk Plinko pegboards for multipliers up to 100× on Crvper.bet.',
    path: '/?game=plinko'
  },
  tower: {
    title: 'Neon Tower (9-Tier Risk Ladder) | Crvper.bet',
    description:
      'Climb the 9-tier Neon Tower ladder with escalating multipliers up to 500× and instant cashout on Crvper.bet.',
    path: '/?game=tower'
  },
  dice: {
    title: 'Quantum Dice (100-Point Odds) | Crvper.bet',
    description:
      'Roll Over or Under with customizable win chance, 3D tumble animation, and instant payouts on Crvper.bet.',
    path: '/?game=dice'
  },
  'orbital-surge': {
    title: 'Orbital Surge 3D Crash (Up to 1,000×) | Crvper.bet',
    description: 'Provably Fair 3D helical plasma rail crash game up to 1,000× multiplier on Crvper.bet.',
    path: '/?game=orbital-surge'
  },
  'helios-pendulum': {
    title: 'Helios Pendulum 3D Gyro Crash | Crvper.bet',
    description: 'Dual-arc gyroscopic 3D crash multiplier game with auto-lock and 97.0% RTP on Crvper.bet.',
    path: '/?game=helios-pendulum'
  },
  'roller-spin-777': {
    title: '777 Roller Spin 3D Slot (Up to 528×) | Crvper.bet',
    description: 'Triple-drum 3D laser slot cabinet evaluating 1, 3, or 5 paylines with exact 97.0% EV on Crvper.bet.',
    path: '/?game=roller-spin-777'
  },
  'hyperion-pillar': {
    title: 'Hyperion Pillar 3D Bumper Vault | Crvper.bet',
    description: 'Play the vertical 3D Hyperion Pillar vault cabinet with rotating core and bumper nodes up to 250×.',
    path: '/?game=hyperion-pillar'
  },
  'chronos-vault': {
    title: 'Chronos Vault 3D 5×5 Matrix | Crvper.bet',
    description: 'Uncover titanium vault tumblers in Chronos Vault 3D with combinatorial multipliers and instant cashout.',
    path: '/?game=chronos-vault'
  },
  'tectonic-ridge': {
    title: 'Tectonic Ridge 8-Tier 3D Ascent | Crvper.bet',
    description: 'Climb the 8-tier basalt fault-line ladder across 3-Slab and 4-Slab risk modes on Crvper.bet.',
    path: '/?game=tectonic-ridge'
  },
  'prism-foundry': {
    title: 'Prism Foundry 3D Laser Grid | Crvper.bet',
    description: 'Route optical laser beams through 6 condenser stages up to 500× multiplier on Crvper.bet.',
    path: '/?game=prism-foundry'
  },
  'aether-astrolabe': {
    title: 'Aether Astrolabe 3D Azimuth Dial | Crvper.bet',
    description: 'Spin the 3D armillary azimuth dial (0.00–99.99) with custom Over/Under win odds on Crvper.bet.',
    path: '/?game=aether-astrolabe'
  },
  'cipher-roulette': {
    title: 'Cipher Roulette 3D European Rotor | Crvper.bet',
    description: '37-pocket European 3D sector rotor supporting straight, dozen, and even-money bets on Crvper.bet.',
    path: '/?game=cipher-roulette'
  },
  'titan-baccarat-3d': {
    title: 'Titan Baccarat 3D Punto Banco | Crvper.bet',
    description: '8-deck glass-shoe 3D Punto Banco Baccarat with exact third-card rules on Crvper.bet.',
    path: '/?game=titan-baccarat-3d'
  }
};

function setMeta(attr, key, value) {
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', value);
}

function setCanonical(url) {
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

export function useRouteMetadata(currentView, activeGame) {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const meta = (activeGame && GAME_METADATA[activeGame]) || VIEW_METADATA[currentView] || VIEW_METADATA.home;
    const canonicalUrl = `${SITE_URL}${meta.path}`;

    document.title = meta.title;
    setMeta('name', 'description', meta.description);
    setMeta('property', 'og:title', meta.title);
    setMeta('property', 'og:description', meta.description);
    setMeta('property', 'og:url', canonicalUrl);
    setMeta('property', 'og:image', DEFAULT_OG_IMAGE);
    setMeta('name', 'twitter:title', meta.title);
    setMeta('name', 'twitter:description', meta.description);
    setMeta('name', 'twitter:image', DEFAULT_OG_IMAGE);
    setCanonical(canonicalUrl);
  }, [currentView, activeGame]);
}
