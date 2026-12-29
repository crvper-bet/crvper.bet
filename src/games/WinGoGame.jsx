import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ArrowLeft, Wallet, Plus, ArrowUpRight, Volume2, VolumeX, HelpCircle,
  X, ChevronLeft, ChevronRight, Shuffle, Sparkles, TrendingUp, History, Zap
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { storage } from '../services/storage';
import { sounds } from '../services/audio';
import { getLiveWinGoState, getWinGoHistory, getWinGoOutcomeForRound } from '../services/globalGameEngine';
import { AccessibleModal, showToast } from '../components/ui/DesignSystem';
import GameResultNotification, { useGameResultNotification } from '../components/game/GameResultNotification';

const NUMBERS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const PRESET_AMOUNTS = [1, 10, 100, 1000];
const MULTIPLIERS = [1, 5, 10, 20, 50, 100];
const MODES = [
  { id: 30, label: 'Win Go', sub: '30s' },
  { id: 60, label: 'Win Go', sub: '1Min' },
  { id: 180, label: 'Win Go', sub: '3Min' },
  { id: 300, label: 'Win Go', sub: '5Min' }
];
const PAGE_SIZE = 10;

function getBallGradient(n) {
  if (n === 0) return 'from-[#EF4444] via-[#EF4444] to-[#8B5CF6] border-rose-300 shadow-rose-300/60';
  if (n === 5) return 'from-[#16A34A] via-[#16A34A] to-[#8B5CF6] border-emerald-300 shadow-emerald-300/60';
  if (n % 2 === 0) return 'from-[#F87171] to-[#DC2626] border-rose-300 shadow-rose-300/60';
  return 'from-[#34D399] to-[#16A34A] border-emerald-300 shadow-emerald-300/60';
}

function getDotColor(h) {
  if (h.num === 0) return 'bg-gradient-to-br from-[#EF4444] to-[#8B5CF6]';
  if (h.num === 5) return 'bg-gradient-to-br from-[#16A34A] to-[#8B5CF6]';
  return h.color === 'RED' ? 'bg-[#EF4444]' : 'bg-[#16A34A]';
}

