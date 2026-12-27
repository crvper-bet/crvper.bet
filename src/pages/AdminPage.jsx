import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  ShieldCheck, Users, ArrowDownLeft, ArrowUpRight, QrCode, Headphones, 
  Trash2, Send, CheckCircle2, XCircle, LogOut, RefreshCw, Eye, Edit3, DollarSign, Activity,
  Volume2, Play, Upload, RotateCcw, Music, Sparkles, Search, Filter, Calendar, TrendingUp,
  AlertCircle, ExternalLink, Copy, Check, ChevronLeft, ChevronRight, Info, Lock, Unlock,
  MessageSquare, UserCheck, Wallet, Clock, ArrowRight, Loader2, BadgeCheck,
  Menu, X, BarChart3, Zap
} from 'lucide-react';
import { storage, normalizePayoutStatus, canTransitionPromoterPayout } from '../services/storage';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { soundStorage } from '../services/soundStorage';
import { optimizeQrImageToDataUrl } from '../services/imageUtils';
import { AnimatedNumber, StatusBadge, MiniBarChart, AccessibleModal, showToast } from '../components/ui/DesignSystem';
import { formatCurrency, formatDateTime } from '../services/formatters';

export default function AdminPage({ onExit }) {
  const { adminLoggedIn, loginAdmin, logoutAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (['overview', 'deposits', 'withdrawals', 'users', 'promoters', 'promoter_payouts', 'support', 'promotions', 'qr', 'audio'].includes(tab)) {
        return tab;
      }
    } catch {}
    return 'overview';
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Sync admin active tab to URL for shareable deep links
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (activeTab && activeTab !== 'overview') url.searchParams.set('tab', activeTab);
      else url.searchParams.delete('tab');
      window.history.replaceState({}, '', url.toString());
    } catch {}
  }, [activeTab]);

  // Admin login form states
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // Live state with immediate cache pre-fill
  const [deposits, setDeposits] = useState(() => {
    try { return (storage.getDeposits() || []).reverse(); } catch { return []; }
  });
  const [withdrawals, setWithdrawals] = useState(() => {
    try { return (storage.getWithdrawals() || []).reverse(); } catch { return []; }
  });
  const [users, setUsers] = useState(() => {
    try { return (storage.getUsers() || []).reverse(); } catch { return []; }
  });
  const [promoters, setPromoters] = useState(() => {
    try { return storage.getPromoters() || []; } catch { return []; }
  });
  const [promoterPayouts, setPromoterPayouts] = useState(() => {
    try { return storage.getPromoterPayouts() || []; } catch { return []; }
  });
  const [adminSettings, setAdminSettings] = useState(() => {
    try { return storage.getAdminSettings(); } catch { return null; }
  });
  const [supportChats, setSupportChats] = useState(() => {
    try { return storage.getSupportChats() || []; } catch { return []; }
  });
  const [transactions, setTransactions] = useState(() => {
    try { return storage.getTransactions() || []; } catch { return []; }
  });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(new Date());

  // Support chat state
  const [selectedChatUser, setSelectedChatUser] = useState(null);
  const [adminReply, setAdminReply] = useState('');
  const [supportSearch, setSupportSearch] = useState('');
  const chatMessagesEndRef = useRef(null);

  // Modals
  const [viewScreenshot, setViewScreenshot] = useState(null);
  const [proofLoading, setProofLoading] = useState(false);
  const [proofError, setProofError] = useState('');

  const openDepositProof = async (dep) => {
    if (dep.screenshotUrl && dep.screenshotUrl.startsWith('data:')) {
      setProofError('');
      setProofLoading(false);
      setViewScreenshot(dep.screenshotUrl);
      return;
    }
    setProofError('');
    setViewScreenshot('loading');
    setProofLoading(true);
    try {
      const url = await storage.getDepositScreenshotAsync(dep.id);
      if (url) setViewScreenshot(url);
      else {
        setViewScreenshot(null);
        showToast('No payment screenshot attached to this deposit.', 'error');
      }
    } catch (err) {
      setProofError(err.message || 'Failed to load payment screenshot.');
      setViewScreenshot(null);
      showToast(err.message || 'Failed to load payment screenshot.', 'error');
    } finally {
      setProofLoading(false);
    }
  };

  const openWithdrawalQr = async (wth) => {
    if (wth.qrUrl && wth.qrUrl.startsWith('data:')) {
      setProofError('');
      setProofLoading(false);
      setViewScreenshot(wth.qrUrl);
      return;
    }
    setProofError('');
    setViewScreenshot('loading');
    setProofLoading(true);
    try {
      const url = await storage.getWithdrawalQrAsync(wth.id);
      if (url) setViewScreenshot(url);
      else {
        setViewScreenshot(null);
        showToast('No QR image attached to this withdrawal.', 'error');
      }
    } catch (err) {
      setProofError(err.message || 'Failed to load withdrawal QR.');
      setViewScreenshot(null);
      showToast(err.message || 'Failed to load withdrawal QR.', 'error');
    } finally {
      setProofLoading(false);
    }
  };
  const [selectedPlayer, setSelectedPlayer] = useState(null); // For Player Details & Ledger Modal
  const [rejectionModal, setRejectionModal] = useState(null); // { type: 'deposit' | 'withdrawal', id: string, defaultReason: string }
  const [rejectionReason, setRejectionReason] = useState('');
  const [copiedText, setCopiedText] = useState('');
  const [confirmationModal, setConfirmationModal] = useState(null);

  // Filters, Searching, Sorting, and Pagination
  // Deposits Tab
  const [depositFilter, setDepositFilter] = useState('ALL'); // ALL, PENDING, APPROVED, REJECTED
  const [depositSearch, setDepositSearch] = useState('');
  const [depositPage, setDepositPage] = useState(1);
  const [selectedDepositIds, setSelectedDepositIds] = useState([]);
  const [bulkProgress, setBulkProgress] = useState(null); // { done, total, label }
  const itemsPerPage = 12;

  // Withdrawals Tab
  const [withdrawalFilter, setWithdrawalFilter] = useState('ALL'); // ALL, PENDING, COMPLETED, REJECTED
  const [withdrawalSearch, setWithdrawalSearch] = useState('');
  const [withdrawalPage, setWithdrawalPage] = useState(1);

  // Players / Users Tab
  const [userFilter, setUserFilter] = useState('ALL'); // ALL, DEPOSITED, LOCKED, HIGH_BALANCE
  const [userSearch, setUserSearch] = useState('');
  const [userSort, setUserSort] = useState('NEWEST'); // NEWEST, OLDEST, BALANCE_DESC, DEPOSITED_DESC
  const [userPage, setUserPage] = useState(1);

  // Promoters Tab
  const [promoterSearch, setPromoterSearch] = useState('');

  // Promoter Payout Management Tab
  const [promoterPayoutFilter, setPromoterPayoutFilter] = useState('ALL'); // ALL, PENDING, PROCESSING, REJECTED, SUCCESSFUL
  const [promoterPayoutSearch, setPromoterPayoutSearch] = useState('');
  const [selectedPayout, setSelectedPayout] = useState(null);
  const [payoutRemarksDraft, setPayoutRemarksDraft] = useState('');
  const [payoutActionLoading, setPayoutActionLoading] = useState(false);
  const [payoutToast, setPayoutToast] = useState(null); // { type: 'success' | 'error', text: string }
  const [payoutStorageMode, setPayoutStorageMode] = useState('unknown');
  const [payoutConfirmAction, setPayoutConfirmAction] = useState(null); // { payout, targetStatus, remarks }

  // Overview Timeframe
  const [overviewTimeframe, setOverviewTimeframe] = useState('ALL'); // ALL, TODAY, 7D, 30D

  // Settings states
  const [newUpiId, setNewUpiId] = useState('');
  const [newPayeeName, setNewPayeeName] = useState('');
  const [newMinDeposit, setNewMinDeposit] = useState('100');
  const [newMaxDeposit, setNewMaxDeposit] = useState('100000');
  const [newQrImage, setNewQrImage] = useState(null);
  const [qrSaving, setQrSaving] = useState(false);
  const [qrFeedback, setQrFeedback] = useState(null); // { type: 'success'|'error', text: string }
  const settingsEditedRef = useRef(false);
  const [audioFeedback, setAudioFeedback] = useState('');
  const [customSoundMeta, setCustomSoundMeta] = useState({});
  const [soundModes, setSoundModes] = useState(() => storage.getAdminSettings()?.soundModes || {});

  // Promotional and Risk Controls State
  const [promoActive, setPromoActive] = useState(() => storage.getAdminSettings()?.promoActive ?? true);
  const [signupBonus, setSignupBonus] = useState(() => storage.getAdminSettings()?.signupBonus ?? 150);
  const [minQualifyingDeposit, setMinQualifyingDeposit] = useState(() => storage.getAdminSettings()?.minQualifyingDeposit ?? 100);
  const [wageringPercentage, setWageringPercentage] = useState(() => storage.getAdminSettings()?.wageringPercentage ?? 50);
  const [aviatorWingoLimitMultiplier, setAviatorWingoLimitMultiplier] = useState(() => storage.getAdminSettings()?.aviatorWingoLimitMultiplier ?? 3.0);
  const [promoFeedback, setPromoFeedback] = useState('');

  const copyToClipboard = (text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(''), 2000);
  };

  const loadAudioMeta = async () => {
    try {
      const all = await soundStorage.getAllSounds();
      const meta = {};
      for (const [key, val] of Object.entries(all)) {
        meta[key] = { name: val.name, size: val.size, type: val.type, updatedAt: val.updatedAt };
      }
      setCustomSoundMeta(meta);
      const latestModes = soundStorage.getSoundModes();
      if (latestModes && Object.keys(latestModes).length > 0) {
        setSoundModes(prev => ({ ...prev, ...latestModes }));
      }
    } catch (e) {
      console.warn('[AdminPage] loadAudioMeta error:', e);
    }
  };

  const loadData = async (silent = false) => {
    if (!silent) setIsRefreshing(true);
    try {
      const results = await Promise.allSettled([
        storage.getDepositsAsync(),
        storage.getWithdrawalsAsync(),
        storage.getUsersAsync(),
        storage.getPromotersAsync(),
        storage.getAdminSettingsAsync(),
        storage.getSupportChatsAsync(),
        storage.getTransactionsAsync(),
        storage.getPromoterPayoutsAsync()
      ]);

      const deps = results[0].status === 'fulfilled' ? results[0].value : storage.getDeposits();
      const withs = results[1].status === 'fulfilled' ? results[1].value : storage.getWithdrawals();
      const usrs = results[2].status === 'fulfilled' ? results[2].value : storage.getUsers();
      const proms = results[3].status === 'fulfilled' ? results[3].value : storage.getPromoters();
      const settings = results[4].status === 'fulfilled' ? results[4].value : storage.getAdminSettings();
      const chats = results[5].status === 'fulfilled' ? results[5].value : storage.getSupportChats();
      const txs = results[6].status === 'fulfilled' ? results[6].value : storage.getTransactions();
      const pPayouts = results[7].status === 'fulfilled' ? results[7].value : storage.getPromoterPayouts();

      if (deps && Array.isArray(deps)) {
        setDeposits([...deps].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)));
      }
      if (withs && Array.isArray(withs)) setWithdrawals([...withs].reverse());
      if (usrs && Array.isArray(usrs)) setUsers([...usrs].reverse());
      if (proms && Array.isArray(proms)) setPromoters(proms);
      if (Array.isArray(pPayouts)) {
        setPromoterPayouts(pPayouts);
        setSelectedPayout(prev => {
          if (!prev) return null;
          const fresh = pPayouts.find(x => x.id === prev.id);
          return fresh || prev;
        });
      }
      setPayoutStorageMode(storage.getPromoterPayoutStorageMode());
      if (settings) {
        setAdminSettings(settings);
        setSoundModes(settings?.soundModes || {});
        // Do not clobber admin's unsaved form edits during 5s background polling
        if (!settingsEditedRef.current) {
          setNewUpiId(settings?.upiId || '');
          setNewPayeeName(settings?.payeeName || 'SHYAM-U');
          setNewMinDeposit(String(settings?.minDeposit ?? 100));
          setNewMaxDeposit(String(settings?.maxDeposit ?? 100000));
        }
        setPromoActive(settings?.promoActive ?? true);
        setSignupBonus(settings?.signupBonus ?? 150);
        setMinQualifyingDeposit(settings?.minQualifyingDeposit ?? 100);
        setWageringPercentage(settings?.wageringPercentage ?? 50);
        setAviatorWingoLimitMultiplier(settings?.aviatorWingoLimitMultiplier ?? 3.0);
      }
      if (chats && Array.isArray(chats)) {
        setSupportChats(chats);
        setSelectedChatUser(prev => {
          if (!prev) return null;
          const fresh = chats.find(c => c.userId === prev.userId);
          return fresh || prev;
        });
      }
      if (txs && Array.isArray(txs)) setTransactions(txs);
      setLastUpdated(new Date());

      if (usrs && Array.isArray(usrs)) {
        setSelectedPlayer(prev => {
          if (!prev) return null;
          const fresh = usrs.find(u => u.id === prev.id);
          return fresh || prev;
        });
      }
    } catch (e) {
      console.warn('[AdminPage] loadData error:', e);
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (adminLoggedIn) {
      loadData();
      soundStorage.syncFromRemote().then(() => loadAudioMeta());

      // Active polling every 5 seconds to ensure multi-device sync
      const pollTimer = setInterval(() => {
        loadData(true);
      }, 5000);

      const handleEventRefresh = () => loadData(true);
      window.addEventListener('crvper_deposits_updated', handleEventRefresh);
      window.addEventListener('crvper_deposits_changed', handleEventRefresh);
      window.addEventListener('crvper_deposit_updated', handleEventRefresh);
      window.addEventListener('crvper_withdrawals_updated', handleEventRefresh);
      window.addEventListener('crvper_withdrawals_changed', handleEventRefresh);
      window.addEventListener('crvper_withdrawal_updated', handleEventRefresh);
      window.addEventListener('crvper_transactions_updated', handleEventRefresh);
      window.addEventListener('crvper_support_updated', handleEventRefresh);
      window.addEventListener('crvper_promoter_updated', handleEventRefresh);
      window.addEventListener('crvper_promoter_payouts_updated', handleEventRefresh);
      window.addEventListener('crvper_user_updated', handleEventRefresh);
      window.addEventListener('crvper_sound_updated', loadAudioMeta);
      window.addEventListener('crvper_settings_updated', loadAudioMeta);
      window.addEventListener('focus', handleEventRefresh);

      return () => {
        clearInterval(pollTimer);
        window.removeEventListener('crvper_deposits_updated', handleEventRefresh);
        window.removeEventListener('crvper_deposits_changed', handleEventRefresh);
        window.removeEventListener('crvper_deposit_updated', handleEventRefresh);
        window.removeEventListener('crvper_withdrawals_updated', handleEventRefresh);
        window.removeEventListener('crvper_withdrawals_changed', handleEventRefresh);
        window.removeEventListener('crvper_withdrawal_updated', handleEventRefresh);
        window.removeEventListener('crvper_transactions_updated', handleEventRefresh);
        window.removeEventListener('crvper_support_updated', handleEventRefresh);
        window.removeEventListener('crvper_promoter_updated', handleEventRefresh);
        window.removeEventListener('crvper_promoter_payouts_updated', handleEventRefresh);
        window.removeEventListener('crvper_user_updated', handleEventRefresh);
        window.removeEventListener('crvper_sound_updated', loadAudioMeta);
        window.removeEventListener('crvper_settings_updated', loadAudioMeta);
        window.removeEventListener('focus', handleEventRefresh);
      };
    }
  }, [adminLoggedIn]);

  useEffect(() => {
    if (selectedChatUser) {
      chatMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [selectedChatUser?.messages?.length]);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    try {
      await loginAdmin(username.trim(), password.trim());
      sounds.playWin();
      await loadData();
    } catch (err) {
      setLoginError(err.message || 'Invalid credentials. Please verify your details and try again.');
    }
  };

  const handleApproveDeposit = (id) => {
    const dep = deposits.find(d => d.id === id);
    setConfirmationModal({
      title: 'Approve Deposit',
      message: `Are you sure you want to approve deposit of ₹${dep?.amount || ''} for ${dep?.userPhone || 'player'}? Player's database wallet will be credited and promoter commission will be awarded.`,
      onConfirm: async () => {
        await storage.approveDeposit(id);
        sounds.playWin();
        await loadData();
      }
    });
  };

  const openRejectionModal = (type, id, defaultReason) => {
    setRejectionModal({ type, id, defaultReason });
    setRejectionReason(defaultReason);
  };

  const handleConfirmRejection = async () => {
    if (!rejectionModal) return;
    const { type, id } = rejectionModal;
    const finalReason = rejectionReason.trim() || rejectionModal.defaultReason;
    
    if (type === 'deposit') {
      await storage.rejectDeposit(id, finalReason);
    } else if (type === 'withdrawal') {
      await storage.rejectWithdrawal(id, finalReason);
    }
    sounds.playClick();
    setRejectionModal(null);
    setRejectionReason('');
    await loadData();
  };

  const handleApproveWithdrawal = (id) => {
    const wth = withdrawals.find(w => w.id === id);
    setConfirmationModal({
      title: 'Confirm Withdrawal Sent',
      message: `Mark payout of ₹${wth?.amount || ''} to UPI ${wth?.upiId || ''} as Sent / Completed?`,
      onConfirm: async () => {
        await storage.approveWithdrawal(id);
        sounds.playWin();
        await loadData();
      }
    });
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setQrFeedback(null);
    const cleanUpi = newUpiId.trim();
    const cleanPayee = newPayeeName.trim();
    const minDep = Number(newMinDeposit);
    const maxDep = Number(newMaxDeposit);

    if (!cleanUpi || !cleanUpi.includes('@')) {
      setQrFeedback({ type: 'error', text: 'Please enter a valid UPI ID (e.g. name@upi).' });
      return;
    }
    if (!cleanPayee) {
      setQrFeedback({ type: 'error', text: 'Payee name is required.' });
      return;
    }
    if (!Number.isFinite(minDep) || minDep < 10) {
      setQrFeedback({ type: 'error', text: 'Minimum deposit must be at least ₹10.' });
      return;
    }
    if (!Number.isFinite(maxDep) || maxDep < minDep) {
      setQrFeedback({ type: 'error', text: 'Maximum deposit must be greater than or equal to minimum deposit.' });
      return;
    }

    setQrSaving(true);
    try {
      const saved = await storage.updateAdminSettings({
        upiId: cleanUpi,
        payeeName: cleanPayee,
        minDeposit: minDep,
        maxDeposit: maxDep,
        ...(newQrImage ? { qrImageUrl: newQrImage } : {})
      });
      settingsEditedRef.current = false;
      setAdminSettings(saved);
      setNewQrImage(null);
      setQrFeedback({
        type: 'success',
        text: 'Payment QR, UPI ID, payee name & deposit limits updated live for all users!'
      });
      sounds.playWin();
    } catch (err) {
      setQrFeedback({ type: 'error', text: 'Failed to save settings: ' + (err.message || 'Error occurred') });
    } finally {
      setQrSaving(false);
    }
  };

  const handleQrUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setQrFeedback(null);
    try {
      const optimized = await optimizeQrImageToDataUrl(file);
      settingsEditedRef.current = true;
      setNewQrImage(optimized);
    } catch (err) {
      setQrFeedback({ type: 'error', text: err?.message || 'Unsupported QR image file. Use JPG, PNG, or WEBP.' });
    }
  };

  // Sound FX Handlers
  const handleTestSound = (soundKey) => {
    switch (soundKey) {
      case 'deposit': sounds.playDeposit(); break;
      case 'withdraw': sounds.playWithdraw(); break;
      case 'login': sounds.playLogin(); break;
      case 'register': sounds.playRegister(); break;
      case 'win': sounds.playWin(); break;
      case 'loss': sounds.playLoss(); break;
      case 'cashout': sounds.playCashout(); break;
      case 'click': sounds.playClick(); break;
      default: break;
    }
    const mode = soundModes[soundKey] || 'default';
    setAudioFeedback(`▶ Testing ${soundKey.toUpperCase()} — mode: ${mode.toUpperCase()}`);
    setTimeout(() => setAudioFeedback(''), 2500);
  };

  const handleSetSoundMode = async (soundKey, newMode) => {
    try {
      await soundStorage.setSoundMode(soundKey, newMode);
      const updatedModes = { ...soundModes, [soundKey]: newMode };
      setSoundModes(updatedModes);
      storage.updateAdminSettings({ soundModes: updatedModes });
      setAudioFeedback(`✓ ${soundKey.toUpperCase()} → ${newMode.toUpperCase()} (synced to all devices)`);
      setTimeout(() => setAudioFeedback(''), 3000);
    } catch (err) {
      setAudioFeedback(`❌ Mode change failed: ${err.message}`);
      setTimeout(() => setAudioFeedback(''), 3000);
    }
  };

  const handleUploadSound = async (soundKey, file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setAudioFeedback(`❌ File too large (max 5 MB). "${file.name}" is ${(file.size / 1048576).toFixed(1)} MB`);
      setTimeout(() => setAudioFeedback(''), 4000);
      return;
    }
    try {
      setAudioFeedback(`⏳ Uploading "${file.name}" to cloud…`);
      await soundStorage.saveSound(soundKey, file);
      const updatedModes = { ...soundModes, [soundKey]: 'custom' };
      setSoundModes(updatedModes);
      storage.updateAdminSettings({ soundModes: updatedModes });
      await loadAudioMeta();
      setAudioFeedback(`✅ "${file.name}" saved to cloud — ${soundKey.toUpperCase()} is now CUSTOM (live for all users)`);
      setTimeout(() => setAudioFeedback(''), 5000);
    } catch (err) {
      console.error('[Admin] Upload failed:', err);
      setAudioFeedback(`❌ Upload failed: ${err.message}`);
      setTimeout(() => setAudioFeedback(''), 4000);
    }
  };

  const handleResetSound = async (soundKey) => {
    try {
      setAudioFeedback(`⏳ Removing custom sound for ${soundKey.toUpperCase()}…`);
      await soundStorage.deleteSound(soundKey);
      const updatedModes = { ...soundModes, [soundKey]: 'default' };
      setSoundModes(updatedModes);
      storage.updateAdminSettings({ soundModes: updatedModes });
      await loadAudioMeta();
      setAudioFeedback(`✓ ${soundKey.toUpperCase()} reset to DEFAULT synthesizer (synced to all devices)`);
      setTimeout(() => setAudioFeedback(''), 3000);
    } catch (err) {
      setAudioFeedback(`❌ Reset failed: ${err.message}`);
      setTimeout(() => setAudioFeedback(''), 3000);
    }
  };

  const handleResetAllSounds = () => {
    setConfirmationModal({
      title: 'Reset All Custom Sounds',
      message: 'This will delete all custom uploaded sound effects and revert to built-in synthesizers for all players.',
      onConfirm: async () => {
        setAudioFeedback('⏳ Resetting all sounds…');
        await soundStorage.clearAll();
        const defaultModes = {
          deposit: 'default', withdraw: 'default', login: 'default', register: 'default',
          win: 'default', loss: 'default', cashout: 'default', click: 'default'
        };
        storage.updateAdminSettings({ soundModes: defaultModes });
        setSoundModes(defaultModes);
        await loadAudioMeta();
        setAudioFeedback('✓ All sounds reset to built-in synthesizers (synced to all devices)');
        setTimeout(() => setAudioFeedback(''), 3000);
      }
    });
  };

  const handleSavePromotions = async (e) => {
    e.preventDefault();
    setPromoFeedback('⏳ Saving & logging changes to audit log...');
    try {
      const cur = adminSettings || storage.getAdminSettings();
      if (cur.promoActive !== promoActive) {
        await storage.logAdminSettingChange('crvvper (Admin)', 'Promotion Active', cur.promoActive, promoActive);
      }
      if (Number(cur.signupBonus) !== Number(signupBonus)) {
        await storage.logAdminSettingChange('crvvper (Admin)', 'Registration Bonus', `₹${cur.signupBonus}`, `₹${signupBonus}`);
      }
      if (Number(cur.minQualifyingDeposit) !== Number(minQualifyingDeposit)) {
        await storage.logAdminSettingChange('crvvper (Admin)', 'Min Qualifying Deposit', `₹${cur.minQualifyingDeposit}`, `₹${minQualifyingDeposit}`);
      }
      if (Number(cur.wageringPercentage) !== Number(wageringPercentage)) {
        await storage.logAdminSettingChange('crvvper (Admin)', 'Wagering Requirement %', `${cur.wageringPercentage}%`, `${wageringPercentage}%`);
      }
      if (Number(cur.aviatorWingoLimitMultiplier) !== Number(aviatorWingoLimitMultiplier)) {
        await storage.logAdminSettingChange('crvvper (Admin)', 'Aviator/WinGo Limit Multiplier', `${cur.aviatorWingoLimitMultiplier}x`, `${aviatorWingoLimitMultiplier}x`);
      }

      await storage.updateAdminSettings({
        promoActive,
        signupBonus: Number(signupBonus),
        minQualifyingDeposit: Number(minQualifyingDeposit),
        wageringPercentage: Number(wageringPercentage),
        aviatorWingoLimitMultiplier: Number(aviatorWingoLimitMultiplier)
      });

      const fresh = await storage.getAdminSettingsAsync();
      setAdminSettings(fresh);
      setPromoFeedback('✓ Promotional and limit controls updated & logged successfully!');
      setTimeout(() => setPromoFeedback(''), 4000);
    } catch (err) {
      setPromoFeedback(`❌ Error saving promotional controls: ${err.message}`);
      setTimeout(() => setPromoFeedback(''), 4000);
    }
  };

  const handleSendAdminReply = async (e) => {
    e.preventDefault();
    if (!adminReply.trim() || !selectedChatUser) return;
    const replyText = adminReply.trim();
    setAdminReply('');
    await storage.sendSupportMessage(selectedChatUser.userId, selectedChatUser.userPhone, replyText, 'admin');
    const freshChats = await storage.getSupportChatsAsync();
    setSupportChats(freshChats || []);
    const updated = (freshChats || []).find(c => c.userId === selectedChatUser.userId);
    if (updated) setSelectedChatUser(updated);
  };

  const handleQuickCannedReply = async (text) => {
    if (!selectedChatUser) return;
    await storage.sendSupportMessage(selectedChatUser.userId, selectedChatUser.userPhone, text, 'admin');
    const freshChats = await storage.getSupportChatsAsync();
    setSupportChats(freshChats || []);
    const updated = (freshChats || []).find(c => c.userId === selectedChatUser.userId);
    if (updated) setSelectedChatUser(updated);
  };

  const handleDeleteChat = (userId) => {
    setConfirmationModal({
      title: 'Resolve & Delete Conversation',
      message: 'Are you sure you want to resolve and delete this customer support conversation?',
      onConfirm: async () => {
        await storage.deleteChat(userId);
        setSelectedChatUser(null);
        const freshChats = await storage.getSupportChatsAsync();
        setSupportChats(freshChats || []);
      }
    });
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // CALCULATED METRICS & FILTERED DATA
  // ═══════════════════════════════════════════════════════════════════════════

  // Deposits metrics
  const approvedDeposits = useMemo(() => deposits.filter(d => d.status === 'APPROVED' || d.status === 'CONFIRMED'), [deposits]);
  const pendingDeposits = useMemo(() => deposits.filter(d => d.status === 'PENDING'), [deposits]);
  const rejectedDeposits = useMemo(() => deposits.filter(d => d.status === 'REJECTED'), [deposits]);

  const totalApprovedDepositAmount = useMemo(() => approvedDeposits.reduce((sum, d) => sum + (Number(d.amount) || 0), 0), [approvedDeposits]);
  const totalPendingDepositAmount = useMemo(() => pendingDeposits.reduce((sum, d) => sum + (Number(d.amount) || 0), 0), [pendingDeposits]);
  const totalRejectedDepositAmount = useMemo(() => rejectedDeposits.reduce((sum, d) => sum + (Number(d.amount) || 0), 0), [rejectedDeposits]);

  // Withdrawals metrics
  const completedWithdrawals = useMemo(() => withdrawals.filter(w => w.status === 'COMPLETED' || w.status === 'CONFIRMED'), [withdrawals]);
  const pendingWithdrawals = useMemo(() => withdrawals.filter(w => w.status === 'PENDING'), [withdrawals]);
  const rejectedWithdrawals = useMemo(() => withdrawals.filter(w => w.status === 'REJECTED'), [withdrawals]);

  const totalCompletedWithdrawAmount = useMemo(() => completedWithdrawals.reduce((sum, w) => sum + (Number(w.amount) || 0), 0), [completedWithdrawals]);
  const totalPendingWithdrawAmount = useMemo(() => pendingWithdrawals.reduce((sum, w) => sum + (Number(w.amount) || 0), 0), [pendingWithdrawals]);
  const totalRejectedWithdrawAmount = useMemo(() => rejectedWithdrawals.reduce((sum, w) => sum + (Number(w.amount) || 0), 0), [rejectedWithdrawals]);

  // Net Operational Platform Cash Flow
  const netPlatformCashFlow = totalApprovedDepositAmount - totalCompletedWithdrawAmount;

  // Overview User Registrations filter
  const filteredNewUsers = useMemo(() => {
    if (overviewTimeframe === 'ALL') return users;
    const now = new Date();
    return users.filter(u => {
      if (!u.createdAt) return false;
      const created = new Date(u.createdAt);
      if (overviewTimeframe === 'TODAY') {
        return created.toDateString() === now.toDateString();
      }
      if (overviewTimeframe === '7D') {
        const diffDays = (now - created) / (1000 * 60 * 60 * 24);
        return diffDays <= 7;
      }
      if (overviewTimeframe === '30D') {
        const diffDays = (now - created) / (1000 * 60 * 60 * 24);
        return diffDays <= 30;
      }
      return true;
    });
  }, [users, overviewTimeframe]);

  // Combined Activity Stream for Overview
  const recentActivities = useMemo(() => {
    const list = [];
    deposits.slice(0, 15).forEach(d => {
      list.push({
        id: 'act_dep_' + d.id,
        type: 'DEPOSIT',
        title: `Deposit ₹${d.amount}`,
        userPhone: d.userPhone,
        status: d.status,
        timestamp: d.createdAt,
        raw: d
      });
    });
    withdrawals.slice(0, 15).forEach(w => {
      list.push({
        id: 'act_wth_' + w.id,
        type: 'WITHDRAWAL',
        title: `Withdrawal ₹${w.amount}`,
        userPhone: w.userPhone,
        status: w.status,
        timestamp: w.createdAt,
        raw: w
      });
    });
    users.slice(0, 15).forEach(u => {
      list.push({
        id: 'act_usr_' + u.id,
        type: 'REGISTRATION',
        title: `New Player Registered`,
        userPhone: u.phone,
        status: u.hasDeposited ? 'UNLOCKED' : 'BONUS_LOCKED',
        timestamp: u.createdAt,
        raw: u
      });
    });

    return list.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0)).slice(0, 15);
  }, [deposits, withdrawals, users]);

  // Filtered Deposits list
  const filteredDeposits = useMemo(() => {
    return deposits.filter(d => {
      const matchesStatus = 
        depositFilter === 'ALL' ? true :
        depositFilter === 'PENDING' ? d.status === 'PENDING' :
        depositFilter === 'APPROVED' ? (d.status === 'APPROVED' || d.status === 'CONFIRMED') :
        depositFilter === 'REJECTED' ? d.status === 'REJECTED' : true;

      const q = depositSearch.toLowerCase().trim();
      const matchesSearch = !q || 
        (d.utr && d.utr.toLowerCase().includes(q)) ||
        (d.userPhone && d.userPhone.toLowerCase().includes(q)) ||
        (d.id && d.id.toLowerCase().includes(q)) ||
        (d.promoterCode && d.promoterCode.toLowerCase().includes(q));

      return matchesStatus && matchesSearch;
    });
  }, [deposits, depositFilter, depositSearch]);

  // Filtered Withdrawals list
  const filteredWithdrawals = useMemo(() => {
    return withdrawals.filter(w => {
      const matchesStatus = 
        withdrawalFilter === 'ALL' ? true :
        withdrawalFilter === 'PENDING' ? w.status === 'PENDING' :
        withdrawalFilter === 'COMPLETED' ? (w.status === 'COMPLETED' || w.status === 'CONFIRMED') :
        withdrawalFilter === 'REJECTED' ? w.status === 'REJECTED' : true;

      const q = withdrawalSearch.toLowerCase().trim();
      const matchesSearch = !q || 
        (w.userPhone && w.userPhone.toLowerCase().includes(q)) ||
        (w.upiId && w.upiId.toLowerCase().includes(q)) ||
        (w.id && w.id.toLowerCase().includes(q));

      return matchesStatus && matchesSearch;
    });
  }, [withdrawals, withdrawalFilter, withdrawalSearch]);

  // Filtered Players list
  const filteredPlayers = useMemo(() => {
    let list = [...users];

    // Filter
    if (userFilter === 'DEPOSITED') {
      list = list.filter(u => u.hasDeposited);
    } else if (userFilter === 'LOCKED') {
      list = list.filter(u => !u.hasDeposited);
    } else if (userFilter === 'HIGH_BALANCE') {
      list = list.filter(u => (u.walletBalance || 0) >= 1000);
    }

    // Search
    const q = userSearch.toLowerCase().trim();
    if (q) {
      list = list.filter(u => 
        (u.phone && u.phone.toLowerCase().includes(q)) ||
        (u.id && u.id.toLowerCase().includes(q)) ||
        (u.referredBy && u.referredBy.toLowerCase().includes(q))
      );
    }

    // Sort
    if (userSort === 'NEWEST') {
      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    } else if (userSort === 'OLDEST') {
      list.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
    } else if (userSort === 'BALANCE_DESC') {
      list.sort((a, b) => (b.walletBalance || 0) - (a.walletBalance || 0));
    } else if (userSort === 'DEPOSITED_DESC') {
      list.sort((a, b) => (b.totalDeposited || 0) - (a.totalDeposited || 0));
    }

    return list;
  }, [users, userFilter, userSearch, userSort]);

  // Promoter Payout Management helpers
  const showPayoutToast = (type, text) => {
    setPayoutToast({ type, text });
    setTimeout(() => setPayoutToast(null), 4500);
  };

  const openPayoutDetail = (payout) => {
    setSelectedPayout(payout);
    setPayoutRemarksDraft(payout.adminRemarks || '');
  };

  const executePromoterPayoutTransition = async (payout, targetStatus, remarks) => {
    if (!adminLoggedIn) {
      showPayoutToast('error', 'Unauthorized: Please log in as Admin.');
      return;
    }
    if (!canTransitionPromoterPayout(payout.status, targetStatus)) {
      showPayoutToast('error', `Invalid status change: ${payout.status} → ${targetStatus} is not allowed.`);
      return;
    }
    setPayoutActionLoading(true);
    try {
      const updated = await storage.updatePromoterPayoutStatus({
        payoutId: payout.id,
        newStatus: targetStatus,
        adminRemarks: remarks,
        processedBy: 'crvvper (Admin)',
        isAdminAuthorized: true
      });
      if (targetStatus === 'SUCCESSFUL') {
        sounds.playWin();
        showPayoutToast('success', `Payout ${updated.id} (₹${updated.amount.toFixed(2)}) marked Successful.`);
      } else if (targetStatus === 'REJECTED') {
        sounds.playLoss();
        showPayoutToast('success', `Payout ${updated.id} rejected and ₹${updated.amount.toFixed(2)} restored to promoter balance.`);
      } else {
        sounds.playClick();
        showPayoutToast('success', `Payout ${updated.id} moved to Processing.`);
      }
      setSelectedPayout(prev => (prev && prev.id === updated.id ? updated : prev));
      setPayoutRemarksDraft(updated.adminRemarks || '');
      await loadData(true);
    } catch (err) {
      showPayoutToast('error', err.message || 'Failed to update payout status.');
    } finally {
      setPayoutActionLoading(false);
    }
  };

  const requestPromoterPayoutTransition = (payout, targetStatus, remarks = '') => {
    if (targetStatus === 'SUCCESSFUL' || targetStatus === 'REJECTED') {
      setPayoutConfirmAction({
        payout,
        targetStatus,
        remarks: remarks !== '' ? remarks : (selectedPayout?.id === payout.id ? payoutRemarksDraft : payout.adminRemarks || '')
      });
      return;
    }
    executePromoterPayoutTransition(payout, targetStatus, remarks || (selectedPayout?.id === payout.id ? payoutRemarksDraft : payout.adminRemarks || ''));
  };

  const handleSavePayoutRemarksOnly = async () => {
    if (!selectedPayout || !adminLoggedIn) return;
    setPayoutActionLoading(true);
    try {
      const updated = await storage.updatePromoterPayoutRemarks({
        payoutId: selectedPayout.id,
        adminRemarks: payoutRemarksDraft,
        processedBy: 'crvvper (Admin)',
        isAdminAuthorized: true
      });
      setSelectedPayout(updated);
      showPayoutToast('success', `Remarks saved for ${updated.id}.`);
      await loadData(true);
    } catch (err) {
      showPayoutToast('error', err.message || 'Failed to save remarks.');
    } finally {
      setPayoutActionLoading(false);
    }
  };

  // Filtered Promoters list
  const filteredPromoters = useMemo(() => {
    const q = promoterSearch.toLowerCase().trim();
    if (!q) return promoters;
    return promoters.filter(p => 
      (p.socialUsername && p.socialUsername.toLowerCase().includes(q)) ||
      (p.phone && p.phone.toLowerCase().includes(q)) ||
      (p.code && p.code.toLowerCase().includes(q)) ||
      (p.id && p.id.toLowerCase().includes(q))
    );
  }, [promoters, promoterSearch]);

  // Normalized promoter payouts enriched with live promoter record & available balance
  const promoterById = useMemo(() => {
    const map = new Map();
    promoters.forEach((p) => map.set(String(p.id), p));
    return map;
  }, [promoters]);

  const enrichedPromoterPayouts = useMemo(() => {
    return promoterPayouts
      .map((pp) => {
        const promo = promoterById.get(String(pp.promoterId));
        return {
          ...pp,
          status: normalizePayoutStatus(pp.status),
          promoterName: pp.promoterName || pp.promoterHandle || promo?.socialUsername || 'Promoter',
          promoterPhone: pp.promoterPhone || promo?.phone || '—',
          promoterCode: pp.promoterCode || promo?.code || '—',
          liveAvailableBalance: Number(promo?.commissionBalance ?? 0),
          liveDepositVolume: Number(promo?.totalDepositsFromInvited ?? 0),
          liveInvitedCount: Number(promo?.totalInvited ?? 0)
        };
      })
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }, [promoterPayouts, promoterById]);

  const payoutMetrics = useMemo(() => {
    const pending = enrichedPromoterPayouts.filter(x => x.status === 'PENDING');
    const processing = enrichedPromoterPayouts.filter(x => x.status === 'PROCESSING');
    const successful = enrichedPromoterPayouts.filter(x => x.status === 'SUCCESSFUL');
    const rejected = enrichedPromoterPayouts.filter(x => x.status === 'REJECTED');
    const sum = (arr) => Number(arr.reduce((s, x) => s + Number(x.amount || 0), 0).toFixed(2));
    return {
      pendingCount: pending.length,
      pendingAmount: sum(pending),
      processingCount: processing.length,
      processingAmount: sum(processing),
      successfulCount: successful.length,
      successfulAmount: sum(successful),
      rejectedCount: rejected.length,
      rejectedAmount: sum(rejected),
      activeCount: pending.length + processing.length
    };
  }, [enrichedPromoterPayouts]);

  const filteredPromoterPayouts = useMemo(() => {
    const q = promoterPayoutSearch.toLowerCase().trim();
    return enrichedPromoterPayouts.filter((pp) => {
      const matchesStatus = promoterPayoutFilter === 'ALL' || pp.status === promoterPayoutFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        String(pp.id || '').toLowerCase().includes(q) ||
        String(pp.promoterName || '').toLowerCase().includes(q) ||
        String(pp.promoterId || '').toLowerCase().includes(q) ||
        String(pp.promoterPhone || '').toLowerCase().includes(q) ||
        String(pp.promoterCode || '').toLowerCase().includes(q) ||
        String(pp.paymentDetails || pp.upiId || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedPromoterPayouts, promoterPayoutFilter, promoterPayoutSearch]);

  // Support chat filtered list
  const filteredSupportChats = useMemo(() => {
    const q = supportSearch.toLowerCase().trim();
    if (!q) return supportChats;
    return supportChats.filter(c => 
      (c.userPhone && c.userPhone.toLowerCase().includes(q)) ||
      (c.userId && c.userId.toLowerCase().includes(q)) ||
      (c.messages && c.messages.some(m => m.text?.toLowerCase().includes(q)))
    );
  }, [supportChats, supportSearch]);

  // If not logged in, render Admin Login screen
  if (!adminLoggedIn) {
    return (
      <div className="min-h-screen bg-[#060b14] flex flex-col items-center justify-center p-4 selection:bg-blue-500/30 selection:text-white relative overflow-hidden">
        <div className="absolute -top-32 left-1/4 w-96 h-96 bg-blue-600/12 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 right-1/4 w-96 h-96 bg-violet-600/12 rounded-full blur-3xl pointer-events-none" />

        <div className="w-full max-w-sm fintech-card rounded-3xl p-6 sm:p-8 relative z-10 animate-fade-up">
          <div className="text-center mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500/20 to-violet-500/20 border border-blue-500/30 flex items-center justify-center text-blue-300 mx-auto mb-3 shadow-glow-blue">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-extrabold text-white tracking-tight">
              CRVPER Admin Console
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Authorized personnel control terminal
            </p>
          </div>

          {loginError && (
            <div className="mb-4 p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-300 text-xs text-center font-medium">
              {loginError}
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-3.5">
            <div>
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                className="fintech-input tabular-nums-mono"
                required
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="fintech-input"
                required
              />
            </div>

            <button
              type="submit"
              className="btn-primary w-full mt-2 py-3 text-sm"
            >
              Authenticate &amp; Enter
            </button>
          </form>

          <button
            type="button"
            onClick={onExit}
            className="w-full mt-4 text-xs text-slate-400 hover:text-white transition text-center"
          >
            ← Return to Platform
          </button>
        </div>
      </div>
    );
  }

  const navGroups = [
    {
      title: 'Overview',
      items: [
        { id: 'overview', label: 'Analytics', icon: Activity }
      ]
    },
    {
      title: 'Operations',
      items: [
        { id: 'deposits', label: 'Deposits', icon: ArrowDownLeft, badge: pendingDeposits.length, alert: pendingDeposits.length > 0 },
        { id: 'withdrawals', label: 'Withdrawals', icon: ArrowUpRight, badge: pendingWithdrawals.length, alert: pendingWithdrawals.length > 0 },
        { id: 'promoter_payouts', label: 'Promoter Payouts', icon: Wallet, badge: payoutMetrics.activeCount, alert: payoutMetrics.activeCount > 0 }
      ]
    },
    {
      title: 'Network',
      items: [
        { id: 'users', label: 'Players', icon: Users, count: users.length },
        { id: 'promoters', label: 'Promoters', icon: DollarSign, count: promoters.length },
        { id: 'support', label: 'Live Support', icon: Headphones, count: supportChats.length }
      ]
    },
    {
      title: 'Configuration',
      items: [
        { id: 'promotions', label: 'Promotions & Risk', icon: Sparkles },
        { id: 'qr', label: 'Payment QR Setup', icon: QrCode },
        { id: 'audio', label: 'Audio & FX Studio', icon: Volume2 }
      ]
    }
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const activeNavMeta = allNavItems.find((i) => i.id === activeTab) || allNavItems[0];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="px-4 py-4 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 p-[1px] shadow-glow-blue shrink-0">
            <div className="w-full h-full bg-[#080e1a] rounded-[11px] flex items-center justify-center">
              <Zap className="w-4 h-4 text-blue-400 fill-blue-400/20" />
            </div>
          </div>
          <div className="min-w-0">
            <span className="text-sm font-extrabold text-white tracking-tight block truncate">CRVPER Admin</span>
            <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Live PostgreSQL
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Nav Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            <span className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-500 block mb-1.5">
              {group.title}
            </span>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileSidebarOpen(false);
                  }}
                  className={`relative w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-600/20 to-violet-600/15 text-white border border-blue-500/30 shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50 border border-transparent'
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r-full bg-gradient-to-b from-blue-400 to-violet-400" />
                  )}
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-400' : 'text-slate-400'}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 ? (
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums-mono ${
                      item.alert
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        : 'bg-slate-800 text-slate-300'
                    }`}>
                      {item.badge}
                    </span>
                  ) : typeof item.count === 'number' ? (
                    <span className="text-[10px] tabular-nums-mono text-slate-500 font-semibold">
                      {item.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-slate-800/80 space-y-1.5">
        <button
          type="button"
          onClick={onExit}
          className="w-full btn-ghost px-3 py-2 text-xs flex items-center justify-center gap-1.5"
        >
          <span>View Platform</span>
          <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
        </button>
        <button
          type="button"
          onClick={logoutAdmin}
          className="w-full px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#060b14] text-slate-100 flex selection:bg-blue-500/30 selection:text-white">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#080e1a]/95 backdrop-blur-xl border-r border-slate-800/80 z-40">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileSidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm animate-fade-in"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] bg-[#080e1a] border-r border-slate-800 h-full z-10 animate-drawer-in">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-[#060b14]/85 backdrop-blur-xl border-b border-slate-800/70 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-[#0d1424] border border-slate-800 text-slate-300 hover:text-white transition"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-white tracking-tight truncate">
                {activeNavMeta.label}
              </h1>
              <p className="text-[11px] text-slate-400 truncate">
                Synced with Supabase • Updated {lastUpdated.toLocaleTimeString()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadData(false)}
              disabled={isRefreshing}
              className="btn-ghost px-3 py-2 text-xs flex items-center gap-1.5 disabled:opacity-50"
              title="Refresh All Database Data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-blue-400' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="hidden sm:inline-flex btn-ghost px-3 py-2 text-xs"
            >
              To Platform
            </button>
          </div>
        </header>

        {/* Main Container */}
        <main className="flex-1 p-4 sm:p-6 max-w-6xl w-full mx-auto">

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* OVERVIEW STATS TAB */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'overview' && (
          <div className="space-y-6 animate-fade-up">
            {/* Top Stat Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="fintech-card-hover rounded-2xl p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">Players</span>
                  <div className="w-8 h-8 rounded-xl bg-blue-500/12 border border-blue-500/20 flex items-center justify-center text-blue-400">
                    <Users className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-extrabold tabular-nums-mono text-white">
                  {users.length}
                </div>
                <div className="text-[11px] text-emerald-400 font-medium mt-1">
                  {users.filter(u => u.hasDeposited).length} deposited accounts
                </div>
              </div>

              <div className="fintech-card-hover rounded-2xl p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">Approved Deposits</span>
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/12 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                    <ArrowDownLeft className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-extrabold text-emerald-400">
                  <AnimatedNumber value={totalApprovedDepositAmount} prefix="₹" decimals={0} />
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {approvedDeposits.length} confirmed deposits
                </div>
              </div>

              <div className="fintech-card-hover rounded-2xl p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">User Payouts</span>
                  <div className="w-8 h-8 rounded-xl bg-rose-500/12 border border-rose-500/20 flex items-center justify-center text-rose-400">
                    <ArrowUpRight className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-extrabold text-slate-100">
                  <AnimatedNumber value={totalCompletedWithdrawAmount} prefix="₹" decimals={0} />
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {completedWithdrawals.length} completed payouts
                </div>
              </div>

              <div className="fintech-card-hover rounded-2xl p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">Net Cash Flow</span>
                  <div className="w-8 h-8 rounded-xl bg-violet-500/12 border border-violet-500/20 flex items-center justify-center text-violet-400">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                </div>
                <div className={`text-2xl font-extrabold ${netPlatformCashFlow >= 0 ? 'text-blue-300' : 'text-rose-400'}`}>
                  <AnimatedNumber value={netPlatformCashFlow} prefix="₹" decimals={0} />
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Approved inflows − outflows
                </div>
              </div>
            </div>

            {/* Responsive Analytics Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="fintech-card rounded-2xl p-5">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-blue-400" />
                      <span>Platform Capital Flow</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">Deposits vs withdrawals vs pending queues</p>
                  </div>
                </div>
                <MiniBarChart
                  height={165}
                  data={[
                    { label: 'Deposits', value: totalApprovedDepositAmount, barClass: 'bg-gradient-to-t from-emerald-600/80 to-emerald-400' },
                    { label: 'Dep. Queue', value: totalPendingDepositAmount, barClass: 'bg-gradient-to-t from-amber-600/80 to-amber-400' },
                    { label: 'Withdrawals', value: totalCompletedWithdrawAmount, barClass: 'bg-gradient-to-t from-blue-600/80 to-blue-400' },
                    { label: 'Wth. Queue', value: totalPendingWithdrawAmount, barClass: 'bg-gradient-to-t from-rose-600/80 to-rose-400' }
                  ]}
                />
              </div>

              <div className="fintech-card rounded-2xl p-5">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Wallet className="w-4 h-4 text-violet-400" />
                      <span>Promoter Payout Pipeline</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">Live commission payout totals by status</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('promoter_payouts')}
                    className="text-[11px] font-semibold text-blue-400 hover:text-blue-300 flex items-center gap-1"
                  >
                    <span>Manage</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
                <MiniBarChart
                  height={165}
                  data={[
                    { label: 'Pending', value: payoutMetrics.pendingAmount, barClass: 'bg-gradient-to-t from-amber-600/80 to-amber-400' },
                    { label: 'Processing', value: payoutMetrics.processingAmount, barClass: 'bg-gradient-to-t from-blue-600/80 to-cyan-400' },
                    { label: 'Successful', value: payoutMetrics.successfulAmount, barClass: 'bg-gradient-to-t from-emerald-600/80 to-emerald-400' },
                    { label: 'Rejected', value: payoutMetrics.rejectedAmount, barClass: 'bg-gradient-to-t from-rose-600/80 to-rose-400' }
                  ]}
                />
              </div>
            </div>

            {/* Inflows vs Outflows Detailed Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Deposits Breakdown */}
              <div className="fintech-card border-slate-800/70 rounded-2xl p-5 shadow-xl">
                <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-2">
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <ArrowDownLeft className="w-4 h-4 text-emerald-400" />
                    <span>Deposits Queue &amp; Breakdown</span>
                  </h3>
                  <button
                    onClick={() => setActiveTab('deposits')}
                    className="text-[11px] text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1"
                  >
                    <span>View Tab</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-[#0d1424]/80 border border-slate-800/80">
                    <div>
                      <span className="text-xs font-bold text-amber-400 block">Pending Verification</span>
                      <span className="text-[11px] text-slate-400">{pendingDeposits.length} requests waiting</span>
                    </div>
                    <div className="text-right">
                      <span className="text-base font-black font-mono text-amber-400">
                        ₹{totalPendingDepositAmount.toLocaleString('en-IN')}
                      </span>
                      {pendingDeposits.length > 0 && (
                        <button
                          onClick={() => {
                            setDepositFilter('PENDING');
                            setActiveTab('deposits');
                          }}
                          className="block text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded mt-0.5 font-bold hover:bg-amber-500/30"
                        >
                          Review Now
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-[#0d1424]/80 border border-slate-800/80">
                    <div>
                      <span className="text-xs font-bold text-emerald-400 block">Approved &amp; Credited</span>
                      <span className="text-[11px] text-slate-400">{approvedDeposits.length} confirmed</span>
                    </div>
                    <span className="text-base font-black font-mono text-emerald-400">
                      ₹{totalApprovedDepositAmount.toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-[#0d1424]/80 border border-slate-800/80">
                    <div>
                      <span className="text-xs font-bold text-rose-400 block">Rejected / Failed</span>
                      <span className="text-[11px] text-slate-400">{rejectedDeposits.length} rejected</span>
                    </div>
                    <span className="text-base font-black font-mono text-rose-400">
                      ₹{totalRejectedDepositAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Withdrawals Breakdown */}
              <div className="fintech-card border-slate-800/70 rounded-2xl p-5 shadow-xl">
                <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-2">
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <ArrowUpRight className="w-4 h-4 text-rose-400" />
                    <span>Withdrawals Queue &amp; Liabilities</span>
                  </h3>
                  <button
                    onClick={() => setActiveTab('withdrawals')}
                    className="text-[11px] text-rose-400 hover:text-rose-300 font-bold flex items-center gap-1"
                  >
                    <span>View Tab</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-[#0d1424]/80 border border-slate-800/80">
                    <div>
                      <span className="text-xs font-bold text-amber-400 block">Pending Outstanding Payouts</span>
                      <span className="text-[11px] text-slate-400">{pendingWithdrawals.length} awaiting transfer</span>
                    </div>
                    <div className="text-right">
                      <span className="text-base font-black font-mono text-amber-400">
                        ₹{totalPendingWithdrawAmount.toLocaleString('en-IN')}
                      </span>
                      {pendingWithdrawals.length > 0 && (
                        <button
                          onClick={() => {
                            setWithdrawalFilter('PENDING');
                            setActiveTab('withdrawals');
                          }}
                          className="block text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded mt-0.5 font-bold hover:bg-amber-500/30"
                        >
                          Process Payouts
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-[#0d1424]/80 border border-slate-800/80">
                    <div>
                      <span className="text-xs font-bold text-emerald-400 block">Completed Payouts</span>
                      <span className="text-[11px] text-slate-400">{completedWithdrawals.length} sent successfully</span>
                    </div>
                    <span className="text-base font-black font-mono text-emerald-400">
                      ₹{totalCompletedWithdrawAmount.toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-[#0d1424]/80 border border-slate-800/80">
                    <div>
                      <span className="text-xs font-bold text-rose-400 block">Rejected &amp; Refunded</span>
                      <span className="text-[11px] text-slate-400">{rejectedWithdrawals.length} returned to player vault</span>
                    </div>
                    <span className="text-base font-black font-mono text-rose-400">
                      ₹{totalRejectedWithdrawAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Operational Summary Row: Promoters & Support */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="fintech-card border-slate-800/70 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-400 font-bold block">Promoter Network</span>
                  <span className="text-lg font-black text-white">{promoters.length} Registered Promoters</span>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Total Referred Volume: ₹{promoters.reduce((s, p) => s + (p.totalDepositsFromInvited || 0), 0).toLocaleString('en-IN')}
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab('promoters')}
                  className="px-3 py-1.5 rounded-xl bg-purple-950/60 border border-purple-500/40 text-purple-300 font-bold text-xs hover:bg-purple-900/80 transition"
                >
                  Manage Promoters
                </button>
              </div>

              <div className="fintech-card border-slate-800/70 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-400 font-bold block">Live Support Tickets</span>
                  <span className="text-lg font-black text-white">{supportChats.length} Active User Conversations</span>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Instant 24/7 manual VIP resolution terminal
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab('support')}
                  className="px-3 py-1.5 rounded-xl bg-cyan-950/60 border border-cyan-500/40 text-cyan-300 font-bold text-xs hover:bg-cyan-900/80 transition"
                >
                  Open Live Support
                </button>
              </div>
            </div>

            {/* Recent Live Platform Activity Stream */}
            <div className="fintech-card border-slate-800/70 rounded-2xl p-5 shadow-xl">
              <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-400" />
                    <span>Real-Time Database Activity Feed</span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Latest registered players, deposit submissions, and withdrawal requests
                  </p>
                </div>
                <span className="text-xs text-slate-500 font-mono">Live updates</span>
              </div>

              {recentActivities.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">No recent events recorded in database.</p>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {recentActivities.map((act) => {
                    const isDep = act.type === 'DEPOSIT';
                    const isWth = act.type === 'WITHDRAWAL';
                    const isReg = act.type === 'REGISTRATION';

                    return (
                      <div key={act.id} className="py-2.5 flex items-center justify-between text-xs hover:bg-[#131b2e]/40 px-2 rounded-lg transition">
                        <div className="flex items-center space-x-3">
                          <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            isDep ? 'bg-emerald-500/20 text-emerald-400' :
                            isWth ? 'bg-rose-500/20 text-rose-400' :
                            'bg-cyan-500/20 text-cyan-400'
                          }`}>
                            {isDep && <ArrowDownLeft className="w-4 h-4" />}
                            {isWth && <ArrowUpRight className="w-4 h-4" />}
                            {isReg && <Users className="w-4 h-4" />}
                          </div>
                          <div>
                            <span className="font-bold text-white block">{act.title}</span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {act.userPhone} • {act.timestamp ? new Date(act.timestamp).toLocaleTimeString() : 'Recent'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center space-x-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            (act.status === 'APPROVED' || act.status === 'COMPLETED' || act.status === 'CONFIRMED' || act.status === 'UNLOCKED')
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/30'
                              : act.status === 'REJECTED'
                              ? 'bg-rose-950 text-rose-400 border border-rose-500/30'
                              : 'bg-amber-950 text-amber-400 border border-amber-500/30'
                          }`}>
                            {act.status}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* DEPOSITS TAB */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'deposits' && (
          <div className="fintech-card border-slate-800/70 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <ArrowDownLeft className="w-5 h-5 text-emerald-400" />
                  <span>Manual UPI Deposit Verifications</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Confirm genuine UTR references to credit user wallet and release promoter commissions.
                </p>
              </div>
              <span className="text-xs text-emerald-400 font-mono bg-emerald-950/60 border border-emerald-500/30 px-2.5 py-1 rounded-xl self-start sm:self-auto">
                {deposits.length} Total DB Records
              </span>
            </div>

            {/* Filter Pills & Search */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar">
                {[
                  { id: 'ALL', label: `All (${deposits.length})` },
                  { id: 'PENDING', label: `Pending (${pendingDeposits.length})`, count: pendingDeposits.length },
                  { id: 'APPROVED', label: `Approved (${approvedDeposits.length})` },
                  { id: 'REJECTED', label: `Rejected (${rejectedDeposits.length})` }
                ].map(f => (
                  <button
                    key={f.id}
                    onClick={() => { setDepositFilter(f.id); setDepositPage(1); }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 ${
                      depositFilter === f.id
                        ? 'bg-emerald-500 text-slate-950 font-black'
                        : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800'
                    }`}
                  >
                    <span>{f.label}</span>
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={depositSearch}
                  onChange={(e) => { setDepositSearch(e.target.value); setDepositPage(1); }}
                  placeholder="Search by UTR or Phone..."
                  className="w-full sm:w-64 bg-[#0b1220] border border-slate-700/70 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {/* Summary Stat Pill & Bulk Selection Controls */}
            <div className="bg-[#131b2e] px-3.5 py-2.5 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2 text-slate-300">
              <div className="flex items-center gap-3">
                <span>Showing {filteredDeposits.length} deposit entries</span>
                {pendingDeposits.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const pendingIds = filteredDeposits.filter(d => d.status === 'PENDING').map(d => d.id);
                      const allPicked = pendingIds.length > 0 && pendingIds.every(id => selectedDepositIds.includes(id));
                      setSelectedDepositIds(allPicked ? [] : pendingIds);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#0b1220] border border-slate-700 hover:border-blue-400 text-[11px] font-bold text-blue-300 transition"
                  >
                    {selectedDepositIds.length > 0 ? `Clear Selection (${selectedDepositIds.length})` : 'Select All Pending'}
                  </button>
                )}
              </div>
              <span className="tabular-nums-mono font-bold text-emerald-400">
                Filtered Volume: {formatCurrency(filteredDeposits.reduce((s, d) => s + (Number(d.amount) || 0), 0), { decimals: 0 })}
              </span>
            </div>

            {selectedDepositIds.length > 0 && (
              <div className="fintech-card border-blue-500/35 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 animate-fade-in">
                <span className="text-xs font-bold text-white">
                  {selectedDepositIds.length} pending deposit(s) selected
                  {bulkProgress && ` • ${bulkProgress.label}: ${bulkProgress.done}/${bulkProgress.total}`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(bulkProgress)}
                    onClick={() => {
                      const targets = [...selectedDepositIds];
                      setConfirmationModal({
                        title: `Bulk Approve ${targets.length} Deposits`,
                        message: `Approve ${targets.length} selected pending deposits and credit player wallets + 20% promoter commissions?`,
                        onConfirm: async () => {
                          setBulkProgress({ done: 0, total: targets.length, label: 'Approving' });
                          for (let i = 0; i < targets.length; i++) {
                            try { await storage.approveDeposit(targets[i]); } catch {}
                            setBulkProgress({ done: i + 1, total: targets.length, label: 'Approving' });
                          }
                          setBulkProgress(null);
                          setSelectedDepositIds([]);
                          showToast(`Bulk approved ${targets.length} deposit(s).`, 'success');
                          await loadData();
                        }
                      });
                    }}
                    className="btn-success px-3 py-1.5 text-xs font-bold"
                  >
                    Bulk Approve
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(bulkProgress)}
                    onClick={() => {
                      const targets = [...selectedDepositIds];
                      setConfirmationModal({
                        title: `Bulk Reject ${targets.length} Deposits`,
                        message: `Reject ${targets.length} selected pending deposits as unverified UTR?`,
                        onConfirm: async () => {
                          setBulkProgress({ done: 0, total: targets.length, label: 'Rejecting' });
                          for (let i = 0; i < targets.length; i++) {
                            try { await storage.rejectDeposit(targets[i], 'Bulk admin verification rejection'); } catch {}
                            setBulkProgress({ done: i + 1, total: targets.length, label: 'Rejecting' });
                          }
                          setBulkProgress(null);
                          setSelectedDepositIds([]);
                          showToast(`Bulk rejected ${targets.length} deposit(s).`, 'info');
                          await loadData();
                        }
                      });
                    }}
                    className="btn-danger px-3 py-1.5 text-xs font-bold"
                  >
                    Bulk Reject
                  </button>
                </div>
              </div>
            )}

            {/* Table */}
            {filteredDeposits.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-10">No deposit entries matching filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#131b2e] text-slate-400 border-b border-slate-800 uppercase font-mono">
                    <tr>
                      <th className="p-3 w-8">Pick</th>
                      <th className="p-3">Player / Date</th>
                      <th className="p-3">Amount</th>
                      <th className="p-3">12-Digit UTR</th>
                      <th className="p-3">Proof Screenshot</th>
                      <th className="p-3">Promoter</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredDeposits
                      .slice((depositPage - 1) * itemsPerPage, depositPage * itemsPerPage)
                      .map((dep) => (
                        <tr key={dep.id} className="hover:bg-[#131b2e]/50">
                          <td className="p-3">
                            {dep.status === 'PENDING' && (
                              <input
                                type="checkbox"
                                aria-label={`Select deposit ${dep.id}`}
                                checked={selectedDepositIds.includes(dep.id)}
                                onChange={(e) => {
                                  setSelectedDepositIds((prev) =>
                                    e.target.checked ? [...prev, dep.id] : prev.filter((x) => x !== dep.id)
                                  );
                                }}
                                className="rounded border-slate-600 bg-[#0b1220] text-blue-500"
                              />
                            )}
                          </td>
                          <td className="p-3">
                            <span className="tabular-nums-mono font-bold text-white block">{dep.userPhone}</span>
                            <span className="text-[11px] text-slate-500">
                              {formatDateTime(dep.createdAt)}
                            </span>
                          </td>
                          <td className="p-3 font-mono font-black text-emerald-400 text-sm">
                            ₹{dep.amount}
                          </td>
                          <td className="p-3">
                            <div className="flex items-center space-x-1.5">
                              <span className="font-mono text-cyan-300 font-bold select-all">{dep.utr}</span>
                              {dep.utr && dep.utr !== 'N/A' && (
                                <button
                                  onClick={() => copyToClipboard(dep.utr)}
                                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
                                  title="Copy UTR"
                                >
                                  {copiedText === dep.utr ? (
                                    <Check className="w-3 h-3 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="p-3">
                            {(dep.screenshotUrl || dep.hasScreenshot) ? (
                              <button
                                onClick={() => openDepositProof(dep)}
                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-300 font-bold text-[11px] flex items-center space-x-1"
                              >
                                <Eye className="w-3 h-3" />
                                <span>View SS</span>
                              </button>
                            ) : (
                              <span className="text-slate-500">No Image</span>
                            )}
                          </td>
                          <td className="p-3 font-mono text-purple-400">
                            {dep.promoterCode || '—'}
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              (dep.status === 'APPROVED' || dep.status === 'CONFIRMED') ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40' :
                              dep.status === 'REJECTED' ? 'bg-rose-950 text-rose-400 border border-rose-500/40' : 'bg-amber-950 text-amber-400 border border-amber-500/40'
                            }`}>
                              {(dep.status === 'APPROVED' || dep.status === 'CONFIRMED') ? 'CONFIRMED' : dep.status}
                            </span>
                            {dep.rejectionReason && (
                              <span className="block text-[9px] text-rose-400 mt-0.5 max-w-[120px] truncate" title={dep.rejectionReason}>
                                {dep.rejectionReason}
                              </span>
                            )}
                          </td>
                          <td className="p-3">
                            {dep.status === 'PENDING' ? (
                              <div className="flex items-center space-x-1.5">
                                <button
                                  onClick={() => handleApproveDeposit(dep.id)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center space-x-1 shadow"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Confirm</span>
                                </button>
                                <button
                                  onClick={() => openRejectionModal('deposit', dep.id, 'Invalid UTR reference or payment screenshot')}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] flex items-center space-x-1"
                                >
                                  <XCircle className="w-3 h-3" />
                                  <span>Reject</span>
                                </button>
                              </div>
                            ) : (
                              <span className="text-slate-500 text-[11px]">Processed</span>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {filteredDeposits.length > itemsPerPage && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                <span className="text-slate-500">
                  Page {depositPage} of {Math.ceil(filteredDeposits.length / itemsPerPage)}
                </span>
                <div className="flex items-center space-x-2">
                  <button
                    disabled={depositPage === 1}
                    onClick={() => setDepositPage(p => p - 1)}
                    className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 disabled:opacity-30"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    disabled={depositPage >= Math.ceil(filteredDeposits.length / itemsPerPage)}
                    onClick={() => setDepositPage(p => p + 1)}
                    className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 disabled:opacity-30"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* WITHDRAWALS TAB */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'withdrawals' && (
          <div className="fintech-card border-slate-800/70 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <ArrowUpRight className="w-5 h-5 text-rose-400" />
                  <span>Manual Withdrawal Requests</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Process UPI transfers to verified players. Rejection automatically refunds held balances.
                </p>
              </div>
              <span className="text-xs text-rose-400 font-mono bg-rose-950/60 border border-rose-500/30 px-2.5 py-1 rounded-xl self-start sm:self-auto">
                {withdrawals.length} Total DB Records
              </span>
            </div>

            {/* Filter Pills & Search */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar">
                {[
                  { id: 'ALL', label: `All (${withdrawals.length})` },
                  { id: 'PENDING', label: `Pending (${pendingWithdrawals.length})`, count: pendingWithdrawals.length },
                  { id: 'COMPLETED', label: `Completed (${completedWithdrawals.length})` },
                  { id: 'REJECTED', label: `Rejected (${rejectedWithdrawals.length})` }
                ].map(f => (
                  <button
                    key={f.id}
                    onClick={() => { setWithdrawalFilter(f.id); setWithdrawalPage(1); }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 ${
                      withdrawalFilter === f.id
                        ? 'bg-rose-500 text-slate-950 font-black'
                        : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800'
                    }`}
                  >
                    <span>{f.label}</span>
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={withdrawalSearch}
                  onChange={(e) => { setWithdrawalSearch(e.target.value); setWithdrawalPage(1); }}
                  placeholder="Search by UPI or Phone..."
                  className="w-full sm:w-64 bg-[#0b1220] border border-slate-700/70 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>

            {/* Summary Stat Pill */}
            <div className="bg-[#131b2e] px-3.5 py-2 rounded-xl text-xs flex items-center justify-between text-slate-300">
              <span>Showing {filteredWithdrawals.length} withdrawal entries</span>
              <span className="font-mono font-bold text-rose-400">
                Filtered Volume: ₹{filteredWithdrawals.reduce((s, w) => s + (Number(w.amount) || 0), 0).toLocaleString('en-IN')}
              </span>
            </div>

            {/* Table */}
            {filteredWithdrawals.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-10">No withdrawal requests matching filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#131b2e] text-slate-400 border-b border-slate-800 uppercase font-mono">
                    <tr>
                      <th className="p-3">Player / Date</th>
                      <th className="p-3">Amount</th>
                      <th className="p-3">UPI ID / Details</th>
                      <th className="p-3">Player QR</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredWithdrawals
                      .slice((withdrawalPage - 1) * itemsPerPage, withdrawalPage * itemsPerPage)
                      .map((wth) => (
                        <tr key={wth.id} className="hover:bg-[#131b2e]/50">
                          <td className="p-3">
                            <span className="font-mono font-bold text-white block">{wth.userPhone}</span>
                            <span className="text-[10px] text-slate-500">
                              {wth.createdAt ? new Date(wth.createdAt).toLocaleString() : 'N/A'}
                            </span>
                          </td>
                          <td className="p-3 font-mono font-black text-rose-400 text-sm">
                            ₹{wth.amount}
                          </td>
                          <td className="p-3">
                            <div className="flex items-center space-x-1.5">
                              <span className="font-mono text-slate-200 font-bold select-all">{wth.upiId}</span>
                              {wth.upiId && (
                                <button
                                  onClick={() => copyToClipboard(wth.upiId)}
                                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
                                  title="Copy UPI ID"
                                >
                                  {copiedText === wth.upiId ? (
                                    <Check className="w-3 h-3 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="p-3">
                            {(wth.qrUrl || wth.hasQr) ? (
                              <button
                                onClick={() => openWithdrawalQr(wth)}
                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-300 font-bold text-[11px] flex items-center space-x-1"
                              >
                                <Eye className="w-3 h-3" />
                                <span>View QR</span>
                              </button>
                            ) : (
                              <span className="text-slate-500">None</span>
                            )}
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              (wth.status === 'COMPLETED' || wth.status === 'CONFIRMED') ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40' :
                              wth.status === 'REJECTED' ? 'bg-rose-950 text-rose-400 border border-rose-500/40' : 'bg-amber-950 text-amber-400 border border-amber-500/40'
                            }`}>
                              {(wth.status === 'COMPLETED' || wth.status === 'CONFIRMED') ? 'CONFIRMED' : wth.status}
                            </span>
                            {wth.rejectionReason && (
                              <span className="block text-[9px] text-rose-400 mt-0.5 max-w-[120px] truncate" title={wth.rejectionReason}>
                                {wth.rejectionReason}
                              </span>
                            )}
                          </td>
                          <td className="p-3">
                            {wth.status === 'PENDING' ? (
                              <div className="flex items-center space-x-1.5">
                                <button
                                  onClick={() => handleApproveWithdrawal(wth.id)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shadow"
                                >
                                  Confirm Sent
                                </button>
                                <button
                                  onClick={() => openRejectionModal('withdrawal', wth.id, 'Incorrect UPI details or payment returned')}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px]"
                                >
                                  Reject &amp; Refund
                                </button>
                              </div>
                            ) : (
                              <span className="text-slate-500 text-[11px]">Completed</span>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {filteredWithdrawals.length > itemsPerPage && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                <span className="text-slate-500">
                  Page {withdrawalPage} of {Math.ceil(filteredWithdrawals.length / itemsPerPage)}
                </span>
                <div className="flex items-center space-x-2">
                  <button
                    disabled={withdrawalPage === 1}
                    onClick={() => setWithdrawalPage(p => p - 1)}
                    className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 disabled:opacity-30"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    disabled={withdrawalPage >= Math.ceil(filteredWithdrawals.length / itemsPerPage)}
                    onClick={() => setWithdrawalPage(p => p + 1)}
                    className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 disabled:opacity-30"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* PLAYERS / USERS TAB */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'users' && (
          <div className="fintech-card border-slate-800/70 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-emerald-400" />
                  <span>Registered Player Accounts</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Complete directory of players with wallet balances, wagering status, and transaction ledgers.
                </p>
              </div>
              <span className="text-xs text-white font-mono bg-slate-800 border border-slate-700 px-2.5 py-1 rounded-xl self-start sm:self-auto">
                {users.length} Registered Accounts
              </span>
            </div>

            {/* Filter and Search Controls */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar">
                {[
                  { id: 'ALL', label: 'All Players' },
                  { id: 'DEPOSITED', label: 'Deposited (Unlocked)' },
                  { id: 'LOCKED', label: 'Bonus Locked' },
                  { id: 'HIGH_BALANCE', label: 'High Balance (≥₹1k)' }
                ].map(f => (
                  <button
                    key={f.id}
                    onClick={() => { setUserFilter(f.id); setUserPage(1); }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 ${
                      userFilter === f.id
                        ? 'bg-emerald-500 text-slate-950 font-black'
                        : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800'
                    }`}
                  >
                    <span>{f.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center space-x-2">
                <select
                  value={userSort}
                  onChange={(e) => setUserSort(e.target.value)}
                  className="bg-[#0b1220] border border-slate-700/70 rounded-xl px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-emerald-500"
                >
                  <option value="NEWEST">Newest Registered</option>
                  <option value="OLDEST">Oldest Registered</option>
                  <option value="BALANCE_DESC">Highest Balance</option>
                  <option value="DEPOSITED_DESC">Highest Deposited</option>
                </select>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => { setUserSearch(e.target.value); setUserPage(1); }}
                    placeholder="Search phone or ID..."
                    className="w-40 sm:w-48 bg-[#0b1220] border border-slate-700/70 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            </div>

            {/* Table */}
            {filteredPlayers.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-10">No players match the chosen filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#131b2e] text-slate-400 border-b border-slate-800 uppercase font-mono">
                    <tr>
                      <th className="p-3">Phone &amp; User ID</th>
                      <th className="p-3">Wallet Balance</th>
                      <th className="p-3">Account Status</th>
                      <th className="p-3">Total In</th>
                      <th className="p-3">Total Out</th>
                      <th className="p-3">Referrer</th>
                      <th className="p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredPlayers
                      .slice((userPage - 1) * itemsPerPage, userPage * itemsPerPage)
                      .map((u) => (
                        <tr key={u.id} className="hover:bg-[#131b2e]/50">
                          <td className="p-3">
                            <span className="font-mono font-bold text-white block">{u.phone}</span>
                            <span className="text-[10px] text-slate-500 font-mono">
                              {u.id} • {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : 'N/A'}
                            </span>
                          </td>
                          <td className="p-3 font-mono font-black text-emerald-400 text-sm">
                            ₹{Number(u.walletBalance || 0).toFixed(2)}
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              u.hasDeposited 
                                ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/30' 
                                : 'bg-amber-950/80 text-amber-300 border border-amber-500/30'
                            }`}>
                              {u.hasDeposited ? 'YES (Unlocked)' : 'NO (Bonus Lock)'}
                            </span>
                          </td>
                          <td className="p-3 font-mono text-slate-300">
                            ₹{Number(u.totalDeposited || 0).toLocaleString()}
                          </td>
                          <td className="p-3 font-mono text-slate-300">
                            ₹{Number(u.totalWithdrawn || 0).toLocaleString()}
                          </td>
                          <td className="p-3 font-mono text-cyan-400">
                            {u.referredBy || 'Direct'}
                          </td>
                          <td className="p-3">
                            <button
                              onClick={() => setSelectedPlayer(u)}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 font-bold text-[11px] flex items-center space-x-1"
                            >
                              <Wallet className="w-3 h-3" />
                              <span>View Ledger</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {filteredPlayers.length > itemsPerPage && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                <span className="text-slate-500">
                  Page {userPage} of {Math.ceil(filteredPlayers.length / itemsPerPage)}
                </span>
                <div className="flex items-center space-x-2">
                  <button
                    disabled={userPage === 1}
                    onClick={() => setUserPage(p => p - 1)}
                    className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 disabled:opacity-30"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    disabled={userPage >= Math.ceil(filteredPlayers.length / itemsPerPage)}
                    onClick={() => setUserPage(p => p + 1)}
                    className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 disabled:opacity-30"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* PROMOTERS TAB */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'promoters' && (
          <div className="fintech-card border-slate-800/70 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-purple-400" />
                  <span>Promoter &amp; Influencer Network (20% Revenue Share)</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Promoters earn 20% commission on every verified deposit made by referred players.
                </p>
              </div>
              <span className="text-xs text-purple-400 font-mono bg-purple-950/60 border border-purple-500/30 px-2.5 py-1 rounded-xl self-start sm:self-auto">
                {promoters.length} Registered Promoters
              </span>
            </div>

            {/* Search */}
            <div className="flex justify-between items-center">
              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={promoterSearch}
                  onChange={(e) => setPromoterSearch(e.target.value)}
                  placeholder="Search handle, phone or code..."
                  className="w-full bg-[#0b1220] border border-slate-700/70 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="flex flex-wrap gap-3 text-xs font-mono">
                <span className="text-purple-300">
                  Available Balance: ₹{promoters.reduce((s, p) => s + (Number(p.commissionBalance) || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
                <span className="text-amber-300">
                  Pending Payouts: ₹{(payoutMetrics.pendingAmount + payoutMetrics.processingAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
                <span className="text-emerald-300">
                  Paid Out: ₹{payoutMetrics.successfulAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {filteredPromoters.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-10">No promoters found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#131b2e] text-slate-400 border-b border-slate-800 uppercase font-mono">
                    <tr>
                      <th className="p-3">Promoter Handle</th>
                      <th className="p-3">Invite Code</th>
                      <th className="p-3">Users Invited</th>
                      <th className="p-3">Deposit Volume</th>
                      <th className="p-3">Commission Wallet</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredPromoters.map((p) => {
                      const codeUpper = String(p.code || '').toUpperCase();
                      const liveRefCount = Math.max(
                        users.filter(u => String(u.referredBy || '').toUpperCase() === codeUpper).length,
                        Number(p.totalInvited || 0)
                      );
                      const liveApprovedDepSum = Number(
                        deposits
                          .filter(d => d.status === 'APPROVED' && String(d.promoterCode || '').toUpperCase() === codeUpper)
                          .reduce((s, d) => s + Number(d.amount || 0), 0)
                          .toFixed(2)
                      );
                      const liveDepVol = Math.max(liveApprovedDepSum, Number(p.totalDepositsFromInvited || 0));
                      return (
                        <tr key={p.id} className="hover:bg-[#131b2e]/50">
                          <td className="p-3">
                            <span className="font-bold text-white block">{p.socialUsername}</span>
                            <span className="text-[10px] text-slate-400 font-mono">{p.phone} • {p.id}</span>
                          </td>
                          <td className="p-3 font-mono font-black text-cyan-400">
                            {p.code}
                          </td>
                          <td className="p-3 font-bold text-white">
                            {liveRefCount}
                          </td>
                          <td className="p-3 font-mono text-slate-300">
                            ₹{liveDepVol.toLocaleString('en-IN')}
                          </td>
                          <td className="p-3 font-mono font-black text-purple-400 text-sm">
                            ₹{Number(p.commissionBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Quick Link to Full Promoter Payout Management */}
            <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-white">Promoter Commission Payout Requests</h3>
                <p className="text-[11px] text-slate-400">
                  {payoutMetrics.pendingCount} Pending • {payoutMetrics.processingCount} Processing • {payoutMetrics.successfulCount} Successful • {payoutMetrics.rejectedCount} Rejected
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('promoter_payouts')}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs transition flex items-center gap-1.5 self-start sm:self-auto"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Open Payout Management ({payoutMetrics.activeCount} Active)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* PROMOTER PAYOUT MANAGEMENT TAB */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'promoter_payouts' && (
          <div className="space-y-4">
            {/* Toast Feedback Banner */}
            {payoutToast && (
              <div className={`p-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
                payoutToast.type === 'success'
                  ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300'
                  : 'bg-rose-950/80 border-rose-500/40 text-rose-300'
              }`}>
                <span className="flex items-center gap-2">
                  {payoutToast.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                  <span>{payoutToast.text}</span>
                </span>
                <button type="button" onClick={() => setPayoutToast(null)} className="text-slate-400 hover:text-white">
                  <XCircle className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Header & KPI Cards */}
            <div className="fintech-card rounded-2xl p-4 sm:p-5 space-y-4 animate-fade-up">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <h2 className="text-base font-black text-white flex items-center gap-2">
                    <Wallet className="w-5 h-5 text-purple-400" />
                    <span>Promoter Payout Management</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Review, process, approve, or reject promoter commission withdrawals. Status changes sync immediately to promoter dashboards.
                  </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <span className={`text-[10px] font-mono px-2.5 py-1 rounded-full border font-bold ${
                    payoutStorageMode === 'table'
                      ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                      : 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                  }`}>
                    {payoutStorageMode === 'table' ? 'DB Table: promoter_withdrawals' : 'Fallback DB Sync (Run SQL migration for dedicated table)'}
                  </span>
                  <button
                    type="button"
                    onClick={() => loadData(false)}
                    disabled={isRefreshing}
                    className="p-2 rounded-xl bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-300 transition"
                    title="Refresh payout requests"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-purple-400' : ''}`} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3 rounded-2xl bg-amber-950/30 border border-amber-500/30">
                  <span className="text-[10px] font-black uppercase text-amber-300 block">Pending Review</span>
                  <span className="text-xl font-black font-mono text-white">{payoutMetrics.pendingCount}</span>
                  <span className="text-[11px] font-mono text-amber-300 block">₹{payoutMetrics.pendingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="p-3 rounded-2xl bg-sky-950/30 border border-sky-500/30">
                  <span className="text-[10px] font-black uppercase text-sky-300 block">Processing</span>
                  <span className="text-xl font-black font-mono text-white">{payoutMetrics.processingCount}</span>
                  <span className="text-[11px] font-mono text-sky-300 block">₹{payoutMetrics.processingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-950/30 border border-emerald-500/30">
                  <span className="text-[10px] font-black uppercase text-emerald-300 block">Successful (Paid)</span>
                  <span className="text-xl font-black font-mono text-white">{payoutMetrics.successfulCount}</span>
                  <span className="text-[11px] font-mono text-emerald-300 block">₹{payoutMetrics.successfulAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="p-3 rounded-2xl bg-rose-950/30 border border-rose-500/30">
                  <span className="text-[10px] font-black uppercase text-rose-300 block">Rejected (Refunded)</span>
                  <span className="text-xl font-black font-mono text-white">{payoutMetrics.rejectedCount}</span>
                  <span className="text-[11px] font-mono text-rose-300 block">₹{payoutMetrics.rejectedAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
              </div>

              {/* Filters & Search */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {[
                    { id: 'ALL', label: `All (${enrichedPromoterPayouts.length})` },
                    { id: 'PENDING', label: `Pending (${payoutMetrics.pendingCount})` },
                    { id: 'PROCESSING', label: `Processing (${payoutMetrics.processingCount})` },
                    { id: 'SUCCESSFUL', label: `Successful (${payoutMetrics.successfulCount})` },
                    { id: 'REJECTED', label: `Rejected (${payoutMetrics.rejectedCount})` }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPromoterPayoutFilter(f.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase transition shrink-0 border ${
                        promoterPayoutFilter === f.id
                          ? 'bg-purple-600 text-white border-purple-400/60 shadow'
                          : 'bg-[#131b2e] text-slate-400 border-slate-700 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-80">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={promoterPayoutSearch}
                    onChange={(e) => setPromoterPayoutSearch(e.target.value)}
                    placeholder="Search Withdrawal ID, promoter name, phone, code..."
                    className="w-full bg-[#0b1220] border border-slate-700/70 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              {/* Requests Table (Desktop) & Cards (Mobile) */}
              {filteredPromoterPayouts.length === 0 ? (
                <div className="text-center py-12 bg-[#131b2e]/40 rounded-2xl border border-slate-800/70">
                  <Wallet className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-400">
                    {enrichedPromoterPayouts.length === 0
                      ? 'No promoter withdrawal requests in the database yet.'
                      : 'No withdrawal requests match your current filter/search.'}
                  </p>
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden lg:block overflow-x-auto rounded-2xl border border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#131b2e] text-slate-400 border-b border-slate-800 uppercase font-mono text-[10px]">
                        <tr>
                          <th className="p-3">Withdrawal ID &amp; Date</th>
                          <th className="p-3">Promoter Details</th>
                          <th className="p-3">Available Bal.</th>
                          <th className="p-3">Amount</th>
                          <th className="p-3">Payment Details</th>
                          <th className="p-3">Status</th>
                          <th className="p-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80 bg-[#0b1220]">
                        {filteredPromoterPayouts.map((pp) => {
                          const badgeClass =
                            pp.status === 'SUCCESSFUL'
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                              : pp.status === 'PROCESSING'
                              ? 'bg-sky-950 text-sky-300 border border-sky-500/40'
                              : pp.status === 'REJECTED'
                              ? 'bg-rose-950 text-rose-300 border border-rose-500/40'
                              : 'bg-amber-950 text-amber-300 border border-amber-500/40';
                          return (
                            <tr key={pp.id} className="hover:bg-[#131b2e]/60 align-top">
                              <td className="p-3">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono font-bold text-indigo-300">{pp.id}</span>
                                  <button
                                    type="button"
                                    onClick={() => copyToClipboard(pp.id)}
                                    className="text-slate-500 hover:text-white"
                                    title="Copy Withdrawal ID"
                                  >
                                    {copiedText === pp.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                  </button>
                                </div>
                                <span className="text-[10px] font-mono text-slate-400 block mt-0.5">
                                  {new Date(pp.createdAt).toLocaleString('en-IN')}
                                </span>
                                {pp.updatedAt && pp.updatedAt !== pp.createdAt && (
                                  <span className="text-[9px] font-mono text-slate-500 block">
                                    Upd: {new Date(pp.updatedAt).toLocaleString('en-IN')}
                                  </span>
                                )}
                              </td>
                              <td className="p-3">
                                <span className="font-bold text-white block">{pp.promoterName}</span>
                                <span className="text-[10px] font-mono text-slate-400 block">
                                  {pp.promoterPhone} • Code: <span className="text-cyan-400">{pp.promoterCode}</span>
                                </span>
                                <span className="text-[9px] font-mono text-slate-500 block">
                                  ID: {pp.promoterId}
                                </span>
                              </td>
                              <td className="p-3 font-mono text-purple-300 font-bold">
                                ₹{Number(pp.liveAvailableBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </td>
                              <td className="p-3 font-mono font-black text-white text-sm">
                                ₹{Number(pp.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </td>
                              <td className="p-3 max-w-[200px]">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono text-cyan-300 break-all">{pp.paymentDetails || pp.upiId}</span>
                                  <button
                                    type="button"
                                    onClick={() => copyToClipboard(pp.paymentDetails || pp.upiId)}
                                    className="text-slate-500 hover:text-white shrink-0"
                                    title="Copy Payment Details"
                                  >
                                    {copiedText === (pp.paymentDetails || pp.upiId) ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                  </button>
                                </div>
                                {pp.adminRemarks && (
                                  <span className="text-[10px] text-slate-400 block mt-1 line-clamp-2">
                                    Note: {pp.adminRemarks}
                                  </span>
                                )}
                              </td>
                              <td className="p-3">
                                <span className={`inline-block text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${badgeClass}`}>
                                  {pp.status}
                                </span>
                              </td>
                              <td className="p-3">
                                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => openPayoutDetail(pp)}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] flex items-center gap-1"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>Details</span>
                                  </button>
                                  {pp.status === 'PENDING' && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={payoutActionLoading}
                                        onClick={() => requestPromoterPayoutTransition(pp, 'PROCESSING')}
                                        className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold text-[11px]"
                                      >
                                        Start Processing
                                      </button>
                                      <button
                                        type="button"
                                        disabled={payoutActionLoading}
                                        onClick={() => requestPromoterPayoutTransition(pp, 'REJECTED')}
                                        className="px-2.5 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 disabled:opacity-50 text-rose-300 border border-rose-500/40 font-bold text-[11px]"
                                      >
                                        Reject
                                      </button>
                                    </>
                                  )}
                                  {pp.status === 'PROCESSING' && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={payoutActionLoading}
                                        onClick={() => requestPromoterPayoutTransition(pp, 'SUCCESSFUL')}
                                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-[11px]"
                                      >
                                        Mark Successful
                                      </button>
                                      <button
                                        type="button"
                                        disabled={payoutActionLoading}
                                        onClick={() => requestPromoterPayoutTransition(pp, 'REJECTED')}
                                        className="px-2.5 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 disabled:opacity-50 text-rose-300 border border-rose-500/40 font-bold text-[11px]"
                                      >
                                        Reject
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile / Tablet Cards */}
                  <div className="lg:hidden space-y-3">
                    {filteredPromoterPayouts.map((pp) => {
                      const badgeClass =
                        pp.status === 'SUCCESSFUL'
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                          : pp.status === 'PROCESSING'
                          ? 'bg-sky-950 text-sky-300 border border-sky-500/40'
                          : pp.status === 'REJECTED'
                          ? 'bg-rose-950 text-rose-300 border border-rose-500/40'
                          : 'bg-amber-950 text-amber-300 border border-amber-500/40';
                      return (
                        <div key={pp.id} className="p-3.5 bg-[#0d1424]/80 border border-slate-800/80 rounded-2xl text-xs space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="font-mono font-black text-white text-base">
                                ₹{Number(pp.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </span>
                              <span className="font-mono text-[10px] text-indigo-300 block">{pp.id}</span>
                            </div>
                            <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${badgeClass}`}>
                              {pp.status}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[11px] pt-2 border-t border-slate-800/80">
                            <div>
                              <span className="text-[10px] text-slate-500 uppercase font-bold block">Promoter</span>
                              <span className="font-bold text-white block">{pp.promoterName}</span>
                              <span className="font-mono text-[10px] text-slate-400">{pp.promoterPhone} • {pp.promoterCode}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 uppercase font-bold block">Available Balance</span>
                              <span className="font-mono font-bold text-purple-300">
                                ₹{Number(pp.liveAvailableBalance || 0).toFixed(2)}
                              </span>
                            </div>
                            <div className="col-span-2">
                              <span className="text-[10px] text-slate-500 uppercase font-bold block">Payment Details</span>
                              <span className="font-mono text-cyan-300 break-all">{pp.paymentDetails || pp.upiId}</span>
                            </div>
                            <div className="col-span-2 text-[10px] font-mono text-slate-400">
                              Requested: {new Date(pp.createdAt).toLocaleString('en-IN')}
                            </div>
                          </div>
                          {pp.adminRemarks && (
                            <p className="text-[11px] text-slate-300 bg-slate-900/70 border border-slate-700/70 rounded-xl p-2">
                              <strong>Remarks:</strong> {pp.adminRemarks}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => openPayoutDetail(pp)}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] flex items-center gap-1"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Details &amp; Remarks</span>
                            </button>
                            {pp.status === 'PENDING' && (
                              <>
                                <button
                                  type="button"
                                  disabled={payoutActionLoading}
                                  onClick={() => requestPromoterPayoutTransition(pp, 'PROCESSING')}
                                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-[11px]"
                                >
                                  Start Processing
                                </button>
                                <button
                                  type="button"
                                  disabled={payoutActionLoading}
                                  onClick={() => requestPromoterPayoutTransition(pp, 'REJECTED')}
                                  className="px-3 py-1.5 rounded-lg bg-rose-600/20 text-rose-300 border border-rose-500/40 font-bold text-[11px]"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {pp.status === 'PROCESSING' && (
                              <>
                                <button
                                  type="button"
                                  disabled={payoutActionLoading}
                                  onClick={() => requestPromoterPayoutTransition(pp, 'SUCCESSFUL')}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px]"
                                >
                                  Mark Successful
                                </button>
                                <button
                                  type="button"
                                  disabled={payoutActionLoading}
                                  onClick={() => requestPromoterPayoutTransition(pp, 'REJECTED')}
                                  className="px-3 py-1.5 rounded-lg bg-rose-600/20 text-rose-300 border border-rose-500/40 font-bold text-[11px]"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* LIVE CUSTOMER SUPPORT TAB */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'support' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 min-h-[420px] md:h-[min(600px,74dvh)]">
            {/* Conversation list */}
            <div className="fintech-card border-slate-800/70 rounded-2xl p-3 flex flex-col overflow-hidden">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">User Tickets</h3>
                <span className="text-[10px] font-mono bg-cyan-950 text-cyan-400 px-1.5 py-0.5 rounded">
                  {supportChats.length} open
                </span>
              </div>

              {/* Chat search */}
              <div className="relative mb-2">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={supportSearch}
                  onChange={(e) => setSupportSearch(e.target.value)}
                  placeholder="Filter tickets..."
                  className="w-full bg-[#0b1220] border border-slate-700/70 rounded-lg pl-8 pr-2 py-1 text-xs text-white placeholder-slate-500 focus:outline-none"
                />
              </div>

              <div className="flex-1 overflow-y-auto space-y-1.5 no-scrollbar">
                {filteredSupportChats.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">No support conversations found.</p>
                ) : (
                  filteredSupportChats.map((c) => {
                    const isSelected = selectedChatUser?.userId === c.userId;
                    const lastMsg = c.messages?.[c.messages.length - 1];

                    return (
                      <div
                        key={c.userId}
                        onClick={() => setSelectedChatUser(c)}
                        className={`p-2.5 rounded-xl cursor-pointer text-xs transition flex items-center justify-between ${
                          isSelected
                            ? 'bg-cyan-500/20 border border-cyan-500/50 text-white'
                            : 'bg-[#131b2e] hover:bg-slate-800 text-slate-300 border border-transparent'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <span className="font-mono font-bold block truncate">{c.userPhone || c.userId}</span>
                          <span className="text-[10px] text-slate-400 line-clamp-1">
                            {lastMsg?.text || 'No messages'}
                          </span>
                        </div>
                        <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0"></span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Chat Box */}
            <div className="md:col-span-2 fintech-card border-slate-800/70 rounded-2xl flex flex-col overflow-hidden">
              {selectedChatUser ? (
                <>
                  <div className="p-3 bg-[#131b2e] border-b border-slate-800 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <span>Chat with {selectedChatUser.userPhone || selectedChatUser.userId}</span>
                        <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                      </span>
                      <p className="text-[10px] text-slate-400">Live DB Conversation</p>
                    </div>
                    <button
                      onClick={() => handleDeleteChat(selectedChatUser.userId)}
                      className="p-1.5 rounded-lg bg-rose-950 hover:bg-rose-900 text-rose-400 text-xs flex items-center space-x-1"
                      title="Delete conversation after resolution"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>

                  {/* Messages Feed */}
                  <div className="flex-1 p-4 overflow-y-auto space-y-2.5">
                    {(selectedChatUser.messages || []).map((m) => {
                      const isAdmin = m.sender === 'admin';
                      return (
                        <div key={m.id || Math.random()} className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}>
                          <div className={`px-3 py-2 rounded-xl text-xs max-w-[80%] ${
                            isAdmin ? 'bg-cyan-600 text-white' : 'bg-[#1e293b] text-slate-200'
                          }`}>
                            {m.text}
                          </div>
                          <span className="text-[9px] text-slate-500 mt-0.5">
                            {isAdmin ? 'Admin' : 'Player'} • {m.time}
                          </span>
                        </div>
                      );
                    })}
                    <div ref={chatMessagesEndRef} />
                  </div>

                  {/* Quick Canned Replies */}
                  <div className="px-3 py-1.5 bg-[#0e1627] border-t border-slate-800 flex items-center space-x-1.5 overflow-x-auto no-scrollbar">
                    <span className="text-[10px] text-slate-500 shrink-0 font-bold">Quick:</span>
                    {[
                      'Checking your UTR right now, please wait 2 mins.',
                      'Withdrawal has been processed to your UPI successfully!',
                      'Please provide your 12-digit UTR and payment screenshot.',
                      'Your account has been fully verified. Happy gaming!'
                    ].map((canned, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleQuickCannedReply(canned)}
                        className="px-2 py-1 rounded-md bg-slate-800 hover:bg-cyan-900 text-slate-300 hover:text-cyan-200 text-[10px] whitespace-nowrap transition"
                      >
                        {canned}
                      </button>
                    ))}
                  </div>

                  {/* Reply Input */}
                  <form onSubmit={handleSendAdminReply} className="p-2.5 bg-[#131b2e] border-t border-slate-800 flex space-x-2">
                    <input
                      type="text"
                      value={adminReply}
                      onChange={(e) => setAdminReply(e.target.value)}
                      placeholder="Type admin resolution reply..."
                      className="flex-1 bg-[#0b1120] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                    />
                    <button
                      type="submit"
                      disabled={!adminReply.trim()}
                      className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-black font-bold text-xs rounded-xl flex items-center space-x-1"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-xs text-slate-500 gap-2">
                  <Headphones className="w-8 h-8 text-slate-600" />
                  <span>Select a user conversation from the left to resolve.</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* PROMOTIONS & RISK CONTROLS TAB */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'promotions' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            <div className="fintech-card border-slate-800/70 rounded-3xl p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-5">
                <div>
                  <h2 className="text-base font-black text-white flex items-center space-x-2">
                    <Sparkles className="w-5 h-5 text-cyan-400" />
                    <span>Promotional Policy &amp; Risk Controls</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Configure registration bonuses, mandatory wagering percentages, and Aviator/WinGo profit-limits.
                  </p>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-black uppercase ${
                  promoActive ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40' : 'bg-slate-800 text-slate-400'
                }`}>
                  {promoActive ? 'PROMOTIONS ACTIVE' : 'PROMOTIONS DISABLED'}
                </span>
              </div>

              {promoFeedback && (
                <div className={`p-3 rounded-xl mb-4 text-xs font-bold ${
                  promoFeedback.includes('✓') 
                    ? 'bg-emerald-950/80 border border-emerald-500/40 text-emerald-300' 
                    : promoFeedback.includes('⏳')
                    ? 'bg-cyan-950/80 border border-cyan-500/40 text-cyan-300'
                    : 'bg-rose-950/80 border border-rose-500/40 text-rose-300'
                }`}>
                  {promoFeedback}
                </div>
              )}

              <form onSubmit={handleSavePromotions} className="space-y-5">
                <div className="p-4 rounded-2xl bg-[#0b1220] border border-slate-700/70/60 flex items-center justify-between">
                  <div>
                    <span className="text-sm font-black text-white block">Promotional Welcome Program</span>
                    <span className="text-xs text-slate-400">Enable promotional bonus credits for new user accounts</span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={promoActive}
                      onChange={(e) => setPromoActive(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-500"></div>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Registration Bonus */}
                  <div>
                    <label className="text-xs font-bold text-slate-300 block mb-1">
                      Registration Bonus (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={signupBonus}
                      onChange={(e) => setSignupBonus(Number(e.target.value))}
                      className="w-full bg-[#0b1220] border border-slate-700/70 rounded-xl px-4 py-2.5 text-sm font-mono text-cyan-300 focus:outline-none focus:border-cyan-500"
                      required
                    />
                    <span className="text-[10px] text-slate-500 mt-1 block">Credited once to newly registered accounts (Default: ₹150)</span>
                  </div>

                  {/* Minimum Qualifying Deposit */}
                  <div>
                    <label className="text-xs font-bold text-slate-300 block mb-1">
                      Minimum Qualifying Deposit (₹)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={minQualifyingDeposit}
                      onChange={(e) => setMinQualifyingDeposit(Number(e.target.value))}
                      className="w-full bg-[#0b1220] border border-slate-700/70 rounded-xl px-4 py-2.5 text-sm font-mono text-emerald-300 focus:outline-none focus:border-cyan-500"
                      required
                    />
                    <span className="text-[10px] text-slate-500 mt-1 block">Required to unlock promotional withdrawal eligibility (Default: ₹100)</span>
                  </div>

                  {/* Wagering Percentage */}
                  <div>
                    <label className="text-xs font-bold text-slate-300 block mb-1">
                      Wagering Requirement Multiplier (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="500"
                      value={wageringPercentage}
                      onChange={(e) => setWageringPercentage(Number(e.target.value))}
                      className="w-full bg-[#0b1220] border border-slate-700/70 rounded-xl px-4 py-2.5 text-sm font-mono text-purple-300 focus:outline-none focus:border-cyan-500"
                      required
                    />
                    <span className="text-[10px] text-slate-500 mt-1 block">Percentage of qualifying wallet to wager before withdrawal (Default: 50%)</span>
                  </div>

                  {/* Aviator & WinGo Profit-Limit Multiplier */}
                  <div>
                    <label className="text-xs font-bold text-slate-300 block mb-1">
                      Aviator &amp; WinGo Profit-Limit Multiplier (×)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="1.0"
                      value={aviatorWingoLimitMultiplier}
                      onChange={(e) => setAviatorWingoLimitMultiplier(Number(e.target.value))}
                      className="w-full bg-[#0b1220] border border-slate-700/70 rounded-xl px-4 py-2.5 text-sm font-mono text-amber-300 focus:outline-none focus:border-cyan-500"
                      required
                    />
                    <span className="text-[10px] text-slate-500 mt-1 block">Threshold = Qualifying Deposit × Multiplier (Default: 3.0× = ₹300 for ₹100 deposit)</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 text-xs">
                  <span className="font-bold text-slate-300 block mb-1">Eligible Wagering Games</span>
                  <div className="flex flex-wrap gap-2">
                    {['Aviator', 'WinGo', 'Mines', 'Quantum Dice', 'Plinko', 'Neon Tower'].map(game => (
                      <span key={game} className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-bold">
                        ✓ {game}
                      </span>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3.5 bg-gradient-to-r from-cyan-400 to-sky-500 hover:from-cyan-300 hover:to-sky-400 text-slate-950 font-black rounded-2xl text-sm transition transform active:scale-95 shadow-lg shadow-cyan-500/25"
                >
                  Save Policy &amp; Synchronize to Live Network
                </button>
              </form>
            </div>

            {/* Audit Logs */}
            <div className="fintech-card border-slate-800/70 rounded-3xl p-6 shadow-xl">
              <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
                <h3 className="text-base font-black text-white flex items-center space-x-2">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  <span>Audit Logs &amp; Change History</span>
                </h3>
                <span className="text-xs text-slate-400 font-mono">
                  {(adminSettings?.auditLogs || []).length} Recorded Modifications
                </span>
              </div>

              {(adminSettings?.auditLogs || []).length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No policy changes logged yet. Any updates to promotional or limit settings will be recorded here.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#131b2e] text-slate-400 border-b border-slate-800 uppercase">
                      <tr>
                        <th className="p-2.5">Timestamp</th>
                        <th className="p-2.5">Admin</th>
                        <th className="p-2.5">Setting</th>
                        <th className="p-2.5">Previous</th>
                        <th className="p-2.5">New</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {(adminSettings.auditLogs || []).map((log) => (
                        <tr key={log.id} className="hover:bg-[#131b2e]/50">
                          <td className="p-2.5 font-mono text-slate-400 text-[11px]">
                            {new Date(log.timestamp).toLocaleString()}
                          </td>
                          <td className="p-2.5 font-bold text-cyan-400">
                            {log.admin}
                          </td>
                          <td className="p-2.5 font-bold text-white">
                            {log.setting}
                          </td>
                          <td className="p-2.5 font-mono text-rose-400">
                            {String(log.previousValue)}
                          </td>
                          <td className="p-2.5 font-mono text-emerald-400 font-bold">
                            {String(log.newValue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* PAYMENT SETTINGS & QR UPDATE TAB */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'qr' && (
          <div className="fintech-card border-slate-800/70 rounded-2xl p-6 shadow-xl max-w-xl mx-auto">
            <h2 className="text-base font-black text-white mb-1">Update Platform UPI QR &amp; Payee Details</h2>
            <p className="text-xs text-slate-400 mb-5">
              Strictly controls the exact QR code, UPI ID, payee name, and deposit bounds shown live on the Deposit Page.
            </p>

            {qrFeedback && (
              <div className={`mb-4 p-3 rounded-xl text-xs font-bold border ${
                qrFeedback.type === 'success'
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                  : 'bg-rose-950/60 border-rose-500/40 text-rose-300'
              }`}>
                {qrFeedback.text}
              </div>
            )}

            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">Official UPI ID</label>
                <input
                  type="text"
                  value={newUpiId}
                  onChange={(e) => { settingsEditedRef.current = true; setNewUpiId(e.target.value); }}
                  className="w-full bg-[#0b1220] border border-slate-700/70 rounded-xl px-4 py-2.5 text-sm font-mono text-cyan-300 focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">Payee Name (Shown below QR)</label>
                <input
                  type="text"
                  value={newPayeeName}
                  onChange={(e) => { settingsEditedRef.current = true; setNewPayeeName(e.target.value); }}
                  placeholder="SHYAM-U"
                  className="w-full bg-[#0b1220] border border-slate-700/70 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">Min Deposit (₹)</label>
                  <input
                    type="number"
                    min="10"
                    value={newMinDeposit}
                    onChange={(e) => { settingsEditedRef.current = true; setNewMinDeposit(e.target.value); }}
                    className="w-full bg-[#0b1220] border border-slate-700/70 rounded-xl px-4 py-2.5 text-sm font-mono text-emerald-300 focus:outline-none focus:border-cyan-500"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">Max Deposit (₹)</label>
                  <input
                    type="number"
                    min="100"
                    value={newMaxDeposit}
                    onChange={(e) => { settingsEditedRef.current = true; setNewMaxDeposit(e.target.value); }}
                    className="w-full bg-[#0b1220] border border-slate-700/70 rounded-xl px-4 py-2.5 text-sm font-mono text-emerald-300 focus:outline-none focus:border-cyan-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">Upload New UPI QR Image (JPG, PNG, WEBP)</label>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={handleQrUpload}
                  className="w-full text-xs text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-800 file:text-cyan-400 hover:file:bg-slate-700 cursor-pointer"
                />
                <div className="mt-3 flex items-center space-x-4">
                  <img
                    src={newQrImage || adminSettings.qrImageUrl}
                    alt="Current QR"
                    className="max-w-[140px] max-h-[140px] w-auto h-auto object-contain block"
                  />
                  <span className="text-xs text-slate-400">
                    {newQrImage ? 'New QR preview ready — click Save to publish' : 'Current active QR code shown to players'}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={qrSaving}
                className="w-full py-3 bg-cyan-500 hover:bg-cyan-400 text-black font-black rounded-xl text-sm transition shadow-lg shadow-cyan-500/20 disabled:opacity-60"
              >
                {qrSaving ? 'Saving to Database...' : 'Save & Apply to Players Deposit Page'}
              </button>
            </form>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* AUDIO & SOUND FX STUDIO TAB */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'audio' && (
          <div className="space-y-4">
            <div className="fintech-card border-slate-800/70 rounded-2xl p-5 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <h2 className="text-base font-black text-white flex items-center space-x-2">
                    <Volume2 className="w-5 h-5 text-cyan-400" />
                    <span>Dynamic Sound FX Studio</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Set each sound to <span className="text-slate-300 font-bold">Silent</span>, <span className="text-slate-300 font-bold">Default</span> synthesizer, or <span className="text-cyan-300 font-bold">Custom</span> (upload MP3/WAV/M4A ≤ 5 MB).
                  </p>
                </div>
                <button
                  onClick={handleResetAllSounds}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-rose-500 text-rose-300 font-bold text-xs transition flex items-center space-x-1 shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset All</span>
                </button>
              </div>

              {audioFeedback && (
                <div className="mt-3 p-3 rounded-xl bg-cyan-950/60 border border-cyan-500/40 text-cyan-300 text-xs font-bold text-center flex items-center justify-center space-x-2">
                  <Sparkles className="w-4 h-4 text-cyan-400 animate-spin" />
                  <span>{audioFeedback}</span>
                </div>
              )}

              {/* Sound Control Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                {[
                  { key: 'deposit',  title: 'Deposit Button Tap',          desc: 'Triggers when player taps the Deposit button',              accent: 'border-emerald-500/40 text-emerald-400' },
                  { key: 'withdraw', title: 'Withdraw Button Tap',         desc: 'Triggers when player submits a withdrawal request',         accent: 'border-rose-500/40 text-rose-400' },
                  { key: 'login',    title: 'User Login Sound',            desc: 'Plays when any player logs into their CRVPER account',      accent: 'border-blue-500/40 text-blue-400' },
                  { key: 'register', title: 'Registration Fanfare',        desc: 'Plays when a new player creates an account',               accent: 'border-purple-500/40 text-purple-400' },
                  { key: 'win',      title: 'Game Win Sound',              desc: 'Triumphant victory sound across all 6 games',               accent: 'border-amber-500/40 text-amber-400' },
                  { key: 'loss',     title: 'Game Loss Sound',             desc: 'Crash/thud when player loses a wager or hits a bomb',      accent: 'border-red-500/40 text-red-400' },
                  { key: 'cashout',  title: 'Jackpot Cashout',             desc: 'Coin shower when player cashes out in Aviator or Mines',   accent: 'border-cyan-500/40 text-cyan-400' },
                  { key: 'click',    title: 'UI Tap & Chip Sounds',        desc: 'Subtle feedback for buttons, bet chips, and controls',     accent: 'border-slate-600 text-slate-300' },
                ].map((item) => {
                  const mode = soundModes[item.key] || 'default';
                  const meta = customSoundMeta[item.key];

                  return (
                    <div
                      key={item.key}
                      className={`bg-[#0c1220] border ${item.accent} rounded-2xl p-4 flex flex-col gap-3 shadow-lg`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-sm font-black text-white">{item.title}</span>
                          <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{item.desc}</p>
                        </div>
                        <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          mode === 'silent'  ? 'bg-slate-900 text-slate-500 border border-slate-700' :
                          mode === 'custom'  ? 'bg-purple-950 text-purple-300 border border-purple-500/50' :
                                              'bg-cyan-950/60 text-cyan-300 border border-cyan-700/50'
                        }`}>
                          {mode === 'silent' ? '🔇 Silent' : mode === 'custom' ? '🎵 Custom' : '🔊 Default'}
                        </span>
                      </div>

                      {mode === 'custom' && meta && (
                        <div className="text-[11px] bg-purple-950/40 border border-purple-800/40 rounded-lg px-2.5 py-1.5 text-purple-300 flex items-center gap-1.5">
                          <Music className="w-3 h-3 shrink-0" />
                          <span className="truncate font-medium">{meta.name}</span>
                          <span className="text-purple-500 shrink-0">({(meta.size / 1048576).toFixed(2)} MB)</span>
                        </div>
                      )}
                      {mode === 'custom' && !meta && (
                        <div className="text-[11px] bg-amber-950/40 border border-amber-700/40 rounded-lg px-2.5 py-1.5 text-amber-400">
                          ⚠ No file uploaded yet — upload a file below
                        </div>
                      )}

                      <div className="flex items-center gap-1.5">
                        {['silent', 'default', 'custom'].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => handleSetSoundMode(item.key, m)}
                            className={`flex-1 py-1 rounded-lg text-[11px] font-black uppercase transition border ${
                              mode === m
                                ? m === 'silent'  ? 'bg-slate-700 border-slate-500 text-white' :
                                  m === 'custom'  ? 'bg-purple-700 border-purple-400 text-white' :
                                                    'bg-cyan-700 border-cyan-400 text-white'
                                : 'bg-slate-900 border-slate-700 text-slate-500 hover:border-slate-500 hover:text-slate-300'
                            }`}
                          >
                            {m === 'silent' ? '🔇' : m === 'custom' ? '🎵' : '🔊'} {m}
                          </button>
                        ))}
                      </div>

                      <div className="pt-1 border-t border-slate-800/60 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleTestSound(item.key)}
                          className="px-3 py-1.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-bold text-xs transition flex items-center space-x-1.5 active:scale-95"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Test</span>
                        </button>

                        <div className="flex items-center gap-1.5">
                          {mode === 'custom' && (
                            <label className="px-3 py-1.5 rounded-xl bg-purple-900/50 hover:bg-purple-800/60 border border-purple-600/50 text-purple-200 font-bold text-xs transition flex items-center space-x-1.5 cursor-pointer active:scale-95">
                              <Upload className="w-3.5 h-3.5" />
                              <span>{meta ? 'Change File' : 'Upload Audio'}</span>
                              <input
                                type="file"
                                accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files[0];
                                  if (file) handleUploadSound(item.key, file);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          )}

                          {(meta || mode !== 'default') && (
                            <button
                              type="button"
                              onClick={() => handleResetSound(item.key)}
                              className="p-1.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-400 hover:bg-rose-900 transition"
                              title="Reset sound"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </main>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* SCREENSHOT / PROOF VIEWER MODAL */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <AccessibleModal
        isOpen={Boolean(viewScreenshot)}
        onClose={() => setViewScreenshot(null)}
        labelledBy="admin-proof-modal-title"
        backdropClassName="bg-black/85 backdrop-blur-md"
        containerClassName="max-w-md w-full fintech-card rounded-2xl p-4 border-slate-700 shadow-2xl animate-modal-in"
      >
        <div className="flex justify-between items-center mb-3">
          <span id="admin-proof-modal-title" className="text-xs font-bold text-white flex items-center gap-1.5">
            <Eye className="w-4 h-4 text-cyan-400" />
            <span>Payment Proof / QR Image</span>
          </span>
          <button
            type="button"
            onClick={() => setViewScreenshot(null)}
            aria-label="Close payment proof preview"
            className="text-slate-400 hover:text-white p-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
          >
            <XCircle className="w-5 h-5" />
          </button>
        </div>
        <div className="bg-black/90 p-2 rounded-xl flex items-center justify-center min-h-[180px] max-h-[70vh] overflow-hidden">
          {proofLoading || viewScreenshot === 'loading' ? (
            <div className="flex flex-col items-center gap-2 text-slate-300 py-10">
              <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
              <span className="text-xs font-semibold">Loading payment proof...</span>
            </div>
          ) : (
            <img
              src={viewScreenshot}
              alt="Payment Proof"
              className="w-full max-h-[65vh] object-contain rounded-lg"
            />
          )}
        </div>
      </AccessibleModal>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* REJECTION REASON MODAL */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <AccessibleModal
        isOpen={Boolean(rejectionModal)}
        onClose={() => setRejectionModal(null)}
        labelledBy="admin-rejection-modal-title"
        backdropClassName="bg-black/80 backdrop-blur-md"
        containerClassName="fintech-card border-rose-500/35 rounded-2xl p-5 max-w-md w-full animate-modal-in"
      >
        {rejectionModal && (
          <>
            <div className="flex items-center justify-between mb-2">
              <h3 id="admin-rejection-modal-title" className="text-sm font-black text-white flex items-center gap-2">
                <XCircle className="w-4 h-4 text-rose-400" />
                <span>Reject {rejectionModal.type === 'deposit' ? 'Deposit Request' : 'Withdrawal Request'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setRejectionModal(null)}
                aria-label="Close rejection dialog"
                className="text-slate-400 hover:text-white rounded-lg p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
              >
                <XCircle className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-400 mb-4">
              {rejectionModal.type === 'deposit'
                ? 'Specify rejection reason for the player. Transaction will be marked REJECTED.'
                : 'Specify rejection reason. The withdrawal amount will be refunded directly to player wallet.'}
            </p>

            <div className="space-y-3">
              <div>
                <label htmlFor="admin-rejection-reason" className="text-[11px] font-bold text-slate-300 block mb-1">
                  Reason for Rejection
                </label>
                <input
                  id="admin-rejection-reason"
                  type="text"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Enter rejection reason..."
                  className="fintech-input text-xs focus:border-rose-500"
                  required
                />
              </div>

              {/* Canned Rejection Reasons */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Invalid UTR reference number',
                  'Payment screenshot unclear or cropped',
                  'Payment not received in official account',
                  'Incorrect UPI ID details',
                  'Duplicate transaction submission'
                ].map((reason, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setRejectionReason(reason)}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px]"
                  >
                    {reason}
                  </button>
                ))}
              </div>

              <div className="flex items-center space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectionModal(null)}
                  className="btn-ghost flex-1 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRejection}
                  className="btn-danger flex-1 py-2 text-xs font-bold"
                >
                  Confirm Rejection
                </button>
              </div>
            </div>
          </>
        )}
      </AccessibleModal>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* PLAYER DETAILS & LEDGER MODAL */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <AccessibleModal
        isOpen={Boolean(selectedPlayer)}
        onClose={() => setSelectedPlayer(null)}
        labelledBy="admin-player-modal-title"
        backdropClassName="bg-black/80 backdrop-blur-md"
        containerClassName="fintech-card border-blue-500/30 rounded-3xl p-5 sm:p-6 max-w-2xl w-full max-h-[90vh] flex flex-col animate-modal-in"
      >
        {selectedPlayer && (
          <>
            <div className="flex items-start justify-between border-b border-slate-800 pb-4">
              <div>
                <h3 id="admin-player-modal-title" className="text-base font-black text-white flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-emerald-400" />
                  <span>Player Vault &amp; Activity Ledger</span>
                </h3>
                <p className="text-xs text-slate-400 tabular-nums-mono mt-0.5">
                  Phone: {selectedPlayer.phone} • ID: {selectedPlayer.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlayer(null)}
                aria-label="Close player ledger dialog"
                className="p-1 rounded-lg text-slate-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-4 no-scrollbar">
              {/* Balances Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-[#0d1424]/80 border border-slate-800/80">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Total Balance</span>
                  <span className="text-base font-black font-mono text-emerald-400">
                    ₹{Number(selectedPlayer.walletBalance || 0).toFixed(2)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#0d1424]/80 border border-slate-800/80">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Deposit Cash</span>
                  <span className="text-base font-black font-mono text-cyan-300">
                    ₹{Number(selectedPlayer.depositBalance || 0).toFixed(2)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#0d1424]/80 border border-slate-800/80">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Bonus Locked</span>
                  <span className="text-base font-black font-mono text-amber-300">
                    ₹{Number(selectedPlayer.bonusBalance || 0).toFixed(2)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#0d1424]/80 border border-slate-800/80">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Winnings Vault</span>
                  <span className="text-base font-black font-mono text-purple-300">
                    ₹{Number(selectedPlayer.winningsBalance || 0).toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Promotional Wagering Progress */}
              <div className="p-4 rounded-xl bg-[#0d1424]/80 border border-slate-800/80 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-300">Promotional Wagering Status</span>
                  <span className="font-mono text-slate-400">
                    Wagered: ₹{selectedPlayer.wageringWagered || 0} / Req: ₹{selectedPlayer.wageringRequired || 0}
                  </span>
                </div>
                <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-800">
                  <div
                    className="bg-gradient-to-r from-emerald-500 to-cyan-400 h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, selectedPlayer.wageringRequired > 0 ? ((selectedPlayer.wageringWagered || 0) / selectedPlayer.wageringRequired) * 100 : 100)}%`
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Qualifying Deposit: ₹{selectedPlayer.qualifyingDeposit || 0}</span>
                  <span className={selectedPlayer.wageringRemaining === 0 ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                    {selectedPlayer.wageringRemaining === 0 ? '✓ Wagering Complete' : `₹${selectedPlayer.wageringRemaining} Remaining`}
                  </span>
                </div>
              </div>

              {/* Player Deposits History */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-white block uppercase tracking-wider">
                  Deposit Submissions ({deposits.filter(d => d.userId === selectedPlayer.id).length})
                </span>
                <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-800 bg-[#0c1220]">
                  {deposits.filter(d => d.userId === selectedPlayer.id).length === 0 ? (
                    <p className="text-[11px] text-slate-500 p-3">No deposits recorded for this player.</p>
                  ) : (
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-[#131b2e] text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="p-2">Date</th>
                          <th className="p-2">Amount</th>
                          <th className="p-2">UTR</th>
                          <th className="p-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {deposits.filter(d => d.userId === selectedPlayer.id).map(dep => (
                          <tr key={dep.id}>
                            <td className="p-2 text-slate-400 font-mono">{new Date(dep.createdAt).toLocaleDateString()}</td>
                            <td className="p-2 font-black font-mono text-emerald-400">₹{dep.amount}</td>
                            <td className="p-2 font-mono text-cyan-300">{dep.utr}</td>
                            <td className="p-2">
                              <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                                dep.status === 'APPROVED' ? 'bg-emerald-950 text-emerald-400' :
                                dep.status === 'REJECTED' ? 'bg-rose-950 text-rose-400' : 'bg-amber-950 text-amber-400'
                              }`}>
                                {dep.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Player Withdrawals History */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-white block uppercase tracking-wider">
                  Withdrawal Requests ({withdrawals.filter(w => w.userId === selectedPlayer.id).length})
                </span>
                <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-800 bg-[#0c1220]">
                  {withdrawals.filter(w => w.userId === selectedPlayer.id).length === 0 ? (
                    <p className="text-[11px] text-slate-500 p-3">No withdrawals recorded for this player.</p>
                  ) : (
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-[#131b2e] text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="p-2">Date</th>
                          <th className="p-2">Amount</th>
                          <th className="p-2">UPI ID</th>
                          <th className="p-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {withdrawals.filter(w => w.userId === selectedPlayer.id).map(wth => (
                          <tr key={wth.id}>
                            <td className="p-2 text-slate-400 font-mono">{new Date(wth.createdAt).toLocaleDateString()}</td>
                            <td className="p-2 font-black font-mono text-rose-400">₹{wth.amount}</td>
                            <td className="p-2 font-mono text-slate-300">{wth.upiId}</td>
                            <td className="p-2">
                              <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                                wth.status === 'COMPLETED' ? 'bg-emerald-950 text-emerald-400' :
                                wth.status === 'REJECTED' ? 'bg-rose-950 text-rose-400' : 'bg-amber-950 text-amber-400'
                              }`}>
                                {wth.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  const chat = supportChats.find(c => c.userId === selectedPlayer.id);
                  if (chat) {
                    setSelectedChatUser(chat);
                  } else {
                    setSelectedChatUser({
                      userId: selectedPlayer.id,
                      userPhone: selectedPlayer.phone,
                      messages: []
                    });
                  }
                  setSelectedPlayer(null);
                  setActiveTab('support');
                }}
                className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold text-xs flex items-center space-x-1.5"
              >
                <Headphones className="w-3.5 h-3.5" />
                <span>Open Live Support Chat With Player</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedPlayer(null)}
                className="btn-ghost px-4 py-2 text-xs font-bold"
              >
                Close
              </button>
            </div>
          </>
        )}
      </AccessibleModal>
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* PROMOTER PAYOUT DETAIL & ACTION MODAL */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <AccessibleModal
        isOpen={Boolean(selectedPayout)}
        onClose={() => setSelectedPayout(null)}
        labelledBy="admin-payout-modal-title"
        backdropClassName="bg-black/80 backdrop-blur-md"
        containerClassName="fintech-card border-violet-500/35 rounded-3xl p-5 sm:p-6 max-w-xl w-full max-h-[90vh] flex flex-col animate-modal-in"
      >
        {selectedPayout && (() => {
          const freshPromo = promoterById.get(String(selectedPayout.promoterId));
          const normStatus = normalizePayoutStatus(selectedPayout.status);
          const history = Array.isArray(selectedPayout.statusHistory) ? selectedPayout.statusHistory : [];

          return (
            <>
              <div className="flex items-start justify-between border-b border-slate-800 pb-3.5">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 id="admin-payout-modal-title" className="text-base font-black text-white">Payout Request Details</h3>
                    <StatusBadge status={normStatus} />
                  </div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className="tabular-nums-mono text-xs text-indigo-300 font-bold">{selectedPayout.id}</span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(selectedPayout.id)}
                      aria-label="Copy withdrawal ID"
                      className="text-slate-400 hover:text-white rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
                      title="Copy Withdrawal ID"
                    >
                      {copiedText === selectedPayout.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPayout(null)}
                  aria-label="Close payout details dialog"
                  className="text-slate-400 hover:text-white p-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto py-4 space-y-4 no-scrollbar text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-2xl bg-[#0d1424]/80 border border-slate-800/80">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Requested Amount</span>
                    <span className="text-xl font-black font-mono text-white">
                      ₹{Number(selectedPayout.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="p-3 rounded-2xl bg-[#0d1424]/80 border border-slate-800/80">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Available Balance</span>
                    <span className="text-xl font-black font-mono text-purple-300">
                      ₹{Number(freshPromo?.commissionBalance ?? selectedPayout.liveAvailableBalance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#0d1424]/80 border border-slate-800/80 space-y-1.5">
                  <span className="text-[10px] text-purple-300 uppercase font-black block">Promoter Information</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div><span className="text-slate-500">Name / Handle:</span> <strong className="text-white">{selectedPayout.promoterName || freshPromo?.socialUsername || '—'}</strong></div>
                    <div><span className="text-slate-500">Contact:</span> <strong className="text-white font-mono">{selectedPayout.promoterPhone || freshPromo?.phone || '—'}</strong></div>
                    <div><span className="text-slate-500">Promoter ID:</span> <span className="font-mono text-slate-300">{selectedPayout.promoterId}</span></div>
                    <div><span className="text-slate-500">Referral Code:</span> <span className="font-mono text-cyan-400 font-bold">{selectedPayout.promoterCode || freshPromo?.code || '—'}</span></div>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#0d1424]/80 border border-slate-800/80 space-y-1.5">
                  <span className="text-[10px] text-cyan-300 uppercase font-black block">Payment Details</span>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm text-cyan-200 break-all font-bold">
                      {selectedPayout.paymentDetails || selectedPayout.upiId}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(selectedPayout.paymentDetails || selectedPayout.upiId)}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold flex items-center gap-1 shrink-0"
                    >
                      {copiedText === (selectedPayout.paymentDetails || selectedPayout.upiId) ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>Copy</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2 border-t border-slate-800/80 text-[10px] font-mono text-slate-400">
                    <span>Requested: {new Date(selectedPayout.createdAt).toLocaleString('en-IN')}</span>
                    <span>Last Updated: {new Date(selectedPayout.updatedAt || selectedPayout.createdAt).toLocaleString('en-IN')}</span>
                    {selectedPayout.processingAt && <span>Processing Since: {new Date(selectedPayout.processingAt).toLocaleString('en-IN')}</span>}
                    {selectedPayout.completedAt && <span className="text-emerald-400">Paid At: {new Date(selectedPayout.completedAt).toLocaleString('en-IN')}</span>}
                    {selectedPayout.rejectedAt && <span className="text-rose-400">Rejected At: {new Date(selectedPayout.rejectedAt).toLocaleString('en-IN')}</span>}
                    {selectedPayout.processedBy && <span>Updated By: {selectedPayout.processedBy}</span>}
                  </div>
                </div>

                {/* Admin Remarks */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-300 uppercase">Admin Remarks</label>
                    <button
                      type="button"
                      disabled={payoutActionLoading}
                      onClick={handleSavePayoutRemarksOnly}
                      className="text-[10px] font-bold text-purple-300 hover:text-purple-200 underline disabled:opacity-50"
                    >
                      Save Remarks Only
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={payoutRemarksDraft}
                    onChange={(e) => setPayoutRemarksDraft(e.target.value)}
                    placeholder="Add UTR / payment reference number, verification note, or rejection reason..."
                    className="w-full bg-[#0b1220] border border-slate-700/70 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Payment verified and sent via UPI',
                      'Invalid UPI / Bank account details',
                      'Account verification pending',
                      'Duplicate or suspicious request'
                    ].map((quick) => (
                      <button
                        key={quick}
                        type="button"
                        onClick={() => setPayoutRemarksDraft(quick)}
                        className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px]"
                      >
                        {quick}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Status Audit Timeline */}
                {history.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-[10px] text-slate-400 uppercase font-black block">Status History Timeline</span>
                    <div className="pl-3 border-l border-slate-700 space-y-2">
                      {history.map((h, i) => (
                        <div key={i} className="text-[11px]">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black uppercase text-white">{normalizePayoutStatus(h.status)}</span>
                            <span className="font-mono text-[10px] text-slate-400">{new Date(h.at).toLocaleString('en-IN')}</span>
                            <span className="text-[10px] text-purple-300">by {h.by}</span>
                          </div>
                          {h.remarks && <p className="text-slate-300 text-[11px]">{h.remarks}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Action Footer */}
              <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-end gap-2">
                {normStatus === 'PENDING' && (
                  <>
                    <button
                      type="button"
                      disabled={payoutActionLoading}
                      onClick={() => requestPromoterPayoutTransition(selectedPayout, 'REJECTED', payoutRemarksDraft)}
                      className="px-4 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 font-bold text-xs disabled:opacity-50"
                    >
                      Reject &amp; Refund
                    </button>
                    <button
                      type="button"
                      disabled={payoutActionLoading}
                      onClick={() => requestPromoterPayoutTransition(selectedPayout, 'PROCESSING', payoutRemarksDraft)}
                      className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {payoutActionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Move to Processing</span>
                    </button>
                  </>
                )}
                {normStatus === 'PROCESSING' && (
                  <>
                    <button
                      type="button"
                      disabled={payoutActionLoading}
                      onClick={() => requestPromoterPayoutTransition(selectedPayout, 'REJECTED', payoutRemarksDraft)}
                      className="px-4 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 font-bold text-xs disabled:opacity-50"
                    >
                      Reject &amp; Refund
                    </button>
                    <button
                      type="button"
                      disabled={payoutActionLoading}
                      onClick={() => requestPromoterPayoutTransition(selectedPayout, 'SUCCESSFUL', payoutRemarksDraft)}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {payoutActionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <BadgeCheck className="w-4 h-4" />
                      <span>Mark Successful</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedPayout(null)}
                  className="btn-ghost px-4 py-2 text-xs font-bold"
                >
                  Close
                </button>
              </div>
            </>
          );
        })()}
      </AccessibleModal>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* PROMOTER PAYOUT STATUS CONFIRMATION MODAL (SUCCESSFUL / REJECTED) */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <AccessibleModal
        isOpen={Boolean(payoutConfirmAction)}
        onClose={() => !payoutActionLoading && setPayoutConfirmAction(null)}
        labelledBy="admin-payout-confirm-title"
        backdropClassName="bg-black/80 backdrop-blur-md z-[60]"
        containerClassName={`fintech-card rounded-2xl p-5 max-w-md w-full space-y-3 animate-modal-in ${
          payoutConfirmAction?.targetStatus === 'SUCCESSFUL'
            ? 'border-emerald-500/45'
            : 'border-rose-500/45'
        }`}
      >
        {payoutConfirmAction && (
          <>
            <h3 id="admin-payout-confirm-title" className="text-sm font-black text-white flex items-center gap-2">
              {payoutConfirmAction.targetStatus === 'SUCCESSFUL' ? (
                <BadgeCheck className="w-5 h-5 text-emerald-400" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-400" />
              )}
              <span>
                {payoutConfirmAction.targetStatus === 'SUCCESSFUL'
                  ? 'Confirm Payout Marked Successful'
                  : 'Confirm Reject & Refund Payout'}
              </span>
            </h3>

            <p className="text-xs text-slate-300 leading-relaxed">
              {payoutConfirmAction.targetStatus === 'SUCCESSFUL'
                ? `You are about to permanently mark withdrawal ${payoutConfirmAction.payout.id} of ₹${Number(payoutConfirmAction.payout.amount).toFixed(2)} to ${payoutConfirmAction.payout.paymentDetails || payoutConfirmAction.payout.upiId} (${payoutConfirmAction.payout.promoterName}) as SUCCESSFUL. This action cannot be undone and prevents duplicate payment.`
                : `You are about to reject withdrawal ${payoutConfirmAction.payout.id} of ₹${Number(payoutConfirmAction.payout.amount).toFixed(2)} for ${payoutConfirmAction.payout.promoterName}. The exact amount of ₹${Number(payoutConfirmAction.payout.amount).toFixed(2)} will be automatically restored to the promoter's available commission balance.`}
            </p>

            <div>
              <label htmlFor="admin-payout-confirm-remarks" className="text-[11px] font-bold text-slate-300 block mb-1">
                {payoutConfirmAction.targetStatus === 'SUCCESSFUL' ? 'Payment Reference / Remarks (Optional)' : 'Rejection Reason / Remarks'}
              </label>
              <textarea
                id="admin-payout-confirm-remarks"
                rows={2}
                value={payoutConfirmAction.remarks}
                onChange={(e) => setPayoutConfirmAction(prev => ({ ...prev, remarks: e.target.value }))}
                placeholder={payoutConfirmAction.targetStatus === 'SUCCESSFUL' ? 'e.g., Paid via UPI UTR 123456789012' : 'e.g., Invalid UPI ID / verification failed'}
                className="fintech-input text-xs focus:border-purple-500"
              />
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                disabled={payoutActionLoading}
                onClick={() => setPayoutConfirmAction(null)}
                className="btn-ghost flex-1 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={payoutActionLoading}
                onClick={async () => {
                  const { payout, targetStatus, remarks } = payoutConfirmAction;
                  setPayoutConfirmAction(null);
                  await executePromoterPayoutTransition(payout, targetStatus, remarks);
                }}
                className={`flex-1 py-2 text-xs font-black ${
                  payoutConfirmAction.targetStatus === 'SUCCESSFUL'
                    ? 'btn-success text-slate-950'
                    : 'btn-danger'
                }`}
              >
                {payoutConfirmAction.targetStatus === 'SUCCESSFUL' ? 'Confirm Successful' : 'Confirm Reject & Refund'}
              </button>
            </div>
          </>
        )}
      </AccessibleModal>

      {/* Confirmation Action Modal */}
      <AccessibleModal
        isOpen={Boolean(confirmationModal)}
        onClose={() => setConfirmationModal(null)}
        labelledBy="admin-confirm-modal-title"
        backdropClassName="bg-black/80 backdrop-blur-md"
        containerClassName="fintech-card border-blue-500/35 rounded-2xl p-5 max-w-md w-full animate-modal-in"
      >
        {confirmationModal && (
          <>
            <h3 id="admin-confirm-modal-title" className="text-sm font-black text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <span>{confirmationModal.title}</span>
            </h3>
            <p className="text-xs text-slate-300 mt-2 leading-relaxed">
              {confirmationModal.message}
            </p>
            <div className="flex items-center space-x-2 mt-4 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setConfirmationModal(null)}
                className="btn-ghost flex-1 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const fn = confirmationModal.onConfirm;
                  setConfirmationModal(null);
                  if (fn) await fn();
                }}
                className="btn-success flex-1 py-2 text-xs font-bold"
              >
                Confirm &amp; Proceed
              </button>
            </div>
          </>
        )}
      </AccessibleModal>
    </div>
  );
}