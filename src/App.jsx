import React, { useState } from 'react';
import { useAuth } from './context/AuthContext';
import { storage } from './services/storage';

// Components
import Navbar from './components/Navbar';
import BannerCarousel from './components/BannerCarousel';
import WalletCard from './components/WalletCard';
import GamesGrid from './components/GamesGrid';
import Leaderboard from './components/Leaderboard';
import BottomNav from './components/BottomNav';
import CustomerSupportModal from './components/CustomerSupportModal';
import CompulsoryDepositModal from './components/CompulsoryDepositModal';
import ProfileModal from './components/ProfileModal';
import ActivityView from './components/ActivityView';

// Pages
import AuthPage from './pages/AuthPage';
import DepositPage from './pages/DepositPage';
import WithdrawPage from './pages/WithdrawPage';
import AdminPage from './pages/AdminPage';
import PromoterPage from './pages/PromoterPage';
import WalletPage from './pages/WalletPage';
import AccountPage from './pages/AccountPage';

// Games
import MinesGame from './games/MinesGame';
import WinGoGame from './games/WinGoGame';
import AviatorGame from './games/AviatorGame';
import NeonTowerGame from './games/NeonTowerGame';
import QuantumDiceGame from './games/QuantumDiceGame';
import PlinkoGame from './games/PlinkoGame';
import { realtimeSync } from './services/realtimeSync';
import { ToastViewport } from './components/ui/DesignSystem';
import SectionErrorBoundary from './components/ui/SectionErrorBoundary';
import CommandPalette from './components/CommandPalette';
import OnboardingTour from './components/OnboardingTour';

