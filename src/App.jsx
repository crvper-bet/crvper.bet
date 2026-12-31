import React, { useState, useEffect, Suspense, lazy } from 'react';
import { useAuth } from './context/AuthContext';

// Persistent Shell & Chrome (always eagerly loaded for 0ms shell & BottomNav)
import AppShell from './components/AppShell';
import Navbar from './components/Navbar';
import BannerCarousel from './components/BannerCarousel';
import WalletCard from './components/WalletCard';
import GamesGrid from './components/GamesGrid';
import Leaderboard from './components/Leaderboard';
import CustomerSupportModal from './components/CustomerSupportModal';
import CompulsoryDepositModal from './components/CompulsoryDepositModal';
import ProfileModal from './components/ProfileModal';
import ActivityView from './components/ActivityView';

// Lazy-loaded Pages & Games (#07 JS Bundle Splitting — smaller initial mobile payload)
const AuthPage = lazy(() => import('./pages/AuthPage'));
const DepositPage = lazy(() => import('./pages/DepositPage'));
const WithdrawPage = lazy(() => import('./pages/WithdrawPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const PromoterPage = lazy(() => import('./pages/PromoterPage'));
const WalletPage = lazy(() => import('./pages/WalletPage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));

const MinesGame = lazy(() => import('./games/MinesGame'));
const WinGoGame = lazy(() => import('./games/WinGoGame'));
const AviatorGame = lazy(() => import('./games/AviatorGame'));
const NeonTowerGame = lazy(() => import('./games/NeonTowerGame'));
const QuantumDiceGame = lazy(() => import('./games/QuantumDiceGame'));
const PlinkoGame = lazy(() => import('./games/PlinkoGame'));

// 10 Brand-New 3D Provably Fair Games
const OrbitalSurgeGame = lazy(() => import('./games/suite3d/OrbitalSurgeGame.tsx'));
const HeliosPendulumGame = lazy(() => import('./games/suite3d/HeliosPendulumGame.tsx'));
const RollerSpin777Game = lazy(() => import('./games/suite3d/RollerSpin777Game.tsx'));
const HyperionPillarGame = lazy(() => import('./games/suite3d/HyperionPillarGame.tsx'));
const ChronosVaultGame = lazy(() => import('./games/suite3d/ChronosVaultGame.tsx'));
const TectonicRidgeGame = lazy(() => import('./games/suite3d/TectonicRidgeGame.tsx'));
const PrismFoundryGame = lazy(() => import('./games/suite3d/PrismFoundryGame.tsx'));
const AetherAstrolabeGame = lazy(() => import('./games/suite3d/AetherAstrolabeGame.tsx'));
const CipherRouletteGame = lazy(() => import('./games/suite3d/CipherRouletteGame.tsx'));
const TitanBaccaratGame = lazy(() => import('./games/suite3d/TitanBaccaratGame.tsx'));

const VALID_3D_SUITE_GAMES = new Set([
  'orbital-surge',
  'helios-pendulum',
  'roller-spin-777',
  'hyperion-pillar',
  'chronos-vault',
  'tectonic-ridge',
  'prism-foundry',
  'aether-astrolabe',
  'cipher-roulette',
  'titan-baccarat-3d'
]);

function RouteLoadingSkeleton() {
  return (
    <div className="max-w-lg sm:max-w-5xl mx-auto p-4 space-y-4 animate-fade-in" aria-busy="true" aria-label="Loading view">
      <div className="h-12 w-full rounded-2xl skeleton-shimmer" />
      <div className="h-44 w-full rounded-3xl skeleton-shimmer" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-24 rounded-2xl skeleton-shimmer" />
        <div className="h-24 rounded-2xl skeleton-shimmer" />
      </div>
    </div>
  );
}

import { realtimeSync } from './services/realtimeSync';
import { wingoBackgroundSettler } from './services/wingoBackgroundSettler';
import { formatCurrency } from './services/formatters';
import { ToastViewport, showToast } from './components/ui/DesignSystem';
import SectionErrorBoundary from './components/ui/SectionErrorBoundary';
import CommandPalette from './components/CommandPalette';
import OnboardingTour from './components/OnboardingTour';
import WelcomeBonusModal from './components/WelcomeBonusModal';
import { storage } from './services/storage';
import { useRouteMetadata } from './hooks/useRouteMetadata';

const PRIMARY_TABS = new Set(['home', 'activity', 'account', 'deposit', 'wallet', 'withdraw']);
const VALID_VIEWS = new Set(['home', 'auth', 'deposit', 'withdraw', 'wallet', 'admin', 'promoter', 'activity', 'account']);

function isPromoterPathname(pathname) {
  return /^\/promoter(?:\/|$)/i.test(String(pathname || ''));
}

function readInitialView() {
  try {
    if (isPromoterPathname(window.location.pathname)) {
      return 'promoter';
    }
    const p = new URLSearchParams(window.location.search);
    const v = p.get('view');
    if (VALID_VIEWS.has(v)) {
      return v;
    }
  } catch {}
  return 'home';
}

export default function App() {
  const { user, showCompulsoryModal, setShowCompulsoryModal } = useAuth();

  // Initialize global real-time cross-device sync & route-independent WinGo settler
  useEffect(() => {
    realtimeSync.init();
    wingoBackgroundSettler.start();
    return () => {
      wingoBackgroundSettler.stop();
    };
  }, []);

  // Reconcile pending WinGo bets immediately when user logs in or switches account
  useEffect(() => {
    if (user?.id) {
      wingoBackgroundSettler.tick('auth');
    }
  }, [user?.id]);

  // Track pathname so direct URL visits & browser back/forward on /promoter/* react without flicker
  const [pathname, setPathname] = useState(() => (typeof window !== 'undefined' ? window.location.pathname : '/'));

  // Navigation state initialized from pathname (/promoter/*) or deep-link query params (?view=...&game=...)
  const [currentView, setCurrentView] = useState(readInitialView);

  const [activeGame, setActiveGame] = useState(() => {
    try {
      if (isPromoterPathname(window.location.pathname)) {
        return null;
      }
      const p = new URLSearchParams(window.location.search);
      const g = p.get('game');
      if (['mines', 'wingo', 'aviator', 'tower', 'dice', 'plinko'].includes(g) || VALID_3D_SUITE_GAMES.has(g)) {
        return g;
      }
    } catch {}
    return null;
  });

  // Keep document title, meta description, canonical & Open Graph tags synced per route
  useRouteMetadata(currentView, activeGame);

  // Overlay Modals (rendered above persistent AppShell without unmounting BottomNav)
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [welcomeBonusOpen, setWelcomeBonusOpen] = useState(false);
  const [welcomeBonusAmount, setWelcomeBonusAmount] = useState(150);

  // Listen to browser back/forward navigation so /promoter/* stays synchronized
  useEffect(() => {
    const onPopState = () => {
      const nextPath = window.location.pathname || '/';
      setPathname(nextPath);
      if (isPromoterPathname(nextPath)) {
        setActiveGame(null);
        setCurrentView('promoter');
      } else {
        setCurrentView(readInitialView());
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Sync deep-link URL query parameters and normalize pathname when leaving /promoter/*
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (currentView !== 'promoter' && isPromoterPathname(url.pathname)) {
        url.pathname = '/';
        setPathname('/');
      }
      if (activeGame) {
        url.searchParams.set('game', activeGame);
        url.searchParams.delete('view');
      } else {
        url.searchParams.delete('game');
        if (currentView && currentView !== 'home') {
          url.searchParams.set('view', currentView);
        } else {
          url.searchParams.delete('view');
        }
      }
      window.history.replaceState({}, '', url.toString());
    } catch {}
  }, [currentView, activeGame]);

  // Global Command Palette shortcut (Ctrl+K / Cmd+K)
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Show subtle toast for background WinGo settlements when user is outside WinGo
  // (Inside WinGo, WinGoGame shows the full 3D GameResultNotification card)
  useEffect(() => {
    const onBgSettled = (e) => {
      if (activeGame === 'wingo') return;
      const bet = e?.detail?.bet;
      if (!bet || !user?.id || String(bet.userId) !== String(user.id)) return;
      if (bet.status === 'won' && Number(bet.payout) > 0) {
        showToast(
          `WinGo Won! +${formatCurrency(bet.payout)} (${bet.roundId})`,
          'success'
        );
      } else if (bet.status === 'lost') {
        showToast(
          `WinGo ${bet.roundId} settled: Lost (-${formatCurrency(bet.stakeAmount)})`,
          'info'
        );
      }
    };
    window.addEventListener('crvper_wingo_round_settled', onBgSettled);
    return () => window.removeEventListener('crvper_wingo_round_settled', onBgSettled);
  }, [activeGame, user?.id]);

  // Show Luxury 3D ₹150 Welcome Bonus popup ONLY once right after brand-new player registration
  // (Never shown for promoter accounts, refreshes, re-logins, or route changes)
  useEffect(() => {
    if (!user?.id) return;
    const role = String(user?.role || '').trim().toLowerCase();
    const isPromoterContext = role === 'promoter' || isPromoterPathname(pathname) || currentView === 'promoter';
    if (isPromoterContext) return;

    try {
      const justRegistered = sessionStorage.getItem('crvper_just_registered') === '1';
      if (!justRegistered) return;

      const alreadySeen = storage.isWelcomeBonusSeen(user.id) || Boolean(user.welcomeBonusSeen);
      sessionStorage.removeItem('crvper_just_registered');
      if (alreadySeen) return;

      const amt = Number(user.bonusBalance || user.walletBalance || 150);
      if (amt <= 0) return;

      setWelcomeBonusAmount(amt);
      const timer = setTimeout(() => {
        setWelcomeBonusOpen(true);
      }, 280);
      return () => clearTimeout(timer);
    } catch {}
  }, [user?.id, user?.role, pathname, currentView]);

  const handleConfirmWelcomeBonus = async () => {
    setWelcomeBonusOpen(false);
    if (user?.id) {
      await storage.markWelcomeBonusSeen(user.id);
      try {
        localStorage.setItem(`crvper_onboarding_seen_${user.id}`, '1');
        localStorage.setItem('crvper_onboarding_seen_v1', '1');
      } catch {}
    }
  };

  const requireAuth = (callback) => {
    if (!user) {
      setActiveGame(null);
      setCurrentView('auth');
    } else {
      callback();
    }
  };

  const navigateTab = (tab) => {
    setActiveGame(null);
    if (tab === 'promoter' || tab === 'home') {
      setCurrentView(tab);
      return;
    }
    if (tab === 'deposit' || tab === 'wallet' || tab === 'account' || tab === 'activity' || tab === 'withdraw') {
      requireAuth(() => setCurrentView(tab));
      return;
    }
    setCurrentView(tab);
  };

  const handleBannerAction = (bannerId) => {
    if (bannerId === 1) {
      requireAuth(() => setActiveGame('aviator'));
    } else if (bannerId === 2) {
      requireAuth(() => setCurrentView('deposit'));
    } else if (bannerId === 3) {
      setCurrentView('promoter');
    } else if (bannerId === 4) {
      setSupportModalOpen(true);
    }
  };

  // Determine shell mode: hide default customer BottomNav on Admin, full-screen games, auth gate,
  // promoter routes (/promoter/* or ?view=promoter), or when the active user account has role="promoter".
  // Do NOT hide User Dashboard BottomNav merely because a separate Promoter Hub session is also cached in localStorage.
  const isAdmin = currentView === 'admin';
  const isAviator = activeGame === 'aviator';
  const isFullScreenGame = Boolean(activeGame);
  const isPromoterRole = String(user?.role || '').trim().toLowerCase() === 'promoter';
  const isPromoterRoute = currentView === 'promoter' || isPromoterPathname(pathname);
  const isPromoterMode = isPromoterRoute || isPromoterRole;
  const isAuthGate = !isAdmin && !isPromoterRoute && (!user || currentView === 'auth');
  const showBottomNav =
    !isAdmin &&
    !isPromoterMode &&
    !isFullScreenGame &&
    !isAuthGate &&
    PRIMARY_TABS.has(currentView);
  const isDarkShell =
    isAdmin ||
    isAviator ||
    ['mines', 'plinko', 'dice', 'tower'].includes(activeGame) ||
    VALID_3D_SUITE_GAMES.has(activeGame) ||
    currentView === 'deposit';

  const renderContent = () => {
    // Admin Console (scoped dark theme)
    if (isAdmin) {
      return (
        <div className="theme-dark min-h-[100dvh] bg-[#060b14] text-slate-100">
          <AdminPage onExit={() => setCurrentView('home')} />
        </div>
      );
    }

    // Promotion / Affiliate Hub (default user BottomNav is strictly hidden here)
    if (currentView === 'promoter' && !activeGame) {
      return <PromoterPage onExit={() => setCurrentView('home')} />;
    }

    // First-visit Auth Gate
    if (isAuthGate) {
      return (
        <AuthPage
          onAdminClick={() => setCurrentView('admin')}
          onPromoterClick={() => setCurrentView('promoter')}
          onComplete={() => setCurrentView('home')}
        />
      );
    }

    // Active Games (full-screen dedicated shells — floating side widget hidden)
    if (activeGame === 'aviator') {
      return (
        <AviatorGame
          onBack={() => setActiveGame(null)}
          onGoToDeposit={() => { setActiveGame(null); setCurrentView('deposit'); }}
        />
      );
    }
    if (activeGame === 'wingo') {
      return (
        <WinGoGame
          onBack={() => setActiveGame(null)}
          onGoToDeposit={() => { setActiveGame(null); setCurrentView('deposit'); }}
          onGoToWithdraw={() => { setActiveGame(null); setCurrentView('withdraw'); }}
        />
      );
    }
    if (activeGame === 'mines') {
      return <MinesGame onBack={() => setActiveGame(null)} />;
    }
    if (activeGame === 'tower') {
      return <NeonTowerGame onBack={() => setActiveGame(null)} />;
    }
    if (activeGame === 'dice') {
      return <QuantumDiceGame onBack={() => setActiveGame(null)} />;
    }
    if (activeGame === 'plinko') {
      return <PlinkoGame onBack={() => setActiveGame(null)} />;
    }

    // 10 New 3D Provably Fair Games
    if (activeGame === 'orbital-surge') {
      return <OrbitalSurgeGame onBack={() => setActiveGame(null)} onGoToDeposit={() => { setActiveGame(null); setCurrentView('deposit'); }} />;
    }
    if (activeGame === 'helios-pendulum') {
      return <HeliosPendulumGame onBack={() => setActiveGame(null)} onGoToDeposit={() => { setActiveGame(null); setCurrentView('deposit'); }} />;
    }
    if (activeGame === 'roller-spin-777') {
      return <RollerSpin777Game onBack={() => setActiveGame(null)} onGoToDeposit={() => { setActiveGame(null); setCurrentView('deposit'); }} />;
    }
    if (activeGame === 'hyperion-pillar') {
      return <HyperionPillarGame onBack={() => setActiveGame(null)} onGoToDeposit={() => { setActiveGame(null); setCurrentView('deposit'); }} />;
    }
    if (activeGame === 'chronos-vault') {
      return <ChronosVaultGame onBack={() => setActiveGame(null)} onGoToDeposit={() => { setActiveGame(null); setCurrentView('deposit'); }} />;
    }
    if (activeGame === 'tectonic-ridge') {
      return <TectonicRidgeGame onBack={() => setActiveGame(null)} onGoToDeposit={() => { setActiveGame(null); setCurrentView('deposit'); }} />;
    }
    if (activeGame === 'prism-foundry') {
      return <PrismFoundryGame onBack={() => setActiveGame(null)} onGoToDeposit={() => { setActiveGame(null); setCurrentView('deposit'); }} />;
    }
    if (activeGame === 'aether-astrolabe') {
      return <AetherAstrolabeGame onBack={() => setActiveGame(null)} onGoToDeposit={() => { setActiveGame(null); setCurrentView('deposit'); }} />;
    }
    if (activeGame === 'cipher-roulette') {
      return <CipherRouletteGame onBack={() => setActiveGame(null)} onGoToDeposit={() => { setActiveGame(null); setCurrentView('deposit'); }} />;
    }
    if (activeGame === 'titan-baccarat-3d') {
      return <TitanBaccaratGame onBack={() => setActiveGame(null)} onGoToDeposit={() => { setActiveGame(null); setCurrentView('deposit'); }} />;
    }

    // Banking & Account Routes (inside persistent AppShell!)
    if (currentView === 'deposit') {
      return <DepositPage onBack={() => setCurrentView('home')} />;
    }
    if (currentView === 'withdraw') {
      return (
        <WithdrawPage
          onBack={() => setCurrentView('home')}
          onGoToDeposit={() => setCurrentView('deposit')}
          onTriggerCompulsoryModal={() => setShowCompulsoryModal(true)}
        />
      );
    }
    if (currentView === 'wallet') {
      return (
        <WalletPage
          onBack={() => setCurrentView('home')}
          onGoToDeposit={() => setCurrentView('deposit')}
          onGoToWithdraw={() => setCurrentView('withdraw')}
          onTriggerCompulsoryModal={() => setShowCompulsoryModal(true)}
        />
      );
    }
    if (currentView === 'account') {
      return (
        <AccountPage
          onBack={() => setCurrentView('home')}
          onGoToWallet={() => setCurrentView('wallet')}
          onGoToDeposit={() => setCurrentView('deposit')}
          onGoToWithdraw={() => setCurrentView('withdraw')}
          onGoToActivity={() => setCurrentView('activity')}
          onGoToPromoter={() => setCurrentView('promoter')}
          onOpenSupport={() => setSupportModalOpen(true)}
        />
      );
    }

    // Activity Route (inside persistent AppShell!)
    if (currentView === 'activity') {
      return (
        <>
          <Navbar
            onGoHome={() => { setActiveGame(null); setCurrentView('home'); }}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
            onOpenSupport={() => setSupportModalOpen(true)}
            onOpenProfile={() => setProfileModalOpen(true)}
            onGoToDeposit={() => setCurrentView('deposit')}
            onGoToWallet={() => setCurrentView('wallet')}
          />
          <SectionErrorBoundary name="Activity Ledger">
            <ActivityView />
          </SectionErrorBoundary>
        </>
      );
    }

    // Home Lobby Dashboard (default inside persistent AppShell!)
    return (
      <>
        <Navbar
          onGoHome={() => { setActiveGame(null); setCurrentView('home'); }}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenSupport={() => setSupportModalOpen(true)}
          onOpenProfile={() => navigateTab('account')}
          onGoToDeposit={() => navigateTab('deposit')}
          onGoToWallet={() => navigateTab('wallet')}
        />

        <main className="flex-1">
          <SectionErrorBoundary name="Promotions Banner">
            <BannerCarousel onActionClick={handleBannerAction} />
          </SectionErrorBoundary>

          <SectionErrorBoundary name="Wallet Vault">
            <WalletCard
              onWalletClick={() => navigateTab('wallet')}
              onDepositClick={() => navigateTab('deposit')}
              onWithdrawClick={() => requireAuth(() => {
                if (!user?.hasDeposited) {
                  setShowCompulsoryModal(true);
                } else {
                  setCurrentView('withdraw');
                }
              })}
            />
          </SectionErrorBoundary>

          <SectionErrorBoundary name="Games Lobby">
            <GamesGrid
              onSelectGame={(gameId) => requireAuth(() => setActiveGame(gameId))}
            />
          </SectionErrorBoundary>

          <SectionErrorBoundary name="Live Leaderboard">
            <Leaderboard />
          </SectionErrorBoundary>

          {/* Concise Editorial About Section (Natural SEO Copy) */}
          <section className="max-w-lg sm:max-w-5xl mx-auto px-3 sm:px-4 mt-5">
            <div className="obsidian-card rounded-2xl p-4 sm:p-5 text-left">
              <h1 className="text-sm sm:text-base font-extrabold text-white tracking-tight">
                Crvper.bet — Online Betting App, Color Trading &amp; UPI Gaming
              </h1>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed max-w-3xl">
                Crvper.bet (also searched as crvpr or creeper bet) brings fast colour prediction games like WinGo together with Aviator, Neon Tower, Mines, Plinko, and Quantum Dice in one mobile-first online betting app with verified UPI deposits and withdrawals.
              </p>
            </div>
          </section>

          {/* Subtle Portal Links */}
          <div className="max-w-lg sm:max-w-5xl mx-auto px-3 sm:px-4 mt-5 mb-4 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-400">
            <button
              type="button"
              onClick={() => setCurrentView('admin')}
              className="whitespace-nowrap hover:text-[#f0ca6c] font-medium transition rounded-lg px-1.5 py-1"
            >
              Admin Control Center
            </button>
            <span className="text-slate-700" aria-hidden="true">•</span>
            <button
              type="button"
              onClick={() => setCurrentView('promoter')}
              className="whitespace-nowrap hover:text-violet-400 font-medium transition rounded-lg px-1.5 py-1"
            >
              Promoter Hub (20% Commission)
            </button>
          </div>
        </main>
      </>
    );
  };

  return (
    <>
      {/* Single Persistent AppShell — BottomNav stays mounted across all primary routes & modals */}
      <AppShell
        activeTab={currentView}
        showBottomNav={showBottomNav}
        showFloatingWidget={showBottomNav}
        dark={isDarkShell}
        onChangeTab={navigateTab}
        onOpenSupport={() => setSupportModalOpen(true)}
      >
        <SectionErrorBoundary name="Active View">
          <Suspense fallback={<RouteLoadingSkeleton />}>
            {renderContent()}
          </Suspense>
        </SectionErrorBoundary>
      </AppShell>

      {/* Overlay Modals (NEVER unmount AppShell / BottomNav) */}
      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        user={user}
        onNavigateView={(view) => navigateTab(view)}
        onSelectGame={(gameId) => requireAuth(() => setActiveGame(gameId))}
        onOpenSupport={() => setSupportModalOpen(true)}
        onStartTour={() => setTourOpen(true)}
      />

      <WelcomeBonusModal
        open={welcomeBonusOpen}
        amount={welcomeBonusAmount}
        currency="₹"
        localeCaption="Credited to Wallet"
        onConfirm={handleConfirmWelcomeBonus}
      />

      <OnboardingTour isOpen={tourOpen} onClose={() => setTourOpen(false)} />

      <ProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        onGoToAccount={() => {
          setActiveGame(null);
          setCurrentView('account');
        }}
      />

      <CompulsoryDepositModal
        isOpen={showCompulsoryModal}
        onClose={() => setShowCompulsoryModal(false)}
        onGoToDeposit={() => {
          setActiveGame(null);
          setCurrentView('deposit');
        }}
      />

      <CustomerSupportModal
        isOpen={supportModalOpen}
        onClose={() => setSupportModalOpen(false)}
      />

      <ToastViewport />
    </>
  );
}
