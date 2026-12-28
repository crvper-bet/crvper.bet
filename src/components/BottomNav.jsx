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
    <div className="fixed bottom-0 left-0 right-0 z-40 px-3 pb-3 pt-1 pointer-events-none select-none">
      <nav aria-label="Primary navigation" className="max-w-md mx-auto bg-[#0a1120]/90 backdrop-blur-2xl border border-slate-700/40 rounded-2xl p-1.5 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.9)] flex items-center justify-between pointer-events-auto">
        {tabs.map((tab) => {
          if (tab.isCenter) {
            return (
              <div key="center-deposit" className="relative -top-3 flex flex-col items-center px-1">
                <button
                  type="button"
                  onClick={() => {
                    sounds.playDeposit();
                    onChangeTab('deposit');
                  }}
                  aria-label="Instant Deposit"
                  className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-500 to-violet-600 hover:from-blue-400 hover:to-violet-500 text-white flex items-center justify-center shadow-glow-blue transition-all duration-150 active:scale-95 ring-4 ring-[#060b14] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                  title="Instant Deposit"
                >
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                </button>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-300 mt-1">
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
              className={`relative flex-1 flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60 ${
                isActive
                  ? 'text-blue-400 bg-blue-500/10'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/30 active:scale-95'
              }`}
            >
              <Icon className={`w-4 h-4 transition-transform duration-200 ${isActive ? 'scale-105 stroke-[2.25]' : 'stroke-[1.75]'}`} />
              <span className={`text-[11px] font-semibold tracking-tight mt-1 transition-colors ${isActive ? 'text-white' : 'text-slate-400'}`}>
                {tab.label}
              </span>
              {isActive && (
                <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-5 h-0.5 rounded-full bg-gradient-to-r from-blue-400 to-violet-400 transition-all duration-200" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