export default function App() {
  const { user, showCompulsoryModal, setShowCompulsoryModal } = useAuth();

  // Initialize global real-time cross-device sync
  React.useEffect(() => {
    realtimeSync.init();
  }, []);

  // Navigation state initialized from deep-link query params (?view=...&game=...)
  const [currentView, setCurrentView] = useState(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const v = p.get('view');
      if (['home', 'auth', 'deposit', 'withdraw', 'wallet', 'admin', 'promoter', 'activity', 'account'].includes(v)) {
        return v;
      }
    } catch {}
    return 'home';
  });
  const [activeGame, setActiveGame] = useState(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const g = p.get('game');
      if (['mines', 'wingo', 'aviator', 'tower', 'dice', 'plinko'].includes(g)) {
        return g;
      }
    } catch {}
    return null;
  });

  // Modals
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  // Sync deep-link URL query parameters so exact views/games are shareable
  React.useEffect(() => {
    try {
      const url = new URL(window.location.href);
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
  React.useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Show first-time onboarding tour once for signed-in players
  React.useEffect(() => {
    if (!user) return;
    try {
      const seen = localStorage.getItem('crvper_onboarding_seen_v1');
      if (!seen) {
        const timer = setTimeout(() => {
          setTourOpen(true);
          localStorage.setItem('crvper_onboarding_seen_v1', '1');
        }, 700);
        return () => clearTimeout(timer);
      }
    } catch {}
  }, [user?.id]);

  // If user is not logged in and wants to play/transact, prompt AuthPage
  const requireAuth = (callback) => {
    if (!user) {
      setCurrentView('auth');
    } else {
      callback();
    }
  };

  // Handle banner clicks
  const handleBannerAction = (bannerId) => {
    if (bannerId === 1) {
      // Daily Bonus -> scroll or open Aviator
      requireAuth(() => setActiveGame('aviator'));
    } else if (bannerId === 2) {
      // How to deposit -> Deposit page
      requireAuth(() => setCurrentView('deposit'));
    } else if (bannerId === 3) {
      // Promoter -> Promoter portal
      setCurrentView('promoter');
    } else if (bannerId === 4) {
      // Support
      setSupportModalOpen(true);
    }
  };

  // Render the active view inside a persistent shell so Toasts & Modals work everywhere
  const renderView = () => {
    // ROUTE 1: ADMIN PORTAL
    if (currentView === 'admin') {
      return <AdminPage onExit={() => setCurrentView('home')} />;
    }

    // ROUTE 2: PROMOTER / AFFILIATE PORTAL (20% Commission)
    if (currentView === 'promoter') {
      return <PromoterPage onExit={() => setCurrentView('home')} />;
    }

    // FIRST-VISIT AUTH GATE: Unauthenticated visitors see Registration/Login first
    if (!user || currentView === 'auth') {
      return (
        <AuthPage
          onAdminClick={() => setCurrentView('admin')}
          onPromoterClick={() => setCurrentView('promoter')}
          onComplete={() => setCurrentView('home')}
        />
      );
    }

    // ROUTE 4: DEPOSIT PAGE
    if (currentView === 'deposit') {
      return (
        <DepositPage
          onBack={() => setCurrentView('home')}
        />
      );
    }

    // ROUTE 5: WITHDRAW PAGE
    if (currentView === 'withdraw') {
      return (
        <WithdrawPage
          onBack={() => setCurrentView('home')}
          onGoToDeposit={() => setCurrentView('deposit')}
          onTriggerCompulsoryModal={() => setShowCompulsoryModal(true)}
        />
      );
    }

    // ROUTE 6: FULL WALLET DASHBOARD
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

    // ROUTE 7: DEDICATED FULL ACCOUNT PAGE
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

    // ROUTE 8: ACTIVE GAMES
    if (activeGame === 'mines') {
      return <MinesGame onBack={() => setActiveGame(null)} />;
    }
    if (activeGame === 'wingo') {
      return <WinGoGame onBack={() => setActiveGame(null)} />;
    }
    if (activeGame === 'aviator') {
      return <AviatorGame onBack={() => setActiveGame(null)} />;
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

    // ROUTE 9: ACTIVITY TAB
    if (currentView === 'activity') {
      return (
        <div className="min-h-screen bg-[#060b14]">
        <Navbar
          onGoHome={() => { setActiveGame(null); setCurrentView('home'); }}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenSupport={() => setSupportModalOpen(true)}
          onOpenProfile={() => setProfileModalOpen(true)}
          onOpenPromoter={() => setCurrentView('promoter')}
          onOpenAdmin={() => setCurrentView('admin')}
          onGoToDeposit={() => setCurrentView('deposit')}
          onGoToWallet={() => setCurrentView('wallet')}
        />
        <SectionErrorBoundary name="Activity Ledger">
          <ActivityView />
        </SectionErrorBoundary>
          <BottomNav
            activeTab={currentView}
            onChangeTab={(tab) => {
              if (tab === 'deposit') { requireAuth(() => setCurrentView('deposit')); return; }
              if (tab === 'wallet') { requireAuth(() => setCurrentView('wallet')); return; }
              if (tab === 'account') { requireAuth(() => setCurrentView('account')); return; }
              setCurrentView(tab);
            }}
            onOpenSupport={() => setSupportModalOpen(true)}
          />
        </div>
      );
    }

    // ROUTE 10: MAIN HOME DASHBOARD
    return (
      <div className="min-h-screen bg-[#060b14] text-slate-100 flex flex-col selection:bg-blue-500/30 selection:text-white">
        {/* Top Navbar */}
        <Navbar
          onGoHome={() => { setActiveGame(null); setCurrentView('home'); }}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenSupport={() => setSupportModalOpen(true)}
          onOpenProfile={() => {
            if (!user) setCurrentView('auth');
            else setCurrentView('account');
          }}
          onOpenPromoter={() => setCurrentView('promoter')}
          onOpenAdmin={() => setCurrentView('admin')}
          onGoToDeposit={() => requireAuth(() => setCurrentView('deposit'))}
          onGoToWallet={() => requireAuth(() => setCurrentView('wallet'))}
        />

        {/* Main Content Area (Bulkhead-isolated sections) */}
        <main className="flex-1 pb-28">
          <SectionErrorBoundary name="Promotions Banner">
            <BannerCarousel onActionClick={handleBannerAction} />
          </SectionErrorBoundary>

          <SectionErrorBoundary name="Wallet Vault">
            <WalletCard
              onWalletClick={() => requireAuth(() => setCurrentView('wallet'))}
              onDepositClick={() => requireAuth(() => setCurrentView('deposit'))}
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
              onSelectGame={(gameId) => {
                requireAuth(() => setActiveGame(gameId));
              }}
            />
          </SectionErrorBoundary>

          <SectionErrorBoundary name="Live Leaderboard">
            <Leaderboard />
          </SectionErrorBoundary>

          {/* Footer Admin & Promoter Links */}
          <div className="max-w-5xl mx-auto px-4 mt-8 mb-4 flex flex-wrap items-center justify-center gap-4 sm:gap-6 text-xs text-slate-500">
            <button
              type="button"
              onClick={() => setCurrentView('admin')}
              className="hover:text-blue-400 transition rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
            >
              Admin Control Center
            </button>
            <span className="text-slate-700">•</span>
            <button
              type="button"
              onClick={() => setCurrentView('promoter')}
              className="hover:text-violet-400 transition rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60"
            >
              Promoter Hub (20% Commission)
            </button>
          </div>
        </main>

        {/* Mobile-First Bottom Nav */}
        <BottomNav
          activeTab={currentView}
          onChangeTab={(tab) => {
            if (tab === 'deposit') { requireAuth(() => setCurrentView('deposit')); return; }
            if (tab === 'wallet') { requireAuth(() => setCurrentView('wallet')); return; }
            if (tab === 'account') { requireAuth(() => setCurrentView('account')); return; }
            setCurrentView(tab);
          }}
          onOpenSupport={() => setSupportModalOpen(true)}
        />
      </div>
    );
  };

  return (
    <>
      <SectionErrorBoundary name="Active View">
        {renderView()}
      </SectionErrorBoundary>

      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        user={user}
        onNavigateView={(view) => {
          setActiveGame(null);
          if (['admin', 'promoter', 'home'].includes(view)) {
            setCurrentView(view);
          } else {
            requireAuth(() => setCurrentView(view));
          }
        }}
        onSelectGame={(gameId) => requireAuth(() => setActiveGame(gameId))}
        onOpenSupport={() => setSupportModalOpen(true)}
        onStartTour={() => setTourOpen(true)}
      />

      <OnboardingTour isOpen={tourOpen} onClose={() => setTourOpen(false)} />

      {/* Quick Profile Modal (used from Activity View) */}
      <ProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        onGoToAccount={() => setCurrentView('account')}
      />

      {/* Compulsory 100rs Deposit Modal */}
      <CompulsoryDepositModal
        isOpen={showCompulsoryModal}
        onClose={() => setShowCompulsoryModal(false)}
        onGoToDeposit={() => setCurrentView('deposit')}
      />

      {/* Customer Support Floating Chat Modal */}
      <CustomerSupportModal
        isOpen={supportModalOpen}
        onClose={() => setSupportModalOpen(false)}
      />

      {/* Global Toast Notifications */}
      <ToastViewport />
    </>
  );
}
