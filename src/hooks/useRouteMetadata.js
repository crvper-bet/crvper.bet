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
  'temple-gems': {
    title: 'Temple Gems 3X (3×3 Slot & Multiplier Reel) | Crvper.bet',
    description:
      'Spin Temple Gems 3X with a 3×3 gem grid, Golden Mask Wild, Column 4 Multiplier Reel up to 15×, Extra Bet boost, and 97.5% RTP.',
    path: '/?game=temple-gems'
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
