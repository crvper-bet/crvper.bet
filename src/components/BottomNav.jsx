import React from 'react';
import { Flame, LineChart, Wallet, User, Plus } from 'lucide-react';
import { sounds } from '../services/audio';

export default function BottomNav({ activeTab, onChangeTab }) {
  const tabs = [
    { id: 'home', label: 'Games', icon: Flame },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'deposit', label: 'Deposit', isCenter: true },
    { id: 'activity', label: 'Activity', icon: LineChart },
    { id: 'account', label: 'Account', icon: User },
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 px-2.5 sm:px-3 pt-1 pb-[max(0.65rem,env(safe-area-inset-bottom))] pointer-events-none select-none">
      <nav
        aria-label="Primary navigation"
        className="max-w-md mx-auto bg-[#121726]/95 backdrop-blur-2xl border border-white/10 rounded-2xl p-1.5 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.9)] flex items-center justify-between gap-0.5 overflow-x-auto no-scrollbar pointer-events-auto"
      >
        {tabs.map((tab) => {
          if (tab.isCenter) {
            const isDepositActive = activeTab === 'deposit';
            return (
              <div key="center-deposit" className="relative -top-2.5 flex flex-col items-center px-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    sounds.playDeposit();
                    onChangeTab('deposit');
                  }}
                  aria-label="Instant Deposit"
                  aria-current={isDepositActive ? 'page' : undefined}
                  className={`w-11 h-11 rounded-2xl bg-gradient-to-br from-[#7C3AED] to-[#06B6D4] hover:from-[#8B5CF6] hover:to-[#22D3EE] text-white flex items-center justify-center shadow-[0_10px_24px_-6px_rgba(124,58,237,0.65)] transition-all duration-150 active:scale-95 ring-4 ring-[#0B0E17] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4] ${
                    isDepositActive ? 'scale-105 ring-[#7C3AED]/40' : ''
                  }`}
                  title="Instant Deposit"
                >
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                </button>
                <span className={`text-[11px] font-semibold uppercase tracking-wider mt-0.5 ${isDepositActive ? 'text-white' : 'text-[#06B6D4]'}`}>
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
              className={`relative flex-1 min-w-[54px] flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4]/60 ${
                isActive
                  ? 'text-[#06B6D4] bg-[#7C3AED]/18 border border-[#7C3AED]/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent active:scale-95'
              }`}
            >
              <Icon className={`w-4 h-4 transition-transform duration-200 ${isActive ? 'scale-105 stroke-[2.25]' : 'stroke-[1.75]'}`} />
              <span className={`text-[11px] font-semibold tracking-tight mt-1 transition-colors ${isActive ? 'text-white' : 'text-slate-400'}`}>
                {tab.label}
              </span>
              {isActive && (
                <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-5 h-0.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#06B6D4] transition-all duration-200" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
