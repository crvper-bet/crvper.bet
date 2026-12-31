import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft, Copy, Check, Upload, ShieldCheck, Clock, CheckCircle2,
  Loader2, AlertCircle, Smartphone, Download, Trash2, RefreshCw
} from 'lucide-react';
import { storage } from '../services/storage';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { compressImageToDataUrl, formatBytes } from '../services/imageUtils';
import { encryptSensitiveField, decryptSensitiveField } from '../services/security';
import { formatCurrency, formatDateTime } from '../services/formatters';
import { StatusBadge, Skeleton } from '../components/ui/DesignSystem';

const QUICK_AMOUNTS = [100, 200, 500, 1000, 2000, 5000];

function detectMobileDevice() {
  if (typeof navigator === 'undefined') return { isMobile: false, isIOS: false, isAndroid: false };
  const ua = String(navigator.userAgent || '');
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isMobile = isAndroid || isIOS || /webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  return { isMobile, isIOS, isAndroid };
}

async function qrSourceToPngBlob(qrSrc) {
  if (!qrSrc) throw new Error('QR image is not available yet.');

  // If already a PNG data URL, convert directly to preserve exact original bytes
  if (qrSrc.startsWith('data:image/png;base64,')) {
    const res = await fetch(qrSrc);
    return await res.blob();
  }

  // Otherwise decode and export lossless PNG at original natural dimensions
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || 600;
        const h = img.naturalHeight || 600;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Could not export QR image.'));
        }, 'image/png', 1.0);
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = async () => {
      try {
        const res = await fetch(qrSrc);
        resolve(await res.blob());
      } catch {
        reject(new Error('Could not load QR image for download.'));
      }
    };
    img.src = qrSrc;
  });
}

