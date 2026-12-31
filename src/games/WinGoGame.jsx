import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ArrowLeft, Wallet, Plus, ArrowUpRight, Volume2, VolumeX, HelpCircle,
  X, ChevronLeft, ChevronRight, Shuffle, Sparkles, TrendingUp, History, Zap,
  Receipt, RefreshCw
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { storage } from '../services/storage';
import { sounds } from '../services/audio';
import { getLiveWinGoState, getWinGoHistory } from '../services/globalGameEngine';
import { wingoBackgroundSettler } from '../services/wingoBackgroundSettler';
import { getWinGoModeLabel } from '../services/wingoService';
import { formatCurrency, formatDateTime } from '../services/formatters';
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
  const { user } = useAuth();

  const [durationSec, setDurationSec] = useState(60);
  const [isMuted, setIsMuted] = useState(() => sounds.isMuted());

  // Global Synchronized State for active duration mode
  const initial = getLiveWinGoState(undefined, durationSec);
  const [timeLeft, setTimeLeft] = useState(initial.secondsLeft);
  const [roundId, setRoundId] = useState(initial.roundId);
  const [roundNumber, setRoundNumber] = useState(initial.roundNumber);
  const [isLocked, setIsLocked] = useState(initial.isLocked);
  const [history, setHistory] = useState(() => getWinGoHistory(40, undefined, durationSec));

  // Persistent WinGo bet history (survives navigation, mode switches & refresh)
  const [myBets, setMyBets] = useState(() => (user?.id ? storage.getWinGoBets(user.id) : []));
  const [myBetsPage, setMyBetsPage] = useState(1);
  const [myBetsModeFilter, setMyBetsModeFilter] = useState('all'); // 'all' | 'current'
  const [myBetsRefreshing, setMyBetsRefreshing] = useState(false);

  // Inline quick multiplier bar
  const [selectedMultiplier, setSelectedMultiplier] = useState(1);

  // Bottom sheet modal state
  const [betModalOpen, setBetModalOpen] = useState(false);
  const [selectedBetType, setSelectedBetType] = useState(null); // 'number'|'color'|'size'
  const [selectedBetValue, setSelectedBetValue] = useState(null);
  const [wagerBase, setWagerBase] = useState(10);
  const [isPlacingBet, setIsPlacingBet] = useState(false);

  // Below-the-fold tabs & pagination
  const [historyTab, setHistoryTab] = useState('history'); // 'history' | 'chart' | 'mybets' | 'strategy'
  const [historyPage, setHistoryPage] = useState(1);

  const { notificationProps: resultNotificationProps, notify: notifyRoundResult } = useGameResultNotification();
  const [showRulesModal, setShowRulesModal] = useState(false);

  const lastCheckedRoundRef = useRef(initial.roundNumber);
  const mountTimeRef = useRef(Date.now());
  const pendingNotifyBatchRef = useRef(new Map());
  const notifyTimerRef = useRef(null);
  const notifiedBetIdsRef = useRef(new Set());
  const activeDurationRef = useRef(durationSec);
  activeDurationRef.current = durationSec;

  const refreshMyBets = useCallback(async (showSpinner = false) => {
    if (!user?.id) {
      setMyBets([]);
      return;
    }
    if (showSpinner) setMyBetsRefreshing(true);
    setMyBets(storage.getWinGoBets(user.id));
    try {
      await wingoBackgroundSettler.tick('manual_refresh');
      const remote = await storage.getWinGoBetsAsync(user.id);
      if (Array.isArray(remote)) {
        setMyBets(remote);
      }
    } finally {
      if (showSpinner) setMyBetsRefreshing(false);
    }
  }, [user?.id]);

  // Keep My Bets synced with background settler & Supabase realtime
  useEffect(() => {
    refreshMyBets(false);
    const onBetsUpdated = () => {
      if (user?.id) setMyBets(storage.getWinGoBets(user.id));
    };
    const onFocus = () => {
      if (user?.id) refreshMyBets(false);
    };
    window.addEventListener('crvper_wingo_bets_updated', onBetsUpdated);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('crvper_wingo_bets_updated', onBetsUpdated);
      window.removeEventListener('focus', onFocus);
    };
  }, [user?.id, refreshMyBets]);

  // Display 3D GameResultNotification for newly settled bets of rounds settled while viewing WinGo
  // (Never replays stale popups for older historical bets settled before mount)
  useEffect(() => {
    const onSettled = (e) => {
      const detail = e?.detail;
      const bet = detail?.bet;
      const outcome = detail?.outcome;
      if (!bet || !user?.id || String(bet.userId) !== String(user.id)) return;
      if (notifiedBetIdsRef.current.has(bet.id)) return;

      const settledMs = bet.settledAt ? new Date(bet.settledAt).getTime() : Date.now();
      if (settledMs < mountTimeRef.current - 2500) return;

      notifiedBetIdsRef.current.add(bet.id);
      const batchKey = `${bet.durationSec}:${bet.roundId}`;
      const existing = pendingNotifyBatchRef.current.get(batchKey) || {
        durationSec: bet.durationSec,
        roundId: bet.roundId,
        outcome,
        bets: []
      };
      existing.bets.push(bet);
      if (outcome) existing.outcome = outcome;
      pendingNotifyBatchRef.current.set(batchKey, existing);

      if (notifyTimerRef.current) clearTimeout(notifyTimerRef.current);
      notifyTimerRef.current = setTimeout(() => {
        const entries = Array.from(pendingNotifyBatchRef.current.values());
        pendingNotifyBatchRef.current.clear();
        const latest = entries[entries.length - 1];
        if (!latest || !latest.bets.length) return;

        let totalStake = 0;
        let totalWin = 0;
        const winMults = new Set();
        latest.bets.forEach((b) => {
          totalStake += Number(b.stakeAmount || 0);
          totalWin += Number(b.payout || 0);
          if (b.status === 'won' && Number(b.settledMultiplier) > 0) {
            winMults.add(Number(b.settledMultiplier));
          }
        });
        totalStake = Number(totalStake.toFixed(2));
        totalWin = Number(totalWin.toFixed(2));

        const singleMultiplier =
          winMults.size === 1 && latest.bets.every((b) => b.status === 'won')
            ? Array.from(winMults)[0]
            : undefined;
        const res = latest.outcome || {
          num: latest.bets[0].resultNum,
          color: latest.bets[0].resultColor || 'RED',
          size: latest.bets[0].resultSize || 'SMALL',
          isViolet: Boolean(latest.bets[0].resultIsViolet)
        };
        const modeLabel = getWinGoModeLabel(latest.durationSec);
        const periodSummary = `WinGo ${modeLabel} • ${latest.roundId}`;
        const outcomeTags = [
          { label: `No. ${res.num}`, tone: 'accent' },
          { label: res.isViolet ? `${res.color} + VIOLET` : res.color, tone: 'surface' },
          { label: res.size, tone: 'muted' }
        ];

        if (totalWin > 0) {
          sounds.playWin();
          notifyRoundResult({
            variant: 'green',
            title: 'Congratulations',
            periodLabel: periodSummary,
            tags: outcomeTags,
            betAmount: totalStake,
            multiplier: singleMultiplier,
            payoutAmount: totalWin
          });
        } else {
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
      }, 90);
    };

    window.addEventListener('crvper_wingo_round_settled', onSettled);
    return () => {
      window.removeEventListener('crvper_wingo_round_settled', onSettled);
      if (notifyTimerRef.current) clearTimeout(notifyTimerRef.current);
    };
  }, [user?.id, notifyRoundResult]);

  // Synchronized clock loop for active duration mode (triggers global background settler on rollover)
  useEffect(() => {
    const startState = getLiveWinGoState(undefined, durationSec);
    lastCheckedRoundRef.current = startState.roundNumber;
    setTimeLeft(startState.secondsLeft);
    setRoundId(startState.roundId);
    setRoundNumber(startState.roundNumber);
    setIsLocked(startState.isLocked);
    setHistory(getWinGoHistory(40, undefined, durationSec));
    setHistoryPage(1);

    const syncInterval = setInterval(() => {
      const live = getLiveWinGoState(undefined, durationSec);
      setTimeLeft(live.secondsLeft);
      setIsLocked(live.isLocked);
      setRoundId(live.roundId);
      setRoundNumber(live.roundNumber);

      if (live.roundNumber !== lastCheckedRoundRef.current) {
        lastCheckedRoundRef.current = live.roundNumber;
        setHistory(getWinGoHistory(40, undefined, durationSec));
        // Delegate settlement exclusively to the single idempotent background settler
        wingoBackgroundSettler.tick('wingo_rollover');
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

  const handleConfirmBet = async () => {
    if (isPlacingBet) return;
    const freshUser = storage.getCurrentUser() || user;
    if (!freshUser || Number(freshUser.walletBalance || 0) < totalBetAmount) {
      showToast('Insufficient wallet balance!', 'error');
      return;
    }
    const liveNow = getLiveWinGoState(undefined, durationSec);
    if (liveNow.isLocked) {
      showToast('Betting has been locked for this round.', 'error');
      return;
    }

    setIsPlacingBet(true);
    try {
      sounds.playClick();
      const idemKey = `${freshUser.id}:${durationSec}:${liveNow.roundNumber}:${selectedBetType}:${selectedBetValue}:${totalBetAmount}:${Date.now()}`;
      await storage.placeWinGoBet({
        userId: freshUser.id,
        durationSec,
        roundNumber: liveNow.roundNumber,
        roundId: liveNow.roundId,
        betType: selectedBetType,
        betValue: selectedBetValue,
        baseAmount: wagerBase,
        quantity: selectedMultiplier,
        idempotencyKey: idemKey
      });
      setMyBets(storage.getWinGoBets(freshUser.id));
      showToast(`Bet placed: ${selectedBetValue} (₹${totalBetAmount})`, 'success');
      setBetModalOpen(false);
    } catch (err) {
      showToast(err?.message || 'Unable to place bet. Please try again.', 'error');
    } finally {
      setIsPlacingBet(false);
    }
  };

  // Persisted active bets for the current open round & mode
  const currentBets = useMemo(
    () =>
      myBets.filter(
        (b) =>
          b.status === 'pending' &&
          Number(b.durationSec) === Number(durationSec) &&
          Number(b.roundNumber) === Number(roundNumber)
      ),
    [myBets, durationSec, roundNumber]
  );

  const pendingTotalCount = useMemo(
    () => myBets.filter((b) => b.status === 'pending').length,
    [myBets]
  );

  const filteredMyBets = useMemo(
    () =>
      myBetsModeFilter === 'current'
        ? myBets.filter((b) => Number(b.durationSec) === Number(durationSec))
        : myBets,
    [myBets, myBetsModeFilter, durationSec]
  );

  const myBetsTotalPages = Math.max(1, Math.ceil(filteredMyBets.length / PAGE_SIZE));
  const pagedMyBets = useMemo(
    () => filteredMyBets.slice((myBetsPage - 1) * PAGE_SIZE, myBetsPage * PAGE_SIZE),
    [filteredMyBets, myBetsPage]
  );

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
    <div className="min-h-[100dvh] bg-[#070a0f] text-slate-100 pb-8">
      {/* Top Obsidian-Gold Header + Compact Wallet Bar */}
      <div className="obsidian-header text-white pb-5 pt-2.5 px-3 rounded-b-[24px] shadow-[0_8px_28px_-10px_rgba(0,0,0,0.85)]">
        <div className="max-w-lg mx-auto space-y-2.5">
          {/* Nav row */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => { sounds.playClick(); onBack(); }}
              aria-label="Back to Home"
              title="Back"
              className="p-1.5 rounded-xl bg-[#0e141f] hover:bg-[#161f2f] border border-white/10 text-slate-200 transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <span className="text-base font-extrabold tracking-tight flex items-center gap-1.5">
              <span>CRVPER</span>
              <span className="text-[11px] bg-[#f0ca6c]/15 text-[#f0ca6c] border border-[#f0ca6c]/30 px-2 py-0.5 rounded-full font-bold">Win Go</span>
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
                className="p-1.5 rounded-xl bg-[#0e141f] hover:bg-[#161f2f] border border-white/10 text-slate-200 transition"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => { sounds.playClick(); setShowRulesModal(true); }}
                aria-label="Game rules"
                title="How to play"
                className="p-1.5 rounded-xl bg-[#0e141f] hover:bg-[#161f2f] border border-white/10 text-slate-200 transition"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Compact Wallet Card */}
          <div className="obsidian-gold-rim text-white rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Wallet className="w-3 h-3 text-[#f0ca6c]" />
                <span>Wallet balance</span>
              </div>
              <div className="text-lg font-extrabold text-champagne tabular-nums leading-tight">
                ₹{balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onGoToWithdraw && (
                <button
                  type="button"
                  onClick={() => { sounds.playWithdraw(); onGoToWithdraw(); }}
                  className="px-3.5 py-1.5 rounded-full bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-xs font-bold active:scale-95 transition flex items-center gap-1"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Withdraw</span>
                </button>
              )}
              {onGoToDeposit && (
                <button
                  type="button"
                  onClick={() => { sounds.playDeposit(); onGoToDeposit(); }}
                  className="px-3.5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#04130c] text-xs font-extrabold shadow-sm active:scale-95 transition flex items-center gap-1"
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
        <div className="grid grid-cols-4 gap-1 obsidian-card rounded-2xl p-1">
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
                className={`py-2 px-1 rounded-xl flex flex-col items-center justify-center transition active:scale-[0.96] ${
                  active
                    ? 'bg-gradient-to-b from-[#f0ca6c] to-[#d4a546] text-[#0b0e14] shadow-sm'
                    : 'text-slate-400 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="text-[11px] font-bold leading-tight">{m.label}</span>
                <span className={`text-[11px] font-extrabold leading-tight tabular-nums ${active ? 'text-[#0b0e14]' : 'text-slate-500'}`}>
                  {m.sub}
                </span>
              </button>
            );
          })}
        </div>

        {/* Period Ticket + Countdown Timer */}
        <div className="obsidian-gold-rim text-white rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 relative overflow-hidden">
          <div className="min-w-0 space-y-1">
            <button
              type="button"
              onClick={() => setShowRulesModal(true)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f0ca6c]/15 border border-[#f0ca6c]/30 text-[#f0ca6c] text-[10px] font-bold"
            >
              <HelpCircle className="w-3 h-3" />
              <span>How to play</span>
            </button>
            <div className="text-xs font-bold text-slate-200">Win Go {durationSec < 60 ? `${durationSec}s` : `${durationSec / 60}Min`}</div>
            <div className="flex items-center gap-1">
              {history.slice(0, 5).map((h, i) => (
                <span
                  key={i}
                  className={`w-5 h-5 rounded-full ${getDotColor(h)} border border-white/60 text-[10px] font-extrabold flex items-center justify-center text-white shadow-sm tabular-nums`}
                >
                  {h.num}
                </span>
              ))}
            </div>
          </div>

          <div className="text-right shrink-0">
            <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400 block">
              Time remaining
            </span>
            <div className="flex items-center justify-end gap-1 mt-1 tabular-nums">
              {timerChars.map((ch, i) => (
                <span
                  key={`${i}-${ch}`}
                  className={
                    ch === ':'
                      ? 'font-black text-base text-[#f0ca6c] px-0.5'
                      : 'w-6 h-7 rounded-md bg-[#0b1019] border border-[#f0ca6c]/35 text-[#f0ca6c] font-extrabold text-base flex items-center justify-center shadow-sm animate-timer-flip'
                  }
                >
                  {ch}
                </span>
              ))}
            </div>
            <div className="text-[11px] font-bold tabular-nums text-slate-300 mt-1">
              {roundId}
            </div>
          </div>
        </div>

        {/* Primary Compact Betting Card (Always fits on first viewport!) */}
        <div className="obsidian-card rounded-2xl p-3 space-y-2.5 relative overflow-hidden">
          {/* Lock Overlay (last seconds of round) */}
          {isLocked && (
            <div className="absolute inset-0 z-20 bg-[#070a0f]/75 backdrop-blur-[2px] flex items-center justify-center gap-2 pointer-events-none">
              <span className="w-16 h-20 rounded-2xl bg-[#161f2f] border border-[#f0ca6c]/50 text-[#f0ca6c] font-black text-5xl flex items-center justify-center shadow-xl tabular-nums animate-timer-flip">
                {secs[0]}
              </span>
              <span className="w-16 h-20 rounded-2xl bg-[#161f2f] border border-[#f0ca6c]/50 text-[#f0ca6c] font-black text-5xl flex items-center justify-center shadow-xl tabular-nums animate-timer-flip">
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
          <div className="bg-[#0b1019] border border-white/10 rounded-2xl p-2 grid grid-cols-5 gap-2 place-items-center">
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
              className="px-2.5 py-1.5 rounded-lg bg-[#0b1019] border border-[#f0ca6c]/40 text-[#f0ca6c] text-[11px] font-bold flex items-center gap-1 shrink-0 active:scale-95 transition"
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
                className={`flex-1 min-w-[38px] py-1.5 rounded-lg text-[11px] font-bold tabular-nums transition active:scale-95 ${
                  selectedMultiplier === m
                    ? 'bg-emerald-500 text-[#04130c] shadow-sm font-extrabold'
                    : 'bg-[#161f2f] text-slate-300 hover:bg-white/10'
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

        {/* Active Round Bets Pill (persisted across route changes & refresh) */}
        {currentBets.length > 0 && (
          <div className="obsidian-card rounded-xl px-3 py-2 flex items-center gap-1.5 flex-wrap text-[11px]">
            <span className="font-bold text-slate-400">Active bets:</span>
            {currentBets.map((b) => (
              <span key={b.id} className="px-2 py-0.5 rounded-full bg-[#f0ca6c]/15 border border-[#f0ca6c]/35 text-[#f0ca6c] font-bold tabular-nums">
                {b.betValue}: ₹{Number(b.stakeAmount).toFixed(0)}
              </span>
            ))}
          </div>
        )}

        {/* History / Chart / My Bets / Strategy Tabs (Gentle scroll below primary controls) */}
        <div className="grid grid-cols-4 gap-1.5">
          {[
            { id: 'history', label: 'History', aria: 'Game history', icon: History },
            { id: 'chart', label: 'Chart', aria: 'Trend chart', icon: TrendingUp },
            { id: 'mybets', label: 'My Bets', aria: 'My Bets history', icon: Receipt, badge: pendingTotalCount },
            { id: 'strategy', label: 'Strategy', aria: 'Follow Strategy', icon: Zap }
          ].map((t) => {
            const Icon = t.icon;
            const active = historyTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-label={t.aria}
                onClick={() => {
                  sounds.playClick();
                  setHistoryTab(t.id);
                  if (t.id === 'mybets') refreshMyBets(false);
                }}
                className={`relative py-2 px-1 rounded-xl text-[11px] font-bold whitespace-nowrap flex items-center justify-center gap-1 border transition min-w-0 ${
                  active
                    ? 'bg-gradient-to-r from-[#f0ca6c] to-[#d4a546] text-[#0b0e14] border-transparent shadow-sm'
                    : 'bg-[#0e141f] text-slate-400 border-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span className="truncate">{t.label}</span>
                {t.badge > 0 && (
                  <span
                    className={`absolute -top-1.5 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-black flex items-center justify-center tabular-nums shadow-sm ${
                      active ? 'bg-[#0b0e14] text-[#f0ca6c] ring-2 ring-[#f0ca6c]' : 'bg-amber-500 text-[#0b0e14] ring-2 ring-[#0e141f]'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: Game History Table */}
        {historyTab === 'history' && (
          <div className="obsidian-card rounded-2xl overflow-hidden">
            <div className="grid grid-cols-4 px-3 py-2 bg-[#161f2f] border-b border-white/10 text-[#f0ca6c] text-[11px] font-bold text-center">
              <span className="text-left">Period</span>
              <span>Number</span>
              <span>Big Small</span>
              <span>Color</span>
            </div>
            <div className="divide-y divide-white/5">
              {pagedHistory.map((h) => (
                <div key={h.roundId} className="grid grid-cols-4 items-center px-3 py-2 text-xs text-center">
                  <span className="text-left font-semibold text-slate-300 tabular-nums truncate">{h.roundId}</span>
                  <span className={`font-black text-base tabular-nums ${h.isViolet ? 'text-violet-400' : h.color === 'RED' ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {h.num}
                  </span>
                  <span className={`font-bold text-[11px] ${h.size === 'BIG' ? 'text-amber-400' : 'text-sky-400'}`}>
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
            <div className="flex items-center justify-center gap-4 py-2.5 bg-[#0b1019] border-t border-white/10 text-xs font-bold">
              <button
                type="button"
                disabled={historyPage === 1}
                onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#161f2f] border border-white/10 flex items-center justify-center text-slate-200 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="tabular-nums text-slate-300">
                {historyPage}/{totalPages}
              </span>
              <button
                type="button"
                disabled={historyPage >= totalPages}
                onClick={() => setHistoryPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#f0ca6c] text-[#0b0e14] flex items-center justify-center disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: Trend Chart */}
        {historyTab === 'chart' && (
          <div className="obsidian-card rounded-2xl overflow-hidden">
            <div className="grid grid-cols-12 px-2.5 py-2 bg-[#161f2f] border-b border-white/10 text-[#f0ca6c] text-[11px] font-bold">
              <span className="col-span-4">Period</span>
              <span className="col-span-7 text-center">0 – 9 Trend</span>
              <span className="col-span-1 text-right">B/S</span>
            </div>
            <div className="divide-y divide-white/5">
              {pagedHistory.map((h) => (
                <div key={h.roundId} className="grid grid-cols-12 items-center px-2.5 py-1.5 text-[11px]">
                  <span className="col-span-4 font-semibold text-slate-300 tabular-nums truncate">{h.roundId}</span>
                  <div className="col-span-7 grid grid-cols-10 gap-0.5 text-center">
                    {NUMBERS.map((n) => (
                      <span
                        key={n}
                        className={`w-4 h-4 mx-auto rounded-full flex items-center justify-center text-[9px] font-bold tabular-nums ${
                          h.num === n
                            ? `${getDotColor(h)} text-white shadow-sm`
                            : 'text-slate-600'
                        }`}
                      >
                        {n}
                      </span>
                    ))}
                  </div>
                  <span className={`col-span-1 text-right font-black ${h.size === 'BIG' ? 'text-amber-400' : 'text-sky-400'}`}>
                    {h.size[0]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: My Bets (Personal Bet History — Pending, Won, Lost) */}
        {historyTab === 'mybets' && (
          <div className="obsidian-card rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-[#161f2f] border-b border-white/10 text-white">
              <div className="flex items-center gap-2 min-w-0">
                <Receipt className="w-3.5 h-3.5 shrink-0 text-[#f0ca6c]" />
                <span className="text-[11px] font-extrabold truncate">
                  My Bets ({filteredMyBets.length})
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setMyBetsModeFilter((prev) => (prev === 'all' ? 'current' : 'all'));
                    setMyBetsPage(1);
                  }}
                  className="px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-bold transition"
                >
                  {myBetsModeFilter === 'all' ? 'All Modes' : `WinGo ${getWinGoModeLabel(durationSec)}`}
                </button>
                <button
                  type="button"
                  onClick={() => { sounds.playClick(); refreshMyBets(true); }}
                  aria-label="Refresh My Bets"
                  title="Refresh"
                  className="p-1 rounded-lg bg-white/10 hover:bg-white/20 transition"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${myBetsRefreshing ? 'animate-spin text-[#f0ca6c]' : ''}`} />
                </button>
              </div>
            </div>

            {pagedMyBets.length === 0 ? (
              <div className="px-4 py-8 text-center space-y-2.5">
                <Receipt className="w-7 h-7 mx-auto text-slate-600" />
                <p className="text-xs font-bold text-white">No WinGo bets yet</p>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  Place a bet above—it will stay tracked here even if you leave this screen.
                </p>
                <button
                  type="button"
                  onClick={() => handleOpenBetSheet('color', 'GREEN')}
                  className="btn-success min-h-[44px] px-5 py-2 text-xs font-extrabold inline-flex items-center justify-center"
                >
                  Place First Bet
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {pagedMyBets.map((bet) => {
                  const isWon = bet.status === 'won';
                  const isLost = bet.status === 'lost';
                  const isPending = bet.status === 'pending';
                  const modeText = getWinGoModeLabel(bet.durationSec);
                  const multShown = isWon ? bet.settledMultiplier : bet.potentialMultiplier;

                  const selectionColor =
                    bet.betValue === 'GREEN'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                      : bet.betValue === 'VIOLET'
                      ? 'bg-violet-500/15 text-violet-300 border-violet-500/35'
                      : bet.betValue === 'RED'
                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                      : bet.betValue === 'BIG'
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                      : bet.betValue === 'SMALL'
                      ? 'bg-blue-500/15 text-blue-300 border-blue-500/35'
                      : 'bg-white/10 text-slate-200 border-white/15';

                  return (
                    <div key={bet.id} className="px-3 py-2.5 flex items-start justify-between gap-2.5 text-left">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-extrabold text-white tabular-nums">
                            {bet.roundId}
                          </span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#f0ca6c]/15 text-[#f0ca6c] border border-[#f0ca6c]/30">
                            WinGo {modeText}
                          </span>
                          <span
                            className={`text-[9px] font-extrabold uppercase tracking-wide px-1.5 py-0.5 rounded-full ${
                              isWon
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : isLost
                                ? 'bg-slate-700 text-slate-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {isWon ? 'Won' : isLost ? 'Lost' : 'Pending'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                          <span className={`px-1.5 py-0.5 rounded-md border font-bold text-[10px] ${selectionColor}`}>
                            {bet.betType === 'number' ? `No. ${bet.betValue}` : bet.betValue}
                          </span>
                          <span className="font-semibold text-slate-300 tabular-nums">
                            Bet {formatCurrency(bet.stakeAmount)}
                          </span>
                          <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                            • {multShown}x
                          </span>
                        </div>

                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {isPending
                            ? `Placed ${formatDateTime(bet.placedAt)}`
                            : `Result: No. ${bet.resultNum} • ${bet.resultIsViolet ? `${bet.resultColor}+VIOLET` : bet.resultColor} • ${bet.resultSize}`}
                        </div>
                      </div>

                      <div className="text-right shrink-0 space-y-0.5">
                        {isWon ? (
                          <>
                            <div className="text-sm font-black text-emerald-400 tabular-nums">
                              +{formatCurrency(bet.payout)}
                            </div>
                            <div className="text-[10px] font-semibold text-emerald-300">
                              Credited
                            </div>
                          </>
                        ) : isLost ? (
                          <>
                            <div className="text-sm font-extrabold text-slate-400 tabular-nums">
                              -{formatCurrency(bet.stakeAmount)}
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500 tabular-nums">
                              Payout ₹0.00
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="text-xs font-extrabold text-amber-400 tabular-nums">
                              Pending
                            </div>
                            <div className="text-[10px] font-medium text-slate-500">
                              Open round
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {filteredMyBets.length > PAGE_SIZE && (
              <div className="flex items-center justify-center gap-4 py-2.5 bg-[#0b1019] border-t border-white/10 text-xs font-bold">
                <button
                  type="button"
                  disabled={myBetsPage === 1}
                  onClick={() => setMyBetsPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous bets page"
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-[#161f2f] border border-white/10 flex items-center justify-center text-slate-200 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="tabular-nums text-slate-300">
                  {myBetsPage}/{myBetsTotalPages}
                </span>
                <button
                  type="button"
                  disabled={myBetsPage >= myBetsTotalPages}
                  onClick={() => setMyBetsPage((p) => Math.min(myBetsTotalPages, p + 1))}
                  aria-label="Next bets page"
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-[#f0ca6c] text-[#0b0e14] flex items-center justify-center disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: Follow Strategy */}
        {historyTab === 'strategy' && (
          <div className="obsidian-card rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-white">Last 20 Rounds Snapshot</h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#f0ca6c]/15 text-[#f0ca6c]">Live Stats</span>
            </div>

            <div className="space-y-2 text-[11px] font-bold">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-amber-400">BIG {strategyStats.bigPct}%</span>
                  <span className="text-sky-400">SMALL {strategyStats.smallPct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden flex">
                  <div className="bg-amber-500 h-full transition-all" style={{ width: `${strategyStats.bigPct}%` }} />
                  <div className="bg-blue-500 h-full transition-all" style={{ width: `${strategyStats.smallPct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-rose-400">RED {strategyStats.redPct}%</span>
                  <span className="text-emerald-400">GREEN {strategyStats.greenPct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden flex">
                  <div className="bg-[#EF4444] h-full transition-all" style={{ width: `${strategyStats.redPct}%` }} />
                  <div className="bg-[#16A34A] h-full transition-all" style={{ width: `${strategyStats.greenPct}%` }} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="obsidian-subcard rounded-xl p-2">
                <span className="text-[10px] text-slate-400 font-bold block">Hot #</span>
                <span className="text-base font-black text-rose-400 tabular-nums">{strategyStats.hotNum}</span>
              </div>
              <div className="obsidian-subcard rounded-xl p-2">
                <span className="text-[10px] text-slate-400 font-bold block">Cold #</span>
                <span className="text-base font-black text-sky-400 tabular-nums">{strategyStats.coldNum}</span>
              </div>
              <div className="obsidian-subcard rounded-xl p-2">
                <span className="text-[10px] text-slate-400 font-bold block">Violets</span>
                <span className="text-base font-black text-violet-400 tabular-nums">{strategyStats.violetCount}</span>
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
        backdropClassName="bg-black/65 backdrop-blur-xs"
        containerClassName="w-full max-w-lg bg-[#0e141f] border-t border-white/15 sm:border rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl animate-slide-up text-slate-100"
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
          <div className="mt-1 inline-block px-4 py-0.5 rounded-lg bg-[#070a0f]/80 text-white text-xs font-extrabold">
            Select {selectedBetValue}
          </div>
        </div>

        <div className="p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-300">Balance</span>
            <div className="flex items-center gap-1.5">
              {PRESET_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => { sounds.playClick(); setWagerBase(amt); }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold tabular-nums transition active:scale-95 ${
                    wagerBase === amt
                      ? 'bg-[#f0ca6c] text-[#0b0e14]'
                      : 'bg-[#161f2f] text-slate-200 border border-white/10'
                  }`}
                >
                  ₹{amt}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-300">Quantity</span>
            <div className="flex items-center gap-1.5">
              {MULTIPLIERS.slice(0, 5).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => { sounds.playClick(); setSelectedMultiplier(m); }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums transition active:scale-95 ${
                    selectedMultiplier === m
                      ? 'bg-emerald-500 text-[#04130c]'
                      : 'bg-[#161f2f] text-slate-200 border border-white/10'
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
              className="col-span-1 py-3 rounded-xl bg-[#161f2f] hover:bg-white/10 border border-white/10 text-slate-200 font-bold text-sm transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isPlacingBet}
              onClick={handleConfirmBet}
              className="col-span-2 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 text-[#04130c] font-extrabold text-sm shadow-sm active:scale-[0.98] transition tabular-nums disabled:opacity-60"
            >
              {isPlacingBet ? 'Placing bet...' : `Total amount ₹${totalBetAmount.toFixed(2)}`}
            </button>
          </div>
        </div>
      </AccessibleModal>

      {/* Rules Modal */}
      <AccessibleModal
        isOpen={showRulesModal}
        onClose={() => setShowRulesModal(false)}
        labelledBy="wingo-rules-title"
        backdropClassName="bg-black/70 backdrop-blur-sm"
        containerClassName="bg-[#0e141f] border border-white/15 rounded-3xl p-5 max-w-md w-full shadow-2xl space-y-3 max-h-[85dvh] overflow-y-auto animate-modal-in text-slate-200"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <h3 id="wingo-rules-title" className="text-base font-extrabold text-white">
            How to play Win Go
          </h3>
          <button
            type="button"
            onClick={() => setShowRulesModal(false)}
            aria-label="Close rules"
            className="p-1 rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-2 text-xs leading-relaxed text-slate-300">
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
