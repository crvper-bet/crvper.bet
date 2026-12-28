import React from 'react';
import { Home, Activity, Gift, User, Plus } from 'lucide-react';
import { sounds } from '../services/audio';
import { useAuth } from '../context/AuthContext';

/**
 * USER DASHBOARD ONLY — Persistent bottom navigation bar.
 * Strictly separated from the Promoter Dashboard: returns null whenever
 * the user holds a promoter role/session or visits any /promoter/* route.
 * Fixed safely above env(safe-area-inset-bottom) with solid frosted backing.
 */
export default function BottomNav({ activeTab, onChangeTab }) {
  const auth = useAuth();
  const isPromoterRole =
    Boolean(auth?.promoter) ||
    String(auth?.user?.role || '').trim().toLowerCase() === 'promoter';
  const isPromoterPath =
    typeof window !== 'undefined' &&
    /^\/promoter(?:\/|$)/i.test(String(window.location.pathname || ''));

  if (activeTab === 'promoter' || isPromoterRole || isPromoterPath) {
    return null;
  }

  const tabs = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'activity', label: 'Activity', icon: Activity },
    { id: 'deposit', label: 'Deposit', isCenter: true },
    { id: 'promoter', label: 'Promo', icon: Gift },
    { id: 'account', label: 'Account', icon: User }
  ];

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none select-none"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="bg-white/95 backdrop-blur-xl border-t border-[#F3D8D8] shadow-[0_-8px_28px_-10px_rgba(239,68,68,0.16)] pointer-events-auto">
        <nav
          aria-label="User navigation"
          className="max-w-lg mx-auto px-2 h-[66px] flex items-center justify-between"
        >
          {tabs.map((tab) => {
            if (tab.isCenter) {
              const isDepActive = activeTab === 'deposit' || activeTab === 'wallet';
              return (
                <div
                  key="center-deposit"
                  className="relative -top-3.5 flex flex-col items-center justify-center w-[74px] shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => {
                      sounds.playDeposit();
                      onChangeTab('deposit');
                    }}
                    aria-label="Deposit Funds"
                    aria-current={isDepActive ? 'page' : undefined}
                    title="Instant Deposit"
                    className={`w-[50px] h-[50px] rounded-full bg-gradient-to-br from-[#FF6B70] via-[#FF5A5F] to-[#E11D48] hover:brightness-105 text-white flex items-center justify-center shadow-[0_10px_22px_-6px_rgba(239,68,68,0.6)] ring-[4px] ring-white transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-rose-300 ${
                      isDepActive ? 'scale-105' : ''
                    }`}
                  >
                    <Plus className="w-[22px] h-[22px] stroke-[2.75]" />
                  </button>
                  <span
                    className={`text-[11px] leading-none mt-1.5 tracking-[-0.01em] whitespace-nowrap ${
                      isDepActive ? 'font-bold text-[#E11D48]' : 'font-semibold text-slate-700'
                    }`}
                  >
                    Deposit
                  </span>
                </div>
              );
            }

            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                aria-label={tab.id === 'promoter' ? 'Promotions' : tab.label}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  sounds.playClick();
                  onChangeTab(tab.id);
                }}
                className={`relative flex-1 min-w-0 min-h-[48px] h-full flex flex-col items-center justify-center gap-1 rounded-xl transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50 ${
                  isActive ? 'text-[#E11D48]' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <span
                  className={`w-11 h-7 rounded-full flex items-center justify-center transition-colors duration-200 ${
                    isActive ? 'bg-rose-50 text-[#E11D48]' : 'bg-transparent'
                  }`}
                >
                  <Icon
                    className={`w-[20px] h-[20px] transition-transform duration-150 ${
                      isActive ? 'stroke-[2.3] scale-105' : 'stroke-[1.85]'
                    }`}
                  />
                </span>
                <span
                  className={`text-[11px] leading-none tracking-[-0.01em] truncate max-w-full ${
                    isActive ? 'font-bold text-[#E11D48]' : 'font-medium text-slate-600'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
