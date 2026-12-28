import React from 'react';
import { Home, Activity, PlusCircle, Gift, User } from 'lucide-react';
import { sounds } from '../services/audio';
import { useAuth } from '../context/AuthContext';

/**
 * USER DASHBOARD ONLY — Symmetrical, mobile-first bottom navigation bar.
 * Strictly separated from the Promoter Dashboard: returns null whenever
 * the user holds a promoter role/session or visits any /promoter/* route.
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
    { id: 'home', label: 'Home', ariaLabel: 'Home', icon: Home, matches: ['home'] },
    { id: 'activity', label: 'Activity', ariaLabel: 'Activity', icon: Activity, matches: ['activity'] },
    { id: 'deposit', label: 'Deposit', ariaLabel: 'Deposit Funds', icon: PlusCircle, matches: ['deposit', 'wallet'] },
    { id: 'promoter', label: 'Promo', ariaLabel: 'Promotions', icon: Gift, matches: ['promoter'] },
    { id: 'account', label: 'Account', ariaLabel: 'Account', icon: User, matches: ['account'] }
  ];

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl border-t border-rose-100/90 shadow-[0_-4px_20px_-10px_rgba(15,23,42,0.1)] select-none"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <nav
        aria-label="User navigation"
        className="w-full max-w-lg mx-auto h-16 px-1 grid grid-cols-5 items-stretch"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.matches.includes(activeTab);

          return (
            <button
              key={tab.id}
              type="button"
              aria-label={tab.ariaLabel}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => {
                if (tab.id === 'deposit') sounds.playDeposit();
                else sounds.playClick();
                onChangeTab(tab.id);
              }}
              className="group min-w-0 h-full flex flex-col items-center justify-center gap-1 rounded-xl transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-400/60"
            >
              <span
                className={`w-10 h-7 rounded-full flex items-center justify-center transition-colors duration-200 ${
                  isActive
                    ? 'bg-rose-50 text-[#E11D48]'
                    : 'bg-transparent text-slate-500 group-hover:text-slate-800'
                }`}
              >
                <Icon
                  className={`w-5 h-5 shrink-0 transition-transform duration-150 ${
                    isActive ? 'stroke-[2.2]' : 'stroke-[1.75]'
                  }`}
                />
              </span>
              <span
                className={`text-[11px] leading-none tracking-[-0.01em] whitespace-nowrap truncate max-w-full transition-colors duration-150 ${
                  isActive
                    ? 'font-bold text-[#E11D48]'
                    : 'font-medium text-slate-500 group-hover:text-slate-800'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
