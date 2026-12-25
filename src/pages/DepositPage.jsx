import React, { useState, useEffect } from 'react';
import { ArrowLeft, Copy, Check, Upload, ShieldCheck, Clock, CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
import { storage } from '../services/storage';
import { useAuth } from '../context/AuthContext';
import { sounds } from '../services/audio';
import { compressImageToDataUrl, formatBytes } from '../services/imageUtils';
import { StatusBadge } from '../components/ui/DesignSystem';

const QUICK_AMOUNTS = [100, 200, 500, 1000, 2000, 5000];

export default function DepositPage({ onBack }) {
  const { user } = useAuth();
  const [step, setStep] = useState(1);
  const [amount, setAmount] = useState('100');
  const [adminSettings, setAdminSettings] = useState(() => storage.getAdminSettings());
  const [copied, setCopied] = useState(false);
  const [utr, setUtr] = useState('');
  const [previewUrl, setPreviewUrl] = useState(null);
  const [proofSizeLabel, setProofSizeLabel] = useState('');
  const [optimizingProof, setOptimizingProof] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [depositHistory, setDepositHistory] = useState(() =>
    user?.id ? storage.getDeposits(user.id) : []
  );
  const [loadingSettings, setLoadingSettings] = useState(false);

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
      if (!user) return;
      // Show cached deposits instantly, then refresh metadata from DB in background
      setDepositHistory(storage.getDeposits(user.id));
      try {
        const fresh = await storage.getDepositsAsync({ userId: user.id });
        if (isMounted && Array.isArray(fresh)) setDepositHistory(fresh);
      } catch {}
    };

    fetchLiveSettings();
    loadUserDeposits();
    window.addEventListener('crvper_deposits_updated', loadUserDeposits);
    window.addEventListener('crvper_deposits_changed', loadUserDeposits);
    window.addEventListener('crvper_deposit_updated', loadUserDeposits);
    window.addEventListener('crvper_settings_updated', fetchLiveSettings);
    return () => {
      isMounted = false;
      window.removeEventListener('crvper_deposits_updated', loadUserDeposits);
      window.removeEventListener('crvper_deposits_changed', loadUserDeposits);
      window.removeEventListener('crvper_deposit_updated', loadUserDeposits);
      window.removeEventListener('crvper_settings_updated', fetchLiveSettings);
    };
  }, [user?.id]);

  const handleCopyUPI = () => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(adminSettings.upiId).catch(() => {});
    }
    setCopied(true);
    sounds.playClick();
    setTimeout(() => setCopied(false), 2000);
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitError('');
    setOptimizingProof(true);
    try {
      const compressed = await compressImageToDataUrl(file, {
        maxWidth: 960,
        maxHeight: 1280,
        quality: 0.72,
        maxOutputChars: 360000
      });
      setPreviewUrl(compressed);
      setProofSizeLabel(formatBytes(Math.round(compressed.length * 0.75)));
    } catch (err) {
      setPreviewUrl(null);
      setProofSizeLabel('');
      setSubmitError(err?.message || 'Could not process the selected image. Please choose a JPG or PNG screenshot.');
    } finally {
      setOptimizingProof(false);
    }
  };

  const handleSubmitProof = async (e) => {
    e.preventDefault();
    if (!user || submitting || optimizingProof) return;
    setSubmitError('');

    if (Number(amount) < 100) {
      setSubmitError('Minimum deposit amount is ₹100.');
      return;
    }
    if (!previewUrl) {
      setSubmitError('Please upload your payment screenshot before submitting.');
      return;
    }

    setSubmitting(true);
    sounds.playClick();

    try {
      await storage.createDepositRequest({
        userId: user.id,
        userPhone: user.phone,
        amount: Number(amount),
        utr: utr.trim() || 'UPI-REF-' + Math.floor(100000000000 + Math.random() * 900000000000),
        screenshotUrl: previewUrl,
        promoterCode: user.referredBy || null
      });
      setSubmittedSuccess(true);
      setPreviewUrl(null);
      setProofSizeLabel('');
      setUtr('');
      setDepositHistory(storage.getDeposits(user.id));
      sounds.playWin();
    } catch (err) {
      console.warn('[DepositPage] Submit failed:', err);
      const msg = String(err?.message || '');
      if (err?.name === 'AbortError' || msg.toLowerCase().includes('timed out')) {
        setSubmitError('Upload timed out on your connection. Please tap Submit again with a stable network.');
      } else {
        setSubmitError(msg || 'Could not submit payment proof. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060b14] p-4 pb-24 selection:bg-blue-500/30 selection:text-white">
      <div className="max-w-md mx-auto animate-fade-up">
        {/* Header */}
        <div className="flex items-center gap-3 mb-5">
          <button
            type="button"
            onClick={() => { sounds.playClick(); onBack(); }}
            className="p-2.5 rounded-xl bg-[#0d1424] hover:bg-[#131d33] border border-slate-800 text-slate-300 transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg font-extrabold text-white tracking-tight">Deposit INR</h1>
            <p className="text-xs text-slate-400">Official direct UPI transfer</p>
          </div>
        </div>

        {/* Step Indicator */}
        {!submittedSuccess && (
          <div className="grid grid-cols-2 gap-2 mb-4">
            {[
              { n: 1, label: 'Select Amount' },
              { n: 2, label: 'Pay & Verify' }
            ].map((s) => (
              <div
                key={s.n}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition ${
                  step === s.n
                    ? 'bg-blue-500/12 border-blue-500/30 text-blue-200'
                    : step > s.n
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                    : 'bg-[#0d1424] border-slate-800 text-slate-500'
                }`}
              >
                <span className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center ${
                  step === s.n ? 'bg-blue-500 text-white' : step > s.n ? 'bg-emerald-500 text-white' : 'bg-slate-800 text-slate-400'
                }`}>
                  {step > s.n ? '✓' : s.n}
                </span>
                <span>{s.label}</span>
              </div>
            ))}
          </div>
        )}

        {submittedSuccess ? (
          <div className="fintech-card border-emerald-500/30 rounded-3xl p-6 text-center animate-modal-in">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-extrabold text-white">Deposit Submitted</h2>
            <p className="text-xs text-slate-300 mt-2 leading-relaxed">
              Your deposit of <span className="text-emerald-400 font-bold tabular-nums-mono">₹{amount}</span> has been queued for verification.
            </p>
            <div className="fintech-subcard rounded-2xl p-3.5 my-4 text-xs text-slate-300 text-left">
              <div className="flex items-center gap-2 text-emerald-400 font-semibold mb-1">
                <Clock className="w-4 h-4" />
                <span>Estimated Verification: 2 – 5 Minutes</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Once approved by admin, your balance updates automatically across all devices.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSubmittedSuccess(false);
                setStep(1);
                onBack();
              }}
              className="btn-primary w-full py-3 text-sm"
            >
              Back to Dashboard
            </button>
          </div>
        ) : step === 1 ? (
          <div className="fintech-card rounded-3xl p-5 space-y-4">
            <div>
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-2">
                Deposit Amount (Min ₹100)
              </label>
              <div className="relative flex items-center bg-[#0b1220] border border-slate-700/80 rounded-xl overflow-hidden focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20 transition">
                <span className="pl-4 pr-2 text-xl font-bold text-blue-400 tabular-nums-mono">₹</span>
                <input
                  type="number"
                  min="100"
                  step="10"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-transparent py-3 pr-4 text-2xl font-bold text-white tabular-nums-mono focus:outline-none"
                  placeholder="100"
                />
              </div>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-2">
                Quick Select
              </span>
              <div className="grid grid-cols-3 gap-2">
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => { sounds.playClick(); setAmount(String(amt)); }}
                    className={`py-2.5 rounded-xl border tabular-nums-mono font-semibold text-xs transition active:scale-[0.98] ${
                      amount === String(amt)
                        ? 'bg-blue-500/18 border-blue-500/50 text-blue-200'
                        : 'fintech-subcard text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    +₹{amt.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>
            </div>

            <div className="fintech-subcard border-emerald-500/20 rounded-2xl p-3 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <p className="text-[11px] text-slate-300 leading-relaxed">
                A minimum ₹100 deposit permanently unlocks account withdrawals and full platform access.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                if (Number(amount) < 100) {
                  alert('Minimum deposit amount is ₹100.');
                  return;
                }
                sounds.playClick();
                storage.getAdminSettingsAsync().then((fresh) => {
                  if (fresh) setAdminSettings(fresh);
                });
                setStep(2);
              }}
              className="btn-primary w-full py-3.5 text-sm"
            >
              Proceed to Pay ₹{amount}
            </button>
          </div>
        ) : (
          <div className="fintech-card rounded-3xl p-5 space-y-4 animate-fade-in">
            <div className="text-center">
              <div className="inline-flex items-center gap-1.5 bg-emerald-500/12 border border-emerald-500/25 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span>Verified Official UPI QR</span>
              </div>
              <h3 className="text-3xl font-extrabold tabular-nums-mono text-white mt-2">
                ₹{Number(amount).toLocaleString('en-IN')}
              </h3>
            </div>

            <div className="bg-white p-4 rounded-2xl max-w-[260px] mx-auto shadow-xl flex flex-col items-center justify-center min-h-[220px]">
              {loadingSettings && !adminSettings.qrImageUrl ? (
                <div className="flex flex-col items-center justify-center p-8 space-y-2 text-slate-500">
                  <Loader2 className="w-7 h-7 text-blue-500 animate-spin" />
                  <span className="text-xs font-semibold">Loading Live QR…</span>
                </div>
              ) : (
                <img
                  src={adminSettings.qrImageUrl}
                  alt="UPI QR Code"
                  className="w-52 h-52 sm:w-60 sm:h-60 object-contain rounded-lg"
                />
              )}
            </div>

            <div className="fintech-subcard rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] text-slate-400 block uppercase font-semibold tracking-wider">Payee Name</span>
                  <span className="text-xs font-bold text-white select-all truncate block">
                    {adminSettings.payeeName || 'CRVPER ENTERTAINMENT PVT LTD'}
                  </span>
                </div>
                <StatusBadge status="APPROVED" labelOverride="Verified" />
              </div>

              <div className="border-t border-slate-800 pt-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] text-slate-400 block uppercase font-semibold tracking-wider">UPI ID</span>
                  <span className="text-xs font-bold text-blue-300 tabular-nums-mono select-all truncate block">
                    {adminSettings.upiId}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyUPI}
                  className="btn-ghost px-3 py-1.5 text-xs flex items-center gap-1.5 shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmitProof} className="space-y-3 pt-1">
              {submitError && (
                <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2 font-medium animate-fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  <span>{submitError}</span>
                </div>
              )}

              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1.5">
                  Upload Payment Screenshot <span className="text-rose-400">*</span>
                </label>
                <div className={`relative border-2 border-dashed rounded-2xl p-4 text-center cursor-pointer transition ${
                  previewUrl ? 'border-emerald-500/60 bg-emerald-500/8' : 'border-slate-700 hover:border-blue-500/60 bg-[#0b1220]'
                }`}>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                  {optimizingProof ? (
                    <div className="flex flex-col items-center gap-1.5 py-2 text-blue-300">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span className="text-xs font-semibold">Optimizing image for fast upload...</span>
                    </div>
                  ) : previewUrl ? (
                    <div className="flex flex-col items-center">
                      <img src={previewUrl} alt="Preview" className="max-h-28 rounded-lg object-contain mb-1.5" />
                      <span className="text-[11px] text-emerald-400 font-semibold">
                        Screenshot ready {proofSizeLabel ? `(${proofSizeLabel})` : ''} • Tap to change
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-slate-400">
                      <Upload className="w-5 h-5 text-blue-400" />
                      <span className="text-xs font-semibold text-slate-200">Tap to upload payment proof</span>
                      <span className="text-[10px] text-slate-500">Auto-compressed for fast mobile upload</span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">
                  12-Digit UTR / Reference Number
                </label>
                <input
                  type="text"
                  maxLength={16}
                  value={utr}
                  onChange={(e) => setUtr(e.target.value)}
                  placeholder="e.g. 429188204912"
                  className="fintech-input tabular-nums-mono"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="btn-ghost w-1/3 py-3 text-xs"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submitting || optimizingProof || !previewUrl}
                  className="btn-primary flex-1 py-3 text-xs sm:text-sm flex items-center justify-center gap-1.5"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Uploading Proof...</span>
                    </>
                  ) : optimizingProof ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Preparing...</span>
                    </>
                  ) : previewUrl ? (
                    <span>Submit Payment Proof</span>
                  ) : (
                    <span>Upload Screenshot</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* History */}
        {depositHistory.length > 0 && (
          <div className="mt-6 fintech-card rounded-2xl p-4">
            <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-3">
              Deposit History
            </h4>
            <div className="space-y-2">
              {depositHistory.map((d) => (
                <div key={d.id} className="fintech-subcard flex items-center justify-between p-3 rounded-xl text-xs">
                  <div>
                    <span className="tabular-nums-mono font-bold text-white block">₹{d.amount}</span>
                    <span className="text-[10px] text-slate-400 tabular-nums-mono">UTR: {d.utr}</span>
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
