import React from 'react';
import { Home, LineChart, Gift, User, Plus } from 'lucide-react';
import { sounds } from '../services/audio';
import { useAuth } from '../context/AuthContext';

/**
 * Persistent customer bottom navigation bar aligned to the reference layout:
 * Home | Activity | [Center Elevated Action] | Promotion | Account
 * Fixed safely above env(safe-area-inset-bottom).
 * Returns null for promoter role/session or promoter routes (/promoter/*).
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
    { id: 'activity', label: 'Activity', icon: LineChart },
    { id: 'deposit', label: 'Deposit', isCenter: true },
    { id: 'promoter', label: 'Promotion', icon: Gift },
    { id: 'account', label: 'Account', icon: User }
  ];

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none select-none"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="bg-white/96 backdrop-blur-xl border-t border-[#F7DADA] shadow-[0_-6px_24px_-8px_rgba(239,68,68,0.14)] pointer-events-auto">
        <nav
          aria-label="Primary navigation"
          className="max-w-lg mx-auto px-2 h-[64px] flex items-center justify-between"
        >
          {tabs.map((tab) => {
            if (tab.isCenter) {
              const isDepActive = activeTab === 'deposit' || activeTab === 'wallet';
              return (
                <div key="center-deposit" className="relative -top-3.5 flex flex-col items-center justify-center w-[72px] shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      sounds.playDeposit();
                      onChangeTab('deposit');
                    }}
                    aria-label="Deposit Funds"
                    title="Instant Deposit"
                    className={`w-[50px] h-[50px] rounded-full bg-gradient-to-br from-[#FF6B70] via-[#FF5A5F] to-[#EF4444] hover:brightness-105 text-white flex items-center justify-center shadow-[0_8px_18px_-4px_rgba(239,68,68,0.55)] ring-[4px] ring-white transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-rose-300 ${
                      isDepActive ? 'scale-105' : ''
                    }`}
                  >
                    <Plus className="w-6 h-6 stroke-[2.75]" />
                  </button>
                  <span
                    className={`text-[11px] font-bold leading-none mt-1 tracking-tight ${
                      isDepActive ? 'text-[#EF4444]' : 'text-slate-600'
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
                aria-label={tab.label}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  sounds.playClick();
                  onChangeTab(tab.id);
                }}
                className={`relative flex-1 min-w-0 h-full flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50 ${
                  isActive ? 'text-[#EF4444]' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <div
                  className={`p-1 rounded-xl transition-colors ${
                    isActive ? 'bg-rose-50 text-[#EF4444]' : ''
                  }`}
                >
                  <Icon
                    className={`w-[20px] h-[20px] transition-transform duration-150 ${
                      isActive ? 'stroke-[2.4] scale-105' : 'stroke-[1.9]'
                    }`}
                  />
                </div>
                <span
                  className={`text-[11px] leading-none truncate max-w-full ${
                    isActive ? 'font-bold text-[#EF4444]' : 'font-medium text-slate-500'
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