export default function WinGoGame({ onBack, onGoToDeposit, onGoToWithdraw }) {
  const { user, modifyBalance } = useAuth();

  const [durationSec, setDurationSec] = useState(60);
  const [isMuted, setIsMuted] = useState(() => sounds.isMuted());

  // Global Synchronized State for active duration mode
  const initial = getLiveWinGoState(undefined, durationSec);
  const [timeLeft, setTimeLeft] = useState(initial.secondsLeft);
  const [roundId, setRoundId] = useState(initial.roundId);
  const [isLocked, setIsLocked] = useState(initial.isLocked);
  const [history, setHistory] = useState(() => getWinGoHistory(40, undefined, durationSec));
  const [currentBets, setCurrentBets] = useState([]);

  // Inline quick multiplier bar
  const [selectedMultiplier, setSelectedMultiplier] = useState(1);

  // Bottom sheet modal state
  const [betModalOpen, setBetModalOpen] = useState(false);
  const [selectedBetType, setSelectedBetType] = useState(null); // 'number'|'color'|'size'
  const [selectedBetValue, setSelectedBetValue] = useState(null);
  const [wagerBase, setWagerBase] = useState(10);

  // Below-the-fold tabs & pagination
  const [historyTab, setHistoryTab] = useState('history'); // 'history' | 'chart' | 'strategy'
  const [historyPage, setHistoryPage] = useState(1);

  const { notificationProps: resultNotificationProps, notify: notifyRoundResult } = useGameResultNotification();
  const [showRulesModal, setShowRulesModal] = useState(false);

  const currentBetsRef = useRef(currentBets);
  currentBetsRef.current = currentBets;
  const lastCheckedRoundRef = useRef(initial.roundNumber);

  // Synchronized clock loop for active duration mode
  useEffect(() => {
    const startState = getLiveWinGoState(undefined, durationSec);
    lastCheckedRoundRef.current = startState.roundNumber;
    setTimeLeft(startState.secondsLeft);
    setRoundId(startState.roundId);
    setIsLocked(startState.isLocked);
    setHistory(getWinGoHistory(40, undefined, durationSec));
    setHistoryPage(1);

    const syncInterval = setInterval(() => {
      const live = getLiveWinGoState(undefined, durationSec);
      setTimeLeft(live.secondsLeft);
      setIsLocked(live.isLocked);
      setRoundId(live.roundId);

      if (live.roundNumber !== lastCheckedRoundRef.current) {
        const completedRound = lastCheckedRoundRef.current;
        lastCheckedRoundRef.current = live.roundNumber;

        const result = getWinGoOutcomeForRound(completedRound, durationSec);
        setHistory(getWinGoHistory(40, undefined, durationSec));

        const activeBets = currentBetsRef.current;
        let totalWin = 0;
        let totalStake = 0;
        const winningMults = new Set();

        activeBets.forEach((bet) => {
          totalStake += bet.amount;
          let mult = 0;
          if (bet.type === 'number' && bet.value === result.num) {
            mult = 9;
          } else if (bet.type === 'color' && bet.value === result.color) {
            mult = result.isViolet ? 1.5 : 2;
          } else if (bet.type === 'color' && bet.value === 'VIOLET' && result.isViolet) {
            mult = 4.5;
          } else if (bet.type === 'size' && bet.value === result.size) {
            mult = 2;
          }
          if (mult > 0) {
            winningMults.add(mult);
            totalWin += bet.amount * mult;
          }
        });

        const totalWinRounded = Number(totalWin.toFixed(2));
        const modeLabel = durationSec < 60 ? `${durationSec}s` : `${durationSec / 60}Min`;
        const periodSummary = `WinGo ${modeLabel} • ${result.roundId}`;
        const singleMultiplier =
          winningMults.size === 1 && activeBets.every((b) => {
            if (b.type === 'number') return b.value === result.num;
            if (b.type === 'color') return b.value === result.color || (b.value === 'VIOLET' && result.isViolet);
            if (b.type === 'size') return b.value === result.size;
            return false;
          })
            ? Array.from(winningMults)[0]
            : undefined;

        const outcomeTags = [
          { label: `No. ${result.num}`, tone: 'accent' },
          { label: result.isViolet ? `${result.color} + VIOLET` : result.color, tone: 'surface' },
          { label: result.size, tone: 'muted' }
        ];
        if (totalWinRounded > 0) {
          sounds.playWin();
          modifyBalance(totalWinRounded, `Win Go ${durationSec}s Won (${result.num} ${result.color})`);
          notifyRoundResult({
            variant: 'green',
            title: 'Congratulations',
            periodLabel: periodSummary,
            tags: outcomeTags,
            betAmount: totalStake,
            multiplier: singleMultiplier,
            payoutAmount: totalWinRounded
          });
        } else if (activeBets.length > 0) {
          sounds.playLoss();
          notifyRoundResult({
            variant: 'slate-blue',
            title: 'Sorry',
            summary: 'No match on this period.',
            periodLabel: periodSummary,
            tags: outcomeTags,
            betAmount: totalStake
          });
        }
        setCurrentBets([]);
      }
    }, 150);

    return () => clearInterval(syncInterval);
  }, [durationSec]);

  const handleOpenBetSheet = (type, value) => {
    if (isLocked) {
      showToast('Betting is locked for the final seconds of this round.', 'error');
      return;
    }
    sounds.playClick();
    setSelectedBetType(type);
    setSelectedBetValue(value);
    setWagerBase(10);
    setBetModalOpen(true);
  };

  const handleRandomPick = () => {
    if (isLocked) {
      showToast('Betting is locked for this round.', 'error');
      return;
    }
    const pick = NUMBERS[Math.floor(Math.random() * NUMBERS.length)];
    handleOpenBetSheet('number', pick);
  };

  const totalBetAmount = wagerBase * selectedMultiplier;

  const handleConfirmBet = () => {
    const freshUser = storage.getCurrentUser() || user;
    if (!freshUser || Number(freshUser.walletBalance || 0) < totalBetAmount) {
      showToast('Insufficient wallet balance!', 'error');
      return;
    }
    if (isLocked) {
      showToast('Betting has been locked for this round.', 'error');
      return;
    }

    sounds.playClick();
    modifyBalance(-totalBetAmount, `Win Go ${durationSec}s Bet on ${selectedBetValue}`);
    setCurrentBets((prev) => [
      ...prev,
      { type: selectedBetType, value: selectedBetValue, amount: totalBetAmount }
    ]);
    showToast(`Bet placed: ${selectedBetValue} (₹${totalBetAmount})`, 'success');
    setBetModalOpen(false);
  };

  const mins = String(Math.floor(timeLeft / 60)).padStart(2, '0');
  const secs = String(timeLeft % 60).padStart(2, '0');
  const timerChars = [mins[0], mins[1], ':', secs[0], secs[1]];

  const totalPages = Math.max(1, Math.ceil(history.length / PAGE_SIZE));
  const pagedHistory = useMemo(
    () => history.slice((historyPage - 1) * PAGE_SIZE, historyPage * PAGE_SIZE),
    [history, historyPage]
  );

  // Follow Strategy analytics (derived from live history)
  const strategyStats = useMemo(() => {
    const sample = history.slice(0, 20);
    const bigCount = sample.filter((h) => h.size === 'BIG').length;
    const redCount = sample.filter((h) => h.color === 'RED').length;
    const violetCount = sample.filter((h) => h.isViolet).length;
    const counts = Array(10).fill(0);
    sample.forEach((h) => { counts[h.num]++; });
    const hotNum = counts.indexOf(Math.max(...counts));
    const coldNum = counts.indexOf(Math.min(...counts));
    return {
      bigPct: sample.length ? Math.round((bigCount / sample.length) * 100) : 50,
      smallPct: sample.length ? 100 - Math.round((bigCount / sample.length) * 100) : 50,
      redPct: sample.length ? Math.round((redCount / sample.length) * 100) : 50,
      greenPct: sample.length ? 100 - Math.round((redCount / sample.length) * 100) : 50,
      violetCount,
      hotNum,
      coldNum
    };
  }, [history]);

  const balance = Number(user?.walletBalance || 0);

  return (
    <div className="min-h-[100dvh] bg-[#FFF5F5] text-slate-900 pb-8">
      {/* Top Coral Gradient Header + Compact Wallet Bar */}
      <div className="coral-header text-white pb-5 pt-2.5 px-3 rounded-b-[24px] shadow-[0_8px_24px_-10px_rgba(239,68,68,0.45)]">
        <div className="max-w-lg mx-auto space-y-2.5">
          {/* Nav row */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => { sounds.playClick(); onBack(); }}
              aria-label="Back to Home"
              title="Back"
              className="p-1.5 rounded-xl bg-white/18 hover:bg-white/28 border border-white/25 transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <span className="text-base font-extrabold tracking-tight flex items-center gap-1.5">
              <span>CRVPER</span>
              <span className="text-[11px] bg-white/20 px-2 py-0.5 rounded-full font-bold">Win Go</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !isMuted;
                  setIsMuted(next);
                  sounds.setMuted(next);
                }}
                aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                title={isMuted ? 'Unmute' : 'Mute'}
                className="p-1.5 rounded-xl bg-white/18 hover:bg-white/28 border border-white/25 transition"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => { sounds.playClick(); setShowRulesModal(true); }}
                aria-label="Game rules"
                title="How to play"
                className="p-1.5 rounded-xl bg-white/18 hover:bg-white/28 border border-white/25 transition"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Compact Wallet Card */}
          <div className="bg-white text-slate-900 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-md">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <Wallet className="w-3 h-3 text-[#EF4444]" />
                <span>Wallet balance</span>
              </div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums leading-tight">
                ₹{balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onGoToWithdraw && (
                <button
                  type="button"
                  onClick={() => { sounds.playWithdraw(); onGoToWithdraw(); }}
                  className="px-3.5 py-1.5 rounded-full bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-bold shadow-sm active:scale-95 transition flex items-center gap-1"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Withdraw</span>
                </button>
              )}
              {onGoToDeposit && (
                <button
                  type="button"
                  onClick={() => { sounds.playDeposit(); onGoToDeposit(); }}
                  className="px-3.5 py-1.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold shadow-sm active:scale-95 transition flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Deposit</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Container (tight first-screen betting stage) */}
      <div className="max-w-lg mx-auto px-3 -mt-2.5 space-y-2.5">
        {/* 30s / 1Min / 3Min / 5Min Mode Selector */}
        <div className="grid grid-cols-4 gap-1 bg-white border border-[#F7DADA] rounded-2xl p-1 shadow-sm">
          {MODES.map((m) => {
            const active = durationSec === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  sounds.playClick();
                  setDurationSec(m.id);
                }}
                className={`py-2 px-1 rounded-xl flex flex-col items-center justify-center transition ${
                  active
                    ? 'bg-gradient-to-b from-[#FF5A5F] to-[#EF4444] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-rose-50'
                }`}
              >
                <span className="text-[11px] font-bold leading-tight">{m.label}</span>
                <span className={`text-[11px] font-extrabold leading-tight tabular-nums ${active ? 'text-white' : 'text-slate-400'}`}>
                  {m.sub}
                </span>
              </button>
            );
          })}
        </div>

        {/* Period Ticket + Countdown Timer */}
        <div className="coral-header text-white rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-sm relative overflow-hidden">
          <div className="min-w-0 space-y-1">
            <button
              type="button"
              onClick={() => setShowRulesModal(true)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 border border-white/30 text-[10px] font-bold"
            >
              <HelpCircle className="w-3 h-3" />
              <span>How to play</span>
            </button>
            <div className="text-xs font-bold text-rose-50">Win Go {durationSec < 60 ? `${durationSec}s` : `${durationSec / 60}Min`}</div>
            <div className="flex items-center gap-1">
              {history.slice(0, 5).map((h, i) => (
                <span
                  key={i}
                  className={`w-5 h-5 rounded-full ${getDotColor(h)} border border-white/80 text-[10px] font-extrabold flex items-center justify-center text-white shadow-sm tabular-nums`}
                >
                  {h.num}
                </span>
              ))}
            </div>
          </div>

          <div className="text-right shrink-0">
            <span className="text-[10px] uppercase tracking-wider font-bold text-rose-100 block">
              Time remaining
            </span>
            <div className="flex items-center justify-end gap-1 mt-1 tabular-nums">
              {timerChars.map((ch, i) => (
                <span
                  key={i}
                  className={
                    ch === ':'
                      ? 'font-black text-base text-white px-0.5'
                      : 'w-6 h-7 rounded-md bg-white text-[#EF4444] font-extrabold text-base flex items-center justify-center shadow-sm'
                  }
                >
                  {ch}
                </span>
              ))}
            </div>
            <div className="text-[11px] font-bold tabular-nums text-white/95 mt-1">
              {roundId}
            </div>
          </div>
        </div>

        {/* Primary Compact Betting Card (Always fits on first viewport!) */}
        <div className="fintech-card rounded-2xl p-3 space-y-2.5 relative overflow-hidden">
          {/* Lock Overlay (last seconds of round) */}
          {isLocked && (
            <div className="absolute inset-0 z-20 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center gap-2 pointer-events-none">
              <span className="w-16 h-20 rounded-2xl bg-white text-[#EF4444] font-black text-5xl flex items-center justify-center shadow-xl tabular-nums">
                {secs[0]}
              </span>
              <span className="w-16 h-20 rounded-2xl bg-white text-[#EF4444] font-black text-5xl flex items-center justify-center shadow-xl tabular-nums">
                {secs[1]}
              </span>
            </div>
          )}

          {/* Green / Violet / Red */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={isLocked}
              onClick={() => handleOpenBetSheet('color', 'GREEN')}
              className="py-2.5 rounded-xl bg-gradient-to-b from-[#22C55E] to-[#16A34A] text-white font-bold text-xs sm:text-sm shadow-sm active:scale-95 transition disabled:opacity-60"
            >
              Green
            </button>
            <button
              type="button"
              disabled={isLocked}
              onClick={() => handleOpenBetSheet('color', 'VIOLET')}
              className="py-2.5 rounded-xl bg-gradient-to-b from-[#A855F7] to-[#7C3AED] text-white font-bold text-xs sm:text-sm shadow-sm active:scale-95 transition disabled:opacity-60"
            >
              Violet
            </button>
            <button
              type="button"
              disabled={isLocked}
              onClick={() => handleOpenBetSheet('color', 'RED')}
              className="py-2.5 rounded-xl bg-gradient-to-b from-[#F87171] to-[#EF4444] text-white font-bold text-xs sm:text-sm shadow-sm active:scale-95 transition disabled:opacity-60"
            >
              Red
            </button>
          </div>

          {/* 0–9 3D-Style Ball Chips */}
          <div className="bg-[#FFF6F6] border border-[#F7DADA] rounded-2xl p-2 grid grid-cols-5 gap-2 place-items-center">
            {NUMBERS.map((n) => (
              <button
                key={n}
                type="button"
                disabled={isLocked}
                aria-label={`Select number ${n}`}
                onClick={() => handleOpenBetSheet('number', n)}
                className={`relative w-12 h-12 rounded-full bg-gradient-to-br ${getBallGradient(n)} border-2 text-white font-black text-lg shadow-md flex items-center justify-center active:scale-90 hover:scale-105 transition disabled:opacity-60 tabular-nums`}
              >
                <span className="absolute top-1 left-2 w-3 h-1.5 rounded-full bg-white/45 rotate-[-20deg] pointer-events-none" />
                <span className="relative z-10 drop-shadow-sm">{n}</span>
              </button>
            ))}
          </div>

          {/* Random + X1–X100 Quick Multiplier Strip */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              disabled={isLocked}
              onClick={handleRandomPick}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-rose-300 text-[#EF4444] text-[11px] font-bold flex items-center gap-1 shrink-0 active:scale-95 transition"
            >
              <Shuffle className="w-3 h-3" />
              <span>Random</span>
            </button>
            {MULTIPLIERS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  sounds.playClick();
                  setSelectedMultiplier(m);
                }}
                className={`flex-1 min-w-[38px] py-1.5 rounded-lg text-[11px] font-bold tabular-nums transition ${
                  selectedMultiplier === m
                    ? 'bg-[#16A34A] text-white shadow-sm'
                    : 'bg-[#FFF1F2] text-slate-700 hover:bg-rose-100'
                }`}
              >
                X{m}
              </button>
            ))}
          </div>

          {/* Big / Small Split Bar */}
          <div className="grid grid-cols-2 rounded-full overflow-hidden shadow-sm">
            <button
              type="button"
              disabled={isLocked}
              onClick={() => handleOpenBetSheet('size', 'BIG')}
              className="py-2.5 bg-gradient-to-r from-[#F59E0B] to-[#F97316] text-white font-extrabold text-sm tracking-wide active:brightness-95 transition disabled:opacity-60"
            >
              Big
            </button>
            <button
              type="button"
              disabled={isLocked}
              onClick={() => handleOpenBetSheet('size', 'SMALL')}
              className="py-2.5 bg-gradient-to-r from-[#3B82F6] to-[#6366F1] text-white font-extrabold text-sm tracking-wide active:brightness-95 transition disabled:opacity-60"
            >
              Small
            </button>
          </div>
        </div>

        {/* Active Round Bets Pill */}
        {currentBets.length > 0 && (
          <div className="fintech-card rounded-xl px-3 py-2 flex items-center gap-1.5 flex-wrap text-[11px]">
            <span className="font-bold text-slate-500">Your bets:</span>
            {currentBets.map((b, idx) => (
              <span key={idx} className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[#EF4444] font-bold tabular-nums">
                {b.value}: ₹{b.amount}
              </span>
            ))}
          </div>
        )}

        {/* History / Chart / Follow Strategy Tabs (Gentle scroll below primary controls) */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'history', label: 'Game history', icon: History },
            { id: 'chart', label: 'Chart', icon: TrendingUp },
            { id: 'strategy', label: 'Follow Strategy', icon: Zap }
          ].map((t) => {
            const Icon = t.icon;
            const active = historyTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  sounds.playClick();
                  setHistoryTab(t.id);
                }}
                className={`py-2 px-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition ${
                  active
                    ? 'bg-gradient-to-r from-[#FF5A5F] to-[#EF4444] text-white border-transparent shadow-sm'
                    : 'bg-white text-slate-600 border-[#F7DADA] hover:text-[#EF4444]'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: Game History Table */}
        {historyTab === 'history' && (
          <div className="fintech-card rounded-2xl overflow-hidden">
            <div className="grid grid-cols-4 px-3 py-2 bg-gradient-to-r from-[#FF5A5F] to-[#EF4444] text-white text-[11px] font-bold text-center">
              <span className="text-left">Period</span>
              <span>Number</span>
              <span>Big Small</span>
              <span>Color</span>
            </div>
            <div className="divide-y divide-rose-100">
              {pagedHistory.map((h) => (
                <div key={h.roundId} className="grid grid-cols-4 items-center px-3 py-2 text-xs text-center">
                  <span className="text-left font-semibold text-slate-700 tabular-nums truncate">{h.roundId}</span>
                  <span className={`font-black text-base tabular-nums ${h.isViolet ? 'text-violet-600' : h.color === 'RED' ? 'text-[#EF4444]' : 'text-[#16A34A]'}`}>
                    {h.num}
                  </span>
                  <span className={`font-bold text-[11px] ${h.size === 'BIG' ? 'text-amber-600' : 'text-blue-600'}`}>
                    {h.size}
                  </span>
                  <div className="flex items-center justify-center gap-1">
                    <span className={`w-2.5 h-2.5 rounded-full ${h.color === 'RED' ? 'bg-[#EF4444]' : 'bg-[#16A34A]'}`} />
                    {h.isViolet && <span className="w-2.5 h-2.5 rounded-full bg-[#8B5CF6]" />}
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-center gap-4 py-2.5 bg-[#FFF8F8] border-t border-rose-100 text-xs font-bold">
              <button
                type="button"
                disabled={historyPage === 1}
                onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="w-7 h-7 rounded-lg bg-white border border-rose-200 flex items-center justify-center text-slate-700 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="tabular-nums text-slate-600">
                {historyPage}/{totalPages}
              </span>
              <button
                type="button"
                disabled={historyPage >= totalPages}
                onClick={() => setHistoryPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="w-7 h-7 rounded-lg bg-[#EF4444] text-white flex items-center justify-center disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: Trend Chart */}
        {historyTab === 'chart' && (
          <div className="fintech-card rounded-2xl overflow-hidden">
            <div className="grid grid-cols-12 px-2.5 py-2 bg-gradient-to-r from-[#FF5A5F] to-[#EF4444] text-white text-[11px] font-bold">
              <span className="col-span-4">Period</span>
              <span className="col-span-7 text-center">0 – 9 Trend</span>
              <span className="col-span-1 text-right">B/S</span>
            </div>
            <div className="divide-y divide-rose-100">
              {pagedHistory.map((h) => (
                <div key={h.roundId} className="grid grid-cols-12 items-center px-2.5 py-1.5 text-[11px]">
                  <span className="col-span-4 font-semibold text-slate-600 tabular-nums truncate">{h.roundId}</span>
                  <div className="col-span-7 grid grid-cols-10 gap-0.5 text-center">
                    {NUMBERS.map((n) => (
                      <span
                        key={n}
                        className={`w-4 h-4 mx-auto rounded-full flex items-center justify-center text-[9px] font-bold tabular-nums ${
                          h.num === n
                            ? `${getDotColor(h)} text-white shadow-sm`
                            : 'text-slate-300'
                        }`}
                      >
                        {n}
                      </span>
                    ))}
                  </div>
                  <span className={`col-span-1 text-right font-black ${h.size === 'BIG' ? 'text-amber-600' : 'text-blue-600'}`}>
                    {h.size[0]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: Follow Strategy */}
        {historyTab === 'strategy' && (
          <div className="fintech-card rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-slate-900">Last 20 Rounds Snapshot</h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-[#EF4444]">Live Stats</span>
            </div>

            <div className="space-y-2 text-[11px] font-bold">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-amber-600">BIG {strategyStats.bigPct}%</span>
                  <span className="text-blue-600">SMALL {strategyStats.smallPct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-blue-100 overflow-hidden flex">
                  <div className="bg-amber-500 h-full transition-all" style={{ width: `${strategyStats.bigPct}%` }} />
                  <div className="bg-blue-500 h-full transition-all" style={{ width: `${strategyStats.smallPct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#EF4444]">RED {strategyStats.redPct}%</span>
                  <span className="text-[#16A34A]">GREEN {strategyStats.greenPct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-emerald-100 overflow-hidden flex">
                  <div className="bg-[#EF4444] h-full transition-all" style={{ width: `${strategyStats.redPct}%` }} />
                  <div className="bg-[#16A34A] h-full transition-all" style={{ width: `${strategyStats.greenPct}%` }} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="fintech-subcard rounded-xl p-2">
                <span className="text-[10px] text-slate-500 font-bold block">Hot #</span>
                <span className="text-base font-black text-[#EF4444] tabular-nums">{strategyStats.hotNum}</span>
              </div>
              <div className="fintech-subcard rounded-xl p-2">
                <span className="text-[10px] text-slate-500 font-bold block">Cold #</span>
                <span className="text-base font-black text-blue-600 tabular-nums">{strategyStats.coldNum}</span>
              </div>
              <div className="fintech-subcard rounded-xl p-2">
                <span className="text-[10px] text-slate-500 font-bold block">Violets</span>
                <span className="text-base font-black text-violet-600 tabular-nums">{strategyStats.violetCount}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Sheet Betting Slip */}
      <AccessibleModal
        isOpen={betModalOpen}
        onClose={() => setBetModalOpen(false)}
        labelledBy="wingo-betsheet-title"
        align="bottom"
        backdropClassName="bg-black/50 backdrop-blur-xs"
        containerClassName="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl animate-slide-up"
      >
        <div
          className={`p-3.5 text-center text-white font-extrabold ${
            selectedBetValue === 'GREEN'
              ? 'bg-gradient-to-r from-[#22C55E] to-[#16A34A]'
              : selectedBetValue === 'VIOLET'
              ? 'bg-gradient-to-r from-[#A855F7] to-[#7C3AED]'
              : 'bg-gradient-to-r from-[#FF5A5F] to-[#EF4444]'
          }`}
        >
          <div id="wingo-betsheet-title" className="text-base">
            Win Go {durationSec < 60 ? `${durationSec}s` : `${durationSec / 60}Min`}
          </div>
          <div className="mt-1 inline-block px-4 py-0.5 rounded-lg bg-white text-slate-900 text-xs font-extrabold">
            Select {selectedBetValue}
          </div>
        </div>

        <div className="p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600">Balance</span>
            <div className="flex items-center gap-1.5">
              {PRESET_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => { sounds.playClick(); setWagerBase(amt); }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold tabular-nums transition ${
                    wagerBase === amt
                      ? 'bg-[#EF4444] text-white'
                      : 'bg-rose-50 text-slate-700'
                  }`}
                >
                  ₹{amt}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600">Quantity</span>
            <div className="flex items-center gap-1.5">
              {MULTIPLIERS.slice(0, 5).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => { sounds.playClick(); setSelectedMultiplier(m); }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums transition ${
                    selectedMultiplier === m
                      ? 'bg-[#16A34A] text-white'
                      : 'bg-rose-50 text-slate-700'
                  }`}
                >
                  X{m}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBetModalOpen(false)}
              className="col-span-1 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmBet}
              className="col-span-2 py-3 rounded-xl bg-gradient-to-r from-[#FF5A5F] to-[#EF4444] text-white font-extrabold text-sm shadow-coral active:scale-[0.98] transition tabular-nums"
            >
              Total amount ₹{totalBetAmount.toFixed(2)}
            </button>
          </div>
        </div>
      </AccessibleModal>

      {/* Rules Modal */}
      <AccessibleModal
        isOpen={showRulesModal}
        onClose={() => setShowRulesModal(false)}
        labelledBy="wingo-rules-title"
        backdropClassName="bg-black/55 backdrop-blur-sm"
        containerClassName="bg-white border border-rose-200 rounded-3xl p-5 max-w-md w-full shadow-2xl space-y-3 max-h-[85dvh] overflow-y-auto animate-modal-in text-slate-800"
      >
        <div className="flex items-center justify-between border-b border-rose-100 pb-2.5">
          <h3 id="wingo-rules-title" className="text-base font-extrabold text-slate-900">
            How to play Win Go
          </h3>
          <button
            type="button"
            onClick={() => setShowRulesModal(false)}
            aria-label="Close rules"
            className="p-1 rounded-lg text-slate-500 hover:bg-rose-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-2 text-xs leading-relaxed text-slate-600">
          <p>• Choose <strong>30s, 1Min, 3Min, or 5Min</strong> period cycles.</p>
          <p>• <strong>Green / Red:</strong> 2× payout (1.5× when 0 or 5 hits). <strong>Violet (0, 5):</strong> 4.5× payout.</p>
          <p>• <strong>Exact Number (0–9):</strong> 9× payout.</p>
          <p>• <strong>Big (5–9) / Small (0–4):</strong> 2× payout.</p>
          <p>• Outcomes are synchronized worldwide via deterministic epoch hashing.</p>
        </div>
        <button type="button" onClick={() => setShowRulesModal(false)} className="btn-primary w-full py-2.5 text-sm">
          Got it
        </button>
      </AccessibleModal>

      <GameResultNotification {...resultNotificationProps} />
    </div>
  );
}