export default function DepositPage({ onBack }) {
  const { user } = useAuth();
  const [adminSettings, setAdminSettings] = useState(() => storage.getAdminSettings());
  const [loadingSettings, setLoadingSettings] = useState(false);

  const minDeposit = Number(adminSettings?.minDeposit ?? 100);
  const maxDeposit = Number(adminSettings?.maxDeposit ?? 100000);
  const displayPayeeName = adminSettings?.payeeName || 'SHYAM-U';
  const configuredUpiId = String(adminSettings?.upiId || '').trim();

  const [amount, setAmount] = useState(() => String(Math.max(100, Number(adminSettings?.minDeposit ?? 100))));
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [upiNotice, setUpiNotice] = useState(null); // { type: 'info'|'error'|'desktop', text: string }
  const [downloadingQr, setDownloadingQr] = useState(false);
  const [downloadMessage, setDownloadMessage] = useState('');

  // Form / verification state
  const [utr, setUtr] = useState('');
  const [previewUrl, setPreviewUrl] = useState(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [proofSizeLabel, setProofSizeLabel] = useState('');
  const [optimizingProof, setOptimizingProof] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [depositHistory, setDepositHistory] = useState(() =>
    user?.id ? storage.getDeposits(user.id) : []
  );
  const [wizardStep, setWizardStep] = useState(1); // 1: Amount & Pay, 2: Proof & UTR, 3: Review & Submit
  const [restoredDraftBanner, setRestoredDraftBanner] = useState(false);

  const fileInputRef = useRef(null);
  const submitLockRef = useRef(false);
  const draftKey = user?.id ? `crvper_deposit_draft_v1_${user.id}` : null;

  // Restore encrypted multi-step deposit draft on load
  useEffect(() => {
    if (!draftKey) return;
    let alive = true;
    (async () => {
      try {
        const raw = localStorage.getItem(draftKey);
        if (!raw) return;
        const plain = await decryptSensitiveField(raw);
        if (!plain || !alive) return;
        const parsed = JSON.parse(plain);
        if (parsed && (parsed.utr || (parsed.amount && String(parsed.amount) !== String(amount)))) {
          if (parsed.amount) setAmount(String(parsed.amount));
          if (parsed.utr) setUtr(String(parsed.utr));
          if (parsed.step && [1, 2, 3].includes(parsed.step)) setWizardStep(parsed.step);
          setRestoredDraftBanner(true);
        }
      } catch {}
    })();
    return () => { alive = false; };
  }, [draftKey]);

  // Persist encrypted draft on change
  useEffect(() => {
    if (!draftKey || submittedRecord) return;
    const t = setTimeout(async () => {
      try {
        if (!utr && wizardStep === 1 && Number(amount) === Math.max(100, minDeposit)) return;
        const payload = JSON.stringify({ amount, utr, step: wizardStep, updatedAt: Date.now() });
        const enc = await encryptSensitiveField(payload);
        localStorage.setItem(draftKey, enc);
      } catch {}
    }, 350);
    return () => clearTimeout(t);
  }, [draftKey, amount, utr, wizardStep, minDeposit, submittedRecord]);

  useEffect(() => {
    let isMounted = true;
    const fetchLiveSettings = async () => {
      try {
        if (!adminSettings?.qrImageUrl) setLoadingSettings(true);
        const live = await storage.getAdminSettingsAsync();
        if (isMounted && live) setAdminSettings(live);
      } catch (err) {
        console.warn('[DepositPage] Failed to fetch live Supabase admin settings:', err);
      } finally {
        if (isMounted) setLoadingSettings(false);
      }
    };

    const loadUserDeposits = async () => {
      if (!user?.id) return;
      setDepositHistory(storage.getDeposits(user.id));
      try {
        const fresh = await storage.getDepositsAsync({ userId: user.id });
        if (isMounted && Array.isArray(fresh)) setDepositHistory(fresh);
      } catch {}
    };

    fetchLiveSettings();
    loadUserDeposits();

    // Refresh QR/UPI settings automatically if admin updates them while user is on Deposit Page
    const refreshTimer = setInterval(fetchLiveSettings, 12000);
    window.addEventListener('crvper_deposits_updated', loadUserDeposits);
    window.addEventListener('crvper_deposits_changed', loadUserDeposits);
    window.addEventListener('crvper_deposit_updated', loadUserDeposits);
    window.addEventListener('crvper_settings_updated', fetchLiveSettings);
    window.addEventListener('focus', fetchLiveSettings);

    return () => {
      isMounted = false;
      clearInterval(refreshTimer);
      window.removeEventListener('crvper_deposits_updated', loadUserDeposits);
      window.removeEventListener('crvper_deposits_changed', loadUserDeposits);
      window.removeEventListener('crvper_deposit_updated', loadUserDeposits);
      window.removeEventListener('crvper_settings_updated', fetchLiveSettings);
      window.removeEventListener('focus', fetchLiveSettings);
    };
  }, [user?.id]);

  const validateAmount = (rawAmt) => {
    const num = Number(rawAmt);
    if (!Number.isFinite(num) || num <= 0) {
      return `Please enter a valid deposit amount (₹${minDeposit} – ₹${maxDeposit.toLocaleString('en-IN')}).`;
    }
    if (num < minDeposit) {
      return `Minimum deposit amount is ₹${minDeposit}.`;
    }
    if (num > maxDeposit) {
      return `Maximum deposit amount is ₹${maxDeposit.toLocaleString('en-IN')}.`;
    }
    return null;
  };

  const handleCopyUPI = () => {
    if (!configuredUpiId) return;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(configuredUpiId).catch(() => {});
    } else {
      const ta = document.createElement('textarea');
      ta.value = configuredUpiId;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch {}
      document.body.removeChild(ta);
    }
    setCopiedUpi(true);
    sounds.playClick();
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handlePayWithUpi = () => {
    setUpiNotice(null);
    setSubmitError('');
    sounds.playClick();

    const amtErr = validateAmount(amount);
    if (amtErr) {
      setUpiNotice({ type: 'error', text: amtErr });
      return;
    }

    if (!configuredUpiId || !configuredUpiId.includes('@')) {
      setUpiNotice({
        type: 'error',
        text: 'Admin UPI payment ID is not configured yet. Please try again later or contact support.'
      });
      return;
    }

    const numAmt = Number(amount);
    const { isMobile } = detectMobileDevice();

    if (!isMobile) {
      setUpiNotice({
        type: 'desktop',
        text: `Desktop detected: Open Google Pay, PhonePe, Paytm, or BHIM on your mobile phone and scan the QR code above (or download it) to pay ₹${numAmt.toLocaleString('en-IN')} to ${displayPayeeName} (${configuredUpiId}). After payment, enter your UTR and upload the screenshot below.`
      });
      return;
    }

    const note = `Deposit ${user?.phone ? user.phone.slice(-4) : ''}`.trim();
    const upiUrl = `upi://pay?pa=${encodeURIComponent(configuredUpiId)}&pn=${encodeURIComponent(displayPayeeName)}&am=${encodeURIComponent(numAmt.toFixed(2))}&cu=INR&tn=${encodeURIComponent(note)}`;

    setUpiNotice({
      type: 'info',
      text: `Opening your UPI app for ₹${numAmt.toLocaleString('en-IN')} to ${displayPayeeName}. Once payment succeeds in your UPI app, return here to upload your payment screenshot and UTR.`
    });

    // Trigger UPI app selector / deep link cleanly without marking payment as completed
    try {
      const link = document.createElement('a');
      link.href = upiUrl;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      window.location.href = upiUrl;
    }

    // If user remained in browser after 1800ms (e.g., unsupported browser / no UPI app installed), show QR fallback
    const startedAt = Date.now();
    setTimeout(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible' && Date.now() - startedAt >= 1600) {
        setUpiNotice({
          type: 'desktop',
          text: 'No UPI app opened automatically? Tap "Download QR Code" above and scan/import it in Google Pay, PhonePe, Paytm, or BHIM, then submit your screenshot and UTR below.'
        });
      }
    }, 1800);
  };

  const handleDownloadQr = async () => {
    if (downloadingQr) return;
    setDownloadMessage('');
    setUpiNotice(null);
    sounds.playClick();

    if (!adminSettings?.qrImageUrl) {
      setUpiNotice({ type: 'error', text: 'QR code is not available to download yet.' });
      return;
    }

    setDownloadingQr(true);
    try {
      const safeName = (displayPayeeName || 'SHYAM-U').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'SHYAM-U';
      const filename = `${safeName}-Payment-QR.png`;
      const blob = await qrSourceToPngBlob(adminSettings.qrImageUrl);

      const { isIOS } = detectMobileDevice();
      if (isIOS && typeof File !== 'undefined' && navigator?.canShare) {
        try {
          const shareFile = new File([blob], filename, { type: 'image/png' });
          if (navigator.canShare({ files: [shareFile] })) {
            await navigator.share({
              files: [shareFile],
              title: `${displayPayeeName} Payment QR`
            });
            setDownloadMessage(`QR shared / saved (${filename}).`);
            return;
          }
        } catch (shareErr) {
          if (shareErr?.name === 'AbortError') return;
        }
      }

      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);

      setDownloadMessage(`Downloaded ${filename}`);
      setTimeout(() => setDownloadMessage(''), 4000);
    } catch (err) {
      setUpiNotice({
        type: 'error',
        text: err?.message || 'Could not download QR code. You can long-press the QR image to save it.'
      });
    } finally {
      setDownloadingQr(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitError('');
    setOptimizingProof(true);
    setUploadProgress(5);
    try {
      const compressed = await compressImageToDataUrl(file, {
        maxWidth: 1024,
        maxHeight: 1280,
        quality: 0.78,
        maxOutputChars: 360000,
        maxSizeBytes: 10 * 1024 * 1024,
        onProgress: (pct) => setUploadProgress(pct)
      });
      setPreviewUrl(compressed);
      setSelectedFileName(file.name || 'payment-screenshot');
      setProofSizeLabel(formatBytes(Math.round(compressed.length * 0.75)));
      setUploadProgress(100);
    } catch (err) {
      setPreviewUrl(null);
      setSelectedFileName('');
      setProofSizeLabel('');
      setUploadProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSubmitError(err?.message || 'Invalid image. Please upload a JPG, JPEG, PNG, or WEBP screenshot (max 10 MB).');
    } finally {
      setOptimizingProof(false);
    }
  };

  const handleRemoveScreenshot = () => {
    sounds.playClick();
    setPreviewUrl(null);
    setSelectedFileName('');
    setProofSizeLabel('');
    setUploadProgress(0);
    setSubmitError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmitDeposit = async (e) => {
    e.preventDefault();
    if (!user || submitLockRef.current || submitting || optimizingProof) return;
    setSubmitError('');

    const amtErr = validateAmount(amount);
    if (amtErr) {
      setSubmitError(amtErr);
      return;
    }

    const cleanUtr = utr.trim().toUpperCase();
    if (!cleanUtr) {
      setSubmitError('UTR / UPI Transaction ID is required.');
      return;
    }
    if (!/^[A-Z0-9]{8,35}$/.test(cleanUtr)) {
      setSubmitError('Please enter a valid UTR / UPI Transaction ID (8 to 35 letters/digits, e.g. 12-digit UTR).');
      return;
    }

    if (!previewUrl) {
      setSubmitError('Please upload your payment screenshot (JPG, JPEG, PNG, or WEBP) before submitting.');
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setUploadProgress(35);
    sounds.playClick();

    try {
      setUploadProgress(70);
      const created = await storage.createDepositRequest({
        userId: user.id,
        userPhone: user.phone,
        amount: Number(amount),
        utr: cleanUtr,
        screenshotUrl: previewUrl,
        promoterCode: user.referredBy || null,
        requireScreenshot: true
      });
      setUploadProgress(100);
      setSubmittedRecord(created);
      setPreviewUrl(null);
      setSelectedFileName('');
      setProofSizeLabel('');
      setUtr('');
      setWizardStep(1);
      setRestoredDraftBanner(false);
      if (draftKey) {
        try { localStorage.removeItem(draftKey); } catch {}
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
      setDepositHistory(storage.getDeposits(user.id));
      sounds.playWin();
    } catch (err) {
      console.warn('[DepositPage] Submit failed:', err);
      setUploadProgress(0);
      const msg = String(err?.message || '');
      if (err?.name === 'AbortError' || msg.toLowerCase().includes('timed out')) {
        setSubmitError('Upload timed out on your connection. Please tap Submit Deposit again.');
      } else {
        setSubmitError(msg || 'Could not submit deposit proof. Please try again.');
      }
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const visibleQuickAmounts = QUICK_AMOUNTS.filter((a) => a >= minDeposit && a <= maxDeposit);
  const quickChips = visibleQuickAmounts.length > 0 ? visibleQuickAmounts : QUICK_AMOUNTS;

  return (
    <div className="theme-dark min-h-[100dvh] bg-[#060b14] text-slate-100 px-3 sm:px-4 pt-3.5 pb-24">
      <div className="max-w-lg mx-auto space-y-4 animate-fade-up">
        {/* High-Contrast Dark Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => { sounds.playClick(); onBack(); }}
              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0d1628] hover:bg-[#16233d] border border-slate-700 text-slate-100 hover:text-white flex items-center justify-center shadow-sm transition shrink-0 active:scale-95"
              aria-label="Go back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold text-white tracking-tight truncate">Deposit Funds</h1>
              <p className="text-xs text-slate-300 truncate">Official UPI QR &amp; Instant Intent Payment</p>
            </div>
          </div>

          <div className="text-right bg-[#081512] border border-emerald-500/50 rounded-xl px-3 py-1.5 shadow-sm shrink-0">
            <span className="text-[10px] uppercase font-bold text-emerald-300 block leading-tight">Wallet</span>
            <span className="text-xs sm:text-sm font-black tabular-nums text-emerald-400 leading-tight block">
              ₹{user ? Number(user.walletBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}
            </span>
          </div>
        </div>

        {submittedRecord ? (
          <div className="fintech-card border-emerald-500/35 rounded-3xl p-6 text-center space-y-4 animate-modal-in">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-bold mb-2">
                <Clock className="w-3.5 h-3.5" />
                <span>STATUS: PENDING ADMIN VERIFICATION</span>
              </div>
              <h2 className="text-xl font-extrabold text-white">Deposit Request Submitted</h2>
              <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                Amount: <span className="text-emerald-400 font-bold tabular-nums-mono">₹{Number(submittedRecord.amount).toLocaleString('en-IN')}</span>
                {' '}• UTR: <span className="text-cyan-300 font-bold tabular-nums-mono">{submittedRecord.utr}</span>
              </p>
            </div>
            <div className="fintech-subcard rounded-2xl p-3.5 text-xs text-slate-300 text-left space-y-1">
              <p className="font-semibold text-emerald-400">Estimated Verification: 2 – 5 Minutes</p>
              <p className="text-[11px] text-slate-400">
                Your payment screenshot and UTR are stored securely for verification. Your wallet balance updates automatically once approved by the admin team.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSubmittedRecord(null)}
                className="btn-ghost py-3 text-xs font-bold"
              >
                New Deposit
              </button>
              <button
                type="button"
                onClick={() => { setSubmittedRecord(null); onBack(); }}
                className="btn-primary py-3 text-xs sm:text-sm"
              >
                Back to Home
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitDeposit} className="space-y-4">
            {/* Multi-Step Guided Progress + Draft Restore Indicator */}
            <div className="fintech-card rounded-2xl p-3 space-y-2.5">
              <div className="grid grid-cols-3 gap-2 text-[11px] font-bold">
                {[
                  { id: 1, label: '1. Amount & Pay' },
                  { id: 2, label: '2. Proof & UTR' },
                  { id: 3, label: '3. Submit' }
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setWizardStep(s.id)}
                    className={`py-2 px-2 rounded-xl border text-center transition ${
                      wizardStep === s.id
                        ? 'bg-blue-600/20 border-blue-500/50 text-white'
                        : 'bg-[#0b1220] border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              {restoredDraftBanner && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-blue-500/10 border border-blue-500/25 text-[11px] text-blue-200">
                  <span>Restored your saved encrypted deposit draft.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setRestoredDraftBanner(false);
                      setUtr('');
                      setWizardStep(1);
                      if (draftKey) try { localStorage.removeItem(draftKey); } catch {}
                    }}
                    className="text-blue-300 underline font-semibold shrink-0"
                  >
                    Discard
                  </button>
                </div>
              )}
            </div>

            {/* 1. Deposit Amount Section */}
            <div className="fintech-card rounded-3xl p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <label htmlFor="deposit-amount" className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  1. Deposit Amount
                </label>
                <span className="text-[11px] font-mono text-slate-400">
                  Min ₹{minDeposit} • Max ₹{maxDeposit.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="relative flex items-center bg-[#0b1220] border border-slate-700/80 rounded-2xl overflow-hidden focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20 transition">
                <span className="pl-4 pr-2 text-2xl font-black text-emerald-400 tabular-nums-mono">₹</span>
                <input
                  id="deposit-amount"
                  type="number"
                  min={minDeposit}
                  max={maxDeposit}
                  step="1"
                  value={amount}
                  onChange={(e) => { setAmount(e.target.value); setSubmitError(''); setUpiNotice(null); }}
                  className="w-full bg-transparent py-3 pr-4 text-2xl font-black text-white tabular-nums-mono focus:outline-none"
                  placeholder={String(minDeposit)}
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {quickChips.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => { sounds.playClick(); setAmount(String(amt)); setSubmitError(''); setUpiNotice(null); }}
                    className={`py-2.5 rounded-xl border tabular-nums-mono font-bold text-xs transition active:scale-[0.98] ${
                      Number(amount) === amt
                        ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-300 shadow-sm'
                        : 'fintech-subcard text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    ₹{amt.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. QR Code Scanner + Payee Name + Pay with UPI + Download QR */}
            <div className="fintech-card rounded-3xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  2. Scan &amp; Pay ₹{Number(amount || 0).toLocaleString('en-IN')}
                </span>
                <span className="inline-flex items-center gap-1.5 bg-emerald-500/12 border border-emerald-500/25 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Live Official QR</span>
                </span>
              </div>

              {/* QR Image: original aspect ratio, centered, NO white border, NO unnecessary padding, NO cropping */}
              <div className="flex flex-col items-center justify-center">
                {loadingSettings && !adminSettings?.qrImageUrl ? (
                  <div className="flex flex-col items-center justify-center py-6 space-y-2.5 w-full max-w-[260px]" aria-busy="true">
                    <Skeleton className="w-[220px] h-[220px] rounded-2xl" />
                    <Skeleton className="w-36 h-3 rounded-full" />
                  </div>
                ) : adminSettings?.qrImageUrl ? (
                  <img
                    src={adminSettings.qrImageUrl}
                    alt="Official UPI Payment QR Code"
                    width={300}
                    height={300}
                    loading="eager"
                    decoding="async"
                    className="block w-full max-w-[260px] sm:max-w-[300px] h-auto object-contain mx-auto select-none"
                  />
                ) : (
                  <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs text-center">
                    QR code is currently unavailable. Please contact support.
                  </div>
                )}
              </div>

              {/* Payee Name Display (High-Contrast Dark Emerald Badge — Unmistakable) */}
              <div className="rounded-2xl bg-[#0b1220] border-2 border-emerald-400/60 p-3.5 text-center space-y-1.5 shadow-md">
                <div className="text-xs sm:text-sm font-black tracking-wide text-emerald-300 uppercase">
                  PAYEE NAME: <span className="text-white select-all">{displayPayeeName}</span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-200 leading-relaxed">
                  Please verify that the payee name is <strong className="text-white">{displayPayeeName}</strong> before completing your payment.
                </p>
              </div>

              {/* Admin UPI ID Copy Row */}
              <div className="fintech-subcard rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] text-slate-400 block uppercase font-semibold tracking-wider">Official UPI ID</span>
                  <span className="text-xs sm:text-sm font-bold text-cyan-300 font-mono select-all truncate block">
                    {configuredUpiId || 'Not configured'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyUPI}
                  disabled={!configuredUpiId}
                  className="btn-ghost px-3 py-1.5 text-xs flex items-center gap-1.5 shrink-0 disabled:opacity-40"
                >
                  {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUpi ? 'Copied' : 'Copy UPI'}</span>
                </button>
              </div>

              {/* Action Buttons: Pay with UPI & Download QR Code */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handlePayWithUpi}
                  className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-sm tracking-wide transition transform active:scale-[0.98] shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2"
                >
                  <Smartphone className="w-4 h-4 stroke-[2.5]" />
                  <span>PAY WITH UPI</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadQr}
                  disabled={downloadingQr || !adminSettings?.qrImageUrl}
                  className="w-full py-3 px-4 rounded-2xl bg-[#111c30] hover:bg-[#172640] border border-slate-700/80 text-slate-100 font-bold text-xs sm:text-sm tracking-wide transition transform active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {downloadingQr ? (
                    <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
                  ) : (
                    <Download className="w-4 h-4 text-cyan-400" />
                  )}
                  <span>{downloadingQr ? 'PREPARING QR...' : 'DOWNLOAD QR CODE'}</span>
                </button>
              </div>

              {downloadMessage && (
                <div
                  role="status"
                  className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs text-center font-semibold"
                >
                  ✓ {downloadMessage}
                </div>
              )}

              {upiNotice && (
                <div
                  role={upiNotice.type === 'error' ? 'alert' : 'status'}
                  className={`p-3 rounded-xl border text-xs leading-relaxed flex items-start gap-2 ${
                  upiNotice.type === 'error'
                    ? 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                    : upiNotice.type === 'desktop'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                    : 'bg-blue-500/15 border-blue-500/30 text-blue-200'
                }`}>
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{upiNotice.text}</span>
                </div>
              )}
            </div>

            {/* 3. UTR + Payment Screenshot + Submit Verification Form */}
            <div className="fintech-card rounded-3xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  3. Confirm Payment Details
                </span>
                <span className="text-[10px] text-slate-400 font-semibold whitespace-nowrap">Required</span>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs flex items-start gap-2 font-medium animate-fade-in"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* UTR / Transaction ID */}
              <div>
                <label htmlFor="deposit-utr" className="text-xs font-semibold text-slate-300 block mb-1.5">
                  UTR / UPI Transaction ID <span className="text-rose-400">*</span>
                </label>
                <input
                  id="deposit-utr"
                  type="text"
                  maxLength={35}
                  value={utr}
                  onChange={(e) => {
                    setUtr(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase());
                    setSubmitError('');
                  }}
                  placeholder="Enter 12-digit UTR / Ref No. (e.g. 429188204912)"
                  className="fintech-input tabular-nums-mono uppercase"
                  required
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Find this 12-digit UTR or UPI Ref ID inside your GPay, PhonePe, Paytm, or BHIM payment receipt.
                </p>
              </div>

              {/* Payment Screenshot Upload */}
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Payment Screenshot (JPG, JPEG, PNG, WEBP) <span className="text-rose-400">*</span>
                </label>

                {!previewUrl ? (
                  <div className="relative border-2 border-dashed border-slate-700 hover:border-blue-500/70 bg-[#0b1220] rounded-2xl p-5 text-center cursor-pointer transition">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={handleFileChange}
                      className="absolute inset-0 opacity-0 cursor-pointer"
                    />
                    {optimizingProof ? (
                      <div className="flex flex-col items-center gap-2 py-2 text-blue-300">
                        <Loader2 className="w-6 h-6 animate-spin" />
                        <span className="text-xs font-semibold">Preparing screenshot… {uploadProgress}%</span>
                        <div className="w-full max-w-[200px] h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-blue-500 transition-all duration-200"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-slate-400">
                        <Upload className="w-6 h-6 text-blue-400" />
                        <span className="text-xs font-bold text-slate-200">Tap to Upload Payment Screenshot</span>
                        <span className="text-[10px] text-slate-500">Supports JPG, JPEG, PNG, WEBP up to 10 MB</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="border border-emerald-500/40 bg-emerald-500/8 rounded-2xl p-3.5 space-y-3">
                    <div className="flex justify-center bg-[#0b1220] rounded-xl p-2">
                      <img
                        src={previewUrl}
                        alt="Payment screenshot preview"
                        width={320}
                        height={224}
                        loading="lazy"
                        decoding="async"
                        className="max-h-56 w-auto object-contain rounded-lg"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="text-emerald-400 font-bold block truncate">{selectedFileName || 'Screenshot attached'}</span>
                        <span className="text-[10px] text-slate-400 font-mono">Size: {proofSizeLabel} • Ready to upload</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer transition">
                          <RefreshCw className="w-3 h-3" />
                          <span>Replace</span>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                            onChange={handleFileChange}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={handleRemoveScreenshot}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-bold text-[11px] flex items-center gap-1 transition"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Upload progress bar while submitting to DB */}
              {submitting && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-blue-300">
                    <span>Uploading payment proof to verification server…</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="fintech-subcard border-emerald-500/20 rounded-2xl p-3 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Deposits remain <strong>PENDING</strong> until verified by Admin against the bank UTR. Duplicate UTR submissions are strictly rejected.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting || optimizingProof}
                className="btn-primary w-full py-3.5 text-sm font-black flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Submitting Deposit Request…</span>
                  </>
                ) : optimizingProof ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Preparing Screenshot…</span>
                  </>
                ) : (
                  <span>Submit Deposit ₹{Number(amount || 0).toLocaleString('en-IN')}</span>
                )}
              </button>
            </div>
          </form>
        )}

        {/* Deposit History */}
        {depositHistory.length > 0 && (
          <div className="fintech-card rounded-2xl p-4 space-y-3">
            <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Your Recent Deposits
            </h4>
            <div className="space-y-2">
              {depositHistory.map((d) => (
                <div key={d.id} className="fintech-subcard flex items-center justify-between p-3 rounded-xl text-xs gap-2">
                  <div className="min-w-0">
                    <span className="tabular-nums-mono font-bold text-white block">
                      {formatCurrency(d.amount)}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums-mono block truncate">
                      UTR: {d.utr} • {formatDateTime(d.createdAt)}
                    </span>
                    {d.rejectionReason && (
                      <span className="text-[10px] text-rose-400 block mt-0.5">
                        Reason: {d.rejectionReason}
                      </span>
                    )}
                  </div>
                  <StatusBadge status={d.status} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
